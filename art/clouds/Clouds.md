# Scrypture • Cloud formation and placement

Moist air expands and cools as it rises. At saturation, water can condense on airborne particles. The shape of the rising air helps explain the silhouette. Local heating produces buoyant columns, broad ascent along a front favours sheets, and wind crossing a ridge can create standing waves. High clouds can consist of ice crystals. [Met Office overview](https://weather.metoffice.gov.uk/learn-about/weather/types-of-weather/clouds) · [Cloud levels](https://weather.metoffice.gov.uk/guides/observations/how-we-measure-cloud)

## From observation to art

| Formation | Visual cue | Suggested use in the Pen |
| --- | --- | --- |
| Cirrus | High ice filaments swept into hooks | Drift the tips along the upper wind. Leave open sky between them. |
| Cirrocumulus | Small rippled patches high in the sky | Place one receding group above a clear horizon. |
| Altocumulus lenticularis | Moist air rises and cools at a wave crest, then warms as it descends. The lens can stay in place as air passes through. | Anchor the stack downwind of a fell. Keep it nearly stationary. |
| Stratus | Shallow low layer with little vertical development | Overlap narrow strips across distant hills. Tint towards the haze colour. |
| Stratocumulus | Shallow convection spreads into a rolling deck | Share a base level and leave occasional openings. |
| Cumulus | Rising warm parcels reach condensation at a similar height, producing flat bases beneath rounded turrets | Place above sunlit land. Use 1 for shallow growth and 2 for stronger lift. |
| Nimbostratus | Deep layered cloud associated with persistent frontal precipitation | Overlap banks into a continuous deck. Draw rain separately across a wide area. |
| Cumulonimbus | Strong convection builds a tower. Ice spreads downwind near the top into an anvil. | Use one dominant tower with a local shower beneath its core. |

[Mountain waves](https://weather.metoffice.gov.uk/learn-about/weather/types-of-weather/wind/lee-waves) · [Storm development](https://weather.metoffice.gov.uk/learn-about/weather/types-of-weather/other-content/other-resources/extreme-weather) · [Rain and showers](https://weather.metoffice.gov.uk/learn-about/weather/types-of-weather/rain/rain-and-showers)

Morning uses warm white tops against blue and lavender shadows. Storm uses slate bases and an apricot rim as a lighting target. These are independent variants. For a gradual frontal change, add a broad sky tint before overlapping banks. Cirrostratus and altostratus would work as full-sky veils and are outside this cutout set.

## Rendering

Use atlas/manifest.json alongside the three atlas textures. The root manifest also lists individual sprites. Rectangles exclude a one-pixel copied border and one clear gutter per side. Use nearest filtering, clamp to edge, no mipmaps and integer positions. Place each frame by subtracting its bottom-centre pivot from the desired base point. Keep its native aspect ratio.

Colour includes upper-left lighting. Use subtle additional light. Normal and height are linear data. Decode normal RGB as normalize(rgb * 2 - 1), green up. Flip X for mirrored draws. Height is relative relief estimated from silhouette coverage and brightness, with no physical depth units. Alpha is binary across all layers. Load colour alone for the cheapest path.

In the project, run `node art/clouds/build.mjs` with the project's Sharp dependency to rebuild from the two source sheets. The runtime files live in public/assets/Clouds/atlas. The existing sky loader still uses the original art.
