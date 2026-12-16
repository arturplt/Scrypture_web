import type { PenLight } from './penLight';
/** What the pen's page and the pen's worker say to each other (penWorkerClient.ts is the page's end, penWorker.ts the worker's). */
import type { TreeDesign } from '../domain/trees/design';
import type { LifeFrame, LifeSpec } from './penLife';
import type { Sway } from './penGl';

/** What stays the same about a layer for good (sent once): which picture it is and how it is drawn. `kind`: a strip of the scenery, one oak (painted by the worker), one bird (a bitmap the page sends when it changes), one plant (a picture of its own). */
export interface WLayer { i: number; kind: 'img' | 'oak' | 'bird' | 'plant'; src: string; tile?: number[]; mirror: boolean; flip: boolean; sway?: Sway; /** which of the pen's oaks */ spot?: number }
/** A layer's numbers for one frame, packed: this many numbers each, in this order */
export const PACK = 19;
export const packed = ['i', 'top', 'height', 'scroll', 'opacity', 'push', 'turb', 'wave', 'wave2', 'spriteX', 'spriteW', 'tintR', 'tintG', 'tintB', 'tintA', 'tileY', 'swayKind', 'tileY2', 'mix'] as const;
/** An oak to paint this frame: at this age (seconds; null: grown) in this wind; `design` only when it is new or has changed */
/** `scale`: the share of its own size it is painted at (penLod.ts; 1 when not given) */
export interface TreeCmd { i: number; design?: TreeDesign; age: number | null; push: number; turb: number; wave: number; scale?: number }

export type ToWorker =
  | { t: 'init'; canvases: OffscreenCanvas[]; layers: WLayer[]; life: LifeSpec; designs: TreeDesign[]; noupload: boolean }
  | { t: 'resize'; k: number; w: number; h: number; dpr: number }
  /** `mask`: which of the three scenes to draw (bit k); `stages[k]`: its layers, back to front, `PACK` numbers each */
  | { t: 'frame'; mask: number; stages: (Float64Array | null)[]; night: number; light: PenLight; windOn: boolean; life: LifeFrame | null; trees: TreeCmd[] }
  | { t: 'bmp'; i: number; version: number; bitmap: ImageBitmap }
  | { t: 'stop' };
export type FromWorker =
  | { t: 'ready' }
  | { t: 'fail'; why: string }
  | { t: 'lost' }
  | { t: 'stats'; stageDraws: number; layerDraws: number; uploads: number; paints: number; paintMs: number };
