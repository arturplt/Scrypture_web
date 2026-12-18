// @ts-ignore (node's fs, in the test run only: the app's tsconfig has no node types)
import { readFileSync } from 'node:fs';
import { parseManifest } from './atlas';
import type { Env } from './weather';

export const manifest = () => parseManifest(JSON.parse(readFileSync(new URL('../../public/assets/Clouds/atlas/manifest.json', import.meta.url), 'utf8')));
export const testEnv = (seed = 7, over: Partial<Env> = {}): Env => ({ seed, season: 0.8, hourAt: t => (8 + t / 3600) % 24, ...over });
import { Atmosphere, type AtmosphereInit } from './atmosphere';
import { alphaSynthetic } from './shadows';
export const testAtmosphere = (init: Partial<AtmosphereInit> = {}) => {
  const m = manifest();
  return Atmosphere.withAtlas({ seed: 7, season: 0.8, hourAt: t => (8 + t / 3600) % 24, quality: 'high', ...init }, { manifest: m, color: null as unknown as HTMLImageElement, normal: null, height: null, bytes: 0 }, alphaSynthetic(m));
};
