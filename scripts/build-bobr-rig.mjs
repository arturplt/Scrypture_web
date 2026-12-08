// Cuts Bóbr's finished pictures into the layers that move (tail, body, head, whatever stands in front of the head) and puts the expressions' eyes and mouths onto his head. Nothing is scaled.
// node scripts/build-bobr-rig.mjs <art pack folder>
import { mkdirSync, rmSync, writeFileSync } from 'node:fs';
import sharp from 'sharp';

const pack = process.argv[2];
if (!pack) throw new Error('usage: node scripts/build-bobr-rig.mjs <art pack folder>');

/** `erase`: the part of the picture that is his head. `features`: eyes and mouth as [on the picture, on the neutral expression head, half size]. `tail`: its visible outline, pivot and which side the body is on. `front`: what stays over the head. */
const STAGES = {
  hatchling: {
    features: [[[18, 19], [14, 11], [3, 3]], [[28, 16], [23, 9], [2, 3]], [[27, 24], [21, 16], [5, 3]]],
    tail: { poly: [[36, 18], [42, 19], [46, 24], [46, 29], [44, 33], [41, 36], [38, 36], [38, 30], [36, 28], [35, 22]], pivot: [37, 31], into: -1 },
    erase: inside([[0, 0], [35, 0], [35, 25], [0, 25]]),
    front: (x, y) => y >= 29 && x < 36,
    faces: { neutral: 'neutral', blink: 'sleeping', happy: 'happy', open: 'excited', curious: 'curious', surprised: 'surprised', sad: 'sad', sleep: 'sleeping' },
  },
  young: {
    features: [[[42, 15], [20, 14], [4, 4]], [[54, 12], [31, 13], [3, 3]], [[53, 24], [29, 23], [7, 4]]],
    erase: inside([[14, 0], [64, 0], [64, 30], [48, 30], [43, 24], [24, 24], [17, 19]]),
    tail: { poly: [[2, 40], [8, 32], [15, 31], [19, 33], [18, 38], [17, 44], [19, 50], [22, 55], [20, 58], [8, 56], [3, 48]], pivot: [20, 54], into: 1 },
    faces: { neutral: 'neutral', blink: 'sleeping', happy: 'happy', open: 'excited', curious: 'wink', surprised: 'surprised', sad: 'sad', sleep: 'sleeping' },
  },
  adult: {
    features: [[[65, 17], [24, 17], [5, 5]], [[80, 16], [38, 16], [3, 4]], [[78, 28], [36, 27], [8, 5]]],
    erase: inside([[39, 0], [93, 0], [93, 36], [70, 37], [56, 33], [44, 29], [39, 18]]),
    tail: { poly: [[1, 66], [6, 56], [14, 52], [20, 54], [24, 60], [29, 65], [30, 70], [33, 76], [40, 81], [37, 85], [18, 85], [5, 78]], pivot: [35, 80], into: 1 },
    front: inside([[40, 33], [48, 32], [62, 38], [76, 38], [83, 34], [87, 46], [76, 53], [60, 44], [41, 41]]),
    faces: { neutral: 'neutral', blink: 'sleeping', happy: 'content', open: 'happy', curious: 'wink', surprised: 'surprised', sad: 'sad', sleep: 'sleeping' },
  },
  ancient: {
    features: [[[42, 36], [20, 23], [5, 4]], [[61, 36], [37, 23], [5, 4]], [[50, 55], [29, 37], [7, 5]]],
    erase: inside([[26, 0], [105, 0], [105, 56], [92, 62], [80, 62], [34, 60], [26, 52]]),
    tail: { poly: [[104, 83], [110, 82], [118, 86], [123, 93], [124, 101], [119, 108], [113, 112], [108, 110], [106, 104], [104, 94]], pivot: [106, 108], into: -1 },
    front: inside([[2, 0], [37, 0], [37, 28], [23, 30], [28, 48], [28, 58], [33, 58], [33, 116], [16, 116], [16, 40], [2, 22]]),
    faces: { neutral: 'neutral', blink: 'sleeping', happy: 'happy', open: 'laugh', curious: 'thinking', surprised: 'surprised', sad: 'sleepy', sleep: 'sleeping' },
  },
};

/** Walking is drawn side-on from the right-facing turnaround: tail and feet cut off it. `far`: the feet's other pair is a darker copy of these, set back. (The hatchling stays in his shell and hops.) */
const WALKS = {
  young: {
    tail: { poly: [[0, 40], [9, 31], [18, 31], [15, 40], [14, 48], [19, 55], [22, 58], [9, 58], [1, 50]], pivot: [17, 48], into: 1 },
    feet: [[[19, 52], [37, 52], [37, 61], [19, 61]], [[37, 50], [46, 49], [51, 53], [51, 60], [37, 60]]], far: -4,
    // (the shadow painted under him in the art: it would step along with the feet)
    shadow: [[20, 58], [41, 58], [41, 60], [20, 60]],
  },
  adult: {
    tail: { poly: [[11, 72], [15, 65], [24, 62], [34, 64], [39, 70], [40, 80], [34, 87], [17, 87], [12, 79]], pivot: [38, 76], into: 1 },
    feet: [[[44, 79], [70, 78], [75, 83], [74, 88], [44, 88]]], far: -7,
    shadow: [[39, 80], [45, 80], [45, 88], [39, 88]],
  },
  ancient: {
    tail: { poly: [[13, 100], [19, 90], [34, 82], [52, 86], [65, 96], [63, 108], [50, 116], [24, 116], [14, 108]], pivot: [60, 100], into: 1 },
    feet: [[[86, 105], [109, 105], [109, 116], [86, 116]], [[62, 106], [86, 106], [86, 116], [62, 116]]],
  },
};

function inside(poly) {
  return (x, y) => {
    let hit = false;
    for (let i = 0, j = poly.length - 1; i < poly.length; j = i++) {
      const [ax, ay] = poly[i], [bx, by] = poly[j];
      if (ay > y + 0.5 !== by > y + 0.5 && x + 0.5 < ((bx - ax) * (y + 0.5 - ay)) / (by - ay) + ax) hit = !hit;
    }
    return hit;
  };
}

const read = async path => {
  const { data, info } = await sharp(path).ensureAlpha().raw().toBuffer({ resolveWithObject: true });
  return { data, w: info.width, h: info.height };
};
const blank = (w, h) => ({ data: Buffer.alloc(w * h * 4), w, h });
const opaque = (img, x, y) => x >= 0 && y >= 0 && x < img.w && y < img.h && img.data[(y * img.w + x) * 4 + 3] >= 128;
function put(to, tx, ty, from, fx, fy) {
  if (tx < 0 || ty < 0 || tx >= to.w || ty >= to.h || !opaque(from, fx, fy)) return;
  from.data.copy(to.data, (ty * to.w + tx) * 4, (fy * from.w + fx) * 4, (fy * from.w + fx) * 4 + 3);
  to.data[(ty * to.w + tx) * 4 + 3] = 255;
}
/** how far a face is shifted from the neutral one: where their pictures differ least */
function align(base, face) {
  const guess = [Math.round((face.w - base.w) / 2), face.h - base.h];
  let best = guess, least = Infinity;
  for (let dy = -4; dy <= 4; dy++) {
    for (let dx = -4; dx <= 4; dx++) {
      const ox = guess[0] + dx, oy = guess[1] + dy;
      let sum = 0;
      for (let y = 0; y < base.h; y++) {
        for (let x = 0; x < base.w; x++) {
          const a = opaque(base, x, y), b = opaque(face, x + ox, y + oy);
          if (!a || !b) { sum += a === b ? 0 : 200; continue; }
          for (let c = 0; c < 3; c++) sum += Math.abs(base.data[(y * base.w + x) * 4 + c] - face.data[((y + oy) * face.w + x + ox) * 4 + c]);
        }
      }
      if (sum < least) [best, least] = [[ox, oy], sum];
    }
  }
  return best;
}
/** drops crumbs the cutting left: bits of a few pixels that would hang in the air once the head moves off them */
function despeck(img) {
  const seen = new Set();
  for (let i = 0; i < img.w * img.h; i++) {
    if (seen.has(i) || !img.data[i * 4 + 3]) continue;
    const bit = [i];
    seen.add(i);
    for (const p of bit) {
      for (const [dx, dy] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) {
        const x = (p % img.w) + dx, y = Math.floor(p / img.w) + dy, q = y * img.w + x;
        if (opaque(img, x, y) && !seen.has(q)) { seen.add(q); bit.push(q); }
      }
    }
    if (bit.length < 24) for (const p of bit) img.data.fill(0, p * 4, p * 4 + 4);
  }
}
/** the tail carries on a little way behind the body, so no gap opens at its root as it swings */
function root(tail, ref, isTail, into) {
  for (let y = 0; y < ref.h; y++) {
    const xs = [...Array(ref.w).keys()].filter(x => isTail(x, y) && opaque(ref, x, y));
    if (!xs.length) continue;
    const edge = into > 0 ? xs[xs.length - 1] : xs[0];
    for (let i = 1; i <= 9; i++) if (opaque(ref, edge + i * into, y)) put(tail, edge + i * into, y, ref, edge - (i % 3) * into, y);
  }
}

/** The side-on layers and their parts; `ground` is where they stand. */
async function walkParts(stage, cfg, dir, part) {
  const ref = await read(`${pack}/${stage}/turnaround/right.png`), W = ref.w, H = ref.h;
  const isTail = inside(cfg.tail.poly), feet = cfg.feet.map(inside), tops = cfg.feet.map(p => Math.min(...p.map(c => c[1])));
  const tail = blank(W, H), body = blank(W, H), near = feet.map(() => blank(W, H));
  if (cfg.shadow) { const shaded = inside(cfg.shadow); for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) if (shaded(x, y)) ref.data[(y * W + x) * 4 + 3] = 0; }
  for (let y = 0; y < H; y++) {
    for (let x = 0; x < W; x++) {
      if (!opaque(ref, x, y)) continue;
      const foot = feet.findIndex(f => f(x, y));
      if (foot >= 0) { put(near[foot], x, y, ref, x, y); if (y < tops[foot] + 3) put(body, x, y, ref, x, y); }
      else if (isTail(x, y)) put(tail, x, y, ref, x, y);
      else put(body, x, y, ref, x, y);
    }
  }
  root(tail, ref, isTail, cfg.tail.into);

  const ground = [Math.round(W / 2), H - 1];
  const layers = [['walk-tail', 0, tail, cfg.tail.pivot], ['walk-body', 10, body, ground]];
  cfg.feet.forEach((poly, i) => {
    const pivot = [Math.round(poly.reduce((n, c) => n + c[0], 0) / poly.length), tops[i]];
    layers.push([`walk-foot${i}`, 20 + i, near[i], pivot]);
    if (cfg.far === undefined) return;
    const far = blank(W, H);
    for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) put(far, x + cfg.far, y - 1, near[i], x, y);
    for (let p = 0; p < far.data.length; p += 4) for (let c = 0; c < 3; c++) far.data[p + c] = Math.round(far.data[p + c] * 0.62);
    layers.push([`walk-far${i}`, 5 + i, far, [pivot[0] + cfg.far, pivot[1] - 1]]);
  });
  await Promise.all(layers.map(([id, , img]) => save(img, `${dir}/${id}.png`)));
  return layers.map(([id, z, , pivot]) => ({ ...part(id, z, [W, H], [0, 0], pivot, id === 'walk-body' ? null : 'walk-body', ground), view: 'walk' }));
}

const save = (img, path) => sharp(img.data, { raw: { width: img.w, height: img.h, channels: 4 } }).png().toFile(path);

for (const [stage, cfg] of Object.entries(STAGES)) {
  const ref = await read(`${pack}/${stage}/assembled_reference.png`), W = ref.w, H = ref.h;
  const isTail = inside(cfg.tail.poly), isFront = cfg.front ?? (() => false);
  const tail = blank(W, H), body = blank(W, H), front = blank(W, H), head = blank(W, H);
  for (let y = 0; y < H; y++) {
    for (let x = 0; x < W; x++) {
      if (!opaque(ref, x, y)) continue;
      if (isTail(x, y)) put(tail, x, y, ref, x, y);
      else if (isFront(x, y)) put(front, x, y, ref, x, y);
      else put(cfg.erase(x, y) ? head : body, x, y, ref, x, y);
    }
  }
  root(tail, ref, isTail, cfg.tail.into);
  despeck(front);
  despeck(body);
  // the head's lower edge is also left on the body, so no sky shows when the head lifts or slides
  for (let y = 0; y < H; y++) {
    for (let x = 0; x < W; x++) if (opaque(head, x, y) && [1, 2, 3, 4, 5].some(i => y + i < H && opaque(ref, x, y + i) && !cfg.erase(x, y + i))) put(body, x, y, head, x, y);
  }

  // every expression, lined up with the neutral one, gives its eyes and mouth to his own head
  const expression = name => read(`${pack}/${stage}/expressions/${name}.png`);
  const base = await expression('neutral');
  const heads = { neutral: head };
  for (const [role, name] of Object.entries(cfg.faces)) {
    if (role === 'neutral') continue;
    const face = await expression(name), [ox, oy] = align(base, face), out = { ...head, data: Buffer.from(head.data) };
    for (const [[tx, ty], [bx, by], [rx, ry]] of cfg.features) {
      for (let y = -ry; y <= ry; y++) {
        for (let x = -rx; x <= rx; x++) {
          if ((x / (rx + 0.5)) ** 2 + (y / (ry + 0.5)) ** 2 > 1 || !opaque(head, tx + x, ty + y)) continue;
          put(out, tx + x, ty + y, face, bx + x + ox, by + y + oy);
        }
      }
    }
    heads[role] = out;
  }

  const dir = `public/assets/bobr-rig/${stage}`;
  rmSync(dir, { recursive: true, force: true });
  mkdirSync(dir, { recursive: true });
  await Promise.all([save(tail, `${dir}/tail.png`), save(body, `${dir}/body.png`), save(front, `${dir}/front.png`), save(head, `${dir}/head.png`),
    ...Object.entries(heads).filter(([role]) => role !== 'neutral').map(([role, img]) => save(img, `${dir}/head@${role}.png`))]);

  const ground = [Math.round(W / 2), H - 1];
  const xs = [], ys = [];
  for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) if (opaque(head, x, y)) { xs.push(x); ys.push(y); }
  const left = Math.min(...xs), top = Math.min(...ys);
  const headPivot = [left + Math.round((Math.max(...xs) - left) * 0.45), top + Math.round((Math.max(...ys) - top) * 0.78)];
  const part = (id, z, size, origin, world, parent, floor = ground) => ({
    id, file: `${id}.png`, parent, z, size, origin, pivot: [world[0] - origin[0], world[1] - origin[1]], pivot_world: world,
    offset_from_parent_pivot: parent ? [world[0] - floor[0], world[1] - floor[1]] : null,
  });
  const walking = WALKS[stage] ? await walkParts(stage, WALKS[stage], dir, part) : [];
  writeFileSync(`src/domain/rig/data/${stage}.json`, `${JSON.stringify({
    stage, canvas: [W, H], ground_anchor: ground, faces: Object.keys(heads).filter(r => r !== 'neutral'),
    parts: [part('tail', 0, [W, H], [0, 0], cfg.tail.pivot, 'body'), part('body', 10, [W, H], [0, 0], ground, null),
      part('head', 20, [W, H], [0, 0], headPivot, 'body'), part('front', 30, [W, H], [0, 0], ground, 'body'), ...walking],
  }, null, 2)}\n`);
  console.log(stage, 'done');
}
