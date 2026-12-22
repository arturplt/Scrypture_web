# Maluchrite rendering modules

How the game is drawn since the Mototeka track pack (v2.0, 188 sprites) and the Polish cars pack came in. The physics and game rules are described in `archive/maluchrite-plan.md`; this covers only the drawing side and the files that feed it.

Everything draws in `draw.ts` (`draw(ctx, scene, cam, art, ghost?, mode)`), which calls the modules below in this order:

1. `paintFar` – sky, sun and moon, stars, clouds, ridges, field rows and trees.
2. `paintHedge` – a scrub hedge right behind the road.
3. Earth (soil pattern), then `paintRoad` – the road's skin.
4. Wooden track, spikes, pine cones, fuel cans.
5. `paintBack` – houses, signs, poles, lamps, start and finish, pit and paddock props.
6. Dusk and night overlays, then window and lamp glows and pools of road light.
7. Tyre marks and particles, contact shadows, cars, beams and brake glows, then `paintFront` for banners, tape and plants.
8. Rain or snow, followed by gameplay indicators. The HUD and controls stay clear.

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

Roadside spectators are off by default. Enabling them adds cheering groups and a marshal and photographer near the finish. Wind affects only the upper parts of plants and trees. Flags and warning lights use the simulation clock.

## `lighting.ts` and the material sheets

![Mobile rendering at 07:00, noon, 22:00 and under a floodlight at 22:00](maluchrite-lighting.png)

The clock starts at 05:00 and advances one hour every ten seconds. Set `window.mlHour` before restarting to inspect a particular time. The examples above are software renders of the mobile drawing commands.

Each car loads one `materials.png` covering left, right, front and rear. The same format serves the track. `materials.json` gives each sprite's rectangle within one of three vertically stacked planes. The first holds albedo with ambient occlusion, the second holds RGB normals with positive Y up, and the last holds height, depth and roughness in RGB. Data texels are opaque to preserve channel values during canvas readback.

`MaterialSheet` reads each visible sprite once. `buildLit` normalises the normals and combines depth with fine relief. The Fiat pack supplies relative height only, so the importer uses it to approximate depth. The shader samples one and three steps towards the light for short contact shadows. Roughness controls both highlight width and intensity. The car transforms the sky direction and a weighted position of nearby lamps into sprite space as it rotates. Separate wheels and distant field strips use the cheaper `tint` path.

The Canvas path caches up to six base images per car view. The sky, short relief shadows and headlamp determine the base. A passing lamp changes a separate warm reflection on the paint and glass. The player and ghost have independent output buffers. Returning to an unlit stretch uses the cached base directly. The front and rear light masks are horizontal runs in `materials.json`. For the Fiat, these come from the lens colours and locations in the original sprites.

Scenery uses two canvases per sprite with a shared CPU buffer. Its light changes on a common clock every 0.625 seconds. The road, signs and fuel take priority over decorations. The scenery budgets at Q2, Q1 and Q0 are 32,000, 18,000 and 10,000 pixels and 2, 1.1 and 0.65 ms per frame respectively. A large sprite can exceed the budget after five deferred frames. A cold sheet staggers the first reads and uses pre-lit art in the meantime. The editor uses an unlimited budget. Cropped banners store two additional offsets after their material rectangle.

`surfaces.ts` traces the headlight fan against the local track, including gaps, bridge decks and the active loop phase. The first hit limits each ray. Contact patches sit under grounded tyres, and the longer shadow moves with the light and fades during jumps. Road light follows the slope. The pictures below show daylight, a floodlight, a climb with brake lights, and an airborne car.

![Road and vehicle lighting in four fixed test scenes](maluchrite-road-lighting.png)

The optional `carGl.ts` WebGL 2 path uploads the selected car sheet once and shades the player and ghost in a single instanced draw. The 2D renderer copies those native-sized regions into the scene. This keeps the wheel pivots, lighting masks and track identical between paths. Creation failure or a lost context falls back to the CPU. Extra compositing can outweigh the benefit on some devices, so this setting defaults to off.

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

## Display options and measurements

Under **Maluchrite → Display**, select clear skies, rain, snow or fog. Clear is the default. The editor and pen keep their original weather. Rain adds wet asphalt and stronger reflected light. A single scrolling tile supplies the precipitation. Dust, skids, spray and exhaust use a bounded history that clears on restart. A filtered noise loop responds to tyre contact, surface and slip. These effects leave physics, replay inputs and course generation unchanged.

![Clear, rain, snow and fog with daylight on the left and night on the right](maluchrite-weather.png)

**Show FPS and timings** updates twice per second. Q2 is the full detail available for the selected device preset. Sustained slow frames lower detail through Q1 to Q0, reducing decorative work before changing anything about the car. Recovery requires a longer period of smooth frames. The simulation still runs at 120 Hz.

The overlay reports frame rate, 95th percentile frame interval, actual car renderer, simulation and drawing time. R counts material reads, B counts base paints, L counts local reflection paints and kpx counts thousands of pixels submitted by the CPU material path. The display menu shows the most recent monitored run, including startup, seconds 5–20 and the final minute. The local keys are `maluchrite.display` and `maluchrite.lastRun`. These measurements stay on the device and exclude hidden tabs, the pen hold and completed runs.

See [measurement results and device checks](archive/maluchrite-improvements.md).

## Performance notes

- Many thin draws from canvases collapsed the frame rate in the GPU-less preview pane after a few seconds. Draw a few large pieces instead (hence `eachPiece`).
- Do not composite a full-size canvas with `destination-over`; draw the far layer first.
- The preview pane is software-rendered; expect lower numbers than on a real GPU.
- Restart the dev server after adding files to `public/`.

## Known gaps

Bridge posts, braces and slope road pieces in the pack are unused. The renderer needs `atlas_emission.png` only to regenerate the emission table. Check sustained frame rate and first-use shader work on physical phones.
