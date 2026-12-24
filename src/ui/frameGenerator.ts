// A recipe fits in the existing theme name, including space for hue and corner overrides.
export interface FrameRecipe {
  rail: string; trim: string; jewel: string;
  cut: number; accent: number; ornament: number; light: number; relief: number;
}
export const recipeName = (r: FrameRecipe) =>
  'f1-' + [r.rail, r.trim, r.jewel].map(c => c.slice(1)).join('') + [r.cut, r.accent, r.ornament, r.light, r.relief].join('');

export function readRecipe(name: string): FrameRecipe | undefined {
  const m = /^f1-([\da-f]{6})([\da-f]{6})([\da-f]{6})([0-2])([0-2])([0-3])([0-7])([0-5])$/i.exec(name);
  if (m) return { rail: '#' + m[1], trim: '#' + m[2], jewel: '#' + m[3],
    cut: +m[4], accent: +m[5], ornament: +m[6], light: +m[7], relief: +m[8] };
}

export const designs: FrameRecipe[] = [
  { rail: '#425168', trim: '#e2aa55', jewel: '#45dfcf', cut: 1, accent: 1, ornament: 1, light: 7, relief: 4 },
  { rail: '#38645a', trim: '#acbe76', jewel: '#ffca67', cut: 2, accent: 2, ornament: 2, light: 7, relief: 3 },
  { rail: '#784237', trim: '#e39255', jewel: '#96caff', cut: 0, accent: 1, ornament: 3, light: 7, relief: 5 },
];

// Corner motifs, reflected before lighting. Ink, metal, raised metal, stone and glint.
const motifs = [
  [],
  ['.....+.....','....+M+....','...+M#M+...','..+M#j#M+..','.+M#*jj#M+.','+M#jjjjj#M+',
    '.+M#jjj#M+.','..+M#j#M+..','...+M#M+...','....+M+....','.....+.....'],
  ['..++++++...','.+MM+...+..','+M*+.....+.','+M+...+..+.','++...+M+.+.','+...+MjM+..',
    '+..+Mj*+...','+...+M+.+..','.+...+..+..','..+++....++','.........+.'],
  ['+++++++++++','+M#######M+','+#+++++++#+','+#+.....+#+','+#+..j..+#+','+#+.j*j.+#+',
    '+#+..j..+#+','+#+.....+#+','+#+++++++#+','+M#######M+','+++++++++++'],
];
const side = 48;
const rgb = (hex: string) => [1, 3, 5].map(i => parseInt(hex.slice(i, i + 2), 16));
const heights = [1, 3, 4, 3, 3, 3, 3, 3, 2, 1, 0];
const tones = [.24, .78, 1, .54, .98, 1, 1, .81, .46, .84, .18];

export function drawRecipe(r: FrameRecipe, weathered = false, edge = 'repeat') {
  const color = new Uint8ClampedArray(side * side * 4);
  const normals = new Uint8ClampedArray(color.length);
  const z = new Int8Array(side * side);
  const rail = rgb(r.rail), trim = rgb(r.trim), jewel = rgb(r.jewel);
  const motif = motifs[r.ornament];
  for (let y = 0; y < side; y++) for (let x = 0; x < side; x++) {
    const a = Math.min(x, 47 - x), b = Math.min(y, 47 - y), i = y * side + x;
    const d = Math.min(a, b, a + b - r.cut * 4);
    if (d < 0) continue;
    const line = d === 2 || d === 9;
    let pigment = line && r.accent ? trim : rail;
    let tone = tones[d] ?? .34, height = heights[d] ?? 0;
    if (weathered && d > 10) tone += ((a * 17 + b * 13 + a * b) % 7 - 3) * .009;
    const along = a > b ? x : y;
    const phase = edge === 'mirror' ? Math.max(a, b) : along;
    const stud = edge === 'random' ? [18, 23, 29].includes(along) : phase % 8 === 3;
    if (r.accent === 2 && d === 5 && (edge === 'stretch' ? Math.max(a, b) === 14 : Math.max(a, b) >= 16 && stud)) {
      pigment = trim; tone = 1.15; height = 5;
    }
    const mark = motif[b - 3]?.[a - 3];
    if (mark && mark !== '.') {
      pigment = mark === 'j' || mark === '*' ? jewel : trim;
      height = mark === '#' ? 1 : mark === '+' ? 4 : mark === 'M' ? 5 : 7;
      tone = mark === '#' ? .23 : mark === '*' ? 1.5 : mark === '+' ? .78 : 1;
    }
    z[i] = height;
    for (let k = 0; k < 3; k++) color[4*i+k] = pigment[k] * tone + (tone > 1 ? 60 * (tone - 1) : 0);
    color[4*i+3] = 255;
  }

  // Central differences in screen coordinates (+Y down). Quantise the light into pixel-art bands.
  const angle = r.light * Math.PI / 4 - Math.PI / 2;
  const lx = Math.cos(angle), ly = Math.sin(angle);
  for (let i = 0; i < z.length; i++) {
    const p = 4*i;
    if (!color[p+3]) continue;
    const nx = ((i % side ? z[i-1] : 0) - (i % side === 47 ? 0 : z[i+1])) * .42;
    const ny = ((z[i-side] || 0) - (z[i+side] || 0)) * .42;
    const len = Math.hypot(nx, ny, 1);
    normals.set([128 + 127*nx/len, 128 + 127*ny/len, 128 + 127/len, 255], p);
    const light = Math.round(6 * (nx*lx + ny*ly) / len) * r.relief / 42;
    for (let k = 0; k < 3; k++) color[p+k] = color[p+k] * (1 + light) + Math.max(0, light) * 49;
  }
  return { color, normals };
}

// Only encode on a cache miss. All instances share the same CSS image, with no animation loop.
const images = new Map<string, string>();
export function generatedUrl(name: string, edge: string, center: string, normal = false) {
  if (!name.startsWith('f1-')) return;
  const key = [name, edge, center, normal].join('/');
  const cached = images.get(key);
  if (cached) return cached;
  const recipe = readRecipe(name);
  if (!recipe || typeof document === 'undefined') return;
  const maps = drawRecipe(recipe, center === 'random' && (edge === 'mirror' || edge === 'random'), edge);
  const canvas = document.createElement('canvas');
  canvas.width = canvas.height = side;
  canvas.getContext('2d')!.putImageData(new ImageData(normal ? maps.normals : maps.color, side, side), 0, 0);
  const url = canvas.toDataURL();
  if (images.size >= 48) images.delete(images.keys().next().value!);
  images.set(key, url);
  return url;
}
