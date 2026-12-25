import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { actions } from '../data/hooks';
import mototeka from '../maluch/mototeka';
import { startUiSound } from './uiSound';
import { normalize } from '../data/storage';
import { SILENT } from '../domain/soundmap';
import { Sound } from '../fireworks/engine';
import { DrumAudio } from './drums';
import { playEffect, stopEffects } from './effects';
import { createAudioEngine } from './engine';
import { DEFAULT_MIX } from './levels';
import { closeMixer, currentMixer, hideMixer, setMix, unlockMixer } from './mixer';
import { penAmbience } from './pen';
import { wnSfx } from './wnSounds';

// Track routes and scheduled sources without requiring audio hardware in CI.
class Param {
  value = 1;
  setTargetAtTime(v: number) { this.value = v; }
  setValueAtTime(v: number) { this.value = v; return this; }
  linearRampToValueAtTime(v: number) { return this.setValueAtTime(v); }
  exponentialRampToValueAtTime(v: number) {
    if (!(v > 0)) throw Error('Invalid exponential ramp');
    return this.setValueAtTime(v);
  }
}
class Node {
  gain = new Param(); frequency = new Param(); Q = new Param(); playbackRate = new Param();
  threshold = new Param(); knee = new Param(); ratio = new Param(); pan = new Param();
  start = vi.fn(); stop = vi.fn();
  output?: Node;
  constructor(public context: Context) {}
  connect(next: Node) { this.output = next; return next; }
  disconnect() { this.output = undefined; }
  reaches(node: unknown): boolean { return this.output === node || !!this.output?.reaches?.(node); }
}
class Context {
  currentTime = 1;
  sampleRate = 8000;
  state = 'running';
  destination = new Node(this);
  sources: Node[] = [];
  createGain = () => new Node(this);
  createDynamicsCompressor = this.createGain;
  createStereoPanner = this.createGain;
  createBiquadFilter = this.createGain;
  createBuffer = vi.fn((_: number, length: number) => ({ getChannelData: () => new Float32Array(length) }));
  createOscillator = () => { const s = new Node(this); this.sources.push(s); return s; };
  createBufferSource = this.createOscillator;
  async suspend() { this.state = 'suspended'; }
  async resume() { this.state = 'running'; }
  async close() { this.state = 'closed'; }
}

beforeEach(() => {
  vi.stubGlobal('window', { AudioContext: Context });
  setMix(.7, DEFAULT_MIX);
});
afterEach(() => { stopEffects(); closeMixer(); vi.unstubAllGlobals(); });

describe('shared mixer', () => {
  it('keeps old master mutes, normalizes saved channels and ignores invalid gains', () => {
    expect(normalize({ settings: { volume: 0 } }).settings).toMatchObject({ volume: 0, soundMix: DEFAULT_MIX });
    const settings = normalize({ settings: { soundMix: { ui: 0, rewards: .58, pen: 8, games: '0', extra: 1 } } }).settings;
    expect(settings.soundMix).toEqual({ ...DEFAULT_MIX, ui: 0, rewards: .6 });
    expect(normalize(JSON.parse(JSON.stringify({ settings }))).settings.soundMix).toEqual(settings.soundMix);
  });

  it('opens lazily and degrades to silent operation if Web Audio fails', () => {
    playEffect('tap', 0, 'ui');
    expect(currentMixer()).toBeUndefined();
    vi.stubGlobal('window', { AudioContext: class { constructor() { throw Error('unavailable'); } } });
    expect(unlockMixer()).toBeUndefined();
    expect(new DrumAudio().ensure()).toBeNull();
  });

  it('routes taps without any flight loops, suppresses duplicate cues and applies each gain once', () => {
    const mix = unlockMixer()!, ctx = mix.ctx as unknown as Context;
    expect(unlockMixer()).toBe(mix);
    playEffect('tap', .5, 'ui');
    playEffect('tap', .5, 'ui');
    expect(ctx.sources).toHaveLength(2);
    expect(ctx.sources.every(s => s.reaches(mix.buses.ui) && s.reaches(ctx.destination))).toBe(true);
    expect(ctx.createBuffer).not.toHaveBeenCalled();
    setMix(.3, { ...DEFAULT_MIX, games: 0 });
    playEffect('brick');
    wnSfx.ok(1);
    expect(ctx.sources).toHaveLength(2);
    expect(mix.master.gain.value).toBe(.3);
    expect(mix.buses.games.gain.value).toBe(0);
    playEffect('complete', .5, 'rewards');
    expect(ctx.sources[2].reaches(mix.buses.rewards)).toBe(true);
  });

  it('keeps a silent rhythm clock, pauses in background and closes only on app exit', () => {
    setMix(0, DEFAULT_MIX);
    expect(unlockMixer()).toBeUndefined();
    const drums = new DrumAudio(), ctx = drums.ensure()!;
    expect(currentMixer()!.master.gain.value).toBe(0);
    hideMixer(true);
    expect(unlockMixer(true)).toBeUndefined();
    expect(ctx.state).toBe('suspended');
    hideMixer(false);
    drums.voice('kick', 3);
    const kick = (ctx as unknown as Context).sources[0];
    expect(kick.reaches(currentMixer()!.buses.rhythm)).toBe(true);
    drums.close();
    expect(kick.stop).toHaveBeenLastCalledWith();
    expect(ctx.state).toBe('running');
    closeMixer();
    expect(ctx.state).toBe('closed');
  });

  it('plays a single reward for the first task and responds to a live mute', () => {
    const events = new EventTarget();
    vi.stubGlobal('addEventListener', events.addEventListener.bind(events));
    vi.stubGlobal('removeEventListener', events.removeEventListener.bind(events));
    vi.stubGlobal('document', new EventTarget());
    vi.stubGlobal('location', { hash: '#/tasks' });
    const stop = startUiSound();
    try {
      expect(currentMixer()).toBeUndefined();
      events.dispatchEvent(new Event('pointerdown'));
      const mix = currentMixer()!, ctx = mix.ctx as unknown as Context;
      const task = actions.addTask({ title: 'Read', category: 'MIND', priority: 'CRITICAL', difficulty: 9 });
      actions.completeTask(task.id);
      expect(ctx.sources).toHaveLength(3); // trophy only, with no overlapping task chime
      expect(ctx.sources.every(s => s.reaches(mix.buses.rewards))).toBe(true);
      actions.setSettings({ volume: 0 });
      expect(mix.master.gain.value).toBe(0);
      expect(ctx.sources.every(s => !s.output)).toBe(true);
    } finally {
      stop();
      actions.resetAll();
    }
    events.dispatchEvent(new Event('pointerdown'));
    expect(currentMixer()).toBeUndefined();
  });

  it('registers one motor processor for successive drives and releases each instance', async () => {
    const mix = unlockMixer()!, addModule = vi.fn(async () => {});
    Object.assign(mix.ctx, { audioWorklet: { addModule } });
    const posts = vi.fn();
    vi.stubGlobal('AudioWorkletNode', class extends Node {
      port = { postMessage: posts, close: vi.fn() };
    });
    for (const vehicle of [0, 2]) {
      const rig = await mototeka.connect({ context: mix.ctx, destination: mix.buses.games, vehicle });
      rig.send({ ignition: true });
      await rig.dispose();
      expect(posts).toHaveBeenLastCalledWith(null);
    }
    expect(addModule).toHaveBeenCalledTimes(1);
    expect(mix.ctx.state).toBe('running');
  });

  it('lets the Pen wind fall silent between gusts without cutting the rain', () => {
    setMix(.7, { ...DEFAULT_MIX, pen: .5 });
    const ctx = unlockMixer()!.ctx as unknown as Context;
    const pen = penAmbience(), scene = { night: 0, rain: .4, depth: 0, height: 200, wind: true, birds: false, inside: false };
    pen.update({ ...scene, windTime: 2 });
    const [air, rain] = ctx.sources.map(s => s.output!.output!.gain);
    expect(air.value).toBeGreaterThan(0);
    for (const windTime of [5, 10, 14]) {
      pen.update({ ...scene, windTime });
      expect(air.value).toBe(0);
      expect(rain.value).toBeGreaterThan(0);
    }
    pen.update({ ...scene, windTime: 17 });
    expect(air.value).toBeGreaterThan(0);
    pen.update({ ...scene, windTime: 17, wind: false });
    expect(air.value).toBe(0);
    pen.stop();
  });

  it('stops each scene independently and reuses the noise buffer', async () => {
    const mix = unlockMixer()!, ctx = mix.ctx as unknown as Context;
    const pen = penAmbience(), scene = { night: 0, rain: .2, depth: 0, height: 200, wind: true, birds: true, inside: false };
    pen.update(scene);
    expect(ctx.sources).toHaveLength(0);
    setMix(.7, { ...DEFAULT_MIX, pen: .5 });
    pen.update(scene);
    pen.update({ ...scene, depth: 200 });
    expect(ctx.sources).toHaveLength(2);
    expect(ctx.sources.every(s => s.reaches(mix.buses.pen))).toBe(true);
    pen.stop();
    expect(ctx.sources.every(s => s.stop.mock.calls.length === 1)).toBe(true);
    const show = new Sound();
    await show.audition(1, 1);
    expect(ctx.sources[2].reaches(mix.buses.games)).toBe(true);
    show.close();
    expect(ctx.sources[2].reaches(mix.buses.games)).toBe(false);
    expect(ctx.createBuffer).toHaveBeenCalledTimes(1);
    const plane = createAudioEngine()!;
    const before = ctx.sources.length;
    plane.unlock();
    plane.update(SILENT, 1);
    plane.play('thunder', 0);
    expect(ctx.sources.length).toBeGreaterThan(before);
    expect(ctx.sources[before].reaches(mix.buses.games)).toBe(true);
    plane.dispose();
    expect(ctx.sources.slice(before).every(s => s.stop.mock.calls.length > 0)).toBe(true);
    expect(ctx.state).toBe('running');
  });
});
