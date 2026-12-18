/**
 * Quality levels and the governor that picks one. Cheap-to-lose visual features go first (height lighting, then normals, then shadow
 * detail); the pixel art itself is never degraded, and the simulation never changes: only how much of it is drawn and how it is lit.
 */
export type QualityName = 'low' | 'medium' | 'high' | 'ultra';
export interface Quality { name: QualityName; spriteBudget: number; normals: boolean; height: boolean; shadows: 'basic' | 'cached' | 'detailed'; shadowMask: number; layers: number; lightning: 'basic' | 'full'; /** shadow mask redraws a second */ shadowHz: number; bands: number }
export const QUALITY: Record<QualityName, Quality> = {
  low: { name: 'low', spriteBudget: 24, normals: false, height: false, shadows: 'basic', shadowMask: 128, layers: 3, lightning: 'basic', shadowHz: 4, bands: 4 },
  medium: { name: 'medium', spriteBudget: 48, normals: true, height: false, shadows: 'cached', shadowMask: 256, layers: 4, lightning: 'full', shadowHz: 6, bands: 5 },
  high: { name: 'high', spriteBudget: 96, normals: true, height: true, shadows: 'detailed', shadowMask: 512, layers: 5, lightning: 'full', shadowHz: 8, bands: 6 },
  ultra: { name: 'ultra', spriteBudget: 160, normals: true, height: true, shadows: 'detailed', shadowMask: 1024, layers: 6, lightning: 'full', shadowHz: 10, bands: 6 },
};
export const QUALITY_ORDER: readonly QualityName[] = ['low', 'medium', 'high', 'ultra'];

/**
 * Moves the level up and down from sustained frame times. Smoothed (an exponential average over about two seconds), with a long dwell after
 * each change and a wide gap between the "too slow" and "plenty of room" thresholds, so it settles rather than flapping.
 */
export class QualityGovernor {
  level: number; avg = 16.7; private since = 0; private slow = 0; private fast = 0; private t = 0;
  constructor(start: QualityName = 'high', private readonly min: QualityName = 'low', private readonly max: QualityName = 'ultra', private readonly slowMs = 22, private readonly fastMs = 12, private readonly dwell = 10) { this.level = QUALITY_ORDER.indexOf(start); }
  /** Feed every frame's time (ms) and the seconds it took. Returns the new level when it changed, else null. Long gaps (a hidden tab) are ignored. */
  sample(frameMs: number, dt: number): QualityName | null {
    if (dt > 0.5 || frameMs > 250) return null;
    this.t += dt; this.avg += (frameMs - this.avg) * Math.min(1, dt / 2);
    if (this.avg > this.slowMs) { this.slow += dt; this.fast = 0; } else if (this.avg < this.fastMs) { this.fast += dt; this.slow = 0; } else { this.slow = this.fast = 0; }
    if (this.t - this.since < this.dwell) return null;
    const lo = QUALITY_ORDER.indexOf(this.min), hi = QUALITY_ORDER.indexOf(this.max);
    if (this.slow > 3 && this.level > lo) { this.level--; this.since = this.t; this.slow = 0; return QUALITY_ORDER[this.level]; }
    if (this.fast > 12 && this.level < hi) { this.level++; this.since = this.t; this.fast = 0; return QUALITY_ORDER[this.level]; }
    return null;
  }
  get name(): QualityName { return QUALITY_ORDER[this.level]; }
}
