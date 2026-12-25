/** Relative gains. A new continuous sound on Home is opt-in, including for older saves. */
export const DEFAULT_MIX = { ui: 0.7, rewards: 1, games: 1, rhythm: 1, pen: 0 };
export type SoundMix = typeof DEFAULT_MIX;
export type Channel = keyof SoundMix;
export const CHANNELS = Object.keys(DEFAULT_MIX) as Channel[];

export function cleanMix(raw: unknown): SoundMix {
  const mix = { ...DEFAULT_MIX };
  if (raw && typeof raw === 'object') {
    for (const key of CHANNELS) {
      const v = (raw as Record<string, unknown>)[key];
      if (typeof v === 'number' && v >= 0 && v <= 1) mix[key] = Math.round(v * 10) / 10;
    }
  }
  return mix;
}
