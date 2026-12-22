# Maluchrite (working name): Elastomania-style hill climber with the Maluch #69

> **Archived 2026-12-22, no longer kept up to date.** Replaced by ../maluchrite-rendering.md and ../ROADMAP.md. All of it but the extras is built.

A 2D side-view driving game at `/apps/maluchrite`. Elastomania rules first, an endless hill-climb mode later on the same physics.

## The game
- **Level mode:** pick up every apple, then touch the flower. Best time per level.
- **Controls:** gas, brake, tilt left, tilt right, turn around. Keys: ↑ ↓ ← → Space. Touch: gas/brake under the right thumb, tilt under the left, turn button on top.
- **Failure:** the driver's head (a point in the window) or the roof touches ground, or a spike. Restart is one key and instant.
- **Hill mode (later):** seeded endless terrain, fuel cans, distance record.
- No XP or items, achievements only (as in Breakrite).

## Assets
From `~/Downloads/maluch_69_production/`, copied to `public/assets/maluch/`:
- `rig/side_right_body.png` when driving right, `rig/side_left_body.png` when driving left.
- `rig/wheel_*.png` (24 px). Wheel choice is a cosmetic unlock.
- `views/three_quarter.png` for the menu.
- Not needed: front, rear, top, the 40 px wheels, the number decal.

Scale: wheelbase 81 px ≈ 1.84 m, so **44 px = 1 m**. Wheel radius 12 px. Axles come from `manifest.json`.

## Physics (own code, no library)
Fixed 120 Hz, no DOM, seeded, like `src/breakrite/engine.ts`.
- Three rigid bodies: chassis and two wheels.
- Each wheel hangs on a spring and damper along the chassis's vertical axis, stiff sideways, with limited travel.
- Terrain is closed polygons. Collision is circle against segment, with sub-steps so nothing tunnels.
- Gas: torque on the driven (rear) wheel, with the reaction on the chassis. Brake: locks both wheels to the chassis.
- Tilt: torque impulse on the chassis with a short cooldown.
- Turn: mirrors the car in place and swaps the driven wheel.
- Every tuning number lives in one `tuning.ts`.

A Maluch is long and low next to Elastomania's bike, so it will flip less and snag its belly more. Levels are designed around that, and the suspension travel and tilt strength are exaggerated.

## Rendering
Canvas drawn at low resolution and scaled by an integer with nearest-neighbour, so rotated sprites stay chunky. Camera follows with a small look-ahead. Ground is a tiled fill with an edge strip; sky reuses the existing clouds. UI uses the pixel font and `.pf` frames.

## Files
- `src/maluch/`: `types.ts`, `tuning.ts`, `physics.ts`, `engine.ts`, `levels.ts`, `draw.ts`, tests
- `src/screens/Maluchrite.tsx` (menu), `MaluchPlay.tsx`
- `src/domain/maluchsave.ts`: unlocked level, best times, wheel choice; synced like `breakritesave.ts`
- Wiring: `src/App.tsx` (import, route, full-screen list), `src/screens/Apps.tsx`, i18n `en` / `pl` / `la`

## Phases
1. **Feel prototype:** physics, one test track, keyboard and touch. Stop here until it is fun to drive.
2. **Level mode:** apples, flower, spikes, death, timer, 10 levels, save.
3. **Replays and ghost:** record inputs per tick; the deterministic engine replays them.
4. **Hill mode:** generated terrain and fuel.
5. **Extras:** achievements, wheel unlocks, engine sound, level editor, a spot in Bóbr's Games ring.

Phase 1 is done when: the car climbs a 35° slope from a run-up, lands a 3 m drop on its wheels without bouncing off, can be flipped back using tilt in the air, and never falls through the ground in a headless test at full speed.

## Risks
- Feel is the whole game and only hands-on play can judge it.
- Stiff springs can jitter or explode; tests cover rest and hard landings.
- Level design takes longer than the code; the editor may need to come before level 10.

## Open choices
- Lead mode: Elastomania levels (planned here) or Hill Climb Racing (fuel and upgrades).
- Name.
