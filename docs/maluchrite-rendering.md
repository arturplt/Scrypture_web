# Maluchrite rendering modules

How the game is drawn since the Mototeka track pack (v2.0, 188 sprites) and the Polish cars pack came in. The physics and game rules are described in `maluchrite-plan.md`; this covers only the drawing side and the files that feed it.

Everything draws in `draw.ts` (`draw(ctx, scene, cam, art, ghost?, mode)`), which calls the modules below in this order:

1. `paintFar` – sky, sun and moon, stars, clouds, ridges, field rows and trees.
2. `paintHedge` – a scrub hedge right behind the road.
3. Earth (soil pattern), then `paintRoad` – the road's skin.
4. Wooden track, spikes, pine cones, fuel cans.
5. `paintBack` – houses, signs, poles, lamps, start and finish, pit and paddock props.
6. Shadow, cars (lit on their own), `paintFront` – banners, tape, verge plants, foreground clumps.
7. Night overlay, then lights (`glows`) added over it.

`mode` is `'editor'` (shade everything at once), `'live'` (spread re-lighting over frames) or `'lite'` (no normal-map lighting at all; sprites as finished). The drive screen passes `'live'`. Nothing passes `'lite'` yet.

## `rally.ts` – the track pack's atlas

One atlas, four pictures in `public/assets/maluch/rally/`: `atlas_lit.png` (finished), `atlas_albedo.png`, `atlas_normal.png` (for lighting). Emission is not loaded; see `glowRuns.json`.

`rally.atlas.json` holds `{ size, sprites: { id: [x, y, w, h, pivotX, pivotY, group] } }`, generated from the pack's `manifest.json`. `frameOf(id)` returns a frame; pivots are where a sprite stands (the bottom middle for things, the top for road tiles).

- `Rally.cut(id)` – the finished sprite as a canvas, cached.
- `Rally.shaded(id, shade)` – the sprite lit from its normal map, or `null` until the albedo and normal pictures have loaded (callers fall back to `cut`).
- `Rally.glow(id)` – its lights (warm windows and lamps, red and green signals) as a picture to add over the night, built from `glowRuns.json`, or `null`.
- `sharedRally(onLoad, lite)` – one instance for the page. `lite` skips loading the albedo and normal pictures.

## `scenery.ts` – what is drawn around the road

All functions take a `View` (`ctx, w, h, ox, oy, cam, level, sky, ticks, rally, taken, lite?`). `ox, oy` is where world (0, 0) is on screen; one metre is `PX` = 44 pixels.

- `hash(k, n)` – repeatable number in [0, 1) for slot `k` and purpose `n`. All scattering uses it, so the scenery is the same every time and does not shimmer.
- `heightAt(track, x)` – ground height by binary search.
- `paintFar` – the sky is made once per sixtieth of the day's light and cached; the rest is per frame. The ridges move at their own paces and follow the camera's height a little. Below the farmland ridge come rows of field cut from the farmland picture, each moving faster than the last (every other row mirrored), down to the lowest road on screen. Trees stand on those rows and use their row's speed.
- `paintHedge`, `paintRoad` – drawn through `eachPiece`, which walks the ground's straight pieces and sets a sheared transform so one draw follows a slope. Road stretches (asphalt, gravel, planks) change every 32 m; the finish tile sits at the flower. Wood and deck spans are skipped for the hedge.
- `paintBack` – houses on level ground only (each on a lawn bank), then streams of props placed in world metres by `stream(period, offset, salt, chance, half, maxDy, ...)`. Every prop needs level ground under it (`maxDy` ≤ 0.12 m) and stays clear of the gates and of `keepOut` ranges (decks, loops, wooden track). Props stand `SINK` = 6 px down into the road band. Start gate, countdown lights, finish gate and paddock dressing are here too. Lights to add later are pushed into the `glows` list.
- `paintFront` – banners, finish tape, verge plants, foreground clumps (cut from the pack's meadow and scrub strips) and double-size plants. All world-pinned and flat-ground only.

No people sprites (fans, marshal, photographer) are used, by decision.

## `lighting.ts` – day and night, normal maps

- `skyAt(ticks)` – the clock: 10 s per game hour, starting at 8:00, with sun, key light, ambient, lamp strength, dusk and night overlays. `window.mlHour` forces an hour for debugging.
- `buildLit` / `buildLitRegion` – read a colour and a normal picture into numbers (`LitMap`).
- `shade(map, shade, slow?)` – the picture lit this way. Light and colours are rounded so a slowly changing hour reuses results. With `slow` (scenery) the rounding is coarser, only 3 versions are kept per sprite, and `shadeBudget` allows a few new ones per frame; the rest keep their last version a moment longer. `beginLighting(live)` sets the budget (`Infinity` in the editor).
- `shadeFor(sky, own)` – a sprite drawn before the night overlay gets a steady light (the overlay darkens it); one drawn after gets the real light.
- `tint` / `flatTint` – darken a picture with no normal map by the light of the hour.

## `trackCache.ts`

`visibleRange(track, a, b, xl, xr)` – the indices from `a` to `b` covering the stretch from `xl` to `xr`, plus one point each side, by binary search. It remembers per track whether the points run in order of x; if not (loops can), it falls back to a linear scan. Used so that a long hill with thousands of points is never walked whole per frame.

## `glowRuns.json` and `scripts/maluch-lights.mjs`

A small table of the lit pixels per sprite (runs of `[offset, length, palette index, opacity]`), so the game never loads or reads the emission picture. Regenerate after changing either atlas:

```bash
node scripts/maluch-lights.mjs
```

## Cars

`cars.ts` has the six cars (Maluch plus five from the Polish Cars pack), each with its own geometry (`Geo`), mass, power, grip and price; `cars.art.json` holds sprite offsets and sizes. Both are generated by `scripts/build-maluch-cars.py` from the pack. A build code is six upgrade digits plus an optional car letter. The campaign always uses the Maluch. Engine sound comes from the Mototeka kit synth (`mototeka.js`, wrapped in `sound.ts`, loaded on demand, with an oscillator fallback).

## Performance notes

- Many thin draws from canvases collapsed the frame rate in the GPU-less preview pane after a few seconds. Draw a few large pieces instead (hence `eachPiece`).
- Do not composite a full-size canvas with `destination-over`; draw the far layer first.
- The preview pane is software-rendered; expect lower numbers than on a real GPU.
- Restart the dev server after adding files to `public/`.

## Known gaps

Engine sound, brake and indicator lamps, and the dusk look have not been checked by eye. Bridge posts and braces and the slope road pieces in the pack are unused. `atlas_emission.png` is no longer loaded (the lights come from `glowRuns.json`); it is only needed to regenerate that table.
