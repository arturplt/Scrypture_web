# Scrypture · Fireworks over Coniston

The two boards explore copper against indigo and jewel colours against deep blue. The bursts use a fixed pixel grid and seven visible colours per effect. The sky, lake and reflections belong to the boards only.

## Observations and motion design

[PBS’s visual guide](https://www.pbs.org/a-capitol-fourth/fireworks-fun/name-that-firework/) distinguishes a peony by its separate points of light, a willow by its sustained falling strands and a palm by a few heavy branches. The [American Pyrotechnics Association glossary](https://pyro.memberclicks.net/display-fireworks) describes the chrysanthemum’s visible trails and the secondary breaks of crossettes. [Jubilee’s guide](https://jubileescotland.co.uk/aerial-effects/) illustrates the palm’s stem. Timings below are animation choices. Outward travel eases off while downward displacement grows quadratically.

| Clip | Seconds | Motion |
| --- | ---: | --- |
| lift | 0.80 | Gold comet rises 54 pixels toward the common origin. Play before any burst. |
| willow | 2.20 | Forty-eight gold strands spread early, then hang and fall. |
| chrysanthemum | 1.50 | Layered copper spokes trace the path of their bright tips. |
| palm | 1.80 | Seven broad champagne fronds open above a fading stem. |
| peony | 1.20 | Ruby points form a projected sphere. The clean gaps depart from the board’s streaks. |
| ring | 1.40 | A tilted turquoise ellipse keeps its centre clear. |
| crossette | 1.60 | Nine violet stars each divide into four at frame 13 (650 ms). |

## Playback

Extract at project root. Use public/assets/Fireworks/atlas/manifest.json and sibling textures. Each animation uses a zero-based first frame and count. Advance every 50 ms and remove after the last frame. Use the same burst position for lift and the following clip. The GIF repeats for review only.

Draw each top-left source rectangle at the integer burst position minus frame.pivot. A trimmed pivot may lie outside the rectangle. The individual 128 × 128 images use [64,64] instead. Use nearest sampling, clamp to edge, no mipmaps and integer scaling. Each packed edge has one copied pixel then a clear gutter.

Start with color.png alone, unlit, using additive blending over dark sky. Normal and height are optional linear data for stylised relief. Height encodes spark intensity and normals encode its local slope, with green up. Decode as normalize(rgb * 2 - 1). These are artistic surfaces without physical depth. Keep the emissive colour independent of diffuse shading.

Run node art/fireworks/build.mjs with Sharp 0.35.5 to regenerate the sprites, previews and runtime files. The script reconstructs and checks all atlas frames. The art manifest resolves individual files relative to art/fireworks. No gameplay or event triggers are installed.
