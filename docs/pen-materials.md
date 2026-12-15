# Bóbr and meadow lighting

[Lighting preview](pen-lighting.png) · [Albedo, normals and height](pen-materials.png)

The preview places the four rigs together for comparison. Its rows show morning rest, a midday walk, evening rest and sleep under moonlight. It combines frames from the pen painter with meadow layers rendered by the pen shader. The layout is a test scene. The dashboard still selects one of hatchling, young and adult by level. The ancient rig has a material sheet ready for future use.

## Rebuild

Run `npm run pen:materials` from the repository root. Then run `npm test -- src/ui/penMaterials.test.ts src/domain/rig/rig.test.ts`.

- Edit Bóbr’s layers in `public/assets/bobr-rig/` and pivots in `src/domain/rig/data/`. The builder applies a pen-specific palette, adds volume to the muzzle, ears and equipment, and samples across the head joint before cutting the maps.
- The four native meadow tiles live in `src/assets/pen/grass1.png` through `grass4.png`. Preserve the dimensions, closed bottom edge and horizontal repeat. Maluchrite uses the original strips in the parent directory.
- The meadow uses the species in `src/ui/penFlora.ts`. Their original PNGs stay in `public/assets/flora/standalone/`.
- The optional first import, `npm run pen:materials -- <reference-sheet.png>`, replaces all four grass sources using crops specific to the 1536 × 1024 reference. Ordinary rebuilds use the native tiles directly.

## PNG format

Each atlas in `src/assets/pen/` has two equal halves. The left half holds colour. The right half holds surface data at the same pixel coordinates. Alpha is binary on both halves.

| Channel in the right half | Meaning |
| --- | --- |
| R | Normal X, positive right |
| G | Normal Y, positive down |
| B | Relative height, brighter towards the viewer |
| A | Coverage |

Decode X and Y as `(byte - 128) / 127`. Reconstruct Z as `sqrt(max(0, 1 - X² - Y²))`. Each entry in `tiles.json` is `[x, y, width, height, left, top]`. The first four numbers select the rectangle in either half. The last two put the trimmed part back on its untrimmed canvas. The young rig's empty front layer takes no space.

## Rendering

The sky supplies a shared direction and tint. The existing night pass handles overall brightness. Bóbr uses per-part normals and nearby heights for shading, rotates the light into each part's frame and accounts for the final horizontal flip. The native canvas updates only on a changed pose, direction or light. The transition into a game uses the same atlas. Other games and the rig editor retain their original artwork.

Both WebGL paths sample the same colour and relief texel after wind and wrapping. The 15 grass layers and 14 plants share one texture per context. The page fallback shows the colour sprites with the existing night treatment. Trees and birds use their existing textures.

For a visual check, open the dashboard with `?sky=60` to run a day in a minute. Compare `?sky=60&pen=noworker` for main-thread WebGL. Use `?perf` for frame times and texture uploads.
