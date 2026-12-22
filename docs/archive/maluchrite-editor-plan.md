# Maluchrite map editor: plan

> **Archived 2026-12-22, no longer kept up to date.** Replaced by ../ROADMAP.md. Built, except sharing levels by code.

Draw your own level, test-drive it at once, keep it, share it. It follows the Breakrite editor: up to 20 custom levels that sync with the profile.

## The screen
Full window, the game's own drawing (what you see is what you drive), a 0.5 m grid and a tool bar.

| Tool | Tap | Drag |
|---|---|---|
| Ground | add a point | move a point |
| Hill / Ramp / Pit | stamp that piece at the end of the road | |
| Pine cone | place | move |
| Spike | place | move |
| Target | move it | |
| Start | move it | |
| Erase | remove a point or item | |

- **Moving around:** two fingers, middle drag or arrow keys to pan; pinch or wheel to zoom.
- **Undo / redo,** clear, and a name field.
- **Test drive:** starts from the start point; "Back to editor" returns to the same view. A key starts from the middle of the screen instead, to try one section.

## Rules the editor keeps
- The ground is one line running left to right, so points cannot cross back (vertical steps are fine). End walls are added automatically.
- Snaps to 0.25 m.
- To save: at least one cone, a target, and the start and items above the ground.
- Limits: 400 m long, 300 ground points, 60 cones and spikes.
- Warnings, not blocks: slopes over 44°, and one-way lips behind the start.

## Playing custom levels
- A "My levels" list under the numbered levels: play, edit, copy, delete.
- Best time and ghost per level. No coins or achievements, so a one-metre level cannot be farmed.
- A level shows a tick once you have finished it yourself. Editing it removes the tick and its time.

## Sharing
Copy a level as a short text code, and paste a code to import it. Everything imported is checked against the limits above.

## Files
- `src/maluch/editor.ts`: edits, undo, validation, encode / decode (no DOM, tested)
- `src/maluch/levels.ts`: export a `makeLevel(data)` that the built-in `Road` builder and the editor both use
- `src/screens/MaluchEditor.tsx`: the canvas and tools
- `src/maluch/draw.ts`: take a free camera and zoom, grid and handles
- `src/domain/maluchsave.ts`: `custom[]` and `removed[]`, merged by id and newest edit, as in `breakritesave.ts`

## Phases
1. **Draw and drive:** ground, cones, spikes, target, start, undo, test drive. One draft kept on the device.
2. **Keep:** names, My levels list, validation, sync, best times and ghosts.
3. **Faster building:** stamps (hill, ramp, pit, bumps, half-pipe wall), copy of a built-in level as a starting point.
4. **Share:** export and import codes.
5. **Later, if wanted:** floating platforms and overhangs. This needs closed shapes in the level format and drawing.

## Open choices
- Floating platforms from the start, or the single ground line first (planned here)?
- Should custom levels use your upgrades (planned: yes), or always the stock car for fair sharing?
