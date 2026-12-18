import type { Stamp } from './penCutaway';

type Brush = CanvasRenderingContext2D;
/** [catalog id, dx from the middle, dy from the floor line]: the sprite's foot goes there */
type Prop = readonly [string, number, number];
interface Theme {
  wallColors: [string, string, string];
  /** the sprites that tile the wall, floor and ceiling, and the column that stands on the floor (w-HOM numbers) */
  tiles: { wall: number; floor: number; ceiling: number; column: number };
  /** a colour laid over the walls and floor, to tell rooms built of the same tiles apart */
  tint?: string;
  window?: 'arched' | 'round';
  /** the glow in the window at night and the lamp's colour */
  glow: string;
  props: readonly Prop[];
}

// Every entrance gets its own room: its walls, floor, light and furniture come from the sprites the world already has.
export const ROOMS: Record<string, Theme> = {
  cottage: {
    tiles: { wall: 6, floor: 14, ceiling: 17, column: 21 }, wallColors: ['#71463a', '#80503f', '#3b2427'], window: 'arched', glow: '#ffd98a',
    props: [['w-HOM-186', 0, -124], ['w-HOM-086', 0, -58], ['w-HOM-163', -108, 8], ['w-HOM-088', -58, 8], ['w-HOM-063', 106, 8], ['w-HOM-078', -50, 44], ['w-HOM-078', 50, 44], ['w-HOM-082', 0, 40], ['w-HOM-070', 0, 68], ['w-HOM-155', -104, 62], ['w-HOM-097', 100, 64]],
  },
  lodge: {
    tiles: { wall: 7, floor: 13, ceiling: 17, column: 21 }, wallColors: ['#6b4a30', '#8a6038', '#352316'], window: 'round', glow: '#8ee0e8',
    props: [['w-HOM-186', 0, -124], ['w-HOM-057', 0, -62], ['w-HOM-194', -104, 8], ['w-HOM-101', -44, 8], ['w-HOM-176', 50, 8], ['w-HOM-061', 106, 8], ['w-HOM-097', -72, 42], ['w-HOM-095', 22, 38], ['w-HOM-177', -92, 66], ['w-HOM-094', -16, 68], ['w-HOM-090', 74, 64]],
  },
  oak: {
    tiles: { wall: 3, floor: 13, ceiling: 18, column: 23 }, wallColors: ['#5b3a29', '#744930', '#2d1d1f'], glow: '#a7e86e',
    props: [['w-HOM-154', 0, -112], ['w-HOM-175', 0, -58], ['w-HOM-061', -108, 8], ['w-HOM-196', -60, 8], ['w-HOM-095', 60, 8], ['w-HOM-077', -30, 40], ['w-HOM-152', 50, 38], ['w-HOM-070', 0, 68], ['w-HOM-155', -92, 62], ['w-HOM-097', 96, 62]],
  },
  moss: {
    tiles: { wall: 8, floor: 13, ceiling: 20, column: 23 }, tint: '#4f9a3a30', wallColors: ['#3f5a38', '#4f6d40', '#1f2d22'], window: 'round', glow: '#b5f2a0',
    props: [['w-HOM-158', 0, -122], ['w-HOM-154', 0, -62], ['w-HOM-123', -108, 8], ['w-HOM-124', -52, 8], ['w-HOM-153', 58, 8], ['w-HOM-155', 112, 8], ['w-HOM-130', -30, 40], ['w-HOM-152', 46, 38], ['w-HOM-145', -72, 66], ['w-HOM-145', 84, 64], ['w-HOM-125', 2, 70]],
  },
  sandstone: {
    tiles: { wall: 10, floor: 11, ceiling: 19, column: 22 }, tint: '#e0a05a22', wallColors: ['#c28a58', '#d39c66', '#7a4e3a'], window: 'arched', glow: '#ffe3a0',
    props: [['w-HOM-160', 0, -120], ['w-HOM-132', 0, -60], ['w-HOM-123', -108, 8], ['w-HOM-128', -56, 8], ['w-HOM-121', 56, 8], ['w-HOM-135', 110, 8], ['w-HOM-131', -40, 42], ['w-HOM-133', 50, 40], ['w-HOM-125', -76, 68], ['w-HOM-122', 72, 68], ['w-HOM-070', 0, 72]],
  },
  mine: {
    tiles: { wall: 4, floor: 12, ceiling: 17, column: 21 }, tint: '#00000040', wallColors: ['#4d4a58', '#5a5766', '#201f2b'], glow: '#ff9a4a',
    props: [['w-HOM-188', -116, -72], ['w-HOM-188', 116, -72], ['w-HOM-104', -58, -64], ['w-HOM-138', 58, -66], ['w-HOM-114', -108, 8], ['w-HOM-115', -56, 8], ['w-HOM-103', 52, 8], ['w-HOM-091', 110, 8], ['w-HOM-102', -30, 40], ['w-HOM-112', 42, 38], ['w-HOM-093', -82, 66], ['w-HOM-095', 82, 64], ['w-HOM-111', 0, 70]],
  },
  sun: {
    tiles: { wall: 9, floor: 11, ceiling: 19, column: 22 }, tint: '#ffe08a22', wallColors: ['#e3d3a8', '#efe3bb', '#9a7e55'], window: 'arched', glow: '#fff2b0',
    props: [['w-HOM-158', 0, -104], ['w-HOM-157', -110, 8], ['w-HOM-161', -56, 8], ['w-HOM-147', 0, 8], ['w-HOM-159', 56, 8], ['w-HOM-146', 112, 8], ['w-HOM-145', -62, 42], ['w-HOM-145', 62, 42], ['w-HOM-070', 0, 70], ['w-HOM-182', -112, 62], ['w-HOM-182', 112, 62]],
  },
  roots: {
    tiles: { wall: 3, floor: 13, ceiling: 18, column: 23 }, tint: '#40301a30', wallColors: ['#4d3326', '#654029', '#26181c'], glow: '#9ad4a0',
    props: [['w-HOM-098', 0, -124], ['w-HOM-173', 0, -62], ['w-HOM-141', -104, 8], ['w-HOM-174', -44, 8], ['w-HOM-095', 22, 8], ['w-HOM-180', 88, 8], ['w-HOM-143', -62, 42], ['w-HOM-077', 18, 38], ['w-HOM-196', 86, 40], ['w-HOM-179', -102, 66], ['w-HOM-097', -22, 68], ['w-HOM-093', 68, 68]],
  },
  grotto: {
    tiles: { wall: 4, floor: 12, ceiling: 19, column: 23 }, tint: '#3a78d044', wallColors: ['#3c4f6b', '#4a6384', '#18233a'], glow: '#8ee6ff',
    props: [['w-HOM-195', 0, -84], ['w-HOM-196', -116, -76], ['w-HOM-196', 116, -76], ['w-HOM-149', -112, 8], ['w-HOM-206', -56, 8], ['w-HOM-156', 56, 8], ['w-HOM-150', 112, 8], ['w-HOM-195', -52, 42], ['w-HOM-195', 60, 42], ['w-HOM-151', 0, 66]],
  },
  keep: {
    tiles: { wall: 5, floor: 11, ceiling: 19, column: 22 }, wallColors: ['#5a5864', '#6b6978', '#2a2935'], window: 'arched', glow: '#ffcf7a',
    props: [['w-HOM-204', 0, -128], ['w-HOM-201', 0, -64], ['w-HOM-191', -108, 8], ['w-HOM-189', -58, 8], ['w-HOM-120', 44, 8], ['w-HOM-203', 110, 8], ['w-HOM-117', -40, 42], ['w-HOM-118', 34, 42], ['w-HOM-119', -84, 68], ['w-HOM-095', 84, 66], ['w-HOM-070', 0, 72]],
  },
  basalt: {
    tiles: { wall: 5, floor: 12, ceiling: 19, column: 22 }, tint: '#1a0a2060', wallColors: ['#34323c', '#403e4b', '#17161e'], glow: '#ff6f3c',
    props: [['w-HOM-188', -100, -72], ['w-HOM-188', 100, -72], ['w-HOM-201', 0, -70], ['w-HOM-164', -110, 8], ['w-HOM-192', -56, 8], ['w-HOM-193', 4, 10], ['w-HOM-103', 58, 8], ['w-HOM-210', 114, 8], ['w-HOM-167', -54, 42], ['w-HOM-168', 34, 40], ['w-HOM-194', -92, 66], ['w-HOM-092', 92, 66], ['w-HOM-189', 0, 70]],
  },
  glacier: {
    tiles: { wall: 5, floor: 11, ceiling: 19, column: 22 }, tint: '#9fd8ff55', wallColors: ['#8fb8cb', '#a7ccdb', '#456580'], window: 'round', glow: '#d6f3ff',
    props: [['w-HOM-186', 0, -124], ['w-HOM-208', 0, -60], ['w-HOM-163', -108, 8], ['w-HOM-099', -58, 8], ['w-HOM-065', 108, 8], ['w-HOM-081', -12, 40], ['w-HOM-077', 44, 42], ['w-HOM-069', 0, 70], ['w-HOM-194', -100, 64], ['w-HOM-189', 100, 62]],
  },
};
export const roomKinds = Object.keys(ROOMS);

const id = (n: number) => 'w-HOM-' + String(n).padStart(3, '0');

// The room is built from the world's own tile sprites, laid edge to edge.
function tile(g: Brush, stamp: Stamp, n: number, left: number, top: number, right: number, bottom: number, from: 'top' | 'bottom' = 'top') {
  const size = stamp(id(n), -999, -999, true);   // (measures the sprite off screen; nothing yet if its page is still loading)
  if (!size) return false;
  g.save();
  g.beginPath();
  g.rect(left, top, right - left, bottom - top);
  g.clip();
  const sw = size.w - 1, sh = size.h - 1;
  const rows = Math.ceil((bottom - top) / sh);
  for (let j = 0; j < rows; j++) {
    const y = from === 'top' ? top + j * sh : bottom - (j + 1) * sh;
    for (let x = left - ((left % sw) + sw) % sw; x < right; x += sw) stamp(id(n), x, y, true);
  }
  g.restore();
  return true;
}

function shell(g: Brush, t: Theme, stamp: Stamp, w: number, floor: number, h: number) {
  const x = Math.floor(w / 2), { wall, floor: ground, ceiling, column } = t.tiles;
  tile(g, stamp, wall, 0, 0, w, floor);
  tile(g, stamp, ground, 0, floor, w, h);
  if (t.tint) {
    g.fillStyle = t.tint;
    g.fillRect(0, 0, w, h);
  }
  g.fillStyle = '#00000055';
  g.fillRect(0, floor, w, 2);   // where the wall meets the floor
  const reach = Math.min(172, x - 14);
  for (const dx of [-reach, reach]) {
    const size = stamp(id(column), -999, -999, true);
    if (!size) continue;
    for (let y = floor + 3; y > -size.h; y -= size.h - 6) stamp(id(column), x + dx - (size.w >> 1), y - size.h, true);
  }
  tile(g, stamp, ceiling, 0, 0, w, 40);
  g.fillStyle = '#00000066';
  g.fillRect(0, 40, w, 1);
}

// Windows are the world's own window sprites, one each side; at night a coloured glow shows behind the panes.
function windows(g: Brush, t: Theme, stamp: Stamp, x: number, floor: number, night: number) {
  if (!t.window) return;
  const sprite = id(t.window === 'round' ? 51 : 52);
  for (const dx of [-96, 96]) {
    const size = stamp(sprite, x + dx, floor - 86);
    if (size && night > .5) {
      g.fillStyle = t.glow + '66';
      g.fillRect(x + dx - (size.px - 4), floor - 86 - size.py + 5, size.w - 8, size.h - 10);
    }
  }
}

export function room(g: Brush, w: number, h: number, stamp: Stamp, kind: string, night: number) {
  const t = ROOMS[kind] ?? ROOMS.cottage, x = Math.floor(w / 2), floor = Math.round(h * 0.67);
  g.fillStyle = t.wallColors[2];
  g.fillRect(0, 0, w, h);
  shell(g, t, stamp, w, floor, h);
  windows(g, t, stamp, x, floor, night);
  // Wall hangings first, then the floor props from the back, so overlaps read correctly.
  const order = [...t.props].sort((a, b) => a[2] - b[2]);
  for (const [pid, dx, dy] of order) stamp(pid, x + dx, floor + dy);
  if (night > .5) {
    g.fillStyle = t.glow + '18';
    g.fillRect(0, 0, w, h);
  }
}
