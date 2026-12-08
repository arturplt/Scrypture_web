/** The little two-cylinder: two oscillators through a low-pass, following the driven wheel. Made on its own audio context while a run is on screen. */
export interface Motor { set(revs: number, load: boolean, volume: number): void; dispose(): void }

export function createMotor(): Motor {
  const Ctor: typeof AudioContext | undefined = typeof window === 'undefined' ? undefined : window.AudioContext;
  if (!Ctor) return { set() {}, dispose() {} };
  const ctx = new Ctor();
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
    dispose() { void ctx.close().catch(() => {}); },
  };
}
