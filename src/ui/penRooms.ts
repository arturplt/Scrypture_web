import type { Stamp } from './penCutaway';
import type { RoomScene, Sprite } from './penLamps';
import { randomStream } from '../domain/penWorld';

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
ROOMS.barn = {
  tiles: { wall: 7, floor: 13, ceiling: 17, column: 21 }, tint: '#c8963c18', wallColors: ['#6e4c2c', '#8a6238', '#2d1d14'], glow: '#ffd27a',
  props: [['w-HOM-194', -104, 8], ['w-HOM-176', -48, 8], ['w-HOM-101', 52, 8], ['w-HOM-061', 108, 8], ['w-HOM-097', -70, 42], ['w-HOM-095', 30, 40], ['w-HOM-177', -96, 66], ['w-HOM-094', 18, 68], ['w-HOM-090', 78, 64]],
};
ROOMS.shed = {
  tiles: { wall: 4, floor: 12, ceiling: 17, column: 21 }, tint: '#00000030', wallColors: ['#5a4a3a', '#6b5a46', '#241c16'], glow: '#ffb860',
  props: [['w-HOM-188', -90, -72], ['w-HOM-114', -108, 8], ['w-HOM-115', -52, 8], ['w-HOM-103', 56, 8], ['w-HOM-091', 110, 8], ['w-HOM-102', -26, 40], ['w-HOM-112', 46, 38], ['w-HOM-097', -80, 66], ['w-HOM-095', 84, 64]],
};
export const roomKinds = Object.keys(ROOMS);

// Furnishing is by chunk, not by kind: the same kind of house is laid out differently everywhere.
const FAMILY: Record<string, string[]> = {
  farm: ['cottage', 'lodge', 'oak', 'sandstone', 'sun', 'barn'], wild: ['moss', 'roots', 'grotto', 'glacier'], hard: ['mine', 'basalt', 'keep', 'shed', 'lodge'],
};
const familyOf = (kind: string) => Object.values(FAMILY).find((f) => f.includes(kind)) ?? FAMILY.farm;
const band = (dy: number) => dy < -40 ? 0 : dy < 22 ? 1 : dy < 54 ? 2 : 3;

/** A room's furniture for one chunk: the kind's own pieces with some left out, others brought in from kin, all slid about and sometimes mirrored. Pure in the chunk. */
export function layout(kind: string, chunk: number, level = 0): Prop[] {
  const t = ROOMS[kind] ?? ROOMS.cottage, r = randomStream(Math.imul(chunk + 3, 2654435761) ^ (level * 7919) ^ [...kind].reduce((n, c) => n + c.charCodeAt(0), 0));
  const pool = familyOf(kind).flatMap((k) => ROOMS[k].props);
  const mirror = r() < .5 ? -1 : 1;
  let own: Prop[] = level === 0 ? t.props.filter((p, i) => i < 2 || p[2] < -40 || r() < .72) : [];
  if (level === 1) own = [];
  const taken = (b: number, dx: number) => own.some((p) => band(p[2]) === b && Math.abs(p[1] - dx) < 44);
  const want = level === 0 ? 2 + Math.floor(r() * 3) : level === 1 ? 6 + Math.floor(r() * 3) : 7 + Math.floor(r() * 3);
  for (let i = 0, tries = 0; i < want && tries < 60; tries++) {
    const [pid, , dy] = pool[Math.floor(r() * pool.length)];
    const b = band(dy);
    if (b === 0 && level > 0) continue;
    if (b === 0 && own.some((p) => band(p[2]) === 0)) continue;
    const dx = b === 0 ? Math.round((r() - .5) * 80) : Math.round((r() - .5) * 250);
    if (taken(b, dx) || own.some((p) => p[0] === pid && Math.abs(p[1] - dx) < 90)) continue;
    own.push([pid, dx, dy]);
    i++;
  }
  return own.map(([pid, dx, dy]): Prop => [pid, mirror * dx + Math.round((r() - .5) * 8), dy]);
}

const id = (n: number) => 'w-HOM-' + String(n).padStart(3, '0');

// The lamps that belong to the building, besides what stands about in it: lanterns on chains in the timber and garden rooms, torches on
// stone and in the cellars. A room that already has its own above the floor (the cottage's lantern, the forge's torches) keeps those.
const LANTERN = 'w-HOM-186', TORCH = 'w-HOM-188';
const FIXTURES: Record<string, readonly Prop[]> = {
  ...Object.fromEntries(['oak', 'moss', 'sun', 'roots', 'barn'].map((k) => [k, [[LANTERN, -58, -98], [LANTERN, 58, -98]] as Prop[]])),
  ...Object.fromEntries(['sandstone', 'keep', 'grotto'].map((k) => [k, [[TORCH, -56, -60], [TORCH, 56, -60]] as Prop[]])),
  shed: [[LANTERN, 40, -98]],
};
export function fixtures(kind: string, level: number, w: number): Prop[] {
  if (level === 1) return [[LANTERN, 34, -34]];   // (from the collar beam)
  const out: Prop[] = level === 2 ? [[TORCH, -80, -62], [TORCH, 80, -62]] : [...FIXTURES[kind] ?? []];
  for (let dx = 232; dx < w / 2 - 16; dx += 150) out.push([TORCH, -dx, -66], [TORCH, dx, -66]);   // (a wide window shows more wall)
  return out;
}
/** Everything that hangs or stands in the room, back to front. */
export const pieces = (kind: string, at: { chunk: number; level: number }, w: number): Prop[] => [...layout(kind, at.chunk, at.level), ...fixtures(kind, at.level, w)].sort((a, b) => a[2] - b[2]);

/** The room for its light (penLamps.ts). By day the windows help; a room without them, and every attic and cellar, has only its lamps. */
export function roomScene(kind: string, at: { chunk: number; level: number }, w: number, h: number, night: number, placed: readonly Prop[], key: string): RoomScene {
  const t = ROOMS[kind] ?? ROOMS.cottage, floor = Math.round(h * 0.67), x = Math.floor(w / 2), bright = at.level === 2 ? 0 : at.level === 1 ? .14 : t.window ? .42 : .06;
  return {
    w, h, floor, base: .16 + bright * (1 - night), gain: t.window && at.level === 0 ? .6 + .4 * night : 1, pieces: [...pieces(kind, at, w), ...placed], key: kind + ':' + at.chunk + ':' + at.level + '|' + key,
    shell(g: Brush, sprite: (id: string) => Sprite | null) {
      const stamp: Stamp = (sid, sx, sy, corner) => {
        const s = sprite(sid);
        if (!s) return;
        const [u, v, sw, sh] = s.rect;
        g.drawImage(s.img, u, v, sw, sh, corner ? sx : sx - s.pivot[0], corner ? sy : sy - s.pivot[1], sw, sh);
        return { w: sw, h: sh, px: s.pivot[0], py: s.pivot[1] };
      };
      if (at.level === 2) { tile(g, stamp, 5, 0, 0, w, floor); tile(g, stamp, 11, 0, floor, w, h); return; }
      tile(g, stamp, t.tiles.wall, 0, at.level ? 40 : 0, w, floor);
      tile(g, stamp, t.tiles.floor, 0, floor, w, h);
      if (at.level) return;
      columns(stamp, t, x, floor);
      tile(g, stamp, t.tiles.ceiling, 0, 0, w, 40);
    },
  };
}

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

function columns(stamp: Stamp, t: Theme, x: number, floor: number) {
  const reach = Math.min(172, x - 14), column = id(t.tiles.column);
  for (const dx of [-reach, reach]) {
    const size = stamp(column, -999, -999, true);
    if (!size) continue;
    for (let y = floor + 3; y > -size.h; y -= size.h - 6) stamp(column, x + dx - (size.w >> 1), y - size.h, true);
  }
}

function shell(g: Brush, t: Theme, stamp: Stamp, w: number, floor: number, h: number) {
  const x = Math.floor(w / 2), { wall, floor: ground, ceiling } = t.tiles;
  tile(g, stamp, wall, 0, 0, w, floor);
  tile(g, stamp, ground, 0, floor, w, h);
  if (t.tint) {
    g.fillStyle = t.tint;
    g.fillRect(0, 0, w, h);
  }
  g.fillStyle = '#00000055';
  g.fillRect(0, floor, w, 2);   // where the wall meets the floor
  columns(stamp, t, x, floor);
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

export interface Way { /** the level it leads to: 0 main, 1 attic or loft, 2 cellar */ go: number; x: number; y: number; w: number; h: number }
const fill = (g: Brush, color: string, x: number, y: number, w: number, h: number) => { g.fillStyle = color; g.fillRect(Math.round(x), Math.round(y), Math.round(w), Math.round(h)); };

// A hanging lantern's chain, link by link up to the ceiling.
function chain(g: Brush, x: number, from: number, to: number) {
  for (let y = to; y > from; y -= 4) {
    fill(g, '#3d3540', x - 1, y - 3, 3, 3);
    fill(g, '#8b7f86', x - 1, y - 3, 1, 2);
    fill(g, '#5b5160', x, y - 4, 1, 1);
  }
}

// A wooden ladder from the floor up to a hatch in the ceiling.
function ladder(g: Brush, x: number, floor: number, top: number) {
  fill(g, '#1a1114', x - 12, top, 24, 8);
  fill(g, '#3a2a1e', x - 11, top + 1, 22, 6);
  for (const dx of [-9, 7]) {
    fill(g, '#3a2418', x + dx - 1, top + 8, 5, floor - top - 4);
    fill(g, '#8a5a36', x + dx, top + 8, 3, floor - top - 5);
  }
  for (let y = top + 16; y < floor - 4; y += 12) {
    fill(g, '#3a2418', x - 9, y, 18, 4);
    fill(g, '#a8703f', x - 9, y, 18, 2);
  }
}
// A trapdoor in the floorboards, its ring to pull.
function trapdoor(g: Brush, x: number, floor: number) {
  fill(g, '#1a1114', x - 24, floor + 20, 48, 20);
  fill(g, '#4a2f20', x - 22, floor + 21, 44, 17);
  for (let i = -18; i <= 18; i += 12) fill(g, '#2a1a12', x + i, floor + 21, 1, 17);
  fill(g, '#c9a24a', x - 2, floor + 28, 5, 4);
}

// The attic: bare boards under the roof, rafters and a collar beam, a round window in the gable.
function attic(g: Brush, t: Theme, stamp: Stamp, w: number, h: number, floor: number) {
  const x = Math.floor(w / 2);
  g.fillStyle = '#1d1411';
  g.fillRect(0, 0, w, h);
  tile(g, stamp, t.tiles.wall, 0, 40, w, floor);
  fill(g, '#00000070', 0, 40, w, floor - 40);
  tile(g, stamp, t.tiles.floor, 0, floor, w, h);
  fill(g, '#00000050', 0, floor, w, h - floor);
  // the roof's slope: everything outside the two rafters is roof, dark
  const peak = 34, eave = floor - 8;
  for (let y = 0; y <= eave; y++) {
    const half = Math.round((x + 20) * Math.max(0, y - peak) / (eave - peak));
    fill(g, '#2a1b16', 0, y, Math.max(0, x - half), 1);
    fill(g, '#2a1b16', Math.min(w, x + half), y, Math.max(0, w - x - half), 1);
  }
  for (const side of [-1, 1]) {
    for (let y = peak; y <= eave; y++) {
      const half = Math.round((x + 20) * (y - peak) / (eave - peak));
      fill(g, '#5a3a28', x + side * half - 2 + (side > 0 ? 0 : -1), y, 5, 1);
      fill(g, '#8a5a38', x + side * half - 1 + (side > 0 ? 0 : -1), y, 2, 1);
    }
  }
  fill(g, '#4a2f20', x - 128, floor - 96, 256, 6);   // the collar beam
  fill(g, '#7a5232', x - 128, floor - 96, 256, 2);
  for (const dx of [-70, 0, 70]) fill(g, '#3a2418', x + dx - 3, floor - 96, 6, 96);   // posts
  if (t.window) stamp(id(51), x, floor - 70);
}

// The cellar: stone walls, a vault of arches overhead, dark and cool.
function cellar(g: Brush, stamp: Stamp, w: number, h: number, floor: number) {
  const x = Math.floor(w / 2);
  g.fillStyle = '#12121a';
  g.fillRect(0, 0, w, h);
  tile(g, stamp, 5, 0, 0, w, floor);
  tile(g, stamp, 11, 0, floor, w, h);
  fill(g, '#0a0a1c70', 0, 0, w, h);
  fill(g, '#00000055', 0, floor, w, 2);
  for (let i = -3; i <= 3; i++) {
    const cx = x + i * 80;
    for (let j = 0; j < 44; j++) {
      const half = Math.round(40 * Math.sqrt(Math.max(0, 1 - ((j - 44) / 44) ** 2)));
      fill(g, '#1c1b26', cx - 40, j, 40 - half, 1);
      fill(g, '#1c1b26', cx + half, j, 40 - half, 1);
    }
    fill(g, '#4a4858', cx - 42, 0, 4, floor - 70);
  }
  fill(g, '#0a0a14', 0, 0, w, 6);
}

// Stairs up the right wall of the cellar, to the room above.
function stairs(g: Brush, x: number, floor: number) {
  for (let i = 0; i < 9; i++) {
    fill(g, '#6a6678', x + i * 9, floor - 6 - i * 9, 40 - i * 9 + 9, 6);
    fill(g, '#8a8698', x + i * 9, floor - 6 - i * 9, 40 - i * 9 + 9, 2);
    fill(g, '#2a2833', x + i * 9, floor - i * 9, 40 - i * 9 + 9, 3);
  }
}

export function room(g: Brush, w: number, h: number, stamp: Stamp, kind: string, night: number, at: { chunk: number; level: number } = { chunk: 0, level: 0 }): Way[] {
  const t = ROOMS[kind] ?? ROOMS.cottage, x = Math.floor(w / 2), floor = Math.round(h * 0.67), reach = Math.min(172, x - 30);
  const ways: Way[] = [];
  if (at.level === 1) attic(g, t, stamp, w, h, floor);
  else if (at.level === 2) cellar(g, stamp, w, h, floor);
  else {
    g.fillStyle = t.wallColors[2];
    g.fillRect(0, 0, w, h);
    shell(g, t, stamp, w, floor, h);
    windows(g, t, stamp, x, floor, night);
  }
  // The ways between levels.
  if (at.level === 0) {
    ladder(g, x - reach + 8, floor, 44);
    trapdoor(g, x + reach - 28, floor);
    ways.push({ go: 1, x: x - reach + 8, y: floor / 2 + 20, w: 40, h: floor - 20 }, { go: 2, x: x + reach - 28, y: floor + 30, w: 56, h: 36 });
  } else if (at.level === 1) {
    fill(g, '#1a1114', x - reach + 12 - 22, floor + 24, 44, 16);
    ladder(g, x - reach + 12, floor + 30, floor - 4);
    ways.push({ go: 0, x: x - reach + 12, y: floor + 30, w: 56, h: 40 });
  } else {
    stairs(g, x + reach - 56, floor);
    ways.push({ go: 0, x: x + reach - 20, y: floor - 36, w: 70, h: 90 });
  }
  // Wall hangings first, then the floor props from the back, so overlaps read correctly.
  for (const [pid, dx, dy] of pieces(kind, at, w)) {
    const size = stamp(pid, x + dx, floor + dy);
    if (pid === LANTERN && size) chain(g, x + dx, at.level === 1 ? floor - 90 : 40, floor + dy - size.py);
  }
  return ways;
}
