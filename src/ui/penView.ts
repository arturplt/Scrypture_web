import type { Block } from '../domain/penBlocks';
import type { Hooked } from '../domain/fishing';
import type { RoomLight } from './penLamps';
import type { Standing } from './torchScene';
import { DAY } from './penLight';
import type { Portal } from '../domain/penPassage';

/** Where Bóbr stands in his pen's endless world (in pen widths) and how wide the pen is in pixels: written by BobrPen every frame, read by PenScene to slide the scenery. */
/** What the Pen's build menu has in hand: an entry id to place, 'erase' to take things back, or none; and which of the four rows (far to near) it goes in. Building here costs nothing. */
export interface PenBuild {
  /** Catalogue toolbar and the selected object's depth in the native Pen. */
  onRow?: (row: number) => void;
  changeRow?: (row: number) => void;
  surface?: () => void;
  underground?: () => void;
  undo?: () => void;
  redo?: () => void;
  tool: string | null;
  row: number;
  /** With no tool in hand, things can be picked up and moved. */
  open: boolean;
  /** The id of what was picked up, outdoors or in a room. */
  selected: string | null;
}
/** How the native Pen is drawn this frame, in its own pixels: `left` is the world pixel at its left edge, `floor` the lip of the soil. `rev` goes up each time it is measured again. */
export interface PenProjection { /** the lamps, in a room */ light?: RoomLight; /** how dark it is out of doors, 0..1 */ night: number; canvas: HTMLCanvasElement; rev: number; /** CSS pixels per native pixel */ unit: number; W: number; H: number; left: number; floor: number; /** which room is on show ('': outdoors) */ room: string; /** what stands on the ground in this frame: whoever stands further back than it is hidden behind it */ cover: readonly Cover[]; /** what nobody can walk through (penSolids.ts), in the world's pixels, or from the room's middle and the back of its floor */ blocks: readonly Block[]; readonly doors: readonly Door[]; /** the ladders and trapdoors of the room, by where they lead: `go0`... */ readonly portals: readonly Portal[]; /** null: indoors, or there is no fishing now */ readonly water?: Waters | null }
/** The open water of the valley (native world pixels), for Arthur to fish in. */
export interface Waters { /** nothing but water there, clear of the banks */ open(x: number): boolean; /** the next fish to come to a hook there, or none */ lure(x: number): Hooked | null; image(url: string): HTMLImageElement | null }
/** something drawn on the ground: `foot` is the line of the picture it stands on; `draw` paints its shape again */
export interface Cover { foot: number; /** how far it reaches across the picture, if that is known: it hides nobody outside it */ span?: readonly [number, number]; /** and from which row to which */ rise?: readonly [number, number]; draw(g: CanvasRenderingContext2D): void; /** its cut-outs near a torch, for the light to fall on (torchScene.ts) */ cuts?(near: (foot: number, x0: number, x1: number) => boolean, add: (it: Standing) => void): void }
/** A door or ladder of the picture: its middle, where its triangle goes, and the way through. */
export interface Door { x: number; mark: number; enter(): void }
/** A way through for Arthur to take (domain/penPassage.ts), placed as he is: the world's `x` and the meadow's `y`, or a room's. */
export interface Doorway extends Portal { /** the opening he is seen through once he is in it: its shape, its corner, and the row under the lintel */ look?: { mask: CanvasImageSource; x: number; y: number; x0: number; x1: number; lintel: number } }
/** Arthur and his company (ui/arthurLayer.ts), as NativePen sees them. `tap` and `walk` take a point of its picture, in native pixels. */
export interface PenActors { /** they are on screen, in Bóbr's place */ readonly live: boolean; /** they are in a room */ readonly indoors: boolean; /** the fish on Arthur's line is still in the water */ readonly wet: boolean; /** Arthur has his rod out: he stays there, and so does the view */ readonly angling: boolean; /** the door or trapdoor being gone through, and how far open it is */ readonly opening: { key: string; open: number } | null; /** go through it, then `done`; `front`: out of the room. Asked again on the way, he is there at once. False: he cannot now */ go(way: Doorway | 'front', done: () => void): boolean; draw(v: PenProjection): void; /** true: something of theirs was there. `taken`: something of the room's is there too, so the crate is not set down on it */ tap(x: number, y: number, taken?: boolean): boolean; /** nothing else was there: go */ walk(x: number, y: number): void; /** cast towards that point of the water. False: he cannot */ fish(x: number, y: number): boolean; /** the top of Bóbr's head, in CSS pixels from the picture's corner (his speech bubble points there) */ head(): { x: number; y: number } }
export const penView = {
  actors: null as PenActors | null,
  build: { tool: null, row: 1, open: false, selected: null } as PenBuild,
  /** the zoom step the pen is viewed at (0: one canvas pixel per device pixel, or per the screen's own scale), set by the corner mark */ zoom: 0,
  /** how far forward he may walk (0..1): the zoomed-in pen has less ground on screen, so his feet would go down into the bottom edge; NativePen sets it each frame */ maxDepth: 1,
  panX: null as null | ((dx: number) => void), worldUnit: 0, depth: 0, exploring: false, pan: null as null | ((dy: number) => void),
  transition: null as null | { entering: boolean; at: number },
  pos: 0, width: 300,
  /** how far down the card his feet go at the front of the meadow (a share of its height): the card's `--drop`, less when the ground line is low (full screen) */ drop: 0.28,
  light: DAY,
  /** Arthur's torch out of doors, for the ground to be lit by: its flame along the world and below the soil's lip (native pixels), and how bright; null: none (torchScene.ts) */ torch: null as null | { x: number; y: number; /** the line its bearer stands on */ foot: number; power: number; /** who else throws a shadow by it (Bóbr, the crate), placed likewise */ casts: Standing[] },
  paintBobr: null as null | ((now: number, still: boolean) => void),
  /** a game draws its own ground: the meadow, the oaks and the tree line are put away */ bare: false,
  /** the rock game has the pen: Bóbr stands still, so the scenery does too */ hold: false,
  /** while a game has the pen: how far down the picture Bóbr's feet are in it (CSS pixels; -1: not known yet). The native Pen moves its ground there, so that he stands on it */ holdFeet: -1,
  /** the game wants every frame for itself (it is played against the clock): the pen behind it is a still picture */ holdStill: false,
  /** where his feet are, as a fraction of the card's height up from its bottom (-1: unknown); the grass strips whose base is lower than that stand in front of him */ feet: -1,
  /** where the Start Here sign stands, in pixels from the scenery's middle (the fireflies keep it company) */ signX: 0,
  /** One frame loop for the whole pen: BobrPen's. After it has moved Bóbr, the sign and the items it calls `apply`, so the scenery is placed from the very same position in the same frame (two loops of their own left the ground a frame behind the sign). `drivenAt` is the time of its last call; a scene with no BobrPen (the onboarding) runs its own loop instead. */
  apply: null as null | ((now: number) => void), drivenAt: -1e9,
  /** the sign's strip: how long it is (one picture-and-mirror pair, device-independent px) and its offset in strips, so the sign can be rounded exactly as the strip is (0: not known yet) */ signPeriod: 0, signOff: 0,
  /** the Start Here sign is standing in the pen (its fireflies come with it) */ signOn: false,
  /** the items lying in the pen right now (`x` along the ground in pen widths, `depth` which layer), for the fireflies that gather round them */ items: [] as readonly { x: number; depth: number }[],
  /** the birds in view, for the binoculars (PenScope): PenScene fills this in. Positions are in the page's pixels; `draw` puts the bird at `zoom` times its size, centred on a device-pixel point; `observe` counts it as looked at and gives the label to show (null: nothing there to look at) */
  scopeBirds: null as null | (() => ScopeBird[]),
  /** where the ground line is, as a share of the card's height from its top (Bóbr's feet at the back of the meadow; -1: not known yet) */ ground: -1,
};

/** How fast the Start Here sign slides, as a share of Bóbr's own walking speed: it stands on the ground between the last two grass strips, so it moves with them (the strip it stands on, `scene-signline` in PenScene, has exactly this speed). Things nearer slide faster, things farther slower. */
export const SIGN_FAR = 1.37;

/** How far down the card (a share of its height) his feet go as he walks from the back of the meadow to the front. */
export const DEPTH_DROP = 0.28;

export interface ScopeBird { key: string; /** centre, in client pixels */ x: number; y: number; /** the bird's size on screen, in css pixels */ w: number; h: number; draw(g: CanvasRenderingContext2D, cx: number, cy: number, zoom: number, dpr: number): void; observe(): string | null }
