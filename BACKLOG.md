# Backlog

Small open items. Bigger work, in order, is in [docs/ROADMAP.md](docs/ROADMAP.md); what is built is in [docs/STATUS.md](docs/STATUS.md).

- Add an item under its area, in a line or two. Delete it when it is done: the commit is the record.
- This list was sorted on 2026-12-22 from the [old backlog](docs/archive/BACKLOG_2026-12-06.md), which keeps the full detail. Items were carried over as written there, not each checked against the code, so check before starting one.

## Needs a phone or another browser

Covered by the phone session in the roadmap. Watch for these in particular:

- [ ] The keyboard covering a mind map box or a form field
- [ ] Rotating a tablet flips the interface between 2x and 1x
- [ ] Two-finger pan and zoom in mind maps and Sanctuary; joystick and rock aiming
- [ ] Paperplane: gaps or missing hills where near and far ground meet; stars or haze showing a seam at the planet's edge
- [ ] Pushups: the brightness threshold, calibration and 3-second pace bonus are guesses
- [ ] Photo mode: is the picture what the frame showed?
- [ ] Safari and Firefox: full height, frame sharpness, install, full screen

## Needs a native speaker

- [ ] Latin and Polish written for the web: achievements, Start Here, Pixelite, notes, emoticons, the crash screen
- [ ] Android's own Polish has "Starożytnym Bóbr" (should be "Starożytny Bóbr")

## Art

- [ ] A calendar sprite for the Planner, and icons for Settings, Apps and Pixelite
- [ ] Bóbr: a sad-and-hungry animation, and a throwing animation for the rock game
- [ ] World map beavers: female, baby and young walking, swimming, gnawing, building; burrow stages and dam pieces
- [ ] Body, Mind and Soul icons without English text in them
- [ ] Floralite, optional: bare spruce branches, a forked trunk, a pollard head, an upright spruce leader

## Tasks, habits and planner

- [ ] Planner: stretch a task block to change its length; move "this and the following" turns of a habit; choose the days of an "N times a week" habit
- [ ] A time field in the task form
- [ ] Start Here: suggestions by level, harder steps from the old app, more emphasis for new users
- [ ] Bóbr's items appear only while Home is open. *To decide: catch up on time away, with a cap?*
- [ ] The extra items (acorn, feather, honey and others) have pictures but no slots or use

## Chat, notes, mind maps and exercise

- [ ] Chat history is not synced between devices
- [ ] Notes: lists, links, pictures, export as a file
- [ ] Mind maps: undo after closing, the user's own frames, show a finished task on its box
- [ ] Exercise: add or remove sets in a finished workout
- [ ] Emoticons: the 12 planned feelings are drawn but not used by Bóbr's moods

## Look, layout and accessibility

- [ ] A full screen-reader pass, and keyboard focus in the chat and task cards
- [ ] Not customisable yet: achievement cards, chat bubbles, event dialogs, the level card, inventory slots, dropdowns
- [ ] Style names (frames, bars, chips, tabs) are not translated
- [ ] Settings, chat, habit detail and Start Here stay one narrow column on wide screens
- [ ] A new frame's accent colour and dark-text setting are typed by hand in `themes.ts`
- [ ] The `/kit` page does not show the newer pieces

## Rock throwing and Sanctuary

- [ ] Rock throwing: arrows for a path that leaves the field, accuracy on the leaderboard, tuning Time Trial by playing
- [ ] Sanctuary: a link from Home, block rotation, island size and seed, and a tie to the game

## Paperplane

- [ ] Moon trip: check there is fuel for the capture and landing before leaving; capture on arrival
- [ ] A capture burn once gave about 75% of the planned speed; cause not found
- [ ] No touch buttons for pause, interact and dogfight
- [ ] Layouts: free view and on-foot controls cannot be moved, and layouts do not sync
- [ ] Photo mode: zoom, a gallery, the world's name in the file name
- [ ] Terraced Lake District: chunks build on the page instead of the worker; no lake outlets or achievements
- [ ] Planet: water, fire and wet ground go stale after crossing a face's edge
- [ ] Far ground is darker and greener than near ground at night
- [ ] Beavers walk straight through trees
- [ ] The old arcade moon in `celestial.ts` is kept only for its tests
- [ ] A full world save measures distance on the flat map, so tiles just over a planet face's edge can count as far away

## Offline, build and tests

- [ ] A Lighthouse check on scrypture.app, and an "Add to Home Screen" hint
- [ ] End-to-end tests for the planner, a game and Paperplane
- [ ] Move art that only scripts or the Living World page read out of `public` (`terrain/fauna-review`, previews, height and surface maps)
- [ ] `generated_images` (19 MB) is tracked although `.gitignore` lists it
- [ ] The main script is 1.6 MB: see what Home does not need
- [ ] `turnbased.ts` is groundwork for a turn-based dogfight that has no screen

## Decided, do not reopen without a reason

- Rivers and terrain differ from Android on purpose; so do mind map boxes, Sanctuary and the rock game. The reasons are in the [old backlog](docs/archive/BACKLOG_2026-12-06.md) and [done list](docs/archive/BACKLOG_DONE.md).
- Unlocked achievements stay unlocked after an undo.
- The app stays `standalone`, not `fullscreen`, so an installed app can be left.
- The save format stays at version 1 until a change cannot be filled in with defaults.
- Reminders work only while the app is open or installed: there is no push server.
