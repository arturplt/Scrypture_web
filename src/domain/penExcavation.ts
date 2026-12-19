import type { Chunk, Point } from './penWorld';
import { clearOf } from './penSoil';
import type { DigEdit } from './valley';

// BUR-054..065. Keep the entrance, chamber furnishing and scale of each
// workshop habitat. The Pen supplies all passage geometry, including bends.
export const habitats = [
  [33, 48, 12, 30], [37, 45, 8, 21], [28, 40, 11, 28], [29, 41, 15, 33],
  [30, 39, 12, 30], [27, 46, 8, 20], [34, 49, 8, 20], [34, 42, 7, 18],
  [35, 46, 6, 17], [27, 50, 6, 17], [32, 39, 9, 22], [35, 45, 6, 17],
] as const;
export function habitat(c: Chunk) {
  switch (c.home) {
    case 'lodge': return 0;
    case 'gallery': return 1;
    case 'warren': return 2;
    case 'sett': return 3;
    case 'den': return 4;
    default: return c.region === 2 ? 11 : c.region === 10 ? 6 : 5 + c.id % 5;
  }
}

export const DIG = 17, ENTRANCE = 18;
export const changesRoutes = (e: DigEdit) => e.tool === DIG || e.tool === ENTRANCE || e.tool >= 54;

export function excavate(c: Chunk, edits: readonly DigEdit[]) {
  const base = c.routes.slice();
  const added: Point[][] = [];
  for (const {x, y, tool} of edits) {
    if (c.marine || !changesRoutes({tool,x,y})) continue;
    const mouth = tool === ENTRANCE;
    if (!mouth && y < (c.water ? 171 : 30)) continue;
    const [, furnishing, radius, rx] = habitats[tool - 54] ?? [0, 0, 10, 14];
    const end = mouth ? {x: Math.max(22, Math.min(234, x)), y: c.water ? 134 : 0} : clearOf(c, {x: Math.min(252 - rx, Math.max(rx + 4, x)), y}, rx);
    if (!mouth && (end.y < (c.water ? 170 : 27) || end.y > 741)) continue;
    // Always branch from an original waypoint. Removing a neighbouring
    // addition cannot disconnect an occupied room.
    let prefix: Point[] = [], suffix: Point[] = [], best = Infinity;
    for (const route of base) route.forEach((p, i) => {
      if (!i) return;
      const d = Math.hypot(end.x - p.x, end.y - p.y);
      if (d < best) { best = d; prefix = route.slice(0, i + 1); suffix = route.slice(i + 1); }
    });
    if (best < 18 || !prefix.length) continue;
    const start = prefix[prefix.length - 1], line = [start];
    const steps = Math.max(4, Math.ceil(best / 15));
    for (let i = 1; i < steps; i++) {
      const t = i / steps, bend = Math.sin(t * Math.PI) * (12 * Math.sin(x + y + t * best / 35) + 6);
      const point = clearOf(c, {
        x: start.x + (end.x - start.x) * t + (end.y - start.y) / best * bend,
        y: start.y + (end.y - start.y) * t - (end.x - start.x) / best * bend,
      }, radius + 5);
      point.y = Math.max(c.water ? 150 : radius + 5, point.y);
      line.push(point);
    }
    line.push(end);
    c.passages.push({ points: line, radius });
    if (mouth) {
      c.entrances.push(end);
      added.push([...line.slice().reverse(), ...suffix]);
      continue;
    }
    if (tool !== DIG) c.chambers.push({ ...end, rx, ry: Math.round(rx * .6) + 3, bed: true, furnishing });
    added.push([...prefix, ...line.slice(1)]);
  }
  c.routes.unshift(...added);
  return added.length;
}
