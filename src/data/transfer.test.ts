import { describe, expect, it } from 'vitest';
import { createStore } from './store';
import { packBytes, packText, unpackBytes, unpackText, gzip, PREFIX, toBase64 } from './transfer';
import { planMerge } from './transferMerge';
import { exchange, type Channel } from './transferProtocol';
import { STORAGE_KEY, type KV } from './storage';
import type { AppState } from './state';

let n = 0, now = 1_800_000_000_000;
const memory = (full = { on: false }): KV => {
  const m = new Map<string, string>();
  return { getItem: k => m.get(k) ?? null, setItem: (k, v) => { if (full.on && k === STORAGE_KEY) throw new Error('quota'); m.set(k, v); }, removeItem: k => { m.delete(k); } };
};
const make = (full?: { on: boolean }) => createStore(memory(full), () => (now += 1000), () => `id${++n}`);
const dev = { id: 'd', name: 'Test' };
const clone = (s: AppState): AppState => JSON.parse(JSON.stringify(s));
const task = (title: string) => ({ title, category: 'MIND' as const, priority: 'MEDIUM' as const, difficulty: 2 });
const receive = (to: ReturnType<typeof make>, from: AppState, pick?: string[]) => { const p = planMerge(to.getState(), clone(from), pick); expect(to.actions.replaceData(p.state)).toBe(true); return p; };
const titles = (s: AppState) => s.tasks.map(t => t.title).sort();
/** two devices that start from the same save */
const pair = (setup: (a: ReturnType<typeof make>) => void) => { const a = make(); setup(a); a.actions.sealWorlds(); const b = make(); receive(b, a.getState()); return [a, b] as const; };

describe('transfer file', () => {
  it('round trips, and takes a plain export too', async () => {
    const a = make(); a.actions.addTask(task('zażółć'));
    expect(titles((await unpackText(await packText(a.getState(), dev))).state)).toEqual(['zażółć']);
    expect(titles((await unpackText(a.actions.exportData())).state)).toEqual(['zażółć']);
  });
  it('refuses damaged, cut, foreign and newer files', async () => {
    const text = await packText(make().getState(), dev);
    await expect(unpackText(text.slice(0, text.length - 40))).rejects.toMatchObject({ why: 'corrupt' });
    await expect(unpackText(PREFIX + 'AAAA')).rejects.toMatchObject({ why: 'corrupt' });
    await expect(unpackText('hello')).rejects.toMatchObject({ why: 'bad' });
    await expect(unpackText('{"a":1}')).rejects.toMatchObject({ why: 'bad' });
    const env = (o: object) => gzip(JSON.stringify({ format: 1, schema: 1, payload: '{}', checksum: '', ...o })).then(b => unpackText(PREFIX + toBase64(b)));
    await expect(env({ schema: 99 })).rejects.toMatchObject({ why: 'newer' });
    await expect(env({ checksum: 'ff' })).rejects.toMatchObject({ why: 'corrupt' });
  });
  it('stops decompressing what is far too big', async () => {
    const bomb = await gzip('x'.repeat(100));
    await expect(unpackBytes(new Uint8Array(13 * 1024 * 1024))).rejects.toMatchObject({ why: 'big' });
    expect(bomb.length).toBeLessThan(100);
  });
});

describe('merging a received save', () => {
  it('unites both ways, and a second receive changes nothing', () => {
    const [a, b] = pair(s => s.actions.addTask(task('shared')));
    a.actions.addTask(task('on a')); b.actions.addTask(task('on b'));
    const fromA = clone(a.getState());
    receive(a, b.getState()); receive(b, fromA);
    expect(titles(a.getState())).toEqual(titles(b.getState()));
    expect(titles(a.getState())).toEqual(['on a', 'on b', 'shared']);
    expect(planMerge(b.getState(), fromA).tally).toEqual({});
  });
  it('a newer edit wins, and a deletion does not come back', () => {
    const [a, b] = pair(s => { s.actions.addTask(task('edit me')); s.actions.addTask(task('delete me')); s.actions.addCategory('Home', 'gold'); });
    const id = (title: string) => a.getState().tasks.find(t => t.title === title)!.id;
    const editId = id('edit me'), delId = id('delete me'), stale = clone(a.getState());
    a.actions.deleteTask(delId);
    b.actions.updateTask(editId, { title: 'edited' });
    b.actions.updateCategory(b.getState().categories[0].id, { name: 'House' });
    receive(a, b.getState());
    expect(titles(a.getState())).toEqual(['edited']);
    expect(a.getState().categories.map(c => c.name)).toEqual(['House']);
    receive(a, stale);
    expect(titles(a.getState())).toEqual(['edited']);
    receive(b, a.getState());
    expect(titles(b.getState())).toEqual(['edited']);
  });
  it('an edit made after the deletion keeps the item', () => {
    const [a, b] = pair(s => s.actions.addTask(task('x')));
    a.actions.deleteTask(a.getState().tasks[0].id);
    b.actions.updateTask(b.getState().tasks[0].id, { title: 'still wanted' });
    receive(a, b.getState());
    expect(titles(a.getState())).toEqual(['still wanted']);
  });
  it('worlds: a later version replaces, two different ones are both kept, once', () => {
    const [a, b] = pair(s => s.actions.createWorld('W', 1));
    const id = a.getState().worlds.list[0].id;
    b.actions.saveWorld(id, { burned: 1 });
    expect(receive(a, b.getState()).tally.worlds).toMatchObject({ updated: 1 });
    expect(a.getState().worlds.list.map(w => w.burned)).toEqual([1]);
    a.actions.sealWorlds(); b.actions.sealWorlds();
    a.actions.saveWorld(id, { burned: 2 }); b.actions.saveWorld(id, { burned: 3 });
    a.actions.sealWorlds(); b.actions.sealWorlds();
    const fromA = clone(a.getState()), fromB = clone(b.getState());
    expect(receive(a, fromB).tally.worlds).toMatchObject({ conflicts: 1 });
    expect(planMerge(a.getState(), fromB).tally).toEqual({});
    receive(b, fromA);
    expect(b.getState().worlds.list.map(w => w.burned).sort()).toEqual([2, 3]);
    expect(planMerge(b.getState(), clone(a.getState())).state.worlds.list).toHaveLength(2);
  });
  it('more worlds than fit: the player picks', () => {
    const a = make(), b = make();
    for (let i = 0; i < 8; i++) { a.actions.createWorld(`a${i}`, i); b.actions.createWorld(`b${i}`, i); }
    const p = planMerge(a.getState(), b.getState());
    expect(p.worlds).toHaveLength(16);
    expect(p.tally.worlds.leftOut).toBe(4);
    const pick = p.worlds.slice(-12).map(w => w.id);
    expect(planMerge(a.getState(), b.getState(), pick).state.worlds.list.map(w => w.id)).toEqual(pick);
  });
  it('a fresh device takes the other settings; a used one keeps its own', () => {
    const a = make(); a.actions.setSettings({ volume: 0.2 }); a.actions.addTask(task('t'));
    const fresh = make();
    expect(receive(fresh, a.getState()).state.settings.volume).toBe(0.2);
    const used = make(); used.actions.setSettings({ volume: 0.9 }); used.actions.addTask(task('u'));
    expect(receive(used, a.getState()).state.settings.volume).toBe(0.9);
  });
  it('changes nothing when the result cannot be stored', () => {
    const full = { on: false }, a = make(full), b = make();
    b.actions.addTask(task('theirs'));
    full.on = true;
    const before = a.getState();
    expect(a.actions.replaceData(planMerge(before, b.getState()).state)).toBe(false);
    expect(a.getState()).toBe(before);
  });
});

/** two ends of a channel in memory */
function wires(): [Channel, Channel] {
  const end = (): Channel & { other?: Channel } => ({
    bufferedAmount: 0, bufferedAmountLowThreshold: 0, onmessage: null, onclose: null, onbufferedamountlow: null,
    send(data) { const o = this.other!; setTimeout(() => o.onmessage?.({ data }), 0); },
    close() { const o = this.other!; setTimeout(() => o.onclose?.(), 0); },
  });
  const a = end(), b = end(); a.other = b; b.other = a;
  return [a, b];
}
const side = (ch: Channel, bytes: Uint8Array, idle = 1000) => {
  let got!: (b: Uint8Array) => void, said!: (r: string) => void, failed!: (w: string) => void;
  const received = new Promise<Uint8Array>(r => { got = r; }), peer = new Promise<string>(r => { said = r; }), failure = new Promise<string>(r => { failed = r; });
  const x = exchange(ch, bytes, { progress: () => {}, received: got, peer: said, fail: failed }, 1 << 20, idle);
  return { ...x, received, peer, failure };
};

describe('the link between two devices', () => {
  it('sends both saves in pieces and reports what the other kept', async () => {
    const [x, y] = wires();
    const big = Uint8Array.from({ length: 70_000 }, (_, i) => i % 251);
    const small = await packBytes(make().getState(), dev);
    const a = side(x, big), b = side(y, small);   // both ends listen before anything arrives
    expect(await b.received).toEqual(big);
    expect((await unpackBytes(await a.received)).from).toBe('Test');
    a.answer('committed'); b.answer('rejected');
    expect(await b.peer).toBe('committed');
    expect(await a.peer).toBe('rejected');
  });
  it('fails on a link that closes or goes quiet', async () => {
    const [x] = wires();
    const quiet = side(x, new Uint8Array(10), 20);
    expect(await quiet.failure).toBe('timeout');
    const [p, q] = wires();
    const a = side(p, new Uint8Array(10));
    q.onmessage = () => {};
    q.close();
    expect(await a.failure).toBe('closed');
  });
});
