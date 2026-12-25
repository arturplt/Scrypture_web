/**
 * Paperplane sound engine: everything is synthesized with Web Audio (no sample files), driven by the numbers from `soundParams`.
 * - wind: two noise channels, one per ear, each low-passed by speed and wobbled by gusts;
 * - stall whistle: a thin tone that climbs towards the stall and warbles once stalled;
 * - rain: a high, hissing noise bed;
 * - lift shimmer, paper flutter, birds by day / crickets by night near the ground, a charge tone while aiming;
 * - one-shots (`play`): touchdown, splash, boost, boost ready, hoop chime, throw, UI blip.
 * Only Paperplane starts this graph. Its sources stop on exit while the app mixer stays alive.
 */
import { SILENT, type SoundParams } from '../domain/soundmap';

import { audible, currentMixer } from './mixer';
import { playEffect, type SoundEvent } from './effects';

export interface AudioEngine {
  /** Connect flight sounds once a gesture has unlocked the app mixer. */
  unlock(): void;
  /** A one-shot sound. `n` is a streak / strength 0..1 where it matters (hoop streak, how hard the landing was). */
  play(ev: SoundEvent, n?: number): void;
  /** Follow the sound numbers; volume 0..1 (0 = muted). Safe to call every frame, before `unlock` it does nothing. */
  update(p: SoundParams, volume: number): void;
  dispose(): void;
}

const SMOOTH = 0.08;   // seconds: how fast the parameters follow (no zipper noise)

function noiseBuffer(ctx: AudioContext, seconds: number, pink: boolean): AudioBuffer {
  const buf = ctx.createBuffer(1, Math.floor(ctx.sampleRate * seconds), ctx.sampleRate), d = buf.getChannelData(0);
  let b0 = 0, b1 = 0, b2 = 0;
  for (let i = 0; i < d.length; i++) {
    const w = Math.random() * 2 - 1;
    if (pink) { b0 = 0.99765 * b0 + w * 0.099046; b1 = 0.963 * b1 + w * 0.2965164; b2 = 0.57 * b2 + w * 1.0526913; d[i] = (b0 + b1 + b2 + w * 0.1848) * 0.2; } else d[i] = w * 0.6;
  }
  // crossfade the end into the start so the loop has no click
  const n = Math.min(2048, d.length >> 2);
  for (let i = 0; i < n; i++) { const k = i / n; d[d.length - n + i] = d[d.length - n + i] * (1 - k) + d[i] * k; }
  return buf;
}

export function createAudioEngine(): AudioEngine {
  const loops: AudioScheduledSourceNode[] = [];
  const startLoop = (source: AudioScheduledSourceNode, offset = 0) => {
    loops.push(source);
    if (offset) (source as AudioBufferSourceNode).start(0, offset);
    else source.start();
  };
  let ctx: AudioContext | null = null;
  let nodes: ReturnType<typeof build> | null = null;

  function build(c: AudioContext, output: AudioNode) {
    const master = c.createGain(); master.gain.value = 0;
    const muffle = c.createBiquadFilter(); muffle.type = 'lowpass'; muffle.frequency.value = 16000; muffle.Q.value = 0.5;   // high up the whole mix dulls
    master.connect(muffle); muffle.connect(output);
    const pink = noiseBuffer(c, 3, true), white = noiseBuffer(c, 2, false);
    const start = (b: AudioBuffer, offset: number, rate = 1) => { const s = c.createBufferSource(); s.buffer = b; s.loop = true; s.playbackRate.value = rate; startLoop(s, offset); return s; };

    // wind: one chain per ear, hard-panned, from slightly different noise (offset and rate) so the ears are not the same hiss
    const ear = (side: -1 | 1, offset: number, rate: number, lfoHz: number) => {
      const src = start(pink, offset, rate), lp = c.createBiquadFilter(); lp.type = 'lowpass'; lp.Q.value = 0.6; lp.frequency.value = 300;
      const gain = c.createGain(); gain.gain.value = 0;
      const pan = c.createStereoPanner(); pan.pan.value = side;
      const lfo = c.createOscillator(); lfo.frequency.value = lfoHz; const depth = c.createGain(); depth.gain.value = 0; lfo.connect(depth); depth.connect(gain.gain); startLoop(lfo);
      src.connect(lp); lp.connect(gain); gain.connect(pan); pan.connect(master);
      return { src, lp, gain, depth, lfo, pan };
    };
    const L = ear(-1, 0, 1, 0.37), R = ear(1, 1.3, 0.93, 0.53);

    // stall whistle: a sine and a quiet octave above it, with a vibrato that gets deep when stalled
    const wGain = c.createGain(); wGain.gain.value = 0;
    const wBand = c.createBiquadFilter(); wBand.type = 'bandpass'; wBand.Q.value = 3; wBand.frequency.value = 1500;
    const o1 = c.createOscillator(), o2 = c.createOscillator(); o1.type = 'sine'; o2.type = 'triangle';
    const o2g = c.createGain(); o2g.gain.value = 0.25;
    const vib = c.createOscillator(); vib.frequency.value = 7; const vibDepth = c.createGain(); vibDepth.gain.value = 0;
    vib.connect(vibDepth); vibDepth.connect(o1.detune); vibDepth.connect(o2.detune);
    o1.connect(wBand); o2.connect(o2g); o2g.connect(wBand); wBand.connect(wGain); wGain.connect(master);
    o1.frequency.value = o2.frequency.value = 1200; o2.frequency.value = 2400;
    startLoop(o1); startLoop(o2); startLoop(vib);

    // rain: hiss, mid-high
    const rSrc = start(white, 0.4), rHp = c.createBiquadFilter(); rHp.type = 'highpass'; rHp.frequency.value = 2200;
    const rLp = c.createBiquadFilter(); rLp.type = 'lowpass'; rLp.frequency.value = 9000;
    const rGain = c.createGain(); rGain.gain.value = 0; rSrc.connect(rHp); rHp.connect(rLp); rLp.connect(rGain); rGain.connect(master);

    // lift shimmer: two soft sines (a fifth apart) with a slow tremolo, rising with the lift
    const sGain = c.createGain(); sGain.gain.value = 0;
    const s1 = c.createOscillator(), s2 = c.createOscillator(); s1.frequency.value = 392; s2.frequency.value = 588;
    const tre = c.createOscillator(); tre.frequency.value = 3.2; const treD = c.createGain(); treD.gain.value = 0; tre.connect(treD); treD.connect(sGain.gain);
    s1.connect(sGain); s2.connect(sGain); sGain.connect(master); startLoop(s1); startLoop(s2); startLoop(tre);

    // paper flutter: bright noise chopped quickly and unevenly
    const fSrc = start(white, 0.9, 1.1), fBand = c.createBiquadFilter(); fBand.type = 'bandpass'; fBand.frequency.value = 3400; fBand.Q.value = 0.8;
    const fGain = c.createGain(); fGain.gain.value = 0;
    const fLfo = c.createOscillator(); fLfo.type = 'square'; fLfo.frequency.value = 19; const fDepth = c.createGain(); fDepth.gain.value = 0; fLfo.connect(fDepth); fDepth.connect(fGain.gain);
    fSrc.connect(fBand); fBand.connect(fGain); fGain.connect(master); startLoop(fLfo);

    // the throw charging: a tone that climbs with the power
    const hGain = c.createGain(); hGain.gain.value = 0; const hOsc = c.createOscillator(); hOsc.type = 'triangle'; hOsc.frequency.value = 220; hOsc.connect(hGain); hGain.connect(master); startLoop(hOsc);

    // the rocket: a roar of noise through a low-pass (bright in the air, a dull rumble through the hull in space), with a rough flutter
    const kSrc = start(white, 0.2, 0.6), kLp = c.createBiquadFilter(); kLp.type = 'lowpass'; kLp.frequency.value = 1500; kLp.Q.value = 0.7;
    const kGain = c.createGain(); kGain.gain.value = 0;
    const kLfo = c.createOscillator(); kLfo.frequency.value = 23; const kDepth = c.createGain(); kDepth.gain.value = 0; kLfo.connect(kDepth); kDepth.connect(kGain.gain); startLoop(kLfo);
    kSrc.connect(kLp); kLp.connect(kGain); kGain.connect(master);

    return { kLp, kGain, kDepth, master, muffle, sGain, s1, s2, treD, fGain, fDepth, fLfo, hGain, hOsc, L, R, o1, o2, wGain, wBand, vib, vibDepth, rGain };
  }

  let nextChirp = 0, nextCricket = 0, vol = 0;
  const set = (p: AudioParam, v: number, tc = SMOOTH) => { if (ctx) p.setTargetAtTime(v, ctx.currentTime, tc); };

  return {
    unlock() {
      if (!audible('games') || ctx) return;
      const mix = currentMixer();
      if (!mix) return;
      try { ctx = mix.ctx; nodes = build(ctx, mix.buses.games); }
      catch { this.dispose(); }
    },
    update(p, volume) {
      if (!ctx || !nodes || (!volume && !vol)) return;
      const n = nodes, on = volume > 0, q = on ? p : SILENT; vol = volume;
      set(n.master.gain, on ? Math.min(1, volume) * 0.9 : 0, 0.12);
      for (const [e, g] of [[n.L, q.windL], [n.R, q.windR]] as const) {
        set(e.gain.gain, g * 0.55);
        set(e.lp.frequency, q.windHz);
        set(e.depth.gain, q.gust * g * 0.4);
      }
      set(n.wGain.gain, q.whistle * 0.12, q.whistle > 0 ? 0.05 : 0.01);   // cut at once when it stops (landed)
      set(n.o1.frequency, q.whistleHz); set(n.o2.frequency, q.whistleHz * 2); set(n.wBand.frequency, q.whistleHz);
      set(n.vibDepth.gain, 15 + q.warble * 160, 0.1); set(n.vib.frequency, 6 + q.warble * 4, 0.2);
      set(n.rGain.gain, q.rain * 0.22, 0.3);
      set(n.kGain.gain, q.rocket * 0.5, 0.15); set(n.kDepth.gain, q.rocket * 0.12, 0.15); set(n.kLp.frequency, 220 + 1800 * q.rocketK * q.rocketK, 0.2);
      set(n.muffle.frequency, 16000 - 12500 * q.muffle, 0.3);
      set(n.sGain.gain, q.lift * 0.05, 0.4); set(n.treD.gain, q.lift * 0.03, 0.4); set(n.s1.frequency, 392 + 90 * q.lift, 0.5); set(n.s2.frequency, 588 + 135 * q.lift, 0.5);
      set(n.fGain.gain, q.flutter * 0.03, 0.1); set(n.fDepth.gain, q.flutter * 0.03, 0.1); set(n.fLfo.frequency, 14 + Math.random() * 14, 0.05);
      set(n.hGain.gain, q.charge > 0 ? 0.05 : 0, 0.05); set(n.hOsc.frequency, 200 + 700 * q.charge, 0.05);
      if (q.crickets > 0.1 && ctx.currentTime > nextCricket) { playEffect('night', Math.random(), 'games', n.master); nextCricket = ctx.currentTime + 2 + Math.random() * 5 / q.crickets; }   // now and then, not a steady tone
      if (q.birds > 0.1 && ctx.currentTime > nextChirp) { playEffect('bird', Math.random(), 'games', n.master); nextChirp = ctx.currentTime + 1.2 + Math.random() * 3.5 / q.birds; }
    },
    play(ev, n = 0.5) {
      if (!ctx || !nodes || vol <= 0) return;
      playEffect(ev, n, 'games', nodes.master);
    },
    dispose() {
      for (const source of loops.splice(0)) { source.stop(); source.disconnect(); }
      nodes?.muffle.disconnect();
      ctx = null; nodes = null;
    },
  };
}
