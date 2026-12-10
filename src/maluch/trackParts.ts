/**
 * The wooden track pieces (public/assets/maluch/track, the wood track builder V4 at its native size, 1 sprite pixel = 1/44 m). `pts` is the top
 * edge of the plank in sprite pixels, from the left end rivet to the right end rivet (the surface the car drives on; pieces meet at their end rivets); `entry` and `exit` are the plank's angles
 * there in degrees, rising to the right being positive. The pack has the pieces going up; the downhill ones are the same sprites mirrored.
 * `rung` is how steep a piece is on the ladder: a track may only add a piece one rung above the steepest it has so far (see `fits` in editor.ts).
 * The slope angles are fitted to the pictures; the curves' ends are the angles over their first and last fifth.
 */
export interface TrackShape { w: number; h: number; pts: readonly (readonly [number, number])[]; entry: number; exit: number; rung: number }
export const TRACK = {
  straight_s: { w: 66, h: 25, pts: [[7,0],[57,0]], entry: 0, exit: 0, rung: 0 },
  straight_m: { w: 134, h: 25, pts: [[7,0],[125,0]], entry: 0, exit: 0, rung: 0 },
  straight_l: { w: 206, h: 25, pts: [[7,0],[198,0]], entry: 0, exit: 0, rung: 0 },
  slope_01: { w: 97, h: 28, pts: [[7,8],[89,-1]], entry: 6, exit: 6, rung: 1 },
  slope_02: { w: 97, h: 35, pts: [[8,14],[88,-1]], entry: 11, exit: 11, rung: 2 },
  slope_03: { w: 94, h: 42, pts: [[8,20],[86,-1]], entry: 15, exit: 15, rung: 3 },
  slope_04: { w: 98, h: 52, pts: [[9,28],[90,-2]], entry: 21, exit: 21, rung: 4 },
  slope_05: { w: 103, h: 63, pts: [[9,38],[95,-3]], entry: 25, exit: 25, rung: 5 },
  slope_06: { w: 105, h: 76, pts: [[9,51],[97,-5]], entry: 32, exit: 32, rung: 6 },
  slope_07: { w: 102, h: 82, pts: [[9,57],[93,-4]], entry: 36, exit: 36, rung: 7 },
  curve_gentle_up: { w: 128, h: 40, pts: [[7,18],[21,18],[35,18],[49,18],[63,17],[77,14],[91,10],[105,5],[119,0],[120,0]], entry: 0, exit: 22, rung: 4 },
  curve_medium_up: { w: 119, h: 51, pts: [[7,30],[21,30],[35,30],[49,28],[63,25],[77,19],[91,12],[105,2],[112,0]], entry: 0, exit: 33, rung: 6 },
  curve_steep_up: { w: 111, h: 67, pts: [[7,45],[21,45],[35,45],[49,41],[63,35],[77,25],[91,9],[103,0]], entry: 0, exit: 46, rung: 8 },
  curve_crest: { w: 147, h: 45, pts: [[7,22],[21,14],[35,7],[49,3],[63,0],[77,0],[91,1],[105,5],[119,10],[133,17],[139,22]], entry: 28, exit: -27, rung: 5 },
  curve_dip: { w: 150, h: 42, pts: [[7,0],[21,6],[35,14],[49,19],[63,22],[77,22],[91,20],[105,17],[119,11],[133,1],[140,0]], entry: -29, exit: 29, rung: 5 },
} as const satisfies Record<string, TrackShape>;
export type TrackId = keyof typeof TRACK;
export const TRACK_IDS = Object.keys(TRACK) as TrackId[];
/** the beams that hold a track up, short to long */
export const BEAMS = { beam_s: { w: 29, h: 54 }, beam_m: { w: 29, h: 77 }, beam_l: { w: 29, h: 105 } } as const;

/** Missing stretches of track, in metres: the car must fly over them (below is the floor, with spikes on it). */
export const GAPS = { gap_s: 2.5, gap_m: 4, gap_l: 6 } as const;
export type GapId = keyof typeof GAPS;
/** The loop is the pack's half loop and its mirror, drawn at 2x (the sprite's own ring is too small for the car): the car rides the inside of a ring of this surface radius (metres), on flat runs this long either side of its bottom. */
export const LOOP = { scale: 2, r: 98 / 44, run: 138 / 44 } as const;
export type PieceId = TrackId | GapId | 'loop';
export const isGap = (id: PieceId): id is GapId => id in GAPS;
/** How far under the lowest plank of a track the floor lies (metres). */
export const FLOOR_DROP = 2.6;
