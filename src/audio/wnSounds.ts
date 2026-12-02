/**
 * Sounds for Word & Number (all synthesized): a rising pentatonic note for each letter you place, an arpeggio whose pitch climbs with your streak
 * when you are right, a low buzz when not, and tunes for a level up or down. One AudioContext, made on the first call (a tap or key press);
 * silent when the app's volume is 0.
 */
import { store } from '../data/hooks';

let ctx: AudioContext | null = null, master: GainNode | null = null;
const vol = () => store.getState().settings.volume;
function ac(): AudioContext | null {
  if (vol() <= 0) return null;
  try {
    if (!ctx) {
      const C = window.AudioContext ?? (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
      if (!C) return null;
      ctx = new C(); master = ctx.createGain(); master.connect(ctx.destination);
    }
    if (ctx.state === 'suspended') void ctx.resume();
    master!.gain.value = Math.min(1, vol()) * 0.55;
    return ctx;
  } catch { return null; }
}
function tone(f: number, d = .15, type: OscillatorType = 'sine', v = .2, wait = 0, glide = 0) {
  const c = ac();
  if (!c || !master) return;
  const t = c.currentTime + wait, o = c.createOscillator(), g = c.createGain();
  o.type = type; o.frequency.setValueAtTime(f, t);
  if (glide) o.frequency.exponentialRampToValueAtTime(glide, t + d);
  g.gain.setValueAtTime(.0001, t); g.gain.exponentialRampToValueAtTime(v, t + .008); g.gain.exponentialRampToValueAtTime(.0001, t + d);
  o.connect(g); g.connect(master); o.start(t); o.stop(t + d + .05);
}
const st = (n: number) => 2 ** (n / 12), PENTA = [0, 2, 4, 7, 9];
const pent = (i: number) => 330 * st(PENTA[i % 5] + 12 * Math.floor(i / 5));

export const wnSfx = {
  key: () => tone(1500, .03, 'square', .03),
  note: (i: number) => { tone(pent(i), .16, 'triangle', .2); tone(pent(i) * 2, .06, 'sine', .05); },
  back: () => tone(260, .08, 'triangle', .12, 0, 200),
  ok: (streak: number) => { const b = 392 * st(Math.min(streak, 14)); [0, 4, 7, 12].forEach((n, i) => tone(b * st(n), .2, 'triangle', .17, i * .055)); },
  found: (n: number) => { for (let i = 0; i < Math.min(n, 8); i++) tone(pent(i + 3), .14, 'triangle', .15, i * .045); },
  bad: () => { tone(160, .32, 'sawtooth', .1, 0, 82); tone(167, .32, 'sawtooth', .08, 0, 86); },
  soft: () => tone(180, .14, 'sine', .22, 0, 120),
  dup: () => { tone(880, .05, 'sine', .1); tone(880, .05, 'sine', .1, .08); },
  tick: () => tone(1046, .05, 'square', .045),
  up: () => [0, 2, 4, 7, 9, 12, 16, 19].forEach((n, i) => tone(523 * st(n), .13, 'square', .06, i * .045)),
  down: () => [0, -5, -10].forEach((n, i) => tone(330 * st(n), .2, 'triangle', .12, i * .11)),
  start: () => [0, 7, 12].forEach((n, i) => tone(392 * st(n), .12, 'triangle', .14, i * .07)),
  clack: (c: number) => { tone(140, .05, 'square', .12); tone(300 + 900 * c, .18, 'triangle', .18, .03); },
  fan: () => [0, 4, 7, 12, 7, 12, 16, 19, 24].forEach((n, i) => tone(523 * st(n), .16, 'square', .06, i * .06)),
  acc: (a: number) => { const f = 220 + a * 900; tone(f, .22, 'triangle', .2); if (a > .7) tone(f * 1.5, .18, 'triangle', .12, .08); },
};
