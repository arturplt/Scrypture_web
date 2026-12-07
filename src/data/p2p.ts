/** A direct link between two devices on one network: the two connection descriptions are carried by hand (QR or copy and paste). No server of any kind. */
import { fromBase64, gunzip, gzip, toBase64 } from './transfer';

export const OFFER = 'SCRYO:', ANSWER = 'SCRYA:';
export const CONNECT_MS = 30_000;

const encode = async (prefix: string, sdp: string) => prefix + toBase64(await gzip(sdp));
async function decode(prefix: string, code: string): Promise<string> {
  const c = code.trim();
  if (!c.startsWith(prefix) || c.length > 8000) throw new Error('wrong-code');
  return gunzip(fromBase64(c.slice(prefix.length)), 64 * 1024);
}

/** There is nothing to send later candidates through, so the code waits until all are gathered. */
const gathered = (pc: RTCPeerConnection) => new Promise<void>(resolve => {
  if (pc.iceGatheringState === 'complete') return resolve();
  const timer = setTimeout(resolve, 8000);
  pc.addEventListener('icegatheringstatechange', () => { if (pc.iceGatheringState === 'complete') { clearTimeout(timer); resolve(); } });
});

export interface Link { code: string; open: Promise<RTCDataChannel>; close(): void }
const peer = () => new RTCPeerConnection({ iceServers: [] });
const opened = (ch: RTCDataChannel) => { ch.binaryType = 'arraybuffer'; return ch; };
/** Rejects when the connection fails, or is not open `ms` after `armed` resolves. */
function whenOpen(pc: RTCPeerConnection, channel: Promise<RTCDataChannel>, armed: Promise<void>): Promise<RTCDataChannel> {
  return new Promise((resolve, reject) => {
    let timer: ReturnType<typeof setTimeout> | undefined;
    void armed.then(() => { timer = setTimeout(() => reject(new Error('timeout')), CONNECT_MS); });
    pc.addEventListener('connectionstatechange', () => { if (pc.connectionState === 'failed') reject(new Error('failed')); });
    void channel.then(ch => {
      const ok = () => { clearTimeout(timer); resolve(ch); };
      if (ch.readyState === 'open') ok(); else ch.addEventListener('open', ok);
    });
  });
}

/** The first device: makes the offer, then takes the reply. */
export async function startLink(): Promise<Link & { accept(reply: string): Promise<void> }> {
  const pc = peer(), ch = opened(pc.createDataChannel('save'));
  await pc.setLocalDescription(await pc.createOffer());
  await gathered(pc);
  let arm = () => {};
  const open = whenOpen(pc, Promise.resolve(ch), new Promise<void>(r => { arm = r; }));
  return {
    code: await encode(OFFER, pc.localDescription!.sdp), open, close: () => pc.close(),
    async accept(reply: string) { await pc.setRemoteDescription({ type: 'answer', sdp: await decode(ANSWER, reply) }); arm(); },
  };
}

/** The second device: takes the offer and makes the reply. */
export async function joinLink(offer: string): Promise<Link> {
  const sdp = await decode(OFFER, offer);
  const pc = peer();
  const channel = new Promise<RTCDataChannel>(r => pc.addEventListener('datachannel', e => r(opened(e.channel))));
  await pc.setRemoteDescription({ type: 'offer', sdp });
  await pc.setLocalDescription(await pc.createAnswer());
  await gathered(pc);
  // the other person still has to scan the reply: allow them time before giving up
  const open = whenOpen(pc, channel, new Promise<void>(r => setTimeout(r, 4 * 60_000)));
  return { code: await encode(ANSWER, pc.localDescription!.sdp), open, close: () => pc.close() };
}
