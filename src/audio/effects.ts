import { audible, currentMixer, whiteNoise } from './mixer';
import type { Channel } from './levels';

export type SoundEvent = 'land' | 'crash' | 'splash' | 'boost' | 'ready' | 'hoop' | 'throw' | 'blip' | 'thunder' | 'shot' | 'hit' | 'bounce' | 'brick'
  | 'target' | 'wreck' | 'shatter' | 'drop' | 'crunch'
  | 'tap' | 'complete' | 'level' | 'trophy' | 'collect' | 'knock' | 'right' | 'wrong' | 'snap' | 'bird' | 'night' | 'beat';

// Limit short effects independently of scheduled rhythm notes and continuous voices.
const playing = new Map<AudioScheduledSourceNode, Channel>();
const recent = new Map<string, number>();
let lastFeedback = -Infinity;
export function stopEffects() {
  for (const source of playing.keys()) { source.stop(); source.disconnect(); }
  playing.clear();
  recent.clear();
  lastFeedback = -Infinity;
}

/** A semantic cue takes precedence over the generic click on the same button. */
export function playEffect(ev: SoundEvent, n = .5, channel: Channel = 'games', output?: AudioNode) {
  const mixer = currentMixer();
  if (!mixer || !audible(channel)) return;
  const { ctx: c, buses } = mixer;
  const now = c.currentTime;
  if (ev === 'tap' && now - lastFeedback < .055) return;
  const key = channel + '/' + ev;
  if (now - (recent.get(key) ?? -Infinity) < (ev === 'brick' || ev === 'bounce' ? .026 : .045)) return;
  recent.set(key, now);
  if (channel === 'games' || channel === 'rewards') lastFeedback = now;
  const out = output ?? buses[channel];
  let count = 0;
  for (const group of playing.values()) if (channel === group) count++;
  if (count >= 20) return;
  const track = (s: AudioScheduledSourceNode, end: number) => {
    playing.set(s, channel);
    s.onended = () => { s.disconnect(); playing.delete(s); };
    s.stop(end);
  };
  const tone = (f0: number, f1: number, dur: number, gain: number, type: OscillatorType = 'sine', delay = 0, pan = 0) => {
    const t = now + delay, o = c.createOscillator(), g = c.createGain();
    o.type = type; o.frequency.setValueAtTime(f0, t); o.frequency.exponentialRampToValueAtTime(Math.max(20, f1), t + dur);
    g.gain.setValueAtTime(0, t); g.gain.linearRampToValueAtTime(gain, t + Math.min(.008, dur / 5)); g.gain.exponentialRampToValueAtTime(.0001, t + dur);
    o.connect(g);
    if (pan && c.createStereoPanner) { const pn = c.createStereoPanner(); pn.pan.value = pan; g.connect(pn).connect(out); }
    else g.connect(out);
    o.start(t); track(o, t + dur);
  };
  const burst = (dur: number, type: BiquadFilterType, f0: number, f1: number, gain: number, q = 1, attack = .01) => {
    if (gain <= 0) return;
    const src = c.createBufferSource(), f = c.createBiquadFilter(), g = c.createGain();
    src.buffer = whiteNoise(c); src.loop = true; f.type = type; f.Q.value = q;
    f.frequency.setValueAtTime(f0, now); f.frequency.exponentialRampToValueAtTime(f1, now + dur);
    g.gain.setValueAtTime(0, now); g.gain.linearRampToValueAtTime(gain * .6, now + attack); g.gain.exponentialRampToValueAtTime(.0001, now + dur);
    src.connect(f).connect(g).connect(out); src.start(now, Math.random()); track(src, now + dur);
  };
  const k = Math.max(0, Math.min(1, n));
  switch (ev) {
    case 'target': {
      const f = 380 + 460 * k;
      burst(.085, 'bandpass', 1800, 500, .32, 1.6, .002);
      tone(180, 95, .095, .18, 'triangle'); tone(f, f * .98, .27, .095, 'sine', .018); break;
    }
    case 'wreck':
      burst(.38, 'lowpass', 3100, 130, .55); tone(155, 49, .28, .24);
      tone(687, 486, .21, .09, 'triangle'); tone(967, 820, .14, .06, 'sine', .045); break;
    case 'shatter':
      burst(.12, 'highpass', 2300, 6600, .21, .6, .003);
      for (let i = 0; i < 3; i++) {
        const f = (680 + 300 * i) * 2 ** k;
        tone(f, f * .55, .09, .065, 'triangle', i * .023, (i - 1) * .28);
      }
      break;
    case 'drop': tone(385, 98, .31, .11, 'triangle'); tone(142, 76, .16, .07, 'sine', .14); break;
    case 'crunch':
      burst(.14, 'bandpass', 2500, 630, .29, .75, .004);
      tone(215, 107, .09, .09, 'triangle'); tone(265, 155, .095, .06, 'triangle', .12); break;
    case 'tap': tone(640, 335, .045, .075, 'triangle'); tone(1240, 820, .026, .026); break;
    case 'knock': tone(280, 135, .095, .17, 'triangle'); burst(.065, 'bandpass', 1150, 500, .2, 2, .002); break;
    case 'complete': tone(554, 550, .22, .12, 'triangle'); tone(830, 828, .32, .1, 'sine', .075); break;
    case 'level': [330, 495, 660, 990].forEach((f, i) => tone(f, f, .48, .105, 'triangle', i * .085)); break;
    case 'trophy': [880, 1320, 1760].forEach((f, i) => tone(f, f, .52, .085, 'sine', i * .075, (i - 1) * .35)); break;
    case 'collect': tone(590, 840, .075, .09, 'triangle'); tone(1190, 1180, .16, .075, 'sine', .05); break;
    case 'right': {
      const f = 440 * 2 ** (Math.round(k * 7) / 12);
      tone(f, f, .14, .1, 'triangle'); tone(1.5 * f, 1.5 * f, .21, .09, 'sine', .065); break;
    }
    case 'wrong': tone(250, 156, .21, .11, 'triangle'); tone(158, 124, .16, .06, 'sine', .06); break;
    case 'snap': burst(.08, 'highpass', 1600, 4800, .16, .8, .002); tone(760, 125, .12, .1, 'triangle'); break;
    case 'bird': {
      const f = 1850 + k * 750, side = Math.random() * 1.3 - .65;
      tone(f, f * 1.32, .105, .035, 'sine', 0, side); tone(f * 1.18, f * .93, .14, .03, 'sine', .135, side); break;
    }
    case 'night': for (let i = 0; i < 4; i++) tone(3600 + 180 * k, 3650 + 180 * k, .042, .018, 'sine', i * .064, k - .5); break;
    case 'beat': tone(150, 45, .16, .65); burst(.055, 'highpass', 7000, 6400, .23); break;
    case 'land': burst(0.3, 'lowpass', 1400, 300, 0.25 + 0.2 * k, 0.7); tone(140, 60, 0.18, 0.2); break;                    // a soft paper thump
    case 'crash': burst(0.6, 'lowpass', 2200, 200, 0.6, 0.7); burst(0.35, 'highpass', 3500, 1500, 0.2); tone(110, 40, 0.35, 0.4); break;   // a hard hit and a crumple
    case 'splash':
      burst(.24 + .7 * k, 'bandpass', 2400, 500, .15 + .35 * k, .9, .022);
      burst(.18 + .35 * k, 'lowpass', 900, 250, .1 + .25 * k);
      tone(360, 690, .105, .095, 'sine', .04); break;
    case 'boost': burst(0.7, 'bandpass', 350, 3000, 0.35, 1.2, 0.15); tone(180, 700, 0.5, 0.12, 'sawtooth'); break;
    case 'ready': tone(1320, 1320, 0.07, 0.08, 'sine'); tone(1760, 1760, 0.09, 0.07, 'sine', 0.06); break;
    case 'hoop': { const base = 523 * 2 ** (Math.floor(k * 12) / 12); [1, 1.25, 1.5, 2].forEach((m, i) => tone(base * m, base * m, 0.22, 0.1, 'triangle', i * 0.06)); break; }   // a rising chime, higher with each hoop in a row
    case 'throw': burst(0.4, 'bandpass', 300, 2200, 0.3, 1.5, 0.1); break;
    case 'thunder': burst(0.18, 'highpass', 3000, 900, 0.5 * k * k, 0.7, 0.005); burst(1.6 + 1.2 * k, 'lowpass', 200 + 600 * k, 45, 0.02 + 0.78 * k, 0.6, 0.03); tone(70, 32, 1.4, 0.01 + 0.39 * k, 'sine', 0.05); break;   // the crack (only when it is near), then the long roll, quieter and duller the further off (n = how near, 0..1 and falling smoothly with distance)
    case 'bounce': tone(220 + 220 * k, 180 + 160 * k, 0.05, 0.08, 'square'); break;   // Breakrite: ball off paddle (higher) or wall
    case 'brick': tone(520 * 2 ** k, 700 * 2 ** k, 0.06, 0.08, 'square'); break;   // a brick, higher with the combo
    case 'blip': tone(880, 660, 0.05, 0.05, 'square'); break;
    case 'shot': tone(900, 180, 0.14, 0.12, 'square'); burst(0.12, 'highpass', 3000, 1500, 0.1); break;   // a missed shot: a pew
    case 'hit': tone(900, 180, 0.12, 0.12, 'square'); burst(0.3, 'lowpass', 1800, 250, 0.4, 0.7, 0.05); tone(440, 880, 0.25, 0.12, 'triangle', 0.1); break;   // a hit: the pew, a thump and a rising tone
  }
}
