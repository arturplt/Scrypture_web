import { CHANNELS, DEFAULT_MIX, type Channel, type SoundMix } from './levels';

export interface Mixer {
  ctx: AudioContext;
  buses: Record<Channel, GainNode>;
  master: GainNode;
}

let active: Mixer | undefined;
let volume = 1, levels = DEFAULT_MIX, hidden = false;
export const currentMixer = () => active;
export const audible = (channel: Channel) => !hidden && volume > 0 && levels[channel] > 0;

function setGain(node: GainNode, value: number) {
  node.gain.setTargetAtTime(value, node.context.currentTime, .008);
}

export function setMix(v: number, mix: SoundMix) {
  if (active) {
    if (volume !== v) setGain(active.master, v);
    for (const key of CHANNELS) if (levels[key] !== mix[key]) setGain(active.buses[key], mix[key]);
  }
  volume = v;
  levels = mix;
}

/** One clock per app. Only a gesture handler should open it. Rhythm also needs a clock when muted. */
export function unlockMixer(clockOnly = false): Mixer | undefined {
  if (hidden || (!clockOnly && !volume)) return;
  if (active) {
    if (active.ctx.state !== 'running') void active.ctx.resume().catch(() => {});
    return active;
  }
  let ctx: AudioContext | undefined;
  try {
    const Ctor = window.AudioContext ?? (window as Window & { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
    if (!Ctor) return;
    ctx = new Ctor({ latencyHint: 'interactive' });
    const master = ctx.createGain(), buses = {} as Mixer['buses'];
    master.gain.value = volume;
    master.connect(ctx.destination);
    for (const key of CHANNELS) {
      const bus = buses[key] = ctx.createGain();
      bus.gain.value = levels[key];
      // Catch stacked impacts. Keep the rhythm clock path free of compressor lookahead.
      if (key === 'games') {
        const comp = ctx.createDynamicsCompressor();
        comp.threshold.value = -12;
        comp.ratio.value = 5;
        comp.knee.value = 10;
        bus.connect(comp).connect(master);
      } else bus.connect(master);
    }
    active = { ctx, master, buses };
    if (ctx.state !== 'running') void ctx.resume().catch(() => {});
    return active;
  } catch {
    void ctx?.close().catch(() => {});
    return;
  }
}

export function hideMixer(value: boolean) {
  hidden = value;
  if (!active) return;
  const { ctx } = active;
  // A browser may require a new gesture to come back after an interruption.
  void (hidden ? ctx.suspend() : ctx.resume()).catch(() => {});
}

export function closeMixer() {
  void active?.ctx.close().catch(() => {});
  active = undefined;
  hidden = false;
}

/** Reused by drum hits, tyre noise, fireworks and one-shots. */
const buffers = new WeakMap<AudioContext, AudioBuffer>();
export function whiteNoise(ctx: AudioContext) {
  let buf = buffers.get(ctx);
  if (!buf) {
    buf = ctx.createBuffer(1, ctx.sampleRate, ctx.sampleRate);
    const data = buf.getChannelData(0);
    for (let i = 0; i < data.length; i++) data[i] = Math.random() * 2 - 1;
    buffers.set(ctx, buf);
  }
  return buf;
}
