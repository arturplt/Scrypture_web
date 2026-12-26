# Scrypture · British birds

The full pack covers B01–B120 in Faunarite catalogue order. Each ordinary species has three sizes, five body frames and independent far and near legs. The mutations are a separate experiment. L0 is the master for silhouette, colour, anatomy and timing. The two smaller levels both use L0 as their source.

British_Birds.png shows each species at native L0 with its ID. Birds_Motion.gif samples 15 species walking, pecking and flying. Birds_Poses.png shows ten examples. Read each row as the five L0 poses, then the standing and upstroke poses at L1 and L2 enlarged for comparison.

The archive contains 1,800 atlases and 36,600 individual part PNGs. In manifest.json, look up a bird in catalogue by its lowercase ID, then choose its levels entry by index. Each entry lists atlas paths, hip coordinates and a layout key. Resolve that key in layouts to get the body and leg rectangles, pivots and animation timing. Rectangles use [x, y, width, height]. Every map folder also includes the corresponding individual parts.

| Level | Cell | Intended use | Art pass |
| --- | --- | --- | --- |
| L0 | 96 × 96 | Field guide and near views | Legless standing and feeding poses, three flight poses with fixed torso, articulated legs and all five atlas layers. |
| L1 | 48 × 48 | Normal Pen distance | Rebuilt eyes, bills and feet. Feather groups and wing bars preserve the species markings. Eight poses per leg. |
| L2 | 24 × 24 | Distant birds and flocks | Simplified primary feathers and restored field marks. Four leg poses cover the same eight phases. Distant flocks use colour only. |

## Original nine garden birds

The separate garden pack includes three previews. Garden_LOD_Motion.gif shows the nine species in reading order. Each group shows L0, L1 and L2 at their relative sizes. Garden_LODs.png enlarges the three resolutions to the same display height. Garden_Poses.png uses the same species order from top to bottom. Columns show standing, peck, downstroke, glide and upstroke.

| ID | Species | Keep at smaller sizes |
| --- | --- | --- |
| B01 | Robin | Rounded chest, orange face and bib, cream belly |
| B02 | Blue tit | Blue cap, dark eye stripe, yellow breast |
| B03 | Great tit | Dark hood and breast stripe, pale cheek |
| B04 | Coal tit | White nape, dark bib, buff flank |
| B05 | Long-tailed tit | Extended narrow tail and pink shoulder |
| B06 | House sparrow | Grey crown and dark bib |
| B07 | Tree sparrow | Chestnut cap and dark cheek spot |
| B08 | Dunnock | Grey face and streaked brown back |
| B09 | Wren | Cocked short tail and pale eyebrow |

## Assembly

Coordinates are whole pixels measured from the top left. The first row contains five right-facing body frames. The ground pivot is the first row below the toes. The two lower rows are independent leg strips. Draw column zero for rest. The first table applies to B01–B09.

| Level | Atlas | Pivot | Leg tile | Leg origin | Far and near rows | Stride |
| --- | --- | --- | --- | --- | --- | --- |
| L0 | 480 × 136 | 48, 81 | 40 × 20 | 28, 64 | 96, 116 | 24 px |
| L1 | 240 × 72 | 24, 41 | 20 × 12 | 14, 31 | 48, 60 | 12 px |
| L2 | 120 × 38 | 12, 20 | 12 × 7 | 6, 15 | 24, 31 | 6 px |

B10–B120 use deeper rows for the legs. The hip coordinates are specific to each bird. Herons and egrets have long lower legs. Webbed feet, grasping talons and perching or wading toes have different shapes at L0. All species share a common distance clock.

| Level | Atlas | Pivot | Leg tile | Leg origin | Far and near rows | Stride |
| --- | --- | --- | --- | --- | --- | --- |
| L0 | 480 × 192 | 48, 81 | 40 × 48 | 28, 44 | 96, 144 | 24 px |
| L1 | 240 × 96 | 24, 41 | 20 × 24 | 14, 22 | 48, 72 | 12 px |
| L2 | 120 × 48 | 12, 20 | 12 × 12 | 6, 11 | 24, 36 | 6 px |

1. Paint the chosen shadow parts at ground level with about 32% opacity on land and 16% in flight. Keep the shadow on the ground when the bird rises.
2. On land draw the far leg, then the near leg, then the body. Both upper joints tuck behind the belly. Use the resting legs with the peck pose.
3. Advance the shared clock by one tick per eighth of a stride. L0 and L1 use columns 1 through 8. L2 plays 1, 1, 2, 2, 3, 3, 4, 4. The review runs at ten ticks per second. Use distance in the game.
4. Hide both legs in flight. Play frames 2, 3, 4, 3 at 80 ms each in the review. Leave at least 12, 6 or 3 pixels for L0, L1 or L2 respectively below the pivot during a wingbeat. Mirroring uses the common pivot. Reverse the normal map's red channel for a horizontal flip.

The separate garden preview Garden_LOD_Maps.png shows albedo, normal, height, ORM and projected shadow from left to right. Colour is sRGB. Read the data maps linearly. The screen-space normal uses RGB for XYZ with Y positive down. Height is grayscale. ORM packs ambient occlusion, roughness and metalness into RGB. Metalness is zero. The relief is generated from the native contour, feather values and eye landmarks. The binary shadow is a separate ground projection and intentionally has different coverage. Use nearest sampling for every layer.

## Rollout

Faunarite uses L0 at 4×, L1 at 2× and L2 at 1× in the meadow and close-up. The walk comparison uses a single clock for all levels. Locked birds keep their original silhouettes. Faunarite draws colour and projected shadow. The surface maps are available for future lighting work.

The main Pen retains its original strips. To adopt the rigs there, use the chosen level and layout for all passes, hide the old legs and mirror the normal X component together with the sprite. Check frame time on a phone before enabling lighting for entire flocks.

## Rebuild from the repository root

The editable native source strips live under `art/birds/l0`. Each contains a standing body, feeding body and flight torso. The build script supplies feather fans, leg poses, foot colours, eye coordinates and surface data. B10–B120 have eye landmarks in `art/birds/field.json`. The build writes the seated hip coordinates to `art/birds/hips.json`. The app reads `src/domain/fieldBirds.json`, `src/domain/birdLods.json` and the PNGs under `public/assets/birds/l{0,1,2}`. The optional archive uses Python's standard ZIP writer.

```sh
node scripts/build-bird-lods.mjs
node scripts/build-field-birds.mjs
node scripts/review-bird-lods.mjs --all --pack
npm test -- --dir src fieldBirds birdLods birdWalk penBirdBehaviour
```
