# Paperplane flight and terrain

## What appears during loading

The game builds the visible planet faces first. On an endless map it builds the widest terrain mesh first. Once the backdrop and the immediate launch area are ready, flight can begin while the remaining detail loads. A replacement takes over only after its entire buffer has uploaded. Each pixel belongs to the finest available terrain that covers it.

| Lowest detail | After nearby terrain loads |
| --- | --- |
| ![Coarse snow-capped hill and plane](paperplane/coarse.png) | ![The same hill with detailed terraces and the same plane](paperplane/detailed.png) |

These are isolated render checks with the same camera, seed 42 and a 960 × 600 viewport. They use Paperplane’s terrain shaders and plane model under Mesa OpenGL ES, with a neutral ground texture and a plain sky. The HUD, scenery sprites and CRT effect are omitted.

Open `/?dbg=coarse#/games/paperplane` on the local app to hold the lowest detail while other levels load. Toggle **coarse** off in the debug menu to see the current detail. Use `/?perf#/games/paperplane` for frame times, triangle counts and upload statistics.

## Terrain workers

On procedural terraced worlds, the nearby terrain worker packs ground, water and waterfall vertices, measures their height range and computes the mesh fingerprint. The separate distant terrain worker packs each level and calculates the bounds used to skip unseen tiles. Both transfer their output buffers to the renderer. A distant rebuild can run while the launch area loads.

The main thread still handles input, flight simulation, camera updates, visibility tests, shared index buffers and WebGL uploads. The Lake District, real elevation data and browsers without workers keep the local path. Compare the same saved flight with `?perf` and `?perf&noworker`. Watch frame time and upload stalls alongside worker latency, since a worker now does more work per mesh.

## Mountain overlap check

| Previous flight renderer | With terrain priority and a rigid plane |
| --- | --- |
| ![Pale triangles above a plane drifting left of centre](paperplane/before.png) | ![Uninterrupted terrace edges above the centred plane](paperplane/after.png) |

Look just above the plane. The pale triangles came from the coarse planet poking through the finer mountain. This test holds the camera still, draws the same detailed rings twice and adds the planet face on the second draw. It counts changes only where the first draw covered the screen.

| Isolated render test | Previous | Updated |
| --- | ---: | ---: |
| Already covered pixels changed by the coarse face | 6,668 | 0 |
| Pixels changed when moving a fixed plane and camera together to four more positions | 587–709 | 0 |

These checks measure rendering consistency. Frame times still need to be measured in a browser.

## Flight checks

- Launch into a snowfield, climb, bank and descend across the same ridge. Look for bright flecks or alternating patches along terrace edges. A change in the outline as more accurate terrain arrives is expected.
- Repeat near a planet face boundary, from orbit, and on an endless map. Try `?noworker` for the main-thread generation path. Check for empty ground during turns and after loading a save.
- Hold the plane and camera at a fixed relative pose. The wings and nose should keep the same shape at every map position. Pitch, bank and a moving camera should still change the perspective. The automatic chase camera begins its landing transition below 3 m. Check manual first-person view separately.
- Check a lake, a steep bank and a photo capture. Water, shadows and trees should line up with nearby ground and distant mountains should still hide objects behind them.

Run the automated flight checks from the project root with the following command.

```sh
npm test -- --dir src screens/worldgl.test screens/flightLod.test screens/chunkClient.test \
  domain/facetiles.test domain/glider.test domain/cameraman.test domain/terracepeak.test domain/worldcube.test
```

## Improvement plan

| Priority | Next change | How to decide whether it helps |
| --- | --- | --- |
| 1. Repeatable flight test | Add a seeded route to the [benchmark](BENCHMARKS.md) covering take-off, a snowy ridge, a face boundary, orbit and landing. Run it on desktop and a phone, with cold and warm caches. | Record time to fly, 95th percentile frame time, worst upload stall and a replay of each transition. Keep a baseline for both devices. |
| 2. Smoother streaming | Use velocity and turn rate to build terrain ahead of the flight path. Keep a small area behind the plane for sudden reversals. Limit uploads per frame and skip stale jobs when the camera moves away. | Compare the same route and a sharp reversal. Reduce slow frames and time spent at coarse detail without losing coverage or increasing peak memory. |
| 3. Less visible detail changes | Match boundary heights, snow bands and lighting to the parent mesh. If a ridge still jumps, ease only the terrain vertices towards their final heights. Test globe culling against a full draw before tightening it. | Inspect the ridge one frame at a time. No holes or flashing pixels, a smaller outline jump and fewer submitted triangles. |
| 4. Camera and landing | Check wing clearance for every plane size. Ease the chase camera around cliffs and project the shadow across terrace steps. | Fly low over a ridge and land on a slope. Keep both wings visible until touchdown without moving through the aircraft. |
| 5. Flight challenges | Add optional thermal routes with a subtle lift cue, a landing target and a personal-best replay. Reuse the existing wind and landing instruments. | A player can spot lift, finish and retry a route with one action. Free flight stays uncluttered with challenges off. |

## Progress on the plan

Checked on 31 December 2026 on a desktop with Intel UHD graphics, in headless Chromium at 1280 × 720.

| Priority | State | Result |
| --- | --- | --- |
| 1. Repeatable flight test | Desktop done, phone baseline missing | `/#/games/paperplane/play/perf-flight` flies a fixed 113-second route and shows the figures with a Copy button. `?at=26` holds one moment of it. |
| 2. Smoother streaming | Done | See the [route figures](BENCHMARKS.md#paperplane-flight-route-2026-12-31). |
| 3. Less visible detail changes | Done | Culling matched a full draw pixel for pixel at eight held moments with the clock stopped, and drew about half the triangles. The largest change in one 16 ms step fell from 79,293 to 8,708 pixels at second 18, where the near ground is tied to the inner ring. |
| 4. Camera and landing | Done | Wings stay clear at every size and the shadow follows the steps. Landing was filmed at two sizes. The cliff rise is covered by unit tests only, because the route never needs it. |
| 5. Flight challenges | Done | Menu, Flight, **Thermal route**. An automatic pilot on the normal keys finished one in 2:17.9, 4 m from the middle. |

Still open: above 60 m/s the inner ring is out of date, so near ground can still appear or go at once when crossing 190 m that fast.
