# Below the beck · Freshwater layer guide

Open freshwater.html after extracting the folder. Choose Mountain tarn, Woodland pond, Limestone spring or Peat pool. The plants, fish and rock arrangements are illustrative. Use the asset picker to isolate a background, repeat a material or preview a cutout. Use index.html for map inspection and correction notes.

| Asset IDs | Role | Native size |
|---|---|---|
| BECK-001–016 | Individual submerged plant designs | 96 × 96 |
| BECK-017–028 | Streamers, plant beds, turions and rhizomes | 96 × 96 |
| BECK-029–032 | Floating cover and overhead roots, anchored at the top | 96 × 96 |
| BECK-033–048 | River stones, shelter, gravel and moss | 96 × 96 |
| BECK-049–064 | Cliffs, eroded banks, submerged walls and culverts | 96 × 96 |
| BECK-065–072 | Repeatable walls and bank surfaces | 128 × 128 |
| BECK-073–076 | Repeatable cobbles, shingle, sand and silt | 128 × 128 |
| BECK-077–080 | Repeatable water and caustic colour textures | 128 × 128 |
| BECK-081–084 | Four opaque distant views, horizontal repeat only | 640 × 160 |

## Production use

- Use freshwater/manifest.json. Its pages map indexes texture PNGs by page, level and channel. Each rect is [x, y, width, height] in pixels excluding the two-pixel gutter. Each pivot is a local pixel coordinate. Bounds use an exclusive right and bottom edge. Source dimensions halve at each LOD.
- Set nearest sampling. For atlas repeats, wrap local UVs inside the rect, never the whole atlas. When using loose repeat tiles, wrap both axes. Wrap only X for the four vistas. Their top is the surface and their bottom is the bed. Rock and wall cutouts are irregular silhouettes. Place these over the repeating wall textures to disguise a straight edge.
- Use the L0 anchor in logical coordinates at all scales, then round the final screen position. Check the estimated pivots before integrating a new habitat. Fixed props have no wind response. Rooted plant deformation should increase towards the tips. Reverse the displacement mask for hanging plants. Anchor BECK-032 to a bank, and BECK-029–031 to the surface.
- Render the distant shore, wall material, bank silhouettes, rear plants, swimmers, foreground cover and particles in that order. Clip the wall and bed textures to terrain masks. Use the water textures sparingly as a separate blended overlay. The demo shows one interactive composition per background.
- Start with albedo only. Normal, height and ORM channels are derived for the 80 foreground and surface entries. ORM uses red for occlusion, green for roughness and blue for metallic. Distant views have baked light and albedo only. Review species names, physical scale and lighting before using them for educational or simulation data.
- Integrate using the existing valley index and cached rows. Stream this set separately from saltwater. Preserve the existing freshwater species IDs and treat these as selectable visual variants. Only create interactive records for harvestable plants, hiding spots and inspectable objects. Keep fixed rocks and bank art cached. On reduced motion, freeze plant sway and fish playback.
- Acceptance checks include 3 × 3 repeats without grid lines, no surface drift at LOD transitions, no magenta fringes against dark water, and no repeated static texture uploads while current changes.
