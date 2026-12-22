/**
 * Light on Arthur, Bóbr and the crate. Each pose comes with the way every pixel of it faces and how near it is (arthurActors.js `scan`), so a lamp, the
 * torch in his hand, the sun or the moon lights the side that is turned to it. In flat steps, as the rest of the Pen is shaded.
 */
import type { PenLight } from './penLight';

/** a drawn pose: colours (ABGR), and x, y, z, depth of each pixel, each + 128 in a byte (x right, y up, z towards the viewer; z 255: a flame) */
export interface Relief { colour: Uint32Array; normal: Uint32Array }
/** the torch: its flame from the pose's top left corner, how near the viewer it is, and how bright it burns (0: out) */
export interface Flame { x: number; y: number; z: number; power: number }

const FLAME = 255;
const clamp = (v: number) => v < 0 ? 0 : v > 255 ? 255 : v;
/** how much a surface facing (nx, ny, nz) takes of a light that lies (x, y, z) away: some of it wraps round to the far side */
export const facing = (nx: number, ny: number, nz: number, x: number, y: number, z: number) =>
  .5 + .5 * Math.max(-.4, Math.min(1, 1.25 * (nx * x + ny * y + nz * z) / (Math.sqrt(x * x + y * y + z * z) || 1)));
/** how far the torch lights whoever stands by it, in native pixels */
const REACH = 78;
export const torchFall = (r2: number) => { const k = 1 - r2 / (REACH * REACH); return k <= 0 ? 0 : k * k; };

/** the pixels of `r` (`n` wide), each multiplied by what `gain` gives for it (three numbers written into `out`), into `to` */
function each(r: Relief, n: number, to: Uint32Array, gain: (nx: number, ny: number, nz: number, x: number, y: number, z: number, out: Float32Array) => void) {
  const k = new Float32Array(3), { colour, normal } = r;
  for (let i = 0; i < colour.length; i++) {
    const c = colour[i], m = normal[i];
    if (!c || (m >>> 16 & 255) === FLAME) { to[i] = c; continue; }
    gain(((m & 255) - 128) / 126, ((m >>> 8 & 255) - 128) / 126, ((m >>> 16 & 255) - 128) / 126, i % n, Math.floor(i / n), (m >>> 24) - 128, k);
    to[i] = (0xff000000 | clamp((c >>> 16 & 255) * k[2]) << 16 | clamp((c >>> 8 & 255) * k[1]) << 8 | clamp((c & 255) * k[0])) >>> 0;
  }
}

// By night the ground is at some two fifths of its brightness (app.css and NativePen's own shade together): so are they, but for what the torch shows.
const NIGHT = [.36, .4, .5] as const, FIRE = [1.18, .98, .7] as const;
/** a face turned to the viewer under the day light keeps its own colour */
const FLAT = .6;

/** Out of doors: the sun or the moon from where it stands, and the torch if there is one. */
export function lightOutdoors(r: Relief, n: number, to: Uint32Array, sky: PenLight, night: number, torch: Flame | null) {
  const [lx, ly, lz, warm] = sky;
  each(r, n, to, (nx, ny, nz, x, y, z, out) => {
    // (the pictures have soft shading of their own: this only leans on it)
    const sun = Math.max(0, nx * lx - ny * ly + nz * lz), g = Math.round((1 + .34 * (sun - FLAT)) * 16) / 16;
    let t = 0;
    if (torch && torch.power > 0) {
      const dx = torch.x - x, dy = y - torch.y, dz = torch.z - z;
      t = Math.min(1, Math.round(torchFall(dx * dx + dy * dy + dz * dz) * torch.power * facing(nx, ny, nz, dx, dy, dz) * 7) / 6);
    }
    for (let k = 0; k < 3; k++) {
      const dim = (1 + (NIGHT[k] - 1) * night) * (g + (k === 0 ? .06 * warm : k === 2 ? -.07 * warm : 0));
      out[k] = dim + (Math.max(dim, FIRE[k]) - dim) * t + (k === 0 ? .06 : k === 1 ? .02 : 0) * t;
    }
  });
}

/** In a room: `tone` gives the colour laid over a pixel (red, green, blue, strength 0..255), as it is for the walls around it (penLamps.ts). */
export function lightIndoors(r: Relief, n: number, to: Uint32Array, tone: (nx: number, ny: number, nz: number, x: number, y: number, z: number) => readonly [number, number, number, number]) {
  const { colour, normal } = r;
  for (let i = 0; i < colour.length; i++) {
    const c = colour[i], m = normal[i];
    if (!c || (m >>> 16 & 255) === FLAME) { to[i] = c; continue; }
    const [R, G, B, A] = tone(((m & 255) - 128) / 126, ((m >>> 8 & 255) - 128) / 126, ((m >>> 16 & 255) - 128) / 126, i % n, Math.floor(i / n), (m >>> 24) - 128), a = A / 255, b = 1 - a;
    to[i] = (0xff000000 | ((c >>> 16 & 255) * b + B * a) << 16 | ((c >>> 8 & 255) * b + G * a) << 8 | ((c & 255) * b + R * a)) >>> 0;
  }
}

// ---- The torch's light on the meadow by night ----

/** how far it goes, in native pixels */
export const GLOW = 100;
const BAYER = [0, 8, 2, 10, 12, 4, 14, 6, 3, 11, 1, 9, 15, 7, 13, 5];
let glow: HTMLCanvasElement | null = null;
/** A round of light in seven steps, to be laid on the picture with 'color-dodge': black leaves it as it is, brighter brings back the colours the night took. Wider than high, as light on the ground is. */
export function torchGlow(): HTMLCanvasElement {
  if (glow) return glow;
  const c = glow = document.createElement('canvas'), n = GLOW * 2;
  c.width = c.height = n;
  const g = c.getContext('2d')!, d = g.createImageData(n, n);
  for (let y = 0, i = 0; y < n; y++) for (let x = 0; x < n; x++, i += 4) {
    const r2 = ((x - GLOW) ** 2 + ((y - GLOW) * 1.25) ** 2) / (GLOW * GLOW), k = r2 >= 1 ? 0 : (1 - r2) ** .95;
    const s = Math.max(0, Math.min(7, Math.floor(k * 7.6 + (BAYER[(y & 3) * 4 + (x & 3)] / 16 - .5) * .5))) / 7;
    d.data[i] = 190 * s; d.data[i + 1] = 148 * s; d.data[i + 2] = 70 * s; d.data[i + 3] = 255;
  }
  g.putImageData(d, 0, 0);
  return c;
}
