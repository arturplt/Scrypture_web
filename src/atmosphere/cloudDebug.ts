/**
 * Developer tools for the sky. `debug` is a tiny shared state object (read by the scene drivers, one property read a frame: no cost in production).
 * The inspector UI itself is built only in development (or with `?clouds=debug`), and lives in `cloudInspector.ts`, which production never imports.
 */
import type { Atmosphere } from './atmosphere';
import type { CloudDrawer, DrawParams, InstanceBuffer } from './instances';

export const VIEWS = ['final', 'colour', 'normals', 'height', 'lighting only', 'families', 'shadow mask', 'cloud bounds', 'formation groups', 'altitude layers', 'lifecycle states', 'precipitation'] as const;
export type ViewName = (typeof VIEWS)[number];

export const debug = {
  /** the inspector is showing */ on: false,
  view: 'final' as ViewName,
  /** overrides the scene's time of day (hours), or null */ hour: null as number | null,
  /** extra counters the driver fills in */ renderMs: 0, frameMs: 0, fps: 0,
  /** what the driver registers each frame so the overlays can draw from it */
  host: null as null | { atmosphere: Atmosphere; buf: InstanceBuffer; params: DrawParams; drawer: CloudDrawer; overlay: HTMLCanvasElement | null; alpha: number },
};
/** The drawer's own view mode (0 final .. 5 families) for a view name; the rest are drawn by the overlay. */
export const drawerView = (v: ViewName) => (v === 'colour' ? 1 : v === 'normals' ? 2 : v === 'height' ? 3 : v === 'lighting only' ? 4 : v === 'families' ? 5 : 0);
export const wantsDebug = () => (import.meta as { env?: { DEV?: boolean } }).env?.DEV === true && typeof location !== 'undefined' && /[?&]clouds=debug\b/.test(location.search + location.hash);
