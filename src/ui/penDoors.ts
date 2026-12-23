/**
 * The doors of the Pen's houses: where each one is in its picture, and how it stands open. The pictures have their doors shut, or a dark opening and no door;
 * here the shut ones swing inwards on their hinges, and either gives the shape that whoever goes in is seen through (ui/arthurLayer.ts).
 */
export interface DoorArt {
  /** the opening in the sprite's own pixels, both ends counted */ x0: number; x1: number; y0: number; y1: number;
  shape: 'arch' | 'round';
  /** which side the hinges are on, or a leaf on each; null: it has no door */ hinge: 'left' | 'right' | 'both' | null;
}
const d = (x0: number, x1: number, y0: number, y1: number, hinge: DoorArt['hinge'], shape: DoorArt['shape'] = 'arch'): DoorArt => ({ x0, x1, y0, y1, shape, hinge });
export const DOORS: Record<string, DoorArt> = {
  't-lodge': d(40, 82, 38, 78, 'left', 'round'), 't-greenhouse': d(33, 56, 54, 83, 'both'), 't-oak': d(41, 62, 45, 77, null, 'round'),
  'v-cottage': d(57, 78, 62, 87, 'left'), 'v-cottage-2': d(43, 64, 61, 87, 'right'), 'v-inn': d(73, 92, 82, 107, 'both'), 'v-inn-2': d(53, 82, 80, 109, 'both'),
  'v-mill': d(44, 59, 106, 131, 'left'), 'v-mill-2': d(48, 68, 113, 140, 'right'), 'v-snowhut': d(64, 84, 70, 90, 'left'), 'v-snowhut-2': d(59, 79, 70, 90, 'right'),
  'v-igloo': d(45, 65, 30, 43, null), 'v-igloo-2': d(43, 64, 31, 44, null),
};
/** the dark openings of the caves and gates in /assets/entrances, from their `_opening` pictures (96 px square) */
export const OPENINGS: Record<string, readonly [x0: number, x1: number, y0: number, y1: number]> = {
  amethyst: [30, 65, 47, 91], basalt: [33, 62, 56, 92], cottage: [35, 63, 50, 93], emerald: [31, 63, 44, 92], glacier: [31, 66, 51, 91], grotto: [29, 63, 47, 80],
  keep: [31, 64, 57, 93], mine: [36, 63, 60, 91], moss: [31, 66, 52, 91], roots: [36, 60, 56, 91], sandstone: [30, 59, 57, 92], sun: [32, 62, 44, 92],
};
/** the same door in the mirrored picture, `w` wide */
export const mirrored = (a: DoorArt, w: number): DoorArt => ({ ...a, x0: w - 1 - a.x1, x1: w - 1 - a.x0, hinge: a.hinge === 'left' ? 'right' : a.hinge === 'right' ? 'left' : a.hinge });

/** how much of a row (from its top) is open: from and to, from the opening's left */
export function spanOf(a: DoorArt, row: number): [number, number] {
  const w = a.x1 - a.x0 + 1, h = a.y1 - a.y0 + 1, r = w / 2, rise = r * .8;
  const k = a.shape === 'round' ? (row + .5 - h / 2) / (h / 2) : row + .5 >= rise ? 0 : (row + .5 - rise) / rise;
  const half = Math.round(r * Math.sqrt(Math.max(0, 1 - k * k)));
  return [Math.max(0, Math.floor(r - half)), Math.min(w, Math.ceil(r + half))];
}
const masks = new Map<string, HTMLCanvasElement>();
/** the opening's shape, solid */
export function maskOf(a: DoorArt): HTMLCanvasElement {
  const key = [a.x0, a.x1, a.y0, a.y1, a.shape].join();
  let c = masks.get(key);
  if (!c) {
    c = document.createElement('canvas');
    c.width = a.x1 - a.x0 + 1; c.height = a.y1 - a.y0 + 1;
    const g = c.getContext('2d')!;
    for (let y = 0; y < c.height; y++) { const [from, to] = spanOf(a, y); g.fillRect(from, y, to - from, 1); }
    masks.set(key, c);
  }
  return c;
}

/** how many steps a door takes from shut to open, and how far round it goes */
const STEPS = 6, WIDE = 1.38;
let sheet: HTMLCanvasElement | null = null;
/** Draws the door `open` (0..1) over its house, whose picture `art` has its corner at (x, y). */
export function drawDoor(g: CanvasRenderingContext2D, art: CanvasImageSource, a: DoorArt, x: number, y: number, open: number) {
  const step = Math.round(open * STEPS);
  if (!step || !a.hinge) return;
  const w = a.x1 - a.x0 + 1, h = a.y1 - a.y0 + 1, turn = step / STEPS * WIDE, c = sheet ??= document.createElement('canvas');
  c.width = w; c.height = h;   // (which also wipes it)
  const s = c.getContext('2d')!;
  s.fillStyle = '#0a0713';
  s.fillRect(0, 0, w, h);
  const leaf = (from: number, size: number, right: boolean) => {
    const seen = Math.max(2, Math.round(size * Math.cos(turn)));
    for (let i = 0; i < seen; i++) {   // (whole columns of the picture, fewer of them the further round it is; the far edge a little shorter)
      const k = Math.min(size - 1, Math.floor((i + .5) * size / seen)), col = right ? from + size - 1 - k : from + k, at = right ? from + size - 1 - i : from + i;
      const less = Math.round(k / size * Math.sin(turn) * h * .09);
      s.drawImage(art, a.x0 + col, a.y0, 1, h, at, less, 1, h - less * 2);
    }
    s.fillStyle = `rgba(16,8,24,${(.5 * Math.sin(turn)).toFixed(2)})`;
    s.fillRect(right ? from + size - seen : from, 0, seen, h);
  };
  if (a.hinge === 'both') { const half = w >> 1; leaf(0, half, false); leaf(half, w - half, true); }
  else leaf(0, w, a.hinge === 'right');
  s.globalCompositeOperation = 'destination-in';
  s.drawImage(maskOf(a), 0, 0);
  g.drawImage(c, x + a.x0, y + a.y0);
}
