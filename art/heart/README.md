# Scrypture · Heart of the World

Copy public/assets/terrain/heart into the web root's assets/terrain folder. The Pen does not load this pack automatically. Run node scripts/build-heart.mjs from the repository root with the project's sharp dependency to rebuild and validate. The keyed source sheet is for the build only.

## Sampling

Use terrain.json entries in order or index by id. Pen tile() uses the one-based entry index. Each rect is [x, y, width, height] in native pixels on every page. Pivot is a grid anchor measured from the top left, so draw at world position minus pivot. Use nearest filtering, whole pixels and no mipmaps. Each 32 px cell has a 2 px gutter on every side. Repeat only on axes listed in repeat. Repeat one fill variant across a region, then mask other variants into patches. Different variants are independent patterns. Place floor and ceiling strips over the same layer's fill along chamber edges. The geology is stylised. Choose props by habitat and use molten currents in the liquid core.

## Materials

Albedo and emission are sRGB. Sample others as linear data. All pages share binary coverage. Height is relative relief in red. Normals use +Y up. ORM stores occlusion, roughness and metallic in RGB. Masks store emission strength, effect membership and prop membership in RGB. Emission already includes strength. Materials are estimated from the pixel artwork. Albedo alone is sufficient for an unlit fallback.

## Animation

Use animations[name].frames[Math.floor(seconds * fps) % frames.length] to look up an entry. Each sequence has six frames at 8 fps. Trigger drip, ripple, glint and pulse individually or loop them. Use repeated rows for vertical water and lava. Individual sprites are albedo only. The six aligned pages contain all runtime materials.

## 64 px authority

LOD0 is the native 64 × 64 master. Use terrain-lod0.json with lod0-*.png (544 × 3264, stride 68). The 32 px runtime uses terrain.json and lod1-*.png (288 × 1728, stride 36). Both use eight columns and two pixels of padding. IDs and frame order are shared. Under art/heart the individual albedo paths are lod0/{id}.png and sprites/{id}.png respectively. The build draws the 64 px masters and reduces each frame before deriving its material maps. Author changes in scripts/build-heart.mjs or the high resolution prop source. Rebuilding replaces exported PNGs.

Heart_LOD0.png shows the native sheet. Heart_Effects.gif plays the ten loops in manifest order, left to right across two rows. The GIF alternates 120 and 130 ms delays to average 125 ms per frame.

## LOD2 distance sprites

Use terrain-lod2.json and lod2-*.png together. Each of the 384 frames is 16 × 16 with a two-pixel gutter inside a 20 px cell. Pages are 160 × 960. Draw with the manifest rect and pivot rather than the hard-coded LOD1 stride. Individual albedo files are art/heart/lod2/{id}.png. The LOD2 ZIP contains this level and the build sources. The generator can regenerate the larger levels as well.

Heart_LOD2.png and Heart_LOD2_Effects.gif are enlarged 4× with nearest-neighbour sampling. The sheet shows the sixteen layer rows in manifest order, two rows of finds and the ten sequences of six frames. The sparkle and droplet use dedicated 16 px silhouettes. Other frames use palette-preserving reduction directly from the 64 px masters.

## LOD3 distant view

Run node scripts/build-heart.mjs --lod3 to rebuild just this level. Use terrain-lod3.json and lod3-*.png. Each 96 × 576 page has eight columns with a 12 px stride, including two pixels of padding on each side of each 8 × 8 frame. Individual albedo files are art/heart/lod3/{id}.png. All ten effects and the core icon have bespoke 8 px designs. Other sprites are sampled directly from the 64 px masters. The two LOD3 previews are 8× nearest-neighbour enlargements. This standalone ZIP contains LOD3 and the build sources. It does not change runtime level selection.

## LOD1 native finish

Run node scripts/build-heart.mjs --lod1 to rebuild this level. The finishing pass in scripts/heart-lod1.mjs is applied to the 32 px reduction. It preserves the existing IDs, rects, timing and pivots. Heart_LOD1.png and Heart_LOD1_Effects.gif show the artwork at 2× nearest-neighbour scale. The LOD1 ZIP includes the six lod1 pages, terrain.json, individual 32 px files in art/heart/sprites and build sources. Other levels are excluded.
