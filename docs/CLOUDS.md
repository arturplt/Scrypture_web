# Clouds and atmosphere

One data-driven sky shared by every scene (`src/atmosphere/`). A scene says where it looks and how big a pixel is; the atmosphere says what is in the sky, how it is lit, where it rains and where its shadows fall. There is a single weather simulation: the pen (both the native and the classic one) and Paperplane read the same code, and none of them runs its own weather.

Assets: `public/assets/Clouds/atlas/` (`color.png`, `normal.png`, `height.png`, `manifest.json`: 316 x 588, 24 frames, 8 families x 3). Sources and rebuild: `art/clouds/` (`node art/clouds/build.mjs`). The old cloud pictures are still in `public/assets/Clouds/` (and `?pen=oldclouds` brings the old pen sky back); they are also the fallback if the atlas cannot be loaded.

## How it works

```
Env (seed, clock, season, terrain, biome, bias) ──► weather.ts      closed-form air: wind, temperature, humidity, instability, front
WeatherController (14 presets, 4 sequences) ──────► AtmosBias       pulls on the air, as keyframes in time
generator.ts   planFormation(cell, epoch, slot)     pure: where a formation is, how long it lives, its sprites (layout kinds)
simulation.ts  CloudSim                             1 Hz which formations exist · 4 Hz lifecycle · 15 Hz positions · draw list
lighting.ts / shadows.ts                            light state, banded tones, sun cover, shared low-res shadow mask
atmosphere.ts  Atmosphere                           the facade: update(), the query API, save/load, quality governor
sideScene.ts / planeSky.ts                          scene adapters (pen: side view; Paperplane: billboards in tiles)
instances.ts + renderer.ts (WebGL2) / renderer2d.ts one instanced draw, Canvas2D fallback
```

Things worth knowing:

* **Positions are a function of time.** Clouds sit still in the air's frame; their world position is that frame plus the wind's integral (`frameShift`). So nothing accumulates, a long pause or a `seek` is free, and quality, camera or frame rate can never change where a cloud is. Plans are pure functions of (seed, cell, epoch, slot) and cached.
* **Quality only trims what is drawn.** Sprites carry a reveal `order`; lower quality drops the latest-appearing ones. It never moves a sprite. The governor (hysteresis, ~2 s average, long dwell) moves between `low` (24 sprites, no normals) and `ultra` (160).
* **Pixel art stays pixel art.** Integer scale and coordinates, nearest sampling with `texelFetch`, no atlas bleed; the reveal is a Bayer dither over source texels in the pen (smooth alpha in Paperplane, whose billboards are perspective-scaled).
* **Lifecycle:** DORMANT, FORMING, GROWING, MATURE, PRECIPITATING, DISSIPATING. A formation's reveal runs 0..1..0 over its life; children appear in `order`.
* **Persistence:** `atmosphere.save()` is `{ v, seed, t, controller }`. Everything else regenerates identically from the seed.
* **The native pen's sky** is a wide, thin slice (`NATIVE_SIDE` in `nativeSky.ts`: `depth`, `parallaxScale`) in a band taller than the picture (`CLOUD_BAND`, `penAir.ts`), so few clouds are up at once and few new ones come as the view walks; the high ones are met on the way up. Rain clouds are kept low enough to be seen from the ground (`rainAlt`).
* **Its clouds are lit once each** (`spriteSheet.ts`) on a small sheet, then only moved: copying a whole sky off the graphics card several times a second cost up to 100 ms a frame in a Firefox without canvas acceleration.
* **Shadow mask** (the costliest part) is built only while something asks for it (`getCloudShadow`, `getLocalLightLevel`, the inspector); `wantMask()` keeps it alive for three seconds.

## The query API (`Atmosphere`)

`getCloudCoverage(x,y)`, `getSunVisibility(x,y)`, `getLocalLightLevel(x,y)`, `getPrecipitation(x,y,reach?)`, `isSnowing(x,y,reach?)`, `getWindAtAltitude(alt)`, `getWeatherAt(x,y)`, `getCloudShadow(x,y)`. Coordinates are metres. The pen's rain and snow (`penWeather.rainAt`, `penSeason`) follow `getPrecipitation`/`isSnowing` through `setRainSource`/`setSnowSource`.

Weather: `controller.set(preset, t, strength)`, `controller.runSequence(name, t)`, `forceWeather(preset)` (a pull dated far enough back to be fully in force; for tools). Presets: clear, fair, partly_cloudy, mostly_cloudy, overcast, mist, fog, drizzle, rain, heavy_rain, showers, thunderstorm, snow, clearing.

## Adding a cloud family

1. **Art.** Add the frames to the source sheet and run `node art/clouds/build.mjs`; each frame in `atlas/manifest.json` needs `id`, `type` (the family id), `w`, `h`, `pivot`, `rect`. Frames of a family are picked from those whose `type` equals the id.
2. **Definition.** Add the id to `FamilyId` and an entry to `FAMILIES` in `src/atmosphere/defs.ts`: altitude, temperature/humidity/instability/front/wind/coverage ranges (soft memberships), `windInfluence`, `drift`, `lifetime`, `phases` (forming, growing, mature; the rest is dissipating), `growth`, `dissipation`, `density`, `transmission`, `shadow`, `precipitation`, `lightning`, per-biome and per-season weights, `pixelMetres`, and `kinds` (layouts with weights, counts, spreads, fullness). Layouts: single, group, street, bank, broken, overcast, front, storm, cap, mist, sheet.
3. **Renderer.** Nothing to change: the family index (its place in `FAMILY_IDS`) travels with each instance and only the debug "families" view colours by it.
4. **Weather.** If a preset should favour it, change the pulls in `weatherController.ts` (`PRESETS`).
5. **Tests.** `src/atmosphere/atmosphere.test.ts` checks that every family is in the manifest, that definitions are valid and that the sky is deterministic; add a case for the new family's suitability.

## Quality presets

| level | sprites | shadow mask | layers | normals | height |
| --- | --- | --- | --- | --- | --- |
| low | 24 | 128 | 3 | no | no |
| medium | 48 | 256 | 4 | yes | no |
| high | 96 | 512 | 5 | yes | yes |
| ultra | 160 | 1024 | 6 | yes | yes |

The pen starts at `high` and lets the governor judge the sky's own cost; Paperplane uses `medium`.

## Developer tools

`?clouds=debug` (dev server only) opens the inspector: force a preset, sliders for humidity, instability, temperature and front, time scrubber and speed, quality and layer count, debug views (colour, normals, height, lighting, families), overlays (shadow mask, bounds, groups, layers, lifecycle, precipitation) and live counters. `window.__atmo` holds the atmosphere in dev builds. `?pen=oldclouds` turns the new native pen sky off.

## Paperplane

`src/screens/planeSky.ts` maps tiles to metres (a tile is 60 m), altitude to height in tiles (`altToTiles`), and hands the simulation's sprites to the world renderer as billboards (the same call the old bands used). The weather runs three times faster than the clock, and the wind carries clouds ten times faster than real. `cloudsprites.ts` puts the 24 atlas frames in 160 x 96 cells (native size, bottom-centre) that the old eco clouds, thermals and shadows also use.

## Known limits

* Paperplane lights each cloud by a tint (the light's colour and the cloud's density), not per pixel with the normal map, and it samples with nearest filtering at perspective-scaled sizes, so a far cloud is minified rather than snapped to whole pixels. It draws no weather-driven ground shadows or precipitation of its own; the eco water cycle's rain stays gameplay and is separate from the atmosphere's weather.
* The pen's weather location is one point (0,0) with a 5 km reach: rain is "under any cloud on screen".
* Wind speed is exaggerated for the picture (`windGain`); patterns still evolve at true wind.
* Measurements were taken in headless Chromium on a desktop Intel UHD 630 (see `docs/BENCHMARKS.md`); nothing was run on a phone or tablet.
