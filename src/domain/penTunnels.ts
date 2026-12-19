import type { Home, Point } from './penWorld';

interface Tunnel {
  points: Point[];
  radius: number;
}
interface Chamber extends Point {
  rx: number;
  ry: number;
  bed: boolean;
  prop?: string;
  furnishing?: number;
}

// Routes used by residents are also the centrelines used for carving the soil.
export function tunnels(home: Home, random: () => number, west: number, east: number) {
  const pick = (lo: number, hi: number) => lo + Math.floor(random() * (hi - lo + 1));
  const passages: Tunnel[] = [], chambers: Chamber[] = [], entrances: Point[] = [], routes: Point[][] = [];
  const water = home === 'reef' || home === 'lodge';
  const narrow = home === 'gallery';
  const radius = narrow ? 8 : home === 'sett' ? 16 : pick(10, 14);
  function path(points: Point[], width: number) {
    passages.push({ points, radius: width });
    return points;
  }
  function chamber(p: Point, bed: boolean) {
    const rx = bed ? pick(21, 32) : pick(23, 46);
    const ry = bed ? pick(15, 20) : pick(20, 42);
    const prop = bed || random() < .43
      ? undefined
      : ['t-blue', 't-purple', 't-yellow', 'w-GEO-049', 'w-GEO-050'][pick(0, 4)];
    chambers.push({ ...p, rx, ry, bed, prop });
  }

  // Shallow burrows range from one blind den to a multi-exit warren.
  const flip = random() < .5;
  const pt = (x: number, y: number) => ({ x: flip ? 256 - x : x, y });
  // Water dwellers dig into the bank under the lake floor and enter from the bed, never through open water.
  const mouth = pt(pick(27, 95), water ? pick(130, 138) : 0);
  const fork = pt(pick(79, 141), water ? pick(152, 168) : narrow ? pick(30, 48) : pick(48, 86));
  const bed = pt(pick(167, 217), water ? pick(180, 205) : fork.y + pick(12, 53));
  const route = [mouth, pt(pick(38, 109), Math.round((fork.y + mouth.y) / 2)), fork];
  // Some galleries run along a stratum, others double back below the entrance.
  if (!water && (narrow || random() < .48)) {
    if (random() < .45) {
      bed.x = mouth.x;
      bed.y = fork.y + pick(37, 68);
    }
    route.push({ x: fork.x + pick(-18, 18), y: bed.y + pick(-10, 10) });
  }
  route.push(bed);
  if (home !== 'reef') {
    entrances.push(mouth);
    routes.push(route);
    chamber(bed, true);
    if (water) path(route, 11);
    if (!water) {
      path(route, radius);
      const branches = home === 'sett' ? 3 : home === 'warren' ? pick(2, 3) : narrow ? pick(3, 5) : pick(0, 1);
      for (let j = 0; j < branches; j++) {
        const from = pick(1, 2);
        const end = pt(
          [pick(36, 63), pick(111, 146), pick(185, 218), pick(36, 80), pick(160, 218)][j],
          (narrow ? [83, 132, 73, 159, 179] : [pick(105, 146), pick(151, 186), pick(162, 192)])[j],
        );
        const start = route[from];
        const bend = {
          x: Math.round((start.x + end.x) / 2) + pick(-23, 23),
          y: Math.round((start.y + end.y) / 2) + pick(-14, 14),
        };
        path([start, bend, end], narrow ? 7 : pick(9, 13));
        routes.push([...route.slice(0, from + 1), bend, end]);
        chamber(end, true);
      }
      if (home === 'warren' || (home === 'sett' && random() < .65)) {
        const other = pt(pick(161, 227), 0);
        entrances.push(other);
        path([bed, pt(pick(155, 216), pick(29, 55)), other], pick(8, 12));
      }
    }
  }

  // A single uneven passage crosses the chunk. Only the shared boundary
  // height is fixed by its neighbours. Deep pockets, loops and shafts are local.
  const count = pick(3, 7), cave: Point[] = [{ x: 0, y: west }, { x: 20, y: west }];
  for (let i = 1; i < count; i++) {
    const x = 20 + Math.round(216 * i / count) + pick(-10, 10);
    const y = Math.round(west + (east - west) * i / count) + pick(-48, 48);
    cave.push({ x, y: Math.max(245, y) });
  }
  cave.push({ x: 236, y: east }, { x: 256, y: east });
  path(cave, 15);
  const hub = cave[pick(2, count)];
  chamber(hub, false);
  if (home === 'cavern' || (!water && random() < .18)) {
    path([bed, { x: pick(45, 205), y: pick(175, 222) }, hub], pick(7, 13));
  }
  const shafts = random() < .18 ? 0 : pick(1, 2);
  for (let j = 0; j < shafts; j++) {
    const origin = j ? cave[count - 1] : hub;
    const bottom = pick(470, 690), n = pick(2, 5);
    const points = [origin];
    for (let i = 1; i <= n; i++) {
      const x = Math.max(32, Math.min(220, points[i - 1].x + pick(-85, 85)));
      points.push({ x, y: Math.round(origin.y + (bottom - origin.y) * i / n) });
    }
    path(points, pick(8, 17));
    const end = points[n];
    chamber(end, false);
    if (random() < .72) {
      const pocket = { x: end.x > 128 ? pick(38, 95) : pick(155, 215), y: bottom + pick(-65, 35) };
      const spur = [points[n - 1], pocket];
      if (random() < .48) spur.push(end);
      path(spur, pick(9, 19));
      chamber(pocket, false);
    }
  }
  return { passages, chambers, entrances, routes, route, cave };
}
