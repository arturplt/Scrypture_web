/**
 * The Starwatcher is ancient Bóbr in his night cloak: his green moss cloak (and the leaves on him) recoloured to the blues of the night
 * sky, its brightest threads to silver, with a few stars in the cloth. A palette swap on the pixels, so it follows every pose of the rig.
 * Pure: works on RGBA bytes in place.
 */
const NIGHT: [number, number, number][] = [[12, 16, 40], [24, 32, 72], [38, 52, 108], [62, 80, 146], [104, 122, 182]];
const SILVER: [number, number, number] = [206, 214, 236];
const STAR: [number, number, number] = [255, 250, 214];

/** Hue (0..360), saturation and lightness (0..1) of one colour. */
function hsl(r: number, g: number, b: number): [number, number, number] {
  r /= 255; g /= 255; b /= 255;
  const max = Math.max(r, g, b), min = Math.min(r, g, b), l = (max + min) / 2, d = max - min;
  if (d === 0) return [0, 0, l];
  const s = d / (1 - Math.abs(2 * l - 1));
  const h = max === r ? ((g - b) / d + 6) % 6 : max === g ? (b - r) / d + 2 : (r - g) / d + 4;
  return [h * 60, s, l];
}

/** Is this the robe's olive green or its gold trim (not the brown fur and satchel, the cream beard or the teal goggles)? */
export const isCloakGreen = (r: number, g: number, b: number) => { const [h, s, l] = hsl(r, g, b); return h >= 38 && h <= 90 && s >= 0.22 && l <= 0.7; };

/** A small stable hash of a pixel's place: the same stars in every frame of a pose. */
const twinkle = (x: number, y: number) => { let v = Math.imul(x * 374761393 + y * 668265263, 1274126177); v ^= v >>> 13; return ((v >>> 0) % 1000) / 1000; };

export function starCloak(data: Uint8ClampedArray, width: number): void {
  for (let i = 0; i < data.length; i += 4) {
    if (data[i + 3] === 0) continue;
    const r = data[i], g = data[i + 1], b = data[i + 2];
    if (!isCloakGreen(r, g, b)) continue;
    const [, s, l] = hsl(r, g, b), p = i / 4, x = p % width, y = Math.floor(p / width);
    // the gold trim turns silver; the cloth goes from deep night to dusk blue with its shading, and a few of its pixels are stars
    const c = s >= 0.7 && l >= 0.4 ? SILVER : twinkle(x, y) < 0.02 && l > 0.15 ? STAR : NIGHT[Math.min(NIGHT.length - 1, Math.floor((l / 0.45) * NIGHT.length))];
    data[i] = c[0]; data[i + 1] = c[1]; data[i + 2] = c[2];
  }
}
