# Bóbr sprite workshop

Rigrite opens at 1×. Use the numbered zoom buttons to inspect individual pixels. Open **Apps → Rigrite** or navigate to `#/apps/rigrite`. Pick a stage and motion, then pause and scrub the frame slider. **Bones** shows joint positions. **Solo** isolates the selected part. **Gear** toggles detachable layers. **Explode** moves pieces apart to reveal their overlap. The view and expression selectors can override the clip for inspection. Pivot edits are saved locally in Rigrite. Export a rig JSON to review them before adapting the generator.

## Artwork

- `evolution.png` supplies the body and equipment. `gentle.png` supplies the softer portraits. The build draws the expression layers directly on the native grid.
- `stages.png` shows the assembled rest poses.
- `anatomy.png` shows the adult's base pieces and props in manifest order, left to right.
- `poses.png` shows rest, walk, wave, cheer, pickup, eat, sleep and entry, top to bottom.
- `movement.gif` previews nine actions on a shared baseline. `enter.gif` and `turn.gif` isolate the doorway animations. `yawn.gif` shows the jaw opening and closing.
- `sleep.gif` shows all five stages resting on the same ground line.
- `animations.html` is an offline viewer for every stage and motion. Select a tile to step through the five stages together.
- `hatchling.gif` shows the 35 hatchling clips at 1×.
- `clips.json` records samples and duration for each motion.

## Rebuilding

Run `npm run bobr:build` from the project root. This regenerates stage PNGs under `public/assets/bobr-rig`, rig manifests, material atlases, the colony sheet and review files. Edit `scripts/build-bobr-rig.mjs` for lasting artwork and pivot changes. Edit `src/domain/rig/motions.ts` for joint poses and timing. Run `npm test -- src/domain/rig src/ui/penMaterials.test.ts src/ui/nativePen.test.ts` for focused checks.

Each source PNG has the stage's full native canvas. Positions use integer pixels from the upper left, positive Y down. Sprite alternatives use `part@variant.png`. A child inherits its parent's transform, with rotation around its own pivot. Props attach to the near paw and stay hidden until requested. Stage atlases put colour on the left and aligned normal X, normal Y, height and coverage on the right. Tile entries contain atlas X, Y, width, height and the two original trim offsets.

The companion renders Hatchling at level 1 after hatching, Baby at 2–3, Young at 4–6, Adult at 7–10 and Ancient at 11–15. Baby shares the Hatchling story stage. The world-map colony uses a separate baked sheet with adult, cinnamon adult, baby and young rows. Each row begins with rest followed by eight walking frames.
