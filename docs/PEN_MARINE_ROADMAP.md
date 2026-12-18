# Below the tide · Marine and underwater expansion

## Scope

The environment inventory already has 158 coast and seabed records and 110 water plant records. Reuse the existing kelp, wrack, terrain and water effects. The marine add-on supplies 64 new illustrations. Its four gallery scenes are art previews, not distributions of British species. Species labels describe the artwork. Check taxonomy and local occurrence before any regional release.

| New records | Content | Runtime role |
|---|---|---|
| REEF-001–016 | 16 seaweed designs, including sea oak, laver and red blades | Rock-attached patches, varied silhouettes |
| REEF-017–024 | Eelgrass growth, reproduction, winter, storm damage and recovery | Alternate appearances of a persistent meadow |
| REEF-025–028 | Dwarf eelgrass from pioneer to exposed patch | Low intertidal clusters |
| REEF-029–032 | Rhizomes, root mat and loose wrack | Buried layer, exposed sediment, drift |
| REEF-033–044 | Stars, urchins, sea cucumber, sea lemon, crabs, lobster and prawn | Static specimens for review, future moving actors |
| REEF-045–048 | Four anemone designs | Anchored organisms with soft tips |
| REEF-049–056 | Holdfast, stump, recruit, snag, maerl, algae and oyster cluster | Rock succession and seabed structure |
| REEF-057–064 | Worm tubes, reef, fan worms, egg cases and clusters | Small discoveries and nursery details |

## Implementation order

### 1 · One sheltered bay

- [ ] Use the same wrapped valley coordinates, placement index and page cache as the environment roadmap. Add a marine zone type alongside the existing ponds. Keep freshwater, estuary and marine spawn lists separate.
- [ ] Each authored shoreline needs a bed elevation strip, a water surface, substrate intervals, a salinity class, shelter tags and a world seed. Compute water depth at an anchor from the surface minus the bed using a consistent upward axis. Use a shallow margin at the tide boundary to avoid flicker.
- [ ] Store horizontal position, depth band, local anchor, seed, state and definition ID. Derive projected size and screen position each frame. Keep placement stable when tide, zoom or LOD changes. Keep current and tide on the same world clock for fish, plants and debris.
- [ ] Pilot an eelgrass bed with a rocky margin. Use MAR-106 mud, MAR-109 rock, MAR-048 kelp, REEF-019 mature grass, REEF-045 anemones, REEF-049 holdfast and REEF-063 eggs. Place anemones on rock and eggs on an attachment socket. Use MAR-067 as a lower-detail meadow option after a silhouette check.

**Exit** · Walking away and returning restores the same bed, including at the world seam. Dry ground suppresses submerged swimmers. No seaweed appears in a freshwater pond.

### 2 · Layer the cutaway

| Back to front | How to draw it |
|---|---|
| Open water | One depth-tinted background per visible region. Reuse MAR-143 surface refraction and MAR-144 caustics where appropriate. |
| Distant rock and kelp | Cache low-detail silhouettes with limited parallax. |
| Subsurface | Show rhizomes and buried roots only in exposed or cutaway sections. |
| Bed | Cache sediment, boulders, attached bases and static shells per cell. |
| Rear vegetation | Render anchored fronds from the shared atlas. |
| Animals | Reuse swimming clips and hit testing. Give the live fish a depth range and shelter target. |
| Front vegetation | Draw only designated foreground blades and reef edges over the actors. |
| Water surface and effects | Clip ripples, silt, bubbles and highlights to water. Cap visible particles and keep a high-contrast reduced-motion option. |

- [ ] Use per-instance phase and a single current value per cell. Scale horizontal offset with squared height above the anchor, rounding once to the pixel grid. Keep holdfasts, shells and the seabed fixed. The gallery demonstrates the effect in Canvas. Use vertex displacement on a small subdivided quad for live WebGL.
- [ ] Separate the root anchor from the visual centre. Validate automatic base pivots on asymmetrical specimens. Keep any correction in native source coordinates and derive all reduced anchors from it.
- [ ] Make habitat selection accessible by keyboard and a field guide list. Use a stable hit region for discoveries, even when a frond bends.

**Exit** · Flipping current leaves roots fixed. A fish moves between the rear and front plants. Switching LOD produces at most one native pixel of anchor drift.

### 3 · Make the flora change

Treat biological development, seasonal appearance, tide exposure and storm damage as independent values. Choose the visible frame using a deterministic priority. Do not play the 16 seagrass assets as a single loop.

| Condition | Frame selection |
|---|---|
| New planting | 017 seedling → 018 juvenile → 019 mature |
| Mature, reproductive window | 020 flowering → 021 seed head → 019 mature |
| Winter appearance | 022 while the seasonal condition applies |
| Storm disturbance | 023 damaged → 024 recovering → age-appropriate frame |
| Dwarf eelgrass | 025 pioneer → 026 clump → 027 patch. Use 028 during exposure. |
| Below the substrate | 029 runner, 030 branching, 031 exposed mat |
| Detached litter | 032 becomes a short-lived drift item with its own ID |

- [ ] Persist only changes to seeded patches, planting dates, damage events and collection history. Use elapsed world time to resolve inactive patches on entry. No timer per blade. Avoid duplicate harvest rewards after reload.
- [ ] For kelp, reuse existing mature art and add a disturbance sequence from mature canopy to REEF-050 stump and REEF-051 recruits. Keep the attached base independent of loose storm debris.
- [ ] Expose shelter, grazing, egg-attachment and hideaway sockets to nearby fauna. Use patch density to choose available slots. On removal, release occupants and reselect targets.
- [ ] Give the 12 mobile reef specimens separate motion passes before enabling gameplay. Prioritise lateral crab steps, prawn tail flicks, lobster walking and slow starfish movement. The current pack contains stills.

**Exit** · Advancing the same saved patch in small steps or one catch-up produces the same state. A storm followed by winter preserves recovery progress.

### 4 · Stream and test

The manifest stores top-left pixel coordinates. rect is [x,y,width,height] in the atlas. pivot is relative to the local frame. bounds uses an exclusive right and bottom edge. All four material pages share the same rectangles. Loose PNGs are for review and editing.

| Level | Frame | Atlas with 2 px gutters | RGBA8 albedo |
|---|---:|---:|---:|
| L0 | 96 × 96 | 800 × 800 | 2.44 MiB |
| L1 | 48 × 48 | 416 × 416 | 0.66 MiB |
| L2 | 24 × 24 | 224 × 224 | 0.19 MiB |

- [ ] Start with L1 albedo plus L2 silhouettes. Load L0 for close inspection. At all three levels, albedo uses about 3.29 MiB before driver overhead. All 12 RGBA8 pages use about 13.17 MiB. Count them against the shared environment allowance.
- [ ] Use nearest sampling, no automatic mipmaps and explicit level switching. Use derived normal, height and ORM only where the lighting path consumes them. ORM channels are occlusion, roughness and metallic. Test mirrored normals and colour fringes on light and dark backgrounds.
- [ ] Start with 8, 32 and 96 visible patches. Compare calm, storm, reduced motion and repeated zone changes. Record frame gaps, water overdraw, uploads, live texture bytes and active patch count. After warm-up, steady sway should not upload a texture.
- [ ] Keep the desktop gallery separate from production. The gallery's depth slider changes colour and light, not actual immersion, tide simulation or spawning.

## Next art queue

1. Regional review and alternate silhouettes for the new algae. Reserve non-local examples for separate themed habitats.
2. A second independent variant at every eelgrass stage, plus narrow and broad meadow edge tiles.
3. Two-layer kelp canopy with interchangeable stipes, blades and holdfasts. Add grazing scars, broken tips and epiphytes.
4. Living mussel and barnacle colonies, juvenile oysters, empty beds, egg hatching and abandoned cases.
5. Brackish transitions, submerged freshwater roots, reed reflections and season-specific pond-bottom patches.
