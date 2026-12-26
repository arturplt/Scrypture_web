# Bóbr's pen

How the pen on Home works now. It replaced the classic pen on Home on 2026-12-18.

## Two pens

| | Native pen | Classic pen |
|---|---|---|
| Code | `src/ui/NativePen.tsx` | `src/ui/PenScene.tsx`, `PenPond.tsx` |
| Used by | Home | Onboarding, story scenes, the egg, games played in the pen, and `?pen=classic` |
| Drawn with | Canvas 2D at whole pixels | Scrolling canvases and WebGL, partly in a worker |

`BobrPen.tsx` holds Bóbr, Arthur and the things on the ground over either pen, and `penView.ts` is how the parts share positions.
New work goes in the native pen. The rules live in `src/domain/pen*.ts` with tests, and the drawing in `src/ui/pen*.ts`.

## The world

- The valley is a loop of 128 chunks in 16 regions (`valley.ts`, `vale.ts`). `generateChunk` in `penWorld.ts` makes a chunk from its number, so nothing but changes is saved.
- **Ground:** `ground.ts`, `penMeadow.ts` and `penSurface.ts`. The pieces of the meadow are painted ahead by a worker (`penMeadowPaint.ts`, `penMeadow.worker.ts`).
- **Arthur's and Bóbr's poses** are drawn ahead by a worker too (`poseMaker.ts`, `pose.worker.ts`). `?pen=onpage` leaves both to the page, for comparing.
- **Underground:** `penSoil.ts` (stones, roots, wet seams), `penTunnels.ts` (passages), `penExcavation.ts` (the player's digging and entrances), `penCutaway.ts` and `penTerrain.ts` (drawing, from the Ground 06 and Burrows 07 packs).
- **Down to the centre:** under the soil come 14 more layers, 16 in all. `src/domain/penDeep.ts` holds the rules: the layers and their depths, the arrows' stops, folds, faults, and the caves and shafts. The pictures come from the Heart pack (`public/assets/terrain/heart/`).
  - The crust is squares of 256 px, painted in workers (`penDeepRock.ts`, `penDeep.worker.ts`) and kept while they are near.
  - From the mantle down the layers curve round the planet's middle (`penDeepCore.ts`). The inner core is a nest of discs, each smaller one spinning faster.
  - `penDeep.ts` puts it all on the pen. While magma moves, only one 256 px tile of each kind is sent to the graphics card per frame. That upload is the costly part, and `willReadFrequently` makes Firefox repeat it on every draw.
  - With reduced motion nothing moves.
- **Sky:** clouds and weather come from the shared atmosphere, see [CLOUDS.md](CLOUDS.md). Scrolling up leads above the clouds to the stars. The bar on the right names the part of the atmosphere and its height (`penAir.ts`), and is gone in space.

## The animals

- **Colonies** (`penColony.ts`): warrens, setts, dens and lodges grow in stages. They have larders and young, and abandoned burrows pass to others.
- **Minds** (`penMind.ts`): thirst, energy, fear, loneliness, personality, territory and herds.
- **Seasons** (`penSeason.ts`): snow, drought and flood, migration, hibernation and breeding.
- **Birds** (`penBirdBehaviour.ts`): behaviour for each species, over the whole depth of the floor. The front half draws them from the L1 art, the back half, trees and sky from L2 (`Resident.near`; sheets: `scripts/build-pen-bird-sheets.mjs`).
- **Houses** (`penRooms.ts`, `penLodgers.ts`): a main floor, an attic or loft, a cellar, and lodgers such as mice, owls and swallows.
- **Lamps** (`penLamps.ts`): lantern and torch light with cast shadows, worked out once per room and kept until something changes.
- **Watching** (`fieldNotes.ts`): labels, tracks and feeding signs, notes in Faunarite, and trophies.

## Arthur

- `src/domain/arthur.ts` has the movement rules, with tests. `src/ui/arthurLayer.ts` draws him, Bóbr following him, and the crate.
- W A S D or the arrow keys walk him, or tap the ground. E goes through the door or up the ladder under the triangle.
- `ArthurMoves.tsx` and `ArthurWardrobe.tsx` are his menus. His outfit is kept on the device and is not synced (`outfit.ts`).

## Fishing

- Tap the water, or F (or E at the water's edge): Arthur goes to the edge and casts. Tap when the float goes under, tap to pull, and leave it while the fish runs, or the line breaks. The panel over his head says which.
- He stays where he is until "Stop fishing" or Escape. The catch goes back in the water, and its length into the book (Faunarite, Fishing).
- The rules are in `src/domain/fishing.ts`, the drawing in `src/ui/penFishing.ts`, and which fish comes to the hook in `NativePen.tsx` (`waters`).

## Checking it

- `?perf` shows frame gaps and counters.
- `?pen=` takes switches for comparing, listed as `PenFlag` in `penPerf.ts`. Most of them act on the classic pen only. `?pen=eco` turns on the closed food web there.
- The native pen has no quality levels: `penQuality.ts` serves the classic pen.

## Groundwork not used yet

- `habitat.ts`: places an animal can use on a dam, nest, burrow or log.
- `valleyIndex.ts`: a faster way to find what stands in view, behind `?pen=vindex` in the classic pen.
