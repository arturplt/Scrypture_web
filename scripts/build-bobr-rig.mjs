// node scripts/build-bobr-rig.mjs && npm run pen:materials
// Body and portrait landmarks refer to the two registered art sheets. All brushes sample
// the destination grid directly. Hidden joint surfaces are drawn in full.
import { mkdirSync, writeFileSync, readdirSync, unlinkSync } from 'node:fs';
import sharp from 'sharp';

const sheet = await sharp('art/bobr/evolution.png').removeAlpha().raw().toBuffer();
const colours =
  '201624 43202a 622d29 823b26 9f4f2c c06a37 e78c48 ffaf61 fac386 ffe2b2 fff8e2 953f48 e97764 251d23 333527 53562e 7c7d2d abb038 e1c348 fda631 93551f 67505a 997572 c9a38f ead4bc 197576 52cfc2 b8fbe5'
    .split(' ')
    .map((s) => [...Buffer.from(s, 'hex'), 255]);
const nearest = (r, g, b) => {
  let best = Infinity,
    pick = 0;
  colours.forEach(([R, G, B], i) => {
    const d = (r - R) ** 2 + (g - G) ** 2 + (b - B) ** 2;
    if (d < best) {
      best = d;
      pick = i;
    }
  });
  return pick;
};
const gentle = await sharp('art/bobr/gentle.png').removeAlpha().raw().toBuffer();
// centre, chin, pixels per texel, outline, ear, near and far eye, nose
const portraits = {
  hatchling: [
    191,
    505,
    7.35,
    [72, 432, 120, 317, 268, 326, 330, 410, 322, 500, 233, 504, 158, 497, 90, 511],
    114,
    429,
    22,
    [187, 426, 17],
    [268, 406, 14],
    [245, 428],
  ],
  baby: [
    567,
    461,
    6.55,
    [441, 254, 709, 254, 709, 461, 606, 458, 539, 452, 448, 453],
    486,
    354,
    36,
    [567, 369, 18],
    [646, 358, 14],
    [624, 376],
  ],
  young: [
    924,
    419,
    6.65,
    [806, 209, 1073, 209, 1073, 419, 988, 411, 932, 419, 814, 418],
    851,
    320,
    36,
    [932, 333, 18],
    [1013, 316, 15],
    [992, 336],
  ],
  adult: [
    1361,
    332,
    6.25,
    [1234, 118, 1524, 118, 1524, 337, 1440, 333, 1365, 329, 1304, 311, 1242, 318],
    1276,
    215,
    37,
    [1363, 242, 20],
    [1456, 228, 16],
    [1430, 251],
  ],
  ancient: [
    1837,
    292,
    5.75,
    [1672, 61, 2010, 61, 2010, 270, 1961, 292, 1850, 307, 1765, 282, 1672, 279],
    1746,
    154,
    45,
    [1849, 187, 21],
    [1938, 173, 17],
    [1925, 198],
  ],
};
const stages = {
  // Body registration on the original sheet. Portraits use their own anchors.
  // width, height, left, pitch, centre, shoulder height, hip height, body radius, tail mask
  hatchling: [48, 50, 14, 5.6, 145, 596, 660, 78, null],
  baby: [56, 52, 250, 5.6, 420, 580, 637, 81, [257, 592, 338, 592, 369, 688, 360, 709, 260, 698]],
  young: [64, 60, 501, 6.6, 715, 503, 622, 78, [546, 521, 622, 521, 663, 615, 644, 680, 555, 655]],
  adult: [96, 88, 790, 5.65, 1100, 414, 607, 100, [865, 549, 969, 549, 1030, 688, 991, 708, 862, 696]],
  ancient: [128, 116, 1164, 5.18, 1502, 352, 583, 119, [1241, 513, 1347, 513, 1380, 614, 1342, 678, 1241, 671]],
};
const faces = ['blink', 'happy', 'open', 'curious', 'surprised', 'sad', 'sleep'];
function poly(points, x, y) {
  let hit = false;
  for (let i = 0, j = points.length - 2; i < points.length; j = i, i += 2) {
    const a = points[i],
      b = points[i + 1],
      c = points[j],
      d = points[j + 1];
    if (b > y !== d > y && x < ((c - a) * (y - b)) / (d - b) + a) hit = !hit;
  }
  return hit;
}
const round = Math.round;
for (const [stage, [w, h, left, k, c, shoulder, hip, r, tail]] of Object.entries(stages)) {
  const egg = stage === 'hatchling',
    old = stage === 'ancient',
    top = 716 - h * k;
  const dir = 'public/assets/bobr-rig/' + stage;
  mkdirSync(dir, { recursive: true });
  const parts = [],
    sprites = new Map();
  const grid = (x, y) => [round((x - left) / k - 0.5), round((y - top) / k - 0.5)];
  let buf;
  function part(id, parent, z, x, y, gear = false) {
    buf = Buffer.alloc(w * h * 4);
    sprites.set(id, buf);
    if (id.includes('@')) return;
    const pivot = grid(x, y);
    parts.push({ id, parent, z, pivot, pivot_world: pivot, size: [w, h], origin: [0, 0], file: id + '.png', gear, variants: [] });
  }
  function paint(fn) {
    for (let j = 0; j < h; j++)
      for (let i = 0; i < w; i++) {
        const v = fn(left + k * (i + 0.5), top + k * (j + 0.5));
        if (v !== undefined) buf.set(colours[v], (j * w + i) * 4);
      }
  }
  function cut(mask, keep = () => true) {
    paint((x, y) => {
      if (!poly(mask, x, y) || !keep(x, y)) return;
      const p = 3 * (round(y) * 1774 + round(x)),
        a = sheet[p],
        b = sheet[p + 1],
        d = sheet[p + 2];
      if (y > 694 && (b > a * 0.87 || (egg && (x < 93 || x > 194)))) return;
      if (d > a + 4 && d > b && b < 90) return;
      return nearest(a, b, d);
    });
  }
  function oval(x, y, rx, ry, tone, tilt = 0) {
    paint((u, v) => {
      const a = (u - x - (v - y) * tilt) / rx,
        b = (v - y) / ry,
        d = a * a + b * b;
      if (d > 1) return;
      if (typeof tone === 'number') return tone;
      return tone[
        Math.min(
          tone.length - 1,
          Math.max(0, round((tone.length - 1) * (0.68 - 0.24 * a - 0.34 * b - 0.32 * d - (d > 0.85 ? 0.26 : 0)))),
        )
      ];
    });
  }
  const fur = [2, 3, 4, 4, 5, 6],
    dark = [0, 1, 2, 3, 4],
    cream = [5, 6, 7, 8, 9],
    green = [13, 14, 15, 16, 17];
  const limb = (x, y, X, Y, radius, palette) => {
    // Capsule with a radial rim extending behind the neighbouring joint.
    paint((a, b) => {
      const dx = X - x,
        dy = Y - y,
        t = Math.max(0, Math.min(1, ((a - x) * dx + (b - y) * dy) / (dx * dx + dy * dy)));
      const u = (a - x - t * dx) / radius,
        v = (b - y - t * dy) / radius,
        d = u * u + v * v;
      if (d <= 1)
        return palette[
          Math.max(
            0,
            Math.min(palette.length - 1, round((0.72 - 0.3 * u - 0.3 * v - 0.27 * d - (d > 0.84 ? 0.23 : 0)) * (palette.length - 1))),
          )
        ];
    });
  };
  part('pelvis', null, 12, c, hip);
  oval(c, hip - 15, r, r * 0.77, fur);
  part('body', 'pelvis', 15, c, hip - 35);
  oval(c, (shoulder + hip) / 2, r, (hip - shoulder) / 2 + r * 0.48, fur);
  part('belly', 'body', 16, c + 25, shoulder);
  oval(c + r * 0.43, (shoulder + hip) / 2, r * 0.58, (hip - shoulder) / 2 + r * 0.41, cream);
  part('tail', 'pelvis', 1, c - r * 0.7, hip + 26);
  limb(c - r * 0.5, hip + (egg ? 0 : 25), c - r * (egg ? 1 : 1.44), hip + (egg ? 0 : 29), r * 0.31, dark);
  if (tail) {
    part('paddle', 'tail', 2, c - r * 1.36, hip + 26);
    cut(tail);
  }
  if (egg) {
    part('shell', 'pelvis', 33, c, 710);
    cut([48, 595, 74, 622, 92, 606, 111, 634, 143, 613, 156, 633, 181, 611, 195, 631, 222, 597, 248, 630, 240, 714, 48, 714]);
    part('shellBack', 'pelvis', 4, c, 630);
    oval(c, 643, 94, 63, cream);
  }
  if (stage === 'adult') {
    part('pack', 'body', 7, 1017, 437, true);
    cut([900, 418, 1023, 412, 1017, 536, 992, 540, 971, 572, 898, 561]);
    part('bedroll', 'pack', 8, 968, 415, true);
    cut([905, 320, 990, 315, 1022, 385, 1001, 419, 900, 430]);
    part('scarf', 'body', 32, 1100, 400, true);
    cut([993, 389, 1110, 374, 1200, 384, 1213, 444, 1174, 462, 1151, 451, 1145, 550, 1095, 554, 1093, 457, 1060, 438, 1005, 445]);
    part('pouch', 'pelvis', 24, 1016, 548, true);
    cut([976, 553, 1011, 528, 1056, 532, 1054, 609, 982, 616]);
  }
  if (stage === 'young') {
    part('strap', 'body', 20, 773, 506, true);
    limb(773, 506, 675, 584, 10, green);
    part('satchel', 'strap', 23, 685, 566, true);
    cut([629, 548, 680, 563, 727, 563, 723, 632, 632, 635]);
  }
  if (old) {
    part('robe', 'body', 22, c, shoulder, true);
    oval(c, 487, 136, 170, green);
    // Folds taper into the woven hem behind the moving sleeve.
    for (let j = 0; j < 3; j++) limb(1432 + j * 29, 459, 1396 + j * 38, 614, 18, [14, 15, 15, 16]);
    cut(
      [1362, 328, 1506, 299, 1610, 367, 1626, 527, 1664, 678, 1531, 683, 1500, 655, 1321, 693, 1372, 534, 1341, 414],
      (x, y) => y > 580 || x > 1525 || y < 413 || x < 1378,
    );

    // Flared front panel and embroidered edge cover the hidden shoulder seam.
    paint((x, y) => {
      const hem = 635 - (x - 1370) * 0.48;
      if (x < 1380 - (y - 455) * 0.18 || x > 1526 || y < 446 || y > hem) return;
      const pleat = (x + 0.19 * y) % 45;
      if (hem - y < 6) return 20;
      if (hem - y < 12) return 19;
      if (hem - y < 22 && Math.abs((x % 24) - 12) < 6) return 18;
      if (y < 480) return 14;
      return pleat < 7 ? 14 : pleat < 19 ? 16 : 15;
    });
    part('staff', 'pelvis', 26, 1682, 706, true);
    limb(1682, 702, 1695, 282, 12, dark);
    cut([1634, 131, 1750, 131, 1750, 310, 1669, 342, 1665, 284, 1634, 260], (x, y) => x > 1650 || y < 224);
  }
  for (const [s, sign] of [
    ['near', -1],
    ['back', 1],
  ]) {
    const near = sign < 0,
      z = egg ? 48 : near ? 34 : 27;
    const x = c + sign * r * 0.56,
      ankle = 668;
    if (!egg) {
      part(s + 'Thigh', 'pelvis', near ? 18 : 9, x, hip - 19);
      limb(x, hip - 19, x + 8, (hip + ankle) / 2, r * 0.39, near ? fur : [1, 2, 3, 4, 5]);
      part(s + 'Shin', s + 'Thigh', near ? 17 : 8, x + 8, (hip + ankle) / 2);
      limb(x + 8, (hip + ankle) / 2, x, ankle, r * 0.25, near ? fur : [1, 2, 3, 4, 5]);
      for (const variant of ['', '@toe', '@lift']) {
        part(s + '-foot' + variant, s + 'Shin', near ? 19 : 10, x, ankle);
        const yy = variant === '@toe' ? 681 : variant === '@lift' ? 688 : 692;
        oval(x + 10, yy, r * 0.47, 23, near ? [1, 2, 3, 4, 5] : [1, 2, 3, 4]);
        for (let i = 0; i < 3; i++)
          oval(x + r * (0.07 + i * 0.17), variant === '@lift' ? 694 - i * 6 : 699 - i * 2, r * 0.14, 14, dark);
      }
    }
    const ax = c + sign * r * (egg ? 0.51 : 0.72),
      ay = shoulder + (stage === 'baby' ? 4 : 18),
      ex = ax - 8,
      ey = ay + (egg ? 8 : r * 0.54);
    const px = old && !near ? 1682 : ex + (egg ? (near ? 24 : 0) : near ? r * 0.5 : r * 0.32),
      py = egg ? 623 : ey + (near ? 0 : 5);
    part(s + 'Arm', 'body', z, ax, ay);
    limb(ax, ay, ex, ey, r * 0.34, near ? fur : [1, 2, 3, 4, 5]);
    part(s + 'Forearm', s + 'Arm', z + 1, ex, ey);
    limb(ex, ey, px, py, r * 0.285, near ? fur : [1, 2, 3, 4, 5]);
    if (old) {
      part(s + 'Sleeve', s + 'Arm', z + 1, ax, ay, true);
      limb(ax, ay, ex, ey, 45, green);
      part(s + 'Cuff', s + 'Forearm', z + 2, ex, ey, true);
      limb(ex - 8, ey, px - 23, py, 45, green);
      oval(px - 25, py, 9, 41, [3, 19, 18]);
      for (const j of [-1, 0, 1]) oval(px - 42, py + j * 19, 5, 6, 19);
    }
    for (const v of ['', '@open', '@grip', '@point', '@wave', '@closed']) {
      part(s + 'Paw' + v, s + 'Forearm', z + 3, px, py);
      const spread = v === '@wave' || v === '@open';
      oval(px, py, r * 0.28, r * 0.255, near ? [1, 2, 3, 4, 5] : [1, 2, 3, 4]);
      if (v)
        for (let i = -1; i <= 1; i++) {
          const len = (spread ? 0.3 : v === '@point' && i === -1 ? 0.45 : v === '@closed' ? 0.09 : 0.17) * r;
          oval(px + len, py + i * r * (spread ? 0.22 : 0.145), r * 0.14, r * 0.113, near ? fur : [1, 2, 3, 4, 5]);
        }
      if (!v) {
        for (const dx of [-0.1, 0.07]) oval(px + r * dx, py + r * 0.13, r * 0.077, r * 0.091, [2, 3, 4, 5]);
      }
      if (v === '@grip') oval(px + 6, py - 10, r * 0.17, r * 0.11, fur);
    }
  }
  // Register each portrait by its chin. All facial landmarks are in the
  // gentle sheet's coordinates and share the same native sampling grid.
  const [anchor, chin, pitch, mask, earX, earY, earR, nearEye, farEye, snout] = portraits[stage];
  const ox = Math.round((c - left) / k),
    oy = Math.round((shoulder - top) / k) + (egg ? 1 : 0);
  const point = (x, y) => [ox + round((x - anchor) / pitch), oy + round((y - chin) / pitch)];
  const source = (i, j) => [anchor + (i - ox) * pitch, chin + (j - oy) * pitch];
  function layer(id, parent, z, x, y, gear = false) {
    const [i, j] = point(x, y);
    part(id, parent, z, left + (i + 0.5) * k, top + (j + 0.5) * k, gear);
  }
  function ink(x, y, tone) {
    if (x >= 0 && x < w && y >= 0 && y < h) buf.set(colours[tone], (y * w + x) * 4);
  }
  function stamp(x, y, rows, tones) {
    rows.forEach((row, j) =>
      [...row].forEach((p, i) => {
        if (p !== '.') ink(x + i, y + j, tones[p]);
      }),
    );
  }
  function sample(keep) {
    for (let j = 0; j < h; j++)
      for (let i = 0; i < w; i++) {
        const [x, y] = source(i, j);
        if (!keep(x, y)) continue;
        const p = (round(y) * 2172 + round(x)) * 3;
        const [a, b, d] = gentle.subarray(p, p + 3);
        if (d > a && d > b && b < 95) continue;
        if (old && x > 1960 && y < 198) continue;
        ink(i, j, nearest(a, b, d));
      }
  }
  const [ex, ey, er] = nearEye,
    [fx, fy, fr] = farEye,
    [nx, ny] = snout;
  const [noseX, noseY] = point(nx, ny + pitch * 1.75);
  const inEar = (x, y) => ((x - earX) / earR) ** 2 + ((y - earY) / earR) ** 2;
  const inCap = (x, y) =>
    egg && poly([60, 284, 301, 284, 291, 366, 251, 339, 226, 358, 194, 350, 181, 383, 153, 376, 118, 418, 94, 414, 72, 446], x, y);
  const faceMask = (x, y) => poly(mask, x, y) && !inCap(x, y);
  part('head', 'body', 40, c, shoulder - 12);
  sample((x, y) => faceMask(x, y) && inEar(x, y) > 0.85);
  // Underpaint eye sockets, teeth and the bridge of the old glasses.
  for (let j = 0; j < h; j++)
    for (let i = 0; i < w; i++) {
      const [x, y] = source(i, j);
      if (!faceMask(x, y)) continue;
      if (inEar(x, y) <= 1 && x > earX) ink(i, j, 4);
      if (
        [
          [ex, ey, er],
          [fx, fy, fr],
        ].some(([a, b, r]) => Math.hypot(x - a, y - b) < r + 5)
      )
        ink(i, j, y > ey + er * 0.85 ? 8 : 5);
      if (old && x > 1798 && y > 179 && y < 229 && x < 1986 && buf[(j * w + i) * 4 + 3]) ink(i, j, y < 204 ? 5 : 9);
      if (Math.abs(x - nx) < pitch * 5 && y > ny - pitch * 1.3 && y < ny + pitch * 4) ink(i, j, old ? 9 : 8);
      if (Math.abs(i - noseX) <= 4 && j >= noseY + 1 && j <= noseY + 7) ink(i, j, old ? 9 : 8);
    }
  if (old) {
    layer('beard', 'head', 43, 1900, 282);
    sample((x, y) => poly([1790, 255, 1910, 274, 1998, 245, 2006, 308, 1964, 387, 1941, 404, 1908, 369, 1803, 299], x, y));
  }
  if (!egg) {
    part('head@profile');
    sprites.get('head').copy(buf);
    // Narrow the far cheek and carry the same muzzle into the side view.
    for (let j = 0; j < h; j++)
      for (let i = noseX + 4; i < w; i++) {
        const [x, y] = source(i, j);
        if (y < ny + 4 && x > fx - fr * 0.7 && buf[(j * w + i) * 4 + 3]) {
          if (x > fx + fr * 0.3 + Math.max(0, y - fy) * 0.64) buf.fill(0, (j * w + i) * 4, (j * w + i + 1) * 4);
          else if (y > fy - fr * 1.4) ink(i, j, 5);
        }
      }
    part('head@rear');
    const [cx, cy] = point(anchor, ey);
    oval(left + (cx + 0.5) * k, top + (cy + 0.5) * k, r * 1.14, r * 0.94, fur);
    sample((x, y) => faceMask(x, y) && y < ey - er * 2 && x < fx - fr);
  } else {
    layer('cap', 'head', 42, 177, 361);
    sample(inCap);
  }
  layer('ear', 'head', 41, earX + earR * 0.5, earY + earR * 0.4);
  sample((x, y) => inEar(x, y) < 1.05 && !inCap(x, y));
  layer('earBack', 'head', 38, fx - 12, fy - 30);
  const [bx, by] = point(fx - 13, fy - fr * 2.25);
  oval(left + (bx + 0.5) * k, top + (by + 0.5) * k, ((earR * k) / pitch) * 0.85, ((earR * k) / pitch) * 0.82, dark);
  // Hand-placed glints and lower reflected light, even at four pixels wide.
  for (const [id, x, y, radius] of [
    ['eye', ex, ey, er],
    ['eyeBack', fx, fy, fr],
  ]) {
    const [u, v] = point(x, y);
    const size = Math.max(4, Math.min(8, round((2 * radius) / pitch) + 1));
    for (const face of ['neutral', ...faces, 'turnHalf', 'turnFull']) {
      layer(id + (face === 'neutral' ? '' : '@' + face), 'head', 44, x, y);
      // Change the width first, then the height. Each sprite keeps the same eye pivot.
      const turning = face === 'turnHalf' || face === 'turnFull';
      const n = turning ? size + (id === 'eye' ? -1 : 1) : face === 'surprised' ? size + 1 : size;
      const start = u - Math.floor(n / 2);
      if (['blink', 'sleep', 'happy'].includes(face)) {
        for (let a = 0; a < n; a++) {
          const edge = a === 0 || a === n - 1;
          ink(start + a, v + (edge ? (face === 'happy' ? 1 : -1) : 0), edge ? 3 : 1);
          if (a > 0 && a < n - 1 && face !== 'happy') ink(start + a, v - 1, 7);
          if (!edge && n >= 6 && face === 'happy') ink(start + a, v + 1, 2);
        }
      } else {
        const bottom = face === 'turnHalf' ? size : face === 'sad' ? n - 1 : n;
        for (let b = 0; b < bottom; b++)
          for (let a = 0; a < n; a++) {
            const d = ((a + 0.5 - n / 2) / (n / 2)) ** 2 + ((b + 0.5 - bottom / 2) / (bottom / 2)) ** 2;
            // The rim on a 6×7 oval would make it larger than the full 7×7 eye.
            if (d > (face === 'turnHalf' ? 1 : 1.06)) continue;
            ink(start + a, v + b - Math.floor(n / 2), d > 0.76 ? 1 : b >= bottom - 2 ? 3 : b === 0 ? 1 : 0);
          }
        const gx = start + Math.floor(n * 0.56),
          gy = v - Math.floor(n / 2) + 1;
        ink(gx, gy, 10);
        if (n >= 6) ink(gx - 1, gy, 10);
        if (n >= 5) ink(gx, gy + 1, 9);
        if (n >= 7) ink(gx - 1, gy + 1, 10);
        if (face === 'curious' || face === 'sad') {
          for (let a = 0; a < n - 1; a++)
            ink(start + a, v - Math.floor(n / 2) - 2 - (face === 'sad' ? (a < n / 2 === (id === 'eyeBack') ? 1 : 0) : 1), old ? 9 : 2);
        }
      }
    }
  }
  // Two peach cheek clusters below the eyes, clear of the eyelids.
  for (const id of egg ? ['head'] : ['head', 'head@profile']) {
    buf = sprites.get(id);
    const [u, v] = point(ex, ey);
    stamp(u - 6, v + 3, ['.hhh.', 'ppppp', '.ppp.'], { h: 7, p: 12 });
    if (id === 'head') {
      const [a, b] = point(fx, fy);
      for (let i = 1; i <= 3; i++) if (buf[((b + 3) * w + a + i) * 4 + 3]) ink(a + i, b + 3, 12);
    }
  }
  // One snout owns the nose, smile and incisors so there is never a
  // second set of teeth under an open mouth.
  for (const face of ['neutral', ...faces, 'yawnHalf', 'yawnWide']) {
    layer('mouth' + (face === 'neutral' ? '' : '@' + face), 'head', 46, nx, ny + 12);
    const open = face === 'open' || face === 'happy' || face === 'surprised';
    const big = old || stage === 'adult';
    const palette = { a: old ? 9 : 8, b: 1, c: 3, d: 9, e: 8, t: 10, p: 12, h: 7, s: 2, k: 0 };
    const rows = big
      ? [
          '....skkks....',
          '..ddkhsskdd..',
          '.ddddkkkdddd.',
          '.dddddcddddd.',
          '.cdddbbbdddc.',
          open ? '..bbbbbbbbb..' : '..cccdddccc..',
          open ? '...bbttetbb..' : '....cttetc...',
          open ? '....bpppb....' : '.....tttt....',
          open ? '.....bbb.....' : '.............',
        ]
      : [
          '...dkkkd..',
          '.ddkhskdd.',
          '.dddkkddd.',
          '.cddbbddc.',
          open ? '..bbbbbb..' : '..ccddcc..',
          open ? '...bttb...' : '...cttec..',
          open ? '...bppb...' : '....tte...',
        ];
    // The jaw drops below the incisors while the nose stays anchored.
    if (face === 'yawnHalf' || face === 'yawnWide') {
      const wide = face === 'yawnWide';
      rows.splice(big ? 4 : 3);
      if (big) {
        rows.push('....dbbbd....', '...dbtttbd...', '..dbktttkbd..');
        if (wide) rows.push('..dbkkkkkbd..', '..dbkkkkkbd..', '..dbkkkkkbd..');
        rows.push('..dbkpppkbd..', '...bpppppb...', '...dbbbbbd...', '.....eee.....');
      } else {
        rows.push('...dbbd...', '..dbttbd..', '.dbkttkbd.');
        if (wide) rows.push('.dbkkkkbd.', '.dbkkkkbd.');
        rows.push('.dbkppkbd.', '..bppppb..', '..dbbbbd..', '....ee....');
      }
    }
    if (face === 'sleep' || face === 'sad') {
      rows.splice(big ? 4 : 3);
      rows.push(big ? '....cccc.....' : '...cccc...');
    }
    stamp(noseX - (big ? 6 : 5), noseY - 1, rows, palette);
  }
  if (old) {
    layer('glasses', 'head', 47, 1900, 195, true);
    for (const [x, y] of [nearEye, farEye]) {
      const [u, v] = point(x, y);
      for (let j = -6; j <= 6; j++)
        for (let i = -6; i <= 6; i++) if (Math.abs(Math.hypot(i, j) - 5.4) < 0.57) ink(u + i, v + j, j < 0 ? 18 : 20);
    }
    const [a, b] = point(ex, ey),
      [d, e] = point(fx, fy);
    for (let i = a + 5; i <= d - 5; i++) ink(i, round(b + ((e - b) * (i - a)) / (d - a)), 19);
  }
  for (const [id, colour] of [
    ['berry', 11],
    ['stick', 3],
    ['book', 15],
    ['stone', 21],
    ['lens', 0],
  ]) {
    const [ix, iy] = parts.find((p) => p.id === 'nearPaw').pivot;
    const x = left + (ix + 0.5) * k,
      y = top + (iy + 0.5) * k;
    part(id, 'nearPaw', 49, x, y, true);
    if (id === 'berry') {
      oval(x + 8, y - 15, 16, 16, [1, 11, 12]);
      oval(x + 13, y - 28, 9, 6, 17);
    }
    if (id === 'stick') limb(x - 29, y + 27, x + 53, y - 60, 9, [1, colour, 5]);
    if (id === 'stone') oval(x + 14, y - 18, 24, 18, [0, colour, 22, 23]);
    if (id === 'book')
      paint((u, v) =>
        Math.abs(u - x - 20) < 44 && Math.abs(v - y + 15) < 32
          ? Math.abs(u - x - 20) < 4
            ? 1
            : Math.abs(v - y + 15) > 25
              ? colour
              : 9
          : undefined,
      );
    if (id === 'lens')
      for (const dx of [-12, 25]) {
        oval(x + dx, y - 8, 21, 22, colour);
        oval(x + dx, y - 8, 15, 16, [0, 25, 26]);
      }
  }
  // Walking uses the same joints as the upright rig. Draw the foreshortened
  // limbs and horizontal coat around their existing integer pivots.
  if (!egg) {
    const gaitPart = (id, draw) => {
      const [ax, ay] = parts.find((p) => p.id === id).pivot;
      part(id + '@stride');
      const scale = w / 96;
      const spot = (x, y, rx, ry, ramp, lean = 0) =>
        oval(left + (ax + 0.5 + x * scale) * k, top + (ay + 0.5 + y * scale) * k, rx * scale * k, ry * scale * k, ramp, lean);
      draw(spot, ax, ay, scale);
    };
    gaitPart('pelvis', (spot) => spot(0, 0, 17, 16, fur));
    gaitPart('body', (spot) => {
      spot(0, 0, 29, 17, fur, 0.13);
      spot(-5, -4, 23, 14, fur, 0.13);
      spot(9, 4, 17, 11, [3, 4, 4, 5, 5]);
      for (const x of [-12, -9, -4, 6]) spot(x, -12 + (Math.abs(x) % 4), 1, 2, 6, 0.65);
    });
    gaitPart('belly', (spot) => spot(0, 0, 17, 8, cream, -0.38));
    gaitPart('tail', (spot) => spot(0, 0, 8, 6, dark, -0.65));
    gaitPart('paddle', (spot, ax, ay, s) => {
      // Broad, flat paddle. The bottom two rows stay in contact with the ground.
      const span = Math.round(14 * s),
        depth = Math.round(5 * s),
        step = Math.max(4, Math.round(7 * s));
      for (let x = -span; x <= span; x++)
        for (let y = -depth - 4; y <= depth; y++) {
          const u = x / span,
            v = (y + Math.max(0, u) * 3 * s) / depth;
          const d = u * u + v * v;
          if (d > 1.04) continue;
          const cross = (x + 2 * y) % step === 0 || (x - 2 * y) % step === 0;
          ink(ax + x, ay + y, d > 0.85 || v > 0.6 ? 1 : cross ? 2 : v < -0.32 ? 4 : 3);
        }
    });
    for (const side of ['near', 'back']) {
      const coat = side === 'near' ? fur : [1, 2, 2, 3, 4];
      gaitPart(side + 'Thigh', (spot) => spot(0, 1, 10, 11, coat, 0.2));
      gaitPart(side + 'Arm', (spot) => spot(0, 3, 7, 9, coat, -0.18));
      gaitPart(side + 'Forearm', (spot) => spot(0, 3, 4.8, 7, coat, 0.3));
      gaitPart(side + 'Paw', (spot, ax, ay, s) => {
        spot(1, -3, 6, 3.6, side === 'near' ? dark : [0, 1, 2, 3]);
        for (let j = 0; j < 3; j++) {
          const x = ax + round((j * 2.5 - 1) * s);
          ink(x, ay, 1);
          ink(x, ay - 1, side === 'near' ? 4 : 2);
        }
      });
    }
    if (stage === 'adult')
      gaitPart('scarf', (spot) => {
        spot(0, 0, 8, 14, [14, 15, 16, 17], -0.4);
        spot(0, 6, 7, 3, [15, 16, 17], 0.25);
      });
    if (old) {
      gaitPart('robe', (spot, ax, ay, s) => {
        // Short riding cloak, gathered at the shoulder and swept over the haunch.
        for (let j = -round(16 * s); j <= round(12 * s); j++)
          for (let i = -round(24 * s); i <= round(23 * s); i++) {
            const x = i / s,
              y = j / s,
              fold = (x + 25 + y * 0.35) % 8;
            const hem = 7 - 0.29 * x - Math.abs(fold - 4) * 0.36 - y;
            if (y < -16 + (x - 1) ** 2 * 0.018 || x < -20 - y * 0.38 || x > 22 - y * 0.23 || hem < 0) continue;
            ink(
              ax + i,
              ay + j,
              hem < 1 ? 13 : hem < 2 ? 18 : hem < 4 ? 14 : fold < 1.6 ? 14 : fold < 3 ? 15 : y < -9 ? 17 : fold < 6 ? 16 : 15,
            );
          }
        spot(13, -7, 5, 5, [13, 14, 18, 19]);
        spot(13, -7, 2, 2, 19);
      });
      gaitPart('beard', (spot) => spot(0, 0, 10, 7, [22, 23, 24, 9, 10], -0.25));
    }
  }
  for (const p of parts) {
    const parent = parts.find((a) => a.id === p.parent);
    if (p.parent && !parent) throw Error(p.parent);
    if (['berry', 'stick', 'book', 'stone', 'lens'].includes(p.id)) p.prop = true;
    p.offset_from_parent_pivot = parent ? p.pivot.map((v, i) => v - parent.pivot[i]) : null;
    p.variants = [...sprites.keys()].filter((key) => key.startsWith(p.id + '@')).map((key) => key.split('@')[1]);
  }
  for (const [id, data] of sprites) {
    if (!data.some(Boolean)) throw Error(stage + ' ' + id);
    await sharp(data, { raw: { width: w, height: h, channels: 4 } })
      .png()
      .toFile(dir + '/' + id + '.png');
  }
  const json = 'src/domain/rig/data/' + stage + '.json';
  writeFileSync(
    json,
    JSON.stringify({ stage, canvas: [w, h], ground_anchor: [Math.floor(w / 2), h - 1], faces, parts }, null, 2) + '\n',
  );
  for (const name of readdirSync(dir))
    if (!sprites.has(name.slice(0, -4)) && /^(head@|walk-|front\.png)/.test(name)) unlinkSync(dir + '/' + name);
  console.log(stage, parts.length, sprites.size);
}
