# Scrypture · Pen wildlife implementation roadmap

> **Archived 2026-12-22, no longer kept up to date.** Replaced by ../PEN.md and ../ROADMAP.md. It was written for the classic pen, the day before the native pen took over Home.

17 December 2026 · Proposed rollout for Living World Gaits V2

## Decision

Compile approved art into small, versioned texture pages. Start with the seven existing bird slots. Keep gameplay and hit testing authoritative on the page, and send compact pose and position data to the existing drawing worker. Add a shared WebGL sprite pass where wildlife belongs in the layer order. Keep the current canvas renderer available for fallback and comparison.

Keep Bóbr on the existing layered character rig. Use baked animation clips for crowds. Let the number of visible actors and resident pages determine runtime cost. Adding species to the catalogue should cost nothing at startup beyond a small lookup index.

## What the V2 archive costs

The audit read 377 slow/fast pairs, 754 clips and 6,786 frames. The 206 bird designs include 75 pairs that match another pair across all encoded map files, frame counts, timing, sizes and pivots. That leaves 302 distinct art pairs across the pack. Keep gameplay IDs, review decisions and discovery records separate even when art is shared.

| RGBA8 albedo | Original frames | Shared art and trimmed frames |
|---|---:|---:|
| L0 near | 243.41 MiB | 58.92 MiB |
| L1 middle | 60.85 MiB | 17.30 MiB |
| L2 distant | 15.21 MiB | 5.42 MiB |
| All | 319.47 MiB | 81.64 MiB |

The second column of estimates includes a two-pixel gutter on each edge. It excludes page fragmentation, unused space, temporary decoded images, driver overhead and any copies across GL contexts. The original four RGBA8 maps together would occupy 1,277.88 MiB. These are calculations from asset dimensions, not measured device memory or download size.

Reproduce from the repository root with Python and Pillow. The audit reads the standalone archive and writes docs/pen-gait-budget.csv.

```sh
python3 scripts/audit-gait-budget.py Scrypture_Animal_Gaits_V2.zip
```

## Delivery order

### 0 · Establish a baseline

- [ ] In src/ui/penPerf.ts, expose animal draw calls, bitmap transfers, uploaded bytes, page loads, evictions, actor counts and live page bytes per context. Distinguish texture uploads from vertex updates. Record frame gaps separately from main-thread apply time.
- [ ] Extend scripts/pen-perf-probe.mjs with a fixed species list, random seed, camera path and identical time of day. Reuse scripts/pen-jitter-probe.mjs for ground contact and pixel alignment. Include still, moving, night, zoom and repeated biome crossings.
- [ ] Capture the current path with ?perf, ?perf&pen=noworker and ?perf&pen=noupload. The last flag also affects trees, so add a bird-only switch before attributing savings to birds. Pin quality for A/B tests, then test adaptive quality separately.

**Exit** · Obtain three comparable runs on the target phone and desktop. Log device, browser, viewport, device pixel ratio, quality, worker status and warm versus cold cache. Software WebGL is useful for comparisons only.

### 1 · Build a small runtime pack

- [ ] Start with blue tit b02, grey heron b61, brown hare ACT-M03-10, red fox ACT-M02-04, common frog ACT-A01-01 and black garden ant ACT-I03-11. Validate Bóbr separately. This covers small legs, wading, bounding, running, hopping and an overhead sprite.
- [ ] Add a build step alongside scripts/build-living-world.py and scripts/index-living-world.py. Read the gait manifest, original idle/feed/flight strips, species mappings and exported art reviews. Require explicit approval for rollout. Keep Correct, Redo and unreviewed clips out of release pages. Preserve old assets for missing states.
- [ ] Store stable gameplay ID → chosen art ID → action → clip. Map B01-05 and file/birds/b02.png to one blue tit art resource while retaining b02 for discoveries. Resolve alternate artwork explicitly. Never infer species identity solely from a display name or matching texture.
- [ ] Trim frames independently. Store source size, trim origin, trimmed rectangle, original pivot, facing, orientation, ground contact frames, stride length, playback rate, loop mode, page and UVs. Draw at rounded world anchor minus scaled (pivot minus trim origin). Mirror around the same anchor. Use matching rectangles for all maps.
- [ ] Pack deterministic 1024 × 1024 pages by common habitat, LOD and layer usage. Keep a clip together, extrude edge colours, use nearest sampling and disable mipmaps initially. Put common species on shared pages. Publish actual fill rate and worst-case resident pages per scene. Keep review HTML, loose frames, archive ZIPs and spare variants outside the app bundle.

**Exit** · Reconstruct every pilot frame from the atlas and compare visible RGBA pixels and pivot positions to source. Reject overlaps, out-of-bounds UVs, missing clips, wrong map dimensions, blank frames and mismatched masks. Two identical builds produce the same hashes.

### 2 · Prove the bird path before increasing density

- [ ] Preserve stepWanderer in src/domain/birds.ts and the existing arrival, perching, feeding, flight, discovery and observation logic in src/ui/PenScene.tsx. Split model updates and canvas painting in src/ui/penBirds.ts. Keep the current canvas implementation for fallback.
- [ ] Start by changing one slot behind a feature flag, then all seven. Today a changed bird version can create an ImageBitmap from the whole wandering canvas. With the new path, transfer or decode each page once per resident context. Send logical actor ID, clip, frame, anchor, scale, direction and depth with the existing scene snapshot.
- [ ] Extend src/ui/penWorkerProto.ts and the worker client. Preserve newest-frame coalescing. Keep page registration reliable and separate from droppable pose updates. Tag resources with a generation so late arrivals cannot overwrite a newer scene.
- [ ] Share a quad renderer between src/ui/penWorker.ts and src/ui/penGl.ts. Start with a reusable vertex buffer and batched indexed quads. Group only adjacent draws with matching page, material and depth order. Interleave wildlife with grass, water and branches. Keep src/ui/penLife.ts for ambient particles. Add instancing only if the comparison shows a CPU bottleneck.
- [ ] Derive hit boxes from stable world anchors and species bounds. Keep the catch target consistent when switching LOD, flipping or changing frames. Skip the old simulated hop height when a baked ground clip already includes lift. Preserve reduced motion and hide-away behavior.

**Exit** · Once pages are warm, ordinary movement causes zero bird canvas transfers and zero animal texture uploads. The same bird can be caught exactly once on both paths. Test occlusion, night, perches, click targets and worker loss.

### 3 · Add natural motion and Bóbr

- [ ] Advance walking phase by distance travelled divided by the measured stride. Use the clip's authored 10 or 18 fps as the nominal speed reference. Preserve phase across LOD changes. Switch speed with hysteresis and align a transition to a matching foot contact. Use timed playback for idle and discrete takeoffs.
- [ ] Extend src/domain/rig/motions.ts for Bóbr's run. Reuse src/domain/rig/rig.ts, its stage data and src/ui/penBobr.ts. Use the V2 layer recipes for reference. Local pivots, draw order, head expressions and tail motion stay editable. Test young, adult and ancient separately. Keep hatchling behavior unchanged.
- [ ] Use the wild Eurasian beaver clip for wildlife. Keep companion progression independent. Verify that no baked bird legs survive in the body layer and that the hare's markings match the torso during extension.

**Exit** · Check full loops against light and dark backgrounds. Target at most one native pixel of planted-foot drift over a contact interval. Check takeoff and landing, mirrored facing and the loop seam at each LOD.

### 4 · Bound memory and simulation work

- [ ] Reuse the governor in src/ui/penQuality.ts. Use the hysteresis pattern in src/ui/penLod.ts with animal-specific thresholds. Start with L2 below 24 projected device pixels, L1 from 24 to 63 and L0 from 64. Apply 15% hysteresis. Measure the visible body height at the normal pose so bobbing cannot trigger a quality switch.
- [ ] Begin with a 16 MiB mobile wildlife texture allowance across all live contexts, including uploads in flight. A full RGBA8 1024² page costs 4 MiB. Reserve one page for transitions. Load visible albedo first, reuse a lower LOD on a miss and evict unused pages by recency. Stop speculative loading when the budget is full. Release decoded bitmaps and delete evicted GL textures. Track CPU decode memory separately.
- [ ] Default to albedo plus existing scene tint. Test normal maps on nearby highlighted subjects only. Load height or ORM only when a measured visual benefit justifies the extra textures. Drop optional materials before reducing visible animation quality.
- [ ] Keep spatial cells for nearby wildlife. Update interactive movement at a proposed 20 Hz with interpolation, nearby decisions at 5 Hz and distant populations as counts plus timestamps. Avoid scanning all species per frame. Cap catch-up after resume. Never reduce rewards, catch eligibility or saved populations with render quality.
- [ ] Start with 12, 32 and 64 visible actors as test loads. Cull by camera plus a small entry margin. Pool buffers and use stable actor IDs. Move simulation to a worker only if measured main-thread cost remains high after culling.

**Exit** · Repeated crossings settle within the cache budget. No growing bitmap count, worker queue or context count. A 10× larger inactive catalogue does not increase active simulation work.

### 5 · Roll out by habitat

1. Meadow and woodland ground birds, hare, fox and deer.
2. Riverbank, pond and underwater actors. Keep swimming, diving and fishing states separate from ground gaits.
3. Insects and invertebrates. Use the existing ambient pass for decorative swarms and individual actors for observable specimens.
4. Underground cells, burrows and nests. Activate detailed occupants only where the cutaway is visible.
5. Extend the same page loader to appropriate static scenery and flora after measuring the wildlife pilot. Preserve special tree wind and distant parallax paths.

Use content-hashed URLs and a versioned manifest. Keep the last working manifest until required new pages validate. Cache only the core fallback and recently used habitats offline. On an unavailable page or GL context loss, restore the current pose from logical state or use the old sprite. Keep a single runtime switch back to the old renderer. Never store page IDs or frame numbers in player saves.

## Proposed launch gates

| Check | Initial target |
|---|---|
| Mobile sustained test | Three 10-minute runs. At the selected density, p95 frame gap ≤ 35 ms for a 30 fps target, p99 ≤ 50 ms. Compare minute 1 with minute 10 for thermal slowdown. |
| Desktop | p95 frame gap ≤ 20 ms on a 60 Hz target. Record refresh rate and frame caps. |
| Steady movement | Zero repeated animal texture transfers after warm-up. Count dynamic vertex traffic separately. |
| Streaming | No missing sprites during rapid camera reversals. Resident page bytes stay within the configured limit. |
| Correctness | Same discovery IDs, catch outcomes and save data under each quality level, worker mode and fallback. |
| Recovery | Pause, resume, offline reload, failed fetch and simulated context loss all recover without duplicate actors. |

These thresholds are starting proposals. The archive audit measures asset cost only. If the existing Pen misses a time target, report the baseline regression or improvement separately and adjust density using real device results.

## First implementation milestone

Deliver the compiler, budget report and a blue tit walking through one existing slot with idle, peck, walk, hop and flight transitions. Compare the old and new paths on the same phone. Expand to seven slots when the bitmap transfer counter reaches zero during steady movement and the discovery and jitter tests pass.
