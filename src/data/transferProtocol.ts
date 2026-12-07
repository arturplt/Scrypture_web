/** Both sides send their save over one ordered, reliable channel, then tell each other whether they kept the other's. */
export const CHUNK = 16 * 1024, HIGH_WATER = 256 * 1024, LOW_WATER = 64 * 1024, IDLE_MS = 60_000;

export interface Channel {
  send(data: string | ArrayBuffer): void;
  bufferedAmount: number;
  bufferedAmountLowThreshold: number;
  onmessage: ((e: { data: unknown }) => void) | null;
  onclose: (() => void) | null;
  onbufferedamountlow: (() => void) | null;
  close(): void;
}
export type PeerResult = 'committed' | 'rejected';
export interface Events {
  progress(sent: number, received: number): void;
  /** the other side's save, complete and checked for length and content */
  received(bytes: Uint8Array): void;
  peer(result: PeerResult): void;
  fail(why: 'closed' | 'timeout' | 'corrupt' | 'cancelled' | 'big'): void;
}

async function sum(bytes: Uint8Array): Promise<string> {
  if (!globalThis.crypto?.subtle) return '';
  return Array.from(new Uint8Array(await crypto.subtle.digest('SHA-256', bytes as BufferSource)), b => b.toString(16).padStart(2, '0')).join('');
}

export function exchange(ch: Channel, mine: Uint8Array, on: Events, max: number, idleMs = IDLE_MS) {
  let parts: Uint8Array[] = [], got = 0, expect: { size: number; sum: string } | null = null;
  let sent = 0, over = false, haveTheirs = false, myAnswer: PeerResult | null = null, theirAnswer: PeerResult | null = null;
  let timer: ReturnType<typeof setTimeout> | undefined;
  const stop = () => { over = true; clearTimeout(timer); };
  const fail = (why: Parameters<Events['fail']>[0]) => { if (over) return; stop(); ch.onbufferedamountlow?.(); ch.close(); on.fail(why); };
  /** nothing moving for a while ends it; waiting for the player to decide does not */
  const alive = () => { clearTimeout(timer); if (!over && !haveTheirs) timer = setTimeout(() => fail('timeout'), idleMs); };
  const say = (m: object) => { try { ch.send(JSON.stringify(m)); } catch { fail('closed'); } };
  const done = () => { if (myAnswer && theirAnswer) stop(); };

  ch.onclose = () => fail('closed');
  ch.onmessage = async e => {
    if (over) return;
    alive();
    if (typeof e.data !== 'string') {
      const b = new Uint8Array(e.data as ArrayBuffer);
      got += b.length;
      if (!expect || got > expect.size) return fail('corrupt');
      parts.push(b); on.progress(sent, got / expect.size);
      return;
    }
    let m: any;
    try { m = JSON.parse(e.data); } catch { return fail('corrupt'); }
    if (m.type === 'start') {
      if (!Number.isInteger(m.size) || m.size < 1 || m.size > max) return fail('big');
      expect = { size: m.size, sum: String(m.sum) }; parts = []; got = 0;
    } else if (m.type === 'end') {
      if (!expect || got !== expect.size) return fail('corrupt');
      const all = new Uint8Array(got);
      parts.reduce((at, p) => { all.set(p, at); return at + p.length; }, 0);
      const check = await sum(all);
      if (check && expect.sum && check !== expect.sum) return fail('corrupt');
      haveTheirs = true; clearTimeout(timer);
      say({ type: 'verified' });
      on.received(all);
    } else if (m.type === 'committed' || m.type === 'rejected') {
      theirAnswer = m.type; on.peer(m.type); done();
    } else if (m.type === 'cancel') fail('cancelled');
  };

  alive();
  void (async () => {
    say({ type: 'start', size: mine.length, sum: await sum(mine) });
    ch.bufferedAmountLowThreshold = LOW_WATER;
    for (let at = 0; at < mine.length && !over; at += CHUNK) {
      if (ch.bufferedAmount > HIGH_WATER) await new Promise<void>(r => { ch.onbufferedamountlow = () => { ch.onbufferedamountlow = null; r(); }; });
      if (over) return;
      const part = mine.slice(at, at + CHUNK);
      try { ch.send(part.buffer); } catch { return fail('closed'); }
      sent = (at + part.length) / mine.length;
      if (!haveTheirs) alive();
      const e = expect as { size: number } | null;
      on.progress(sent, e ? got / e.size : 0);
    }
    if (!over) say({ type: 'end' });
  })();

  return {
    /** this device stored the other's save, or turned it down */
    answer(r: PeerResult) { if (over || myAnswer) return; myAnswer = r; say({ type: r }); done(); },
    cancel() { if (over) return; say({ type: 'cancel' }); stop(); ch.close(); },
  };
}
