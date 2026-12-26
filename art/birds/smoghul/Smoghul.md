# Smoghul · B103

In the harbour, watch which way the smoke blows. A Smoghul can fly into the wind and leave its own weather behind.

| Form | Art ID | Field marks |
| --- | --- | --- |
| Poisoned gull | b103-oil | Oil hangs in drops from the white breast and the eye has turned sulphur green. |
| Mutated gull | b103-vent | Two hollow quills rise from the shoulders. Light runs along fractures in the purple wing feathers. |
| Smoghul | b103-smoghul | A crown of vents pumps smoke over the tail. The face is bone white and the hooked bill has blackened at the tip. |

These fictional forms of the common gull are cosmetic previews in Faunarite. Select the discovered Gull in the gulls group. The close-up and walk comparison change together. Observations, the original gull sprite and the Pen are unchanged. No exposure meter or automatic transformation is included.

## Sprite layout

Each folder contains the atlas and native cutouts. All rectangles in manifest.json are [left, top, width, height]. Each level has a body pivot, leg origin and two hip coordinates in body space. Nearest-neighbour sampling and whole-pixel placement preserve the edges.

| Level | Body cell | Ground pivot | Leg tile | Stride | Plume cell |
| --- | --- | --- | --- | --- | --- |
| L0 | 96 × 96 | 48, 81 | 40 × 20 | 24 px | 44 × 16 |
| L1 | 48 × 48 | 24, 41 | 20 × 12 | 12 px | 22 × 8 |
| L2 | 24 × 24 | 12, 20 | 12 × 7 | 6 px | 11 × 4 |

1. Draw the shadow at the ground pivot with 32% opacity on land or 16% in flight.
2. Draw the Smoghul smoke behind the bird. Use the idle, peck or common flight vent in smoke.vents, divide by the level divisor (1, 2 or 4) and round down. Attach the rightmost pixel of the smoke tile at row 12 divided by that divisor. Cycle the eight frames every 100 ms. The vent follows the bird's height.
3. For idle and peck, draw the far and near legs at legOrigin before the torso. Rest uses column zero. Advance one walk tick for each eighth of a stride. L0 and L1 use eight poses and L2 uses four poses held for two ticks each.
4. For flight use the three complete wing poses in order 2, 3, 4, 3. Hide the legs. The flight eye stays registered across the wingbeat.

Smoghul_Maps.png shows albedo, normal, height, ORM, shadow and emission from left to right. The screen-space normal uses positive Y down. Flip the red channel for mirrored lighting. ORM stores ambient occlusion, roughness and metalness. Emission is black outside the toxic markings on the bird. The projected shadow and plume have their own coverage. Faunarite uses colour, shadow and smoke. The other maps are supplied for lighting.

The animated harbour is a review scene. The game sprites contain no background. Smoghul_LODs.png shows each level enlarged to the same display size. The source strips in the repository contain the two ground bodies, flight torso and separate near and far wing sets.

## Rebuild

```sh
node scripts/build-smoghul.mjs
node scripts/review-bird-lods.mjs --smoghul --pack
npm test -- --dir src smoghul birdLods
```
