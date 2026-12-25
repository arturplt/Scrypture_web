import { windAt } from '../domain/environmentWind';
import { playEffect } from './effects';
import { audible, currentMixer, whiteNoise, type Mixer } from './mixer';

interface Scene {
  night: number;
  rain: number;
  wind: boolean;
  /** Same seconds as the trees. With motion reduced, follow the audio clock instead. */
  windTime?: number;
  birds: boolean;
  inside: boolean;
  depth: number;
  height: number;
}

/** The Pen already computes the weather and camera position. Follow its slow sky tick. */
function build({ ctx, buses }: Mixer) {
  const bed = (type: BiquadFilterType, rate: number) => {
    const source = ctx.createBufferSource(), filter = ctx.createBiquadFilter(), level = ctx.createGain();
    source.buffer = whiteNoise(ctx);
    source.loop = true;
    source.playbackRate.value = rate;
    filter.type = type;
    filter.Q.value = .65;
    level.gain.value = 0;
    source.connect(filter).connect(level).connect(buses.pen);
    source.start();
    return {
      set(hz: number, gain: number) {
        filter.frequency.setTargetAtTime(hz, ctx.currentTime, .24);
        level.gain.setTargetAtTime(gain, ctx.currentTime, .22);
      },
      stop() {
        level.gain.setTargetAtTime(0, ctx.currentTime, .012);
        source.stop(ctx.currentTime + .07);
      },
    };
  };
  const air = bed('lowpass', .73), rain = bed('bandpass', .94);
  let nextCall = ctx.currentTime + 1.5;
  return {
    update(s: Scene) {
      const t = ctx.currentTime;
      // Only the stronger gusts rustle. The filter and gain ease back down between them.
      const strength = s.wind ? windAt(s.windTime ?? t).gust : 0;
      const gust = Math.min(1, Math.max(0, (strength - .75) / .22));
      const deep = Math.min(1, Math.max(0, s.depth / 200));
      const surface = s.inside ? .11 : (1 - deep) * Math.min(1, Math.max(0, 1 + s.depth / s.height));
      air.set(95 + (370 + 450 * gust) * surface, .12 * deep + .12 * gust * surface);
      rain.set(850 + 1700 * surface, s.rain * surface * .075);
      if (surface > .75 && t >= nextCall && s.rain < .65) {
        if (s.night > .6) playEffect('night', Math.random(), 'pen');
        else if (s.birds) playEffect('bird', Math.random(), 'pen');
        nextCall = t + 4 + Math.random() * 8;
      }
    },
    stop() { air.stop(); rain.stop(); },
  };
}

export function penAmbience() {
  let graph: ReturnType<typeof build> | undefined;
  const stop = () => { graph?.stop(); graph = undefined; };
  return {
    update(scene: Scene) {
      const mix = currentMixer();
      if (!mix || !audible('pen')) return stop();
      graph ??= build(mix);
      graph.update(scene);
    },
    stop,
  };
}
