type Draw = (canvas: HTMLCanvasElement, size: number, yaw: number, tilt: number, action: string, phase: number, outline?: boolean, bag?: boolean, zoom?: number, onlyBox?: boolean) => void;
/** `stage`: 0 Hatchling, 1 Baby, 2 Young, 3 Adult M, 4 Adult F, 5 Ancient. `stride`: the length of that Bóbr's step, in model units. */
/** A pose for the Pen to light (actorLight.ts): `colour` ABGR; `normal` each pixel's x, y, z and depth; `foot` the ground under it; `lamp` the torch's flame (x, y, how near, brightness in percent); `tip` the end of his fishing rod (x, y), only while he fishes */
export interface Scan { canvas: HTMLCanvasElement; colour: Uint32Array; normal: Uint32Array; foot: readonly number[]; lamp: readonly number[] | null; tip: readonly number[] | null }
export function createActors(stage: number): { scan(kind: 'arthur' | 'bobr' | 'crate', yaw: number, tilt: number, action: string, phase: number): Scan; drawArthur: Draw; drawCompanion: Draw; stride: number; /** dress Arthur in one of `OUTFITS` */ wear(name: string): void };
/** One Bóbr on his own (ui/bobrModel.ts). `star`: in the Starwatcher's night cloak. After `render` the picture is in `buffers[size].pic`. */
export function createBober(stage: number, star?: boolean): { render: Draw; stride: number; buffers: Record<number, { pic: { data: Uint8ClampedArray } }> };
export const OUTFITS: readonly string[];
