# Meadow lighting

How the Pen's grass and plants take light. Arthur and Bóbr are 3D models (`src/ui/arthurActors.js`): in the Pen they are lit by the way each of their pixels faces (`src/ui/actorLight.ts`), and elsewhere `src/ui/bobrModel.ts` draws Bóbr with the model's own cel shading.

## Rebuild

Run `npm run pen:materials` from the repository root. Then run `npm test -- src/ui/penMaterials.test.ts`.

`npm run bobr:colony` draws the world map's beavers (`src/assets/pen/colony.png`) from Bóbr's 3D model again.

- The four native meadow tiles live in `src/assets/pen/grass1.png` through `grass4.png`. Preserve the dimensions, closed bottom edge and horizontal repeat. Maluchrite uses the original strips in the parent directory.
- The meadow uses the species in `src/ui/penFlora.ts`. Their original PNGs stay in `public/assets/flora/standalone/`.
- The optional first import, `npm run pen:materials -- <reference-sheet.png>`, replaces all four grass sources using crops specific to the 1536 × 1024 reference. Ordinary rebuilds use the native tiles directly.

## PNG format

The atlas `src/assets/pen/meadow.png` has two equal halves. The left half holds colour. The right half holds surface data at the same pixel coordinates. Alpha is binary on both halves.

| Channel in the right half | Meaning |
| --- | --- |
| R | Normal X, positive right |
| G | Normal Y, positive down |
| B | Relative height, brighter towards the viewer |
| A | Coverage |

Decode X and Y as `(byte - 128) / 127`. Reconstruct Z as `sqrt(max(0, 1 - X² - Y²))`. Each entry in `tiles.json` is `[x, y, width, height, left, top]`. The first four numbers select the rectangle in either half. The last two are 0 (nothing is trimmed).

## Rendering

The sky supplies a shared direction and tint. The existing night pass handles overall brightness.

Both WebGL paths sample the same colour and relief texel after wind and wrapping. The 15 grass layers and 14 plants share one texture per context. The page fallback shows the colour sprites with the existing night treatment. Trees and birds use their existing textures.

For a visual check, open the dashboard with `?sky=60` to run a day in a minute. Compare `?sky=60&pen=noworker` for main-thread WebGL. Use `?perf` for frame times and texture uploads.
