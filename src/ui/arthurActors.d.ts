type Draw = (canvas: HTMLCanvasElement, size: number, yaw: number, tilt: number, action: string, phase: number, outline?: boolean, bag?: boolean, zoom?: number, onlyBox?: boolean) => void;
/** `stage`: 0 Hatchling, 1 Baby, 2 Young, 3 Adult M, 4 Adult F, 5 Ancient. `stride`: the length of that Bóbr's step, in model units. */
export function createActors(stage: number): { drawArthur: Draw; drawCompanion: Draw; stride: number; /** dress Arthur in one of `OUTFITS` */ wear(name: string): void };
export const OUTFITS: readonly string[];
