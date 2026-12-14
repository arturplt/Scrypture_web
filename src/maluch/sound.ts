/** The engine of the car driven: the Mototeka kit's synthesiser (one engine per car), following the driven wheel; the plain oscillator motor below if the kit cannot start. Made on its own audio context while a run is on screen. */
import type { MototekaRig } from './mototeka';
import type { RoadKind } from './surfaces';
export interface Motor { set(revs: number, load: boolean, volume: number, road?: RoadKind, speed?: number, slip?: number): void; dispose(): void }

/** A single filtered noise loop per drive. Gain follows contact and slip. */
function tyres(ctx: AudioContext) {
  const buffer = ctx.createBuffer(1, ctx.sampleRate, ctx.sampleRate);
  const data = buffer.getChannelData(0);
  for (let i = 0; i < data.length; i++) data[i] = Math.random() * 2 - 1;
  const noise = ctx.createBufferSource(), filter = ctx.createBiquadFilter(), gain = ctx.createGain();
  noise.buffer = buffer; noise.loop = true; filter.type = 'bandpass'; filter.Q.value = 0.9;
  gain.gain.value = 0;
  noise.connect(filter); filter.connect(gain); gain.connect(ctx.destination); noise.start();
  let last = '';
  return {
    set(road: RoadKind | undefined, speed: number, slip: number, volume: number) {
      const tone = road === 'gravel' ? 1200 : road === 'timber' ? 270 : 550;
      const hz = tone + Math.round(Math.min(10, slip)) * 90;
      const level = road ? volume * (road === 'gravel' ? 0.08 : 0.05) *
        Math.min(1, Math.round(speed) / 17 + Math.round(slip) / 12) : 0;
      const key = hz + '/' + level;
      if (key === last) return;
      last = key;
      filter.frequency.setTargetAtTime(hz, ctx.currentTime, 0.04);
      gain.gain.setTargetAtTime(level, ctx.currentTime, 0.04);
    },
    stop: () => noise.stop(),
  };
}

export function createMotor(engine = 0): Motor {
  const Ctor: typeof AudioContext | undefined = typeof window === 'undefined' ? undefined : window.AudioContext;
  if (!Ctor) return { set() {}, dispose() {} };
  const ctx = new Ctor({ latencyHint: 'interactive' });
  const rolling = tyres(ctx);
  let rig: MototekaRig | undefined, range = { idle: 900, limit: 5500 }, fallback: Motor | undefined, dead = false, sent = '';
  void (async () => {
    try {
      const kit = (await import('./mototeka.js')).default;
      const r = await kit.connect({ context: ctx, vehicle: engine });
      if (dead) { await r.dispose(); return; }
      range = kit.profiles[engine] ?? range;
      r.send({ ignition: true, warm: true, volume: 0, room: 0.25 });
      rig = r;
    } catch { if (!dead) fallback = oscillators(ctx); }
  })();
  return {
    set(revs, load, volume, road, speed = 0, slip = 0) {
      rolling.set(road, speed, slip, volume);
      if (ctx.state === 'suspended') void ctx.resume().catch(() => {});
      if (fallback) { fallback.set(revs, load, volume); return; }
      if (!rig) return;
      const r = Math.max(0, Math.min(1, revs)), v = Math.round(Math.max(0, Math.min(1, volume)) * 0.5 * 100) / 100;
      const rpm = Math.round((range.idle + r * (range.limit * 0.92 - range.idle)) / 20) * 20, l = load ? 0.85 : 0.05;
      const msg = `${rpm}/${l}/${v}`;
      if (msg === sent) return;
      sent = msg;
      rig.send({ rpm, load: l, volume: v });
    },
    dispose() { dead = true; rolling.stop(); fallback?.dispose(); void (rig ? rig.dispose() : Promise.resolve()).catch(() => {}).then(() => ctx.close()).catch(() => {}); },
  };
}

/** The little two-cylinder: two oscillators through a low-pass. */
function oscillators(ctx: AudioContext): Motor {
  const out = ctx.createGain(); out.gain.value = 0;
  const low = ctx.createBiquadFilter(); low.type = 'lowpass'; low.frequency.value = 400; low.Q.value = 3;
  low.connect(out); out.connect(ctx.destination);
  const osc = (type: OscillatorType, level: number) => { const o = ctx.createOscillator(), g = ctx.createGain(); o.type = type; g.gain.value = level; o.connect(g); g.connect(low); o.start(); return o; };
  const bark = osc('sawtooth', 0.6), thump = osc('square', 0.4);
  // the uneven putter of two cylinders, slow at idle
  const putter = ctx.createOscillator(), depth = ctx.createGain(); depth.gain.value = 0; putter.connect(depth); depth.connect(out.gain); putter.start();
  const to = (p: AudioParam, v: number) => p.setTargetAtTime(v, ctx.currentTime, 0.06);
  return {
    set(revs, load, volume) {
      if (ctx.state === 'suspended') void ctx.resume().catch(() => {});
      const r = Math.max(0, Math.min(1, revs)), hz = 34 + r * 96, level = Math.max(0, Math.min(1, volume)) * (load ? 0.13 : 0.07);
      to(bark.frequency, hz); to(thump.frequency, hz / 2); to(putter.frequency, hz / 4);
      to(low.frequency, 260 + r * 900 + (load ? 350 : 0));
      to(out.gain, level); to(depth.gain, level * 0.4 * (1 - r));
    },
    dispose() { for (const o of [bark, thump, putter]) try { o.stop(); } catch { /* already stopped */ } },
  };
}
