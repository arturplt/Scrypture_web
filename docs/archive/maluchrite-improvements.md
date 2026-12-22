# Maluchrite lighting and mobile performance plan

> **Archived 2026-12-22, no longer kept up to date.** Replaced by ../maluchrite-rendering.md; the phone measurement is in ../ROADMAP.md.

**First priority — keep the moving reflections and stop recalculating the whole car for each passing lamp.** Then improve how light lands on hills and how the car looks during turns. Keep the current pixel grid, sprite pivots, camera framing, controls and fixed 120 Hz physics throughout.

## Implementation results

The [rendering guide](../maluchrite-rendering.md) describes the new controls and includes the lighting and weather previews. Canvas 2D, clear weather and no spectators are the defaults. The optional WebGL 2 car shader is ready for comparison on physical devices.

I repeated the original 1,200-frame mobile workload three times for each starting hour on each revision. Each drive ended at 186.38 m after 2,400 ticks with the same position, fuel, four cones and run state. Half-pipe, a campaign ghost in level 1 and the Polonez on level 3 also matched their original runs.

| Start | Full car paints before → after | Local reflection paints | Car image uploads before → after | Scenery paints before → after | Total material pixels before → after |
| --- | ---: | ---: | ---: | ---: | ---: |
| 05:00 | 431 → 178 | 230 | 431 → 375 | 211 → 172 | 5,147,562 → 4,320,783 |
| 12:00 | 68 → 68 | 0 | 68 → 68 | 51 → 51 | 913,672 → 869,564 |
| 22:00 | 584 → 68 | 405 | 584 → 460 | 50 → 50 | 5,110,552 → 4,054,604 |

A changed base and reflection can share one upload. The night route reduced full car paints by 88% and total material pixels by 21%. All 50 near sprites retained their visible albedo and map pixels. All 1,680 lamp and indicator mask pixels fell on visible car pixels.

**Timing caveat** — The harness runs the game and shades real sprites, but simulates canvas calls. On the night route the median mean CPU draw time fell from 0.50 to 0.42 ms. The median 95th percentile rose from 0.69 to 0.86 ms. The new effects increased average screen drawing operations from 78 to 93. The real cost of those operations and the improvement in phone FPS remain unknown. Use the on-device comparison below before making any frame-rate claim.

Both shader stages compiled and linked under GLSL ES 3. A software OpenGL ES test rendered the two vehicle slots with different lamps. Against the same quantised CPU inputs the Fiat silhouettes matched and the maximum channel difference was one value out of 255. Browser compositing and real mobile GPUs still need measurement.

## Original baseline

The [rendering guide](../maluchrite-rendering.md) describes the material sheets and drawing order. All six cars already use normals, height and roughness. The game starts at 05:00 and reaches sunrise about ten seconds later, so test the opening stretch as well as steady daylight.

I ran the same 20 seconds of Endless Hills on revision `ef1bf49` with the default Fiat, mobile rendering, a 585 × 1266 canvas and seed `x`. All runs followed the same trajectory to 186.38 m. Each run started with empty caches.

| In-game time | Car body repaints | Scenery repaints | Material pixels written |
| --- | ---: | ---: | ---: |
| 05:00–07:00 | 431 | 211 | 5,147,562 |
| 12:00–14:00 | 68 | 51 | 913,672 |
| 22:00–00:00 | 584 | 50 | 5,110,552 |
| 22:00–00:00, bulb contribution to body disabled for comparison | 68 | 50 | 899,992 |

The last two runs drew the same number of operations on the main canvas. The difference came from rebuilding the car's material image. The original cache key combined sky direction, colour, car headlights and the nearest lamp's position. Moving the lamp changed the key even when the sky is unchanged.

These counts come from a software harness with real sprites and simulated canvas calls. Pixel counts include transparent padding. They measure work submitted by the material renderer. Only device tests can establish the FPS impact.

## 1. Measure on the phone and fix the largest repeated cost

**Where** — `MaluchDrive.tsx`, `lighting.ts`, `render.test.ts`

- [x] Add an opt-in performance display and a local summary for each run. Sample frame intervals, time spent in physics and drawing, material reads, repaints and uploaded pixel area. Refresh the display twice a second. Exclude pauses and hidden tabs.
- [ ] Capture a baseline inside Scrypture. Compare the first two seconds, seconds 5–20 and the final minute of a five-minute run. Check portrait and landscape at the same device settings. Repeat the night route with the ghost enabled.
- [x] Split the cached sky, relief shadow and headlamp result from the passing bulb contribution. Keep the current normal, height and roughness data. Reuse one output buffer per visible vehicle and update the warm reflection only when its inputs change. Restore the base on lamp exit.
- [x] Compare the combined result against the existing renderer. Check that the ghost and player can pass different lamps without sharing highlights. Track total time and uploads as well as cache hits. Drop the split if copying the extra layer costs more than it saves.

**Acceptance** — On the reference night run, aim for fewer than 100 full base repaints while preserving the moving local light. The 95th-percentile frame interval on the target phone should improve or remain stable. Record startup hitches separately.

## 2. Make the first stretch smoother

**Where** — `scripts/maluch-materials.mjs`, `lighting.ts`, `rally.ts`, `scenery.ts`

- [x] Trim transparent material padding at build time. Both start and finish banners occupy 320 × 178 pixels, but their visible bounds are 306 × 42. Store the crop offset and draw at the original pivot. This removes 77% of the material rectangle for each banner.
- [x] Replace the fixed allowance of two scenery updates per frame with a limit based on pixel area and measured time. Prioritise the road, fuel and signs. Defer the hedge and decorations first. Allow an oversized sprite to finish so it cannot wait forever.
- [x] Preserve the editor's complete single redraw. Keep pre-lit fallbacks while images load. Compare a cold start, restart, first turn and first trip through the finish gate.

**Acceptance** — No shifted banners, visible seams or missing props. Fewer frames over 50 ms during the first 20 seconds on the same phone. No growth in retained canvases across repeated restarts.

## 3. Make lighting follow the terrain and vehicle

| Improvement | Implementation | Visual check |
| --- | --- | --- |
| Headlights on hills | Trace the beam against nearby road and deck segments. Place the pool at the first visible hit and clip the beam at a crest. | Light follows a climb, clears a gap and disappears from the ground when the car points skyward. |
| Lamps during turns | Add front and rear emission masks. Keep the turn masks anchored to the original pivots. | Headlights, brake lights and indicators stay attached to their lenses through both turns on all six cars. |
| Moving shadows | Keep small tyre contact shadows. Shift and soften the longer body shadow as the dominant light moves, using the same surface as the tyres. | Shadows stay on a bridge deck and separate cleanly during jumps. |
| Material response | Use roughness to vary highlight width as well as intensity. Start with the Fiat's glass, painted panels and rubber. | A reflection travels across the window without bleaching the white paint or obscuring the number 69. |
| Dawn and dusk | Fade between moon and sun contributions around the horizon. Smooth transitions between competing lamps without adding another full-car pass. | Stepping through 06:00 and 18:00 shows no sudden reversal of highlights or shadows. |

Compare the [original visual reference](../maluchrite-lighting.png) and [new lighting](../maluchrite-road-lighting.png) with fixed-camera captures at 05:00, 07:00, noon, 17:00 and 22:00, plus a crest, a turn and a floodlight pass.

## 4. Scale quality using the measurements

Keep the current touch preset as the starting point. If repeated frame misses persist, reduce distant scenery updates and decorative light effects first. Restore them gradually after sustained recovery. Keep the car materials, road edges, pickups and controls readable at every setting.

Use 60 FPS as the preferred target and a steady 30 FPS as the fallback on slower phones. These are proposed targets. Compare the experimental WebGL 2 pass against Canvas 2D on the same hardware before expanding it. Quality changes leave the frame rate uncapped.

## Verification for each change

1. Replay the same inputs and compare simulation ticks, distance, fuel, pickups and finish state. The reference workload uses 1,200 draws, two physics ticks per draw, gas below 10 m/s and tilt correction when the predicted angle crosses ±0.6 radians.
2. Exercise Endless Hills, half-pipe, campaign, editor and the pen. Include a ghost, a restart, a screen rotation and a background/resume cycle.
3. Run `npm test -- src/maluch src/domain/maluchsave.test.ts` and `npm run build`. Record device model, browser, orientation, build, frame interval percentiles and frames over 50 ms with the visual comparisons.
