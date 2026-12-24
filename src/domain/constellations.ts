// Real bright stars (J2000 right ascension in hours, declination in degrees,
// apparent magnitude) grouped into the constellations visible from central
// Europe, plus a few lone bright stars. The sky is projected for a real
// observer and moment, so the figures turn through the night and the seasons.
export interface Star { name: string; ra: number; dec: number; mag: number }
export interface Constellation { name: string; stars: Star[]; /** index pairs into stars */ lines: [number, number][] }
const s = (name: string, ra: number, dec: number, mag: number): Star => ({ name, ra, dec, mag });

export const CONSTELLATIONS: Constellation[] = [
  {
    name: 'Ursa Major',
    stars: [s('Dubhe', 11.062, 61.75, 1.8), s('Merak', 11.031, 56.38, 2.3), s('Phecda', 11.897, 53.69, 2.4), s('Megrez', 12.257, 57.03, 3.3), s('Alioth', 12.9, 55.96, 1.8), s('Mizar', 13.399, 54.93, 2.2), s('Alkaid', 13.792, 49.31, 1.9)],
    lines: [[0, 1], [1, 2], [2, 3], [3, 0], [3, 4], [4, 5], [5, 6]],
  },
  {
    name: 'Ursa Minor',
    stars: [s('Polaris', 2.53, 89.26, 2), s('Yildun', 17.537, 86.59, 4.4), s('Epsilon UMi', 16.766, 82.04, 4.2), s('Zeta UMi', 15.734, 77.79, 4.3), s('Eta UMi', 16.292, 75.76, 5), s('Pherkad', 15.345, 71.83, 3), s('Kochab', 14.845, 74.16, 2.1)],
    lines: [[0, 1], [1, 2], [2, 3], [3, 4], [4, 5], [5, 6], [6, 3]],
  },
  {
    name: 'Cassiopeia',
    stars: [s('Caph', 0.153, 59.15, 2.3), s('Schedar', 0.675, 56.54, 2.2), s('Navi', 0.945, 60.72, 2.5), s('Ruchbah', 1.43, 60.24, 2.7), s('Segin', 1.907, 63.67, 3.4)],
    lines: [[0, 1], [1, 2], [2, 3], [3, 4]],
  },
  {
    name: 'Draco',
    stars: [s('Eltanin', 17.943, 51.49, 2.2), s('Rastaban', 17.507, 52.3, 2.8), s('Nu Dra', 17.536, 55.17, 4.9), s('Grumium', 17.892, 56.87, 3.7)],
    lines: [[0, 1], [1, 2], [2, 3], [3, 0]],
  },
  {
    name: 'Orion',
    stars: [s('Betelgeuse', 5.919, 7.41, 0.5), s('Rigel', 5.242, -8.2, 0.1), s('Bellatrix', 5.419, 6.35, 1.6), s('Mintaka', 5.533, -0.3, 2.2), s('Alnilam', 5.604, -1.2, 1.7), s('Alnitak', 5.679, -1.94, 1.7), s('Saiph', 5.796, -9.67, 2.1), s('Meissa', 5.586, 9.93, 3.5)],
    lines: [[7, 0], [7, 2], [0, 5], [2, 3], [3, 4], [4, 5], [5, 6], [3, 1]],
  },
  {
    name: 'Cygnus',
    stars: [s('Deneb', 20.69, 45.28, 1.3), s('Sadr', 20.37, 40.26, 2.2), s('Albireo', 19.512, 27.96, 3.1), s('Gienah', 20.77, 33.97, 2.5), s('Delta Cyg', 19.75, 45.13, 2.9)],
    lines: [[0, 1], [1, 2], [4, 1], [1, 3]],
  },
  {
    name: 'Lyra',
    stars: [s('Vega', 18.616, 38.78, 0), s('Zeta Lyr', 18.746, 37.6, 4.3), s('Sheliak', 18.835, 33.36, 3.5), s('Sulafat', 18.982, 32.69, 3.3), s('Delta Lyr', 18.908, 36.9, 4.2)],
    lines: [[0, 1], [1, 2], [2, 3], [3, 4], [4, 1]],
  },
  {
    name: 'Aquila',
    stars: [s('Altair', 19.846, 8.87, 0.8), s('Tarazed', 19.771, 10.61, 2.7), s('Alshain', 19.922, 6.41, 3.7), s('Delta Aql', 19.425, 3.11, 3.4), s('Zeta Aql', 19.09, 13.86, 3), s('Theta Aql', 20.188, -0.82, 3.2)],
    lines: [[1, 0], [0, 2], [0, 3], [1, 4], [3, 5]],
  },
  {
    name: 'Leo',
    stars: [s('Regulus', 10.14, 11.97, 1.4), s('Eta Leo', 10.122, 16.76, 3.5), s('Algieba', 10.333, 19.84, 2.1), s('Adhafera', 10.278, 23.42, 3.4), s('Zosma', 11.235, 20.52, 2.6), s('Denebola', 11.818, 14.57, 2.1), s('Chertan', 11.237, 15.43, 3.3)],
    lines: [[0, 1], [1, 2], [2, 3], [2, 4], [4, 5], [5, 6], [6, 4], [6, 0]],
  },
  {
    name: 'Gemini',
    stars: [s('Castor', 7.577, 31.89, 1.6), s('Pollux', 7.755, 28.03, 1.1), s('Alhena', 6.629, 16.4, 1.9), s('Mebsuta', 6.732, 25.13, 3), s('Tejat', 6.383, 22.51, 2.9), s('Wasat', 7.335, 21.98, 3.5)],
    lines: [[0, 3], [3, 4], [1, 5], [5, 2]],
  },
  {
    name: 'Taurus',
    stars: [s('Aldebaran', 4.599, 16.51, 0.9), s('Elnath', 5.438, 28.61, 1.7), s('Zeta Tau', 5.627, 21.14, 3), s('Gamma Tau', 4.33, 15.63, 3.6), s('Theta Tau', 4.478, 15.87, 3.4), s('Epsilon Tau', 4.477, 19.18, 3.5), s('Alcyone', 3.791, 24.11, 2.9)],
    lines: [[2, 0], [0, 4], [4, 3], [4, 5], [5, 1]],
  },
  {
    name: 'Auriga',
    stars: [s('Capella', 5.278, 46, 0.1), s('Menkalinan', 5.992, 44.95, 1.9), s('Theta Aur', 5.995, 37.21, 2.6), s('Elnath', 5.438, 28.61, 1.7), s('Iota Aur', 4.95, 33.17, 2.7)],
    lines: [[0, 1], [1, 2], [2, 3], [3, 4], [4, 0]],
  },
  {
    name: 'Canis Major',
    stars: [s('Sirius', 6.752, -16.72, -1.5), s('Mirzam', 6.378, -17.96, 2), s('Adhara', 6.977, -28.97, 1.5), s('Wezen', 7.14, -26.39, 1.8), s('Aludra', 7.402, -29.3, 2.4)],
    lines: [[1, 0], [0, 3], [3, 2], [3, 4]],
  },
  {
    name: 'Bootes',
    stars: [s('Arcturus', 14.261, 19.18, 0), s('Muphrid', 13.911, 18.4, 2.7), s('Izar', 14.75, 27.07, 2.4), s('Rho Boo', 14.531, 30.37, 3.6), s('Seginus', 14.535, 38.31, 3), s('Nekkar', 15.032, 40.39, 3.5)],
    lines: [[1, 0], [0, 2], [2, 3], [3, 4], [4, 5]],
  },
  {
    name: 'Corona Borealis',
    stars: [s('Theta CrB', 15.549, 31.36, 4.1), s('Nusakan', 15.464, 29.11, 3.7), s('Alphecca', 15.578, 26.71, 2.2), s('Gamma CrB', 15.712, 26.3, 3.8), s('Delta CrB', 15.826, 26.07, 4.6), s('Epsilon CrB', 15.96, 26.88, 4.2)],
    lines: [[0, 1], [1, 2], [2, 3], [3, 4], [4, 5]],
  },
  {
    name: 'Pegasus',
    stars: [s('Markab', 23.079, 15.21, 2.5), s('Scheat', 23.063, 28.08, 2.4), s('Algenib', 0.221, 15.18, 2.8), s('Alpheratz', 0.14, 29.09, 2), s('Mirach', 1.162, 35.62, 2.1), s('Almach', 2.065, 42.33, 2.1)],
    lines: [[0, 1], [1, 3], [3, 2], [2, 0], [3, 4], [4, 5]],
  },
  {
    name: 'Perseus',
    stars: [s('Mirfak', 3.405, 49.86, 1.8), s('Algol', 3.136, 40.96, 2.1), s('Epsilon Per', 3.964, 40.01, 2.9), s('Zeta Per', 3.902, 31.88, 2.9)],
    lines: [[1, 0], [0, 2], [2, 3]],
  },
];
/** Bright stars that belong to no figure above */
export const LONE_STARS: Star[] = [s('Spica', 13.42, -11.16, 1), s('Procyon', 7.655, 5.22, 0.4), s('Fomalhaut', 22.961, -29.62, 1.2)];

export const OBSERVER = { latitude: 51.5, longitude: 19.9 };

/** Greenwich mean sidereal time in hours */
export function siderealHours(date: Date, longitude = OBSERVER.longitude) {
  const d = date.getTime() / 86400000 + 2440587.5 - 2451545;
  const t = 18.697374558 + 24.06570982441908 * d + longitude / 15;
  return ((t % 24) + 24) % 24;
}
/** Altitude (radians above the horizon) and azimuth (radians west of due south) */
export function horizontal(star: Pick<Star, 'ra' | 'dec'>, lst: number, latitude = OBSERVER.latitude) {
  const ha = (lst - star.ra) * Math.PI / 12, dec = star.dec * Math.PI / 180, lat = latitude * Math.PI / 180;
  const alt = Math.asin(Math.sin(lat) * Math.sin(dec) + Math.cos(lat) * Math.cos(dec) * Math.cos(ha));
  const az = Math.atan2(Math.cos(dec) * Math.sin(ha), Math.cos(dec) * Math.cos(ha) * Math.sin(lat) - Math.sin(dec) * Math.cos(lat));
  return { alt, az };
}
/** A star where it is drawn, in pixels. */
export interface SkyStar { x: number; y: number; mag: number; name: string; /** the constellation it belongs to (lone stars have none) */ figure?: string }
export interface Sky { stars: SkyStar[]; lines: [SkyStar, SkyStar][] }

/** The constellation nearest to a point, by its lines and stars, if any is closer than `reach`. `shows`: whether stars can be seen at that height. */
export function figureAt(sky: Sky, px: number, py: number, reach: number, shows: (y: number) => boolean = () => true): string | undefined {
  let best = reach, found: string | undefined;
  const take = (figure: string | undefined, d: number, y: number) => { if (figure && d < best && shows(y)) best = d, found = figure; };
  for (const [a, b] of sky.lines) {
    const dx = b.x - a.x, dy = b.y - a.y, t = Math.max(0, Math.min(1, ((px - a.x) * dx + (py - a.y) * dy) / (dx * dx + dy * dy || 1)));
    take(a.figure, Math.hypot(px - a.x - dx * t, py - a.y - dy * t), a.y);
  }
  for (const s of sky.stars) take(s.figure, Math.hypot(px - s.x, py - s.y), s.y);
  return found;
}

/** A window on the sky: the point (`x`, `y`) of the picture looks `alt` up from the horizon and `turn` west of south (radians), at `scale` pixels a radian there. */
export interface SkyView { x: number; y: number; alt: number; turn: number; scale: number }
/** The window whose horizon, straight below its middle, is at `horizon`, for a picture `w` wide with `span` pixels of sky in it. One scale both ways, whatever the shape of the picture: a wide one shows more of the sky, not wider figures. */
export function skyView(w: number, span: number, horizon: number, pan = 0): SkyView {
  const scale = Math.max(1, Math.min(span * .6, w * .62)), alt = 2 * Math.atan(span / (4 * scale));   // (the middle of the window is halfway up the span)
  return { x: w / 2, y: horizon - span / 2, alt, turn: pan / (scale * Math.max(.5, Math.cos(alt))), scale };
}

/** Every figure as an observer sees it, projected stereographically: that keeps the shape of each figure wherever in the sky it is. What is far behind the viewer is dropped; what is below the horizon is not (the land hides it, or there is none in the picture). */
export function skyAt(date: Date, view: SkyView, observer = OBSERVER): Sky {
  const lst = siderealHours(date, observer.longitude), sin = Math.sin(view.alt), cos = Math.cos(view.alt);
  const project = (star: Star, figure?: string): SkyStar | null => {
    const { alt, az } = horizontal(star, lst, observer.latitude), up = Math.sin(alt), out = Math.cos(alt), d = az - view.turn;
    const ahead = sin * up + cos * out * Math.cos(d);
    if (ahead < -.3) return null;
    const k = 2 * view.scale / (1 + ahead);
    return { x: view.x + k * out * Math.sin(d), y: view.y - k * (cos * up - sin * out * Math.cos(d)), mag: star.mag, name: star.name, figure };
  };
  const sky: Sky = { stars: [], lines: [] };
  for (const c of CONSTELLATIONS) {
    const at = c.stars.map((star) => project(star, c.name));
    for (const [a, b] of c.lines) { const p = at[a], q = at[b]; if (p && q) sky.lines.push([p, q]); }
    for (const p of at) if (p) sky.stars.push(p);
  }
  for (const star of LONE_STARS) { const p = project(star); if (p) sky.stars.push(p); }
  return sky;
}
