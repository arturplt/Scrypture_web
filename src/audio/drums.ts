/**
 * Sound and clock for Rhythm & Reflex. Every sound is synthesized (no files). One AudioContext, made on the first tap or key press; a master gain for
 * mute; every started voice is kept in a Set so `stopAll` can silence what is already scheduled.
 * `heard`: a page timestamp becomes the audio time the player was hearing, from getOutputTimestamp() (what is coming out of the speaker now, and the page time now),
 * minus the player's latency offset (Bluetooth and the like, which the browser cannot see).
 */
import type { Env, Voice } from '../rhythm/engine';

export class DrumAudio implements Env {
  ctx: AudioContext | null = null;
  offsetMs = 0;
  private master: GainNode | null = null; private noise: AudioBuffer | null = null;
  private voices = new Set<AudioScheduledSourceNode>();
  private volume = 0.7; private muted = false;

  /** Make or resume the context. Call from a user gesture. */
  ensure(): AudioContext | null {
    if (!this.ctx) {
      const C = window.AudioContext ?? (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
      if (!C) return null;
      try { this.ctx = new C({ latencyHint: 'interactive' }); } catch { return null; }
      this.master = this.ctx.createGain(); this.master.connect(this.ctx.destination); this.applyGain();
      const n = this.ctx.createBuffer(1, Math.floor(this.ctx.sampleRate * 0.25), this.ctx.sampleRate), d = n.getChannelData(0);
      for (let i = 0; i < d.length; i++) d[i] = Math.random() * 2 - 1;
      this.noise = n;
    }
    if (this.ctx.state === 'suspended') void this.ctx.resume();
    return this.ctx;
  }
  setVolume(v: number) { this.volume = v; this.applyGain(); }
  setMuted(m: boolean) { this.muted = m; this.applyGain(); }
  private applyGain() { if (this.master) this.master.gain.value = this.muted ? 0 : this.volume; }

  now() { return this.ctx?.currentTime ?? 0; }
  /** a matching pair: audio time coming out of the speaker, and the page time it is at */
  private map(): { c: number; p: number } {
    const ctx = this.ctx!, ts = ctx.getOutputTimestamp?.();
    if (ts && ts.contextTime && ts.performanceTime) return { c: ts.contextTime, p: ts.performanceTime };
    return { c: ctx.currentTime - (ctx.outputLatency || ctx.baseLatency || 0), p: performance.now() };
  }
  tapToAudio(pageMs: number) {
    if (!this.ctx) return 0;
    const m = this.map();
    return m.c + (pageMs - m.p) / 1000 - this.offsetMs / 1000;
  }
  heard() { return this.tapToAudio(performance.now()); }
  /** an audio time as a page time (for the Reflex tone's onset) */
  audioToPage(t: number) { const m = this.map(); return m.p + (t - m.c) * 1000 + this.offsetMs; }

  private track(n: AudioScheduledSourceNode) { this.voices.add(n); n.onended = () => { this.voices.delete(n); try { n.disconnect(); } catch { /* gone */ } }; }
  private tone(f0: number, f1: number, dur: number, gain: number, type: OscillatorType, t: number) {
    const c = this.ctx!, o = c.createOscillator(), g = c.createGain();
    o.type = type; o.frequency.setValueAtTime(f0, t); if (f1 !== f0) o.frequency.exponentialRampToValueAtTime(f1, t + dur);
    g.gain.setValueAtTime(0.0001, t); g.gain.exponentialRampToValueAtTime(Math.max(0.0002, gain), t + 0.004); g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
    o.connect(g); g.connect(this.master!); o.start(t); o.stop(t + dur + 0.02); this.track(o);
  }
  private burst(dur: number, hp: number, gain: number, t: number, type: BiquadFilterType = 'highpass') {
    const c = this.ctx!, s = c.createBufferSource(), f = c.createBiquadFilter(), g = c.createGain();
    s.buffer = this.noise; f.type = type; f.frequency.value = hp;
    g.gain.setValueAtTime(Math.max(0.0002, gain), t); g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
    s.connect(f); f.connect(g); g.connect(this.master!); s.start(t); s.stop(t + dur + 0.02); this.track(s);
  }
  voice(v: Voice, t: number, vel = 1) {
    if (!this.ctx || !this.master) return;
    t = Math.max(t, this.ctx.currentTime);
    switch (v) {
      case 'ghost': this.tone(520, 480, 0.09, 0.45 * vel, 'square', t); break;
      case 'kick': this.tone(150, 45, 0.16, 0.9 * vel, 'sine', t); break;
      case 'snare': this.burst(0.12, 1500, 0.5 * vel, t); this.tone(190, 150, 0.08, 0.3 * vel, 'triangle', t); break;
      case 'hat': this.burst(0.05, 7000, 0.3 * vel, t); break;
      case 'note': this.tone(784, 784, 0.1, 0.5 * vel, 'triangle', t); break;
      case 'click': this.tone(1500, 1500, 0.04, 0.4 * vel, 'sine', t); break;
      case 'accent': this.tone(2000, 2000, 0.05, 0.5 * vel, 'sine', t); break;
      case 'tapPerfect': this.tone(1320, 1320, 0.1, 0.5 * vel, 'sine', t); break;
      case 'tapGreat': this.tone(1050, 1050, 0.09, 0.45 * vel, 'sine', t); break;
      case 'tapGood': this.tone(820, 820, 0.08, 0.4 * vel, 'sine', t); break;
      case 'tapExtra': case 'bad': this.tone(180, 120, 0.14, 0.4 * vel, 'square', t); break;
      case 'miss': this.tone(140, 90, 0.22, 0.35 * vel, 'sawtooth', t); break;
      case 'go': this.tone(880, 880, 0.14, 0.5 * vel, 'sine', t); break;
      case 'holdLow': this.tone(110, 110, 0.2, 0.35 * vel, 'sawtooth', t); break;
      case 'holdMid': this.tone(520, 520, 0.1, 0.4 * vel, 'sine', t); break;
    }
  }
  stopAll() {
    for (const v of this.voices) { try { v.stop(); v.disconnect(); } catch { /* not started or gone */ } }
    this.voices.clear();
  }
  close() { this.stopAll(); const c = this.ctx; this.ctx = null; this.master = null; if (c) void c.close().catch(() => {}); }
}
