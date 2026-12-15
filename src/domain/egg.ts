/**
 * The moon egg (Between the Knocks), drawn pixel by pixel: pale moon-grey with craters, a dark outline, and what each knock did to it.
 * 0 still, 1 the shell warms, 2 it knocks back (the screen rocks it), 3 a silver crack, 4 a paw through the crack, 5 the shell falls
 * away (only the bottom half is left). Pure: RGBA bytes, so it is tested and drawn the same everywhere.
 */
export const EGG_W = 24, EGG_H = 30;
export type EggState = 0 | 1 | 2 | 3 | 4 | 5;

type C = [number, number, number];
const OUTLINE: C = [42, 38, 64], SHADE: C = [150, 156, 186], SHELL: C = [208, 212, 230], LIGHT: C = [238, 240, 250];
const CRATER: C = [176, 182, 208], WARM: C = [246, 214, 160], WARM_SHADE: C = [214, 170, 120];
const CRACK: C = [250, 252, 255], CRACK_EDGE: C = [96, 104, 150], PAW: C = [150, 88, 50], PAW_DARK: C = [96, 54, 30], CLAW: C = [246, 238, 220];

/** Where a pixel is on the egg: dx, dy from its middle, scaled so the outline is at 1 (a little narrower at the top, like an egg). */
function at(x: number, y: number): [number, number] {
  const cx = (EGG_W - 1) / 2, cy = EGG_H * 0.56, rx = EGG_W / 2 - 0.5;
  const ry = y < cy ? EGG_H * 0.56 - 0.5 : EGG_H * 0.44 - 0.5;
  const squeeze = y < cy ? 1 - 0.18 * ((cy - y) / ry) : 1;
  return [(x - cx) / (rx * squeeze), (y - cy) / ry];
}
const inside = (x: number, y: number) => { const [dx, dy] = at(x, y); return dx * dx + dy * dy <= 1; };

/** The jagged line the shell breaks along: its row at each column (a zigzag across the middle). */
const crackRow = (x: number) => Math.round(EGG_H * 0.4) + [0, 1, 2, 1][x % 4];

export function eggPixels(state: EggState): Uint8ClampedArray {
  const px = new Uint8ClampedArray(EGG_W * EGG_H * 4);
  const put = (x: number, y: number, c: C) => { if (x < 0 || y < 0 || x >= EGG_W || y >= EGG_H) return; const i = (y * EGG_W + x) * 4; px[i] = c[0]; px[i + 1] = c[1]; px[i + 2] = c[2]; px[i + 3] = 255; };
  const warmth = state >= 1 ? 0.45 + 0.1 * Math.min(state, 4) : 0;   // how far the glow from inside reaches (it grows with each knock)
  for (let y = 0; y < EGG_H; y++) for (let x = 0; x < EGG_W; x++) {
    if (!inside(x, y)) continue;
    if (state === 5 && y < crackRow(x)) continue;   // the top is gone
    const edge = !inside(x - 1, y) || !inside(x + 1, y) || !inside(x, y - 1) || !inside(x, y + 1) || (state === 5 && y === crackRow(x));
    if (edge) { put(x, y, OUTLINE); continue; }
    // light from the top left, a curved shade on the right and underneath; a warm glow from low in the middle once it is knocked
    const [dx, dy] = at(x, y);
    const shade = dx * 0.8 + dy * 0.6 > 0.55, light = dx * 0.7 + dy * 0.7 < -0.45;
    const g = Math.hypot(dx * 1.1, dy - 0.25), glow = g < warmth || (g < warmth + 0.15 && (x + y) % 2 === 0);   // (a dithered rim, not a hard edge)
    put(x, y, glow ? (shade ? WARM_SHADE : WARM) : shade ? SHADE : light ? LIGHT : SHELL);
  }
  // craters, like the moon it came from
  if (state < 5) for (const [x, y] of [[8, 6], [9, 6], [15, 11], [16, 11], [16, 12], [6, 17], [17, 22], [10, 25]] as const) if (inside(x, y) && !(state >= 1 && y > 14)) put(x, y, CRATER);
  if (state === 3 || state === 4) {   // the silver crack across its middle: one unbroken zigzag
    for (let x = 3; x < EGG_W - 3; x++) {
      const y = crackRow(x), next = crackRow(x + 1);
      for (let k = Math.min(y, next); k <= Math.max(y, next); k++) if (x + 1 < EGG_W - 3 || k === y) put(x, k, CRACK);
      put(x, y + 1, CRACK_EDGE);
    }
  }
  if (state === 4) {   // a little paw pushed out through the crack, claws first
    const top = Math.round(EGG_H * 0.4) - 4;
    for (let y = top + 1; y <= top + 5; y++) for (let x = 9; x <= 14; x++) if (!((y === top + 1) && (x === 9 || x === 14))) put(x, y, y >= top + 4 ? PAW_DARK : PAW);
    for (const x of [10, 12, 13]) put(x, top, CLAW);
    put(11, top + 2, PAW_DARK);
  }
  return px;
}
