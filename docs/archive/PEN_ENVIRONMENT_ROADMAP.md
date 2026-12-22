# Scrypture · Inanimate objects and flora

> **Archived 2026-12-22, no longer kept up to date.** Replaced by ../PEN.md and ../ROADMAP.md. It was written for the classic pen, the day before the native pen took over Home.

Implementation roadmap for the Pen, Long Vale, Build and Floralite · 17 December 2026

## Start here

**Index the four existing valley rows and narrow their repaint triggers first.** Keep the current scrolling canvases for static scenery. Reuse one placement query for the Pen and Build. Animate only the parts that actually change, such as a lamp glow, opening door, swaying crown or plant reaching a new stage.

Share the page loader, memory accounting and performance instrumentation proposed in [the wildlife plan](PEN_WILDLIFE_ROADMAP.md). The environment index can ship independently of the wildlife renderer.

## Evidence and scope

[Environment inventory](../pen-environment-inventory.csv) assigns a proposed delivery phase to 5,888 records in the V2 mega pack. These are catalogue records including variants, parts and auxiliary images. They are not a count of unique placeable objects.

| Scope | Entries | Intended use |
|---|---:|---|
| Plants | 2,090 | Includes 512 tree entries, 110 aquatic entries, 122 deadwood entries and 16 growth sequences |
| Objects | 802 | Separate scenery, resources, equipment, discoveries and observation interfaces |
| Terrain | 787 | Repeatable ground, standalone rocks, backdrops and cutaways |
| Buildings | 711 | Structures, doors, modular pieces, interiors and furniture |
| Water | 436 | Shorelines, surfaces, pond masks and submerged art |
| **Core** | **4,826** | Primary environment catalogue |
| Adjacent systems | 1,062 | 338 tracks and habitat structures, 16 habitat changes, 529 sky/effects, 95 vehicle/track and 84 fishing records |

The routing list excludes interface records and animal actors. Some adjacent records belong in specialist views or minigames. Classify those before publishing anything to the Build shelf.

- All 5,888 records declare three levels and their referenced map paths exist. This check does not establish art quality or that each level contains distinct detail.
- 1,372 have a candidate match in public/assets/catalog by ID or planning ID. A match establishes a lookup lead only. A missing match can still have a dedicated loader.
- 1,957 lack a pivot in at least one archive level. Resolve from the original shelf, rig, tile origin or waterline before manually placing anchors. Reject conflicting candidates for review.
- 174 carry integer-enlargement notes. Use the native resolution when it preserves the same pixels. Ten source layers are marked transparent, including eight entrance emissive layers. Verify whether each is an intentional empty state before discarding or regenerating it.

### Spatial experiment

The current /public/assets/vale/valley.json has 1,508 wild placements across a loop of 128 pen widths. In src/ui/penValley.ts, things() scans all wild placements and then built placements each time a row is queried. A complete four-row refresh makes 6,032 wild placement checks. This work happens on refresh, not every displayed frame.

The audit grouped the layout into one-pen-width cells per row and compared exact matching placement sets at 1,024 camera positions, including the loop seam. All 12,288 synthetic row queries matched the original point-in-span rule.

| Half-span in pen widths | Current checks per row | Mean candidates | Maximum candidates |
|---:|---:|---:|---:|
| 1 | 1,508 | 8.84 | 25 |
| 2 | 1,508 | 14.73 | 39 |
| 4 | 1,508 | 26.51 | 68 |

At ±2 widths this removes about 99% of candidate checks. Sorting, image decoding, lighting, rendering and upload cost are separate. No FPS gain has been measured. The test covers wild positions only. Production tests must also cover built items, oversize footprints, stable draw order and edits.

## Implementation sequence

### 0 · Establish a baseline and select the pilot

- [ ] Add counters to src/ui/penPerf.ts for row queries, candidates, returned items, sort time, row rebuilds by cause, dirty area, generated plant paints, shaded-sprite cache bytes, live canvas pixels, texture uploads and outstanding image decodes. Keep diagnostics behind the existing performance flag.
- [ ] Extend scripts/pen-perf-probe.mjs with a repeatable walk, idle daylight, dusk, a dense garden, a Build drag and a region boundary. Use the same save, lighting, viewport and quality level for before and after. Include the worker, main-thread mode and plain canvas fallback.
- [ ] Start with one terrain detail, one light, one seasonal tree and one designed plant. Use s-RCK-01-01 pebbles, t-lantern, v-oakOld-0 and Floralite bluebell. Exercise a player placement, a wild placement, a mirror and an overlapping object.

**Exit** · Capture three runs on the target phone and desktop. Record frame gaps, latency of edits and resource totals. Separate cold-load results from steady movement.

### 1 · Make placement queries local

- [ ] Add a pure src/domain/valleyIndex.ts module. Build the immutable wild index once per layout seed and revision. Maintain a separate placed-object index keyed by Built.id. Rebuild that index on save load or merge, then update only the old and new cells of an edit.
- [ ] Use rowOf(depth) and floor(wrapValley(x)) for each key. Query wrapped cells covering the view plus margin. Clamp a whole-loop query to one visit per cell. Use valleyDelta for exact inclusion and unwrapped screen positions. Preserve depth, then x, then the original tie order.
- [ ] Include an extent allowance for wide roofs, flipped overhangs and leaning trees. Use a per-row maximum extent or insert large items into every touched cell with ID deduplication. Keep the original query behind a test switch until equivalence is proven.
- [ ] Route both src/ui/penValley.ts and src/screens/Build.tsx through the same selector. Keep drag previews out of the permanent index until the player confirms the edit.

**Exit** · Compare ordered output against the scan on all four rows, random saves, loop crossings, exact cell boundaries and moves between rows. Compare wide-object visibility against rectangle intersection. Target a mean below 20 wild candidates at ±2 widths on the measured fixture before adding extent margins.

### 2 · Static scenery, building pieces and interactable props

- [ ] Retain the four scrolling canvases, whole-pixel alignment and parallax in src/ui/PenScene.tsx. Its placeVale function currently watches a global painter.ready value, built-array identity and light identity. Track which page, placement revision and quantised lighting changes affect each row. Separate path, pond, terrain and range readiness.
- [ ] Start with one dirty flag per row. Merge image arrivals before repainting. A move dirties the source and destination rows. A light step dirties only rows containing affected lit sprites. If profiling still shows spikes, split long rows into fixed-width sections with overlap for wide sprites. Redraw all overlapping layers in order when erasing anything.
- [ ] Preserve cached scenery until its replacement is ready. A missing page must not erase an entire row. Reuse cached pages across Build and the Pen while respecting separate GPU contexts. Keep an LRU bound on the image map, lit sprites and canvas surfaces.
- [ ] Treat rock, furniture and static structural art as ordinary placement records. Give doors a hinge, lamps a light socket, containers a use point and harvestable resources a collection radius. Store footprints separately from transparent illustration bounds. Test placement on slopes and prevent invalid overlaps.
- [ ] Snap walls, foundations and path pieces to authored sockets. Keep roofs and foreground foliage on the correct side of Bóbr. Split a structure into back and front parts only when an actor can pass through it. Open doors and lamp glows can use the shared sprite pass. Preserve ordering inside each depth band.
- [ ] Route observations, buried discoveries and inventory illustrations to their actual consumers. Only approved buildable entries receive costs, placement controls and refunds.

**Exit** · A stationary, fully loaded scene with fixed light has no recurring static repaints or uploads. Dragging a lantern does not rebuild the landscape. Moving or removing it leaves no ghost pixels. Save, reload, undo and refund agree with the old path.

### 3 · Flora, trees, fungi and gardens

| Plant class | Everyday representation | When to update |
|---|---|---|
| Meadow grasses, moss and litter | Deterministic clusters baked into the row | Region seed, disturbance or season changes |
| Wild flowers, shrubs and fungi | Shared whole-plant frames with a rooted pivot | Bloom, fruit, harvest, decay or moisture transition |
| Floralite designs | Generate from saved parts and sockets, cache the result | Design or visible stage changes |
| Distant trees | Seasonal silhouette or static canopy variant | Season, removal or LOD transition |
| Near trees | Existing trunk and crown rig with wind | Quantised pose, growth or leaf state changes |
| Crops and player gardens | Persistent individual plots with stage art | Plant, tend, harvest or a scheduled stage boundary |
| Reeds, iris and lilies | Shore or surface anchor plus optional foreground blade | Waterline, wind or growth transition |

- [ ] Keep the 14 existing default meadow spots and all saved designs. src/domain/flora/generate.ts defines 16 species. Its stage field means early, prime and late season. Store biological age, seasonal appearance and harvest readiness independently. Map four-pose GROW art through explicit species tables. Do not overwrite existing stage values by frame number.
- [ ] Keep src/ui/penPlants.ts for edited specimens. It already paints once when art loads. Cache by all appearance-affecting design fields, seed, season and art revision. Share cached results for identical designs. Use the 270 × 100 design box only where interchangeable designs need it. Use tight frames for repeated meadow plants.
- [ ] Generate wild populations once per habitat cell with stable seeds derived from world, cell, species and slot. Limit density using spacing and habitat constraints. Persist exceptions such as harvested or removed plants. Save player creations explicitly. Version generation rules so an update does not move an established garden.
- [ ] For a small set of interactive plants, store the next transition time. Recalculate on entry, time advance or player action. Skip dormant cells. Settle elapsed time on return with bounded work and one reward per harvest. Keep decorative scenery free of individual timers.
- [ ] Reuse src/domain/trees/life.ts, pose.ts, bare.ts and src/ui/penTrees.ts. Preserve wood registration across bare and leafy states. Keep the existing tree LOD governor. For common vegetation, animate only selected foreground tips with a shared wind phase and fixed roots. Freeze decorative wind for reduced motion.
- [ ] Pilot GROW-013 bluebell, SHR-033 bilberry, FUN-001 fly agaric and TRC-001 English oak. Check art against dark, light and coloured backgrounds, including white speckles, detached pixels, root drift and clipping.

**Exit** · Recreating a scene gives identical plant placement. A single plant edit updates its own picture and affected row only. No growth reward repeats after reload. Age, seasonal appearance and harvest state survive independently. Verify near/far transitions and bare wood alignment.

### 4 · Water, habitat structures and underground layers

- [ ] Derive waterline and shoreline anchors from the same world coordinates as src/domain/ponds.ts. A pond rectangle alone is insufficient for an irregular shore. Add a small authored water mask or sampleable shoreline curve per pond.
- [ ] Trial AQU-001 reedmace, AQU-008 iris and AQU-017 white water-lily. Put submerged roots below the surface, floating leaves on the water and selected reeds in front of swimmers. Keep ripples and highlights separate from static banks. Avoid repeating surface animation for ponds outside the view.
- [ ] Represent deadwood, dams, nests, burrows and tracks as habitat or sign records. Store entrance, perch, shelter and feeding sockets. Let wildlife request nearby socket IDs through the shared spatial index. Keep occupancy out of sprite filenames.
- [ ] Reuse existing ground and burrow art in cutaway mode. Stream soil, roots, tunnels and chambers only when visible. Connect surface entrances to underground locations by stable IDs. Keep reserve state while the cutaway is closed.

**Exit** · No floating shore plants, duplicate entrances, exposed roots through opaque soil or cutaway loads during ordinary meadow play. Verify habitat removal releases its occupants safely.

### 5 · Streaming, lighting and scale

- [ ] Use scripts/build-catalog.mjs, the living-world tooling and src/domain/catalog.ts as integration points. Preserve original IDs and planning aliases. Validate actual page layouts before changing shelf offsets. Keep a small metadata index and load atlas pages by visible area and approved use.
- [ ] Separate repeating textures from trimmed sprites. Keep tile edges and modular seams intact. Extrude sprite borders, preserve native pixel density and round final coordinates. Retain the existing 0.35 and 0.65 scale thresholds for catalog LOD2 and LOD1 where present. Add transition hysteresis only if measurements show flicker.
- [ ] Reuse src/ui/catalogLight.ts for nearby normal-mapped objects. Mirror the normal X axis when flipping. Cache by the same light bucket the shader or CPU path uses. Distant art starts with albedo. Load emission for actual lights and height or ORM only for effects that consume them.
- [ ] Start with a 16 MiB trial cap for new environment RGBA8 atlas pages on mobile, including in-flight replacements. Four 1024² pages fill it. Reserve one slot for transitions. Account for existing scenery, row surfaces, decoded images, lighting caches and the wildlife allowance separately. A 2048² page alone costs 16 MiB. Measure whole-Pen residency before increasing budgets.
- [ ] Under pressure, release speculative pages, optional material maps and distant detail first. Preserve placed items, interactive plants, navigation cues and gameplay state. Keep a working low-detail page during loading and fall back to the prior manifest on failure.
- [ ] Keep sky, distant ranges and weather on their existing parallax or effect paths. Route vehicle and fishing equipment to their specific views. Publishing a new collection must not fetch every image at startup.

**Exit** · Walk the 16-region loop twice. Live page and canvas counts settle after warm-up. Test cold launch, rapid reversal, offline return, context restoration and repeated transitions into Build. No monotonic growth or disappearing placed items.

## Save and release contract

Keep Built.id, entry, x, depth, flip, paid and at compatible with src/domain/valley.ts. Reuse existing sanitisation, deletion tracking and merge semantics. Save original paid costs for refunds. Keep normalized anchors, visual bounds, sockets, physical footprints and available states in shared metadata. Never persist atlas page numbers, cached canvases, lighting buckets or active LOD.

| Release check | Proposed target |
|---|---|
| Mobile, three 10-minute runs | p95 frame gap ≤35 ms and p99 ≤50 ms at the selected 30 fps quality level |
| Desktop, 60 Hz | p95 frame gap ≤20 ms |
| Static scene, fixed light | Zero new row paints and uploads over 30 seconds after warm-up |
| Build entry and edits | No lost placements, duplicate charges or wrong refunds across both render paths |
| Scale test | Add 10× distant placements with the visible region held constant. Compare candidate counts, frame times, resident bytes and load time separately. |
| Rollback | Disable the new query, cache or plant scheduler independently. Old saves and existing art remain usable. |

The timing and memory figures above are proposed targets. The only measurements performed here were the archive audit and the offline placement query comparison.

## Reproduction and next change

Run the audit from the project root using Python 3. The default input is the V2 mega pack and the output is the inventory CSV. The spatial experiment assumes the current 128-width loop and four rows. Update the fixture if those constants change.

```sh
python3 scripts/audit-pen-environment.py
```

First pull request: add the counters, pure placement index, equivalence tests and an opt-in selector in penValley.ts. Compare the existing and indexed paths on the same save before changing any artwork, pricing or growth rules.
