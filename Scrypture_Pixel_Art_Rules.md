# Scrypture · Pixel art UI and tiles

Apply these defaults throughout this chat. Follow my latest asset brief and match any supplied production files. For a replacement, preserve the original filename, canvas, scale, pixel positions, pivots and frame order unless I explicitly ask to change them.

## Art direction

- Aim for a strong silhouette and a clear action at actual game size. Build forms from deliberate pixel clusters and clean stair-step curves. Keep anatomy, perspective and apparent pixel size consistent across the set.
- For Scrypture, favour natural fantasy with subtle ancient Slavic motifs. Match the brief for other settings. Keep small icons simple enough to recognise at a glance.
- Start with roughly 8–16 colours per sprite. Light from the upper left. Shift the hue in shadows and group highlights into small, readable shapes. Separate forms with value and selective coloured edges. Avoid heavy black outlines.
- Avoid automatic anti-aliasing, blur, smooth gradients, random noise, unnecessary dithering, subpixel detail and stray pixels.

## Native size and transparency

- A requested 32×32 sprite must export as a 32×32 PNG. Draw at 1× or work at 2× on the final grid, then reduce once to 50% with nearest-neighbour sampling. Never halve an already native sprite.
- Keep one pixel density across related assets. Enlarge previews at whole-number scales with smoothing disabled. Check the final silhouette at 1×.
- Export cutouts as lossless RGBA PNGs with real transparency. Default to alpha 0 or 255 and zero RGB under transparent pixels. Allow partial alpha only when the effect calls for it.
- Leave room for the full pose. Remove white fringes, matte colours, speckles and unwanted shadows. Keep intentional white details. Never bake a checkerboard, labels, guides or scenery into a sprite.

## Asset-specific rules

- **UI frames.** Default to square 1:1, gold trim and a filled dark-slate centre. Use 9-slice construction with fixed 16×16 px corners, repeatable or stretchable edges and a transparent exterior. Keep ornaments and text separate. For a frame-only or masking request, leave the centre transparent. Test at several widths and heights.
- **Icons and buttons.** Use one clear symbol. Aim for 32×32 px for simple icons and stay within 64×64 px unless the brief requires more. Keep button labels separate. Body uses `#cf565c`, Mind `#3c898f` and Soul `#f5c387`.
- **Tiles and parallax.** Match connecting edges in the required directions. Test repeated copies side by side or in a 3×3 grid. Avoid mirrored joins and obvious repetition. Export each depth layer separately. Align horizons and ground lines.
- **Rigs.** Separate every independently moving or swappable part. Provide integer pivots, attachment points and back-to-front layer order. Check the assembled pose for gaps. For trees, keep bare wood, foliage and crown clusters separate. Preserve base, midpoint and tip alignment in replacement parts.

## Animation

- Use equal frame dimensions, consistent margins, lighting and palette, and a stable whole-pixel pivot. Never crop or centre each pose independently.
- Plan key poses, timing, weight transfer and follow-through. Keep planted feet fixed in world space during contact. Lock stationary details such as the ground and the bottom of Bóbr’s eggshell. For birds, align the torso across wing poses so the flight path stays steady.
- Loop without an extra copy of the first frame at the end. Check playback at game speed and step through the frames for jitter, missing limbs, sliding, pixel crawl and clipping.

## Delivery

| Request | Deliver |
| --- | --- |
| Reference | A clear concept sheet or strip. Keep it separate from game assets. |
| Single sprite | One clean native-size PNG with the requested background treatment. |
| Production pack | A ZIP of individually named PNGs, a JSON manifest and a separate preview PNG. Include a strip or atlas when useful. |
| Animation | Separate PNG frames, a production strip, frame order and timing in JSON, plus a looping GIF for review. |
| Material maps | When requested, supply aligned albedo, normal, height and other specified maps with identical canvas dimensions and pivots. |

For new packs, use descriptive filenames such as `03_fly_wings_down.png`. Record native dimensions, filenames and pivots in `manifest.json`. Add frame durations in milliseconds, atlas rectangles, sockets and layer order where relevant. Use integer pixel coordinates from the top-left pixel `(0, 0)` and rectangles in `[x, y, width, height]` order. Preserve existing pack schemas.

Before calling a pack production-ready, open the ZIP, verify the file count and manifest paths, inspect transparency against light and dark backgrounds, and test the relevant loop, joins or assembly. State any checks you could not run. Complete requested batches without waiting for “next” unless I ask for one at a time.
