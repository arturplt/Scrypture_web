# Where Scrypture is

As of 2026-12-22, `main` at 577dfe38. What to do next is in [ROADMAP.md](ROADMAP.md); small open items are in [../BACKLOG.md](../BACKLOG.md).
Change this page in the same commit that finishes or starts a feature. The code and its tests win where they disagree with it.

**Built** means it is in the app and used. **Not verified** says what nobody has checked yet.

## The app

| Area | State | Not verified, or open |
|---|---|---|
| Tasks, habits, planner, chat, Start Here, achievements | Built | Real phones; the Latin and Polish written for the web |
| Notes, mind maps, exercise and Pushups, emoticons | Built | Touch; Pushups with a real camera |
| Themes, sizes, accessibility settings | Built | Screen reader; Safari and Firefox |
| Saves, export and import, account sync | Built. The save format is still version 1, with fixtures for old saves | |
| Offline | Built: the app and the pen install (about 23 MB), a game's art is kept once it has been opened | An iPhone; a Lighthouse check |

## Bóbr's world

| Area | State | Not verified, or open |
|---|---|---|
| The pen on Home | Built, see [PEN.md](PEN.md) | Frame rate on phones |
| Arthur, his wardrobe and moves | Built, in the pen | |
| Bóbr's rig and life stages | Built | |
| Lantern and torch light indoors | Built | |
| The classic pen | Still used by onboarding, story scenes, the egg and games in the pen | To be retired |
| Faunarite: birds, insects, wildlife, life stages, fishing, field notes | Built | |
| Floralite: trees, plants, garden | Built | |
| Build, catalogue, rooms, valley map, Rigrite | Built | |
| Marine and freshwater packs | Art plans only (`art/marine`, `art/freshwater`). The pen's coast uses catalogue sprites | Everything in the packs |

## Games

| Game | State | Not verified, or open |
|---|---|---|
| Rock throwing | Built: arcade, practice, time trial | Touch aiming |
| Paperplane | Built: flat, hills, planet and Lake District worlds, gliding, orbit, moon trip, photo mode, world generator with sculpting | Most of the 3D work on a real phone or graphics card |
| Maluchrite | Built: campaign, endless hills, half-pipe, garage, level editor | The slowdown on phones is gone, Artur reported on 2026-12-22. Levels cannot be shared by code |
| Breakrite | Built, with an editor | |
| Mind Arcade | Built: quiz topics, maps, daily challenge, word games | More facts, reviewed by a person |
| Rhythm & Reflex | Built | |
| Pyrorite | Built (Apps > Create) | |
| Underburrow | An idea only: no code | |

Tunerite and Recipes in the Apps list are separate sites, not in this repository.

## Health

- Type check, unit tests, build and the end-to-end test run on every push to `main`; the site deploys only when they pass.
- The end-to-end test covers a new user's first minutes in English, at desktop and phone size, and opening the app offline. It does not open the planner, the games or Paperplane.
- `src/screens/WorldMap.tsx` (about 3,400 lines) and `worldgl.ts` (about 1,900) are the two files that are hard to change safely.
