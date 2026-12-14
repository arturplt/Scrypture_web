# Maluchrite rendering modules

How the game is drawn since the Mototeka track pack (v2.0, 188 sprites) and the Polish cars pack came in. The physics and game rules are described in `maluchrite-plan.md`; this covers only the drawing side and the files that feed it.

Everything draws in `draw.ts` (`draw(ctx, scene, cam, art, ghost?, mode)`), which calls the modules below in this order:

1. `paintFar` – sky, sun and moon, stars, clouds, ridges, field rows and trees.
2. `paintHedge` – a scrub hedge right behind the road.
3. Earth (soil pattern), then `paintRoad` – the road's skin.
4. Wooden track, spikes, pine cones, fuel cans.
5. `paintBack` – houses, signs, poles, lamps, start and finish, pit and paddock props.
6. Dusk and night overlays, then window and lamp glows and pools of road light.
7. Shadows, cars with their own lighting, then `paintFront` for banners, tape and plants.

The drive screen chooses `lite` for coarse pointers and `live` otherwise. Both light cars and nearby surfaces. The editor uses `lite-editor` or `editor` to shade all visible materials in a single redraw.

## `rally.ts` – the track pack's atlas

Every run outside the pen loads `atlas_lit.png` and `materials_near.png` from `public/assets/maluch/rally/`. The near sheet covers road tiles, scrub, verge plants, fuel, signs, lamps and banners. Full quality adds `materials_far.png` for buildings, trees, clouds, gates and other scenery. Sky bodies use the original art. Emission comes from `glowRuns.json`.

`rally.atlas.json` holds `{ size, sprites: { id: [x, y, w, h, pivotX, pivotY, group] } }`, generated from the pack's `manifest.json`. `frameOf(id)` returns a frame; pivots are where a sprite stands (the bottom middle for things, the top for road tiles).

- `Rally.cut(id)` – the finished sprite as a canvas, cached.
- `Rally.shaded(id, shade, lite)` lights a mapped sprite. Callers fall back to `cut` when the material is unavailable or waiting for its first shading pass.
- `Rally.glow(id)` – its lights (warm windows and lamps, red and green signals) as a picture to add over the night, built from `glowRuns.json`, or `null`.
- `sharedRally(onLoad, lite)` shares one instance across runs and loads the far sheet only when needed.

## `scenery.ts` – what is drawn around the road

All functions take a `View` (`ctx, w, h, ox, oy, cam, level, sky, ticks, rally, taken, lite?`). `ox, oy` is where world (0, 0) is on screen; one metre is `PX` = 44 pixels.

- `hash(k, n)` – repeatable number in [0, 1) for slot `k` and purpose `n`. All scattering uses it, so the scenery is the same every time and does not shimmer.
- `heightAt(track, x)` – ground height by binary search.
- `paintFar` – the sky is made once per sixtieth of the day's light and cached; the rest is per frame. The ridges move at their own paces and follow the camera's height a little. Below the farmland ridge come rows of field cut from the farmland picture, each moving faster than the last (every other row mirrored), down to the lowest road on screen. Trees stand on those rows and use their row's speed.
- `paintHedge`, `paintRoad` – drawn through `eachPiece`, which walks the ground's straight pieces and sets a sheared transform so one draw follows a slope. Road stretches (asphalt, gravel, planks) change every 32 m; the finish tile sits at the flower. Wood and deck spans are skipped for the hedge.
- `paintBack` – houses on level ground only (each on a lawn bank), then streams of props placed in world metres by `stream(period, offset, salt, chance, half, maxDy, ...)`. Every prop needs level ground under it (`maxDy` ≤ 0.12 m) and stays clear of the gates and of `keepOut` ranges (decks, loops, wooden track). Props stand `SINK` = 6 px down into the road band. Start gate, countdown lights, finish gate and paddock dressing are here too. Lights to add later are pushed into the `glows` list.
- `paintFront` – banners, finish tape, verge plants, foreground clumps (cut from the pack's meadow and scrub strips) and double-size plants. All world-pinned and flat-ground only.

No people sprites (fans, marshal, photographer) are used, by decision.

## `lighting.ts` and the material sheets

![Mobile rendering at 07:00, noon, 22:00 and under a floodlight at 22:00](maluchrite-lighting.png)

The clock starts at 05:00 and advances one hour every ten seconds. Set `window.mlHour` before restarting to inspect a particular time. The examples above are software renders of the mobile drawing commands.

Each car loads one `materials.png` covering left, right, front and rear. The same format serves the track. `materials.json` gives each sprite's rectangle within one of three vertically stacked planes. The first holds albedo with ambient occlusion, the second holds RGB normals with positive Y up, and the last holds height, depth and roughness in RGB. Data texels are opaque to preserve channel values during canvas readback.

`MaterialSheet` reads each visible sprite once. `buildLit` normalises the normals and combines depth with fine relief. The Fiat pack supplies relative height only, so the importer uses it to approximate depth. The shader samples one and three steps towards the light for short contact shadows. Roughness controls highlights. The car transforms the sky direction and nearest active bulb into sprite space as it rotates. Separate wheels and distant field strips use the cheaper `tint` path.

`shade` rounds light directions and colours to reuse recent results. It recycles up to six canvases per car view and two per scenery sprite. Live drawing allows two scenery updates per frame. The car gets the first frame after a sheet loads. Larger props become eligible over the next six frames. `shadeFor` accounts for whether the sprite sits above or below the night overlay.

After updating the source packs or rebuilding the rig sprites, regenerate the runtime sheets from the project root. Supply paths to the three extracted folders in this order. The track folder must contain the matching v2 atlas.

```bash
node scripts/maluch-materials.mjs /path/to/maluch_69_pbr_2to1 /path/to/Polish_Cars_II /path/to/Mototeka_Track
```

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

Bridge posts, braces and slope road pieces in the pack are unused. The renderer needs `atlas_emission.png` only to regenerate the emission table. Check sustained frame rate and first-use shader work on physical phones.
