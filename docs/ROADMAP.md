# Roadmap

Only open work, in order. What is built is in [STATUS.md](STATUS.md), small items are in [../BACKLOG.md](../BACKLOG.md), and finished plans are in [archive/](archive/).
When something here is done, delete it and update STATUS.md in the same commit.

## 1. A session on real phones

Most open questions need a device, and the answers may change what comes after.

- **Maluchrite** starts smooth and turns choppy after a few seconds. Record the first 2 seconds, seconds 5 to 20, and the last minute of a 5-minute run with its performance display, in both orientations. Look for the cause before changing anything.
- **The pen:** `?perf` standing still, walking, at night, and in a room with lamps.
- **Paperplane:** a Hills world with `?perf`, then an ascent to orbit.
- **Everything else:** touch gestures, typing with the on-screen keyboard, installing, opening offline, vibration, reminders, and Pushups with the camera.
- Try an Android phone, an iPhone and Firefox.

**Done when** each screen has been used on a phone and each problem is fixed or listed.

## 2. One pen

- Move onboarding, story scenes, the egg and the games to the native pen.
- Give the native pen quality levels if the phone session shows it needs them.
- Then remove the classic pen, its switches and the art only it uses.

**Done when** nothing imports `PenScene`.

## 3. Visual consistency

The rules are in [Scrypture_Pixel_Art_Rules.md](../Scrypture_Pixel_Art_Rules.md).

- Find the atlases that still have black outlines, stray speckles or half-transparent edges, with a script that lists them.
- Fix them pack by pack, comparing before and after at 1x.

## 4. World simulation

Detail: [ecosystem](archive/ROADMAP_ECOSYSTEM.md) and [beavers](archive/ROADMAP_BEAVERS.md).

- Save clouds, river lines, fires and wet ground, so a world reopens as it was left.
- Let vegetation die back, and give each biome its own rates. Today only fire removes plants, so deserts slowly turn green. *To decide: can trees die of drought?*
- Beavers: a winter store, floods, longer or second dams, dams on terraced hills, and a colony near the start.

## 5. Paperplane

Detail: [terrain speed](archive/SCRYPTURE_TERRAIN_OPTIMISATION_ROADMAP.md), [world generator](archive/SCRYPTURE_WORLD_GENERATOR_ROADMAP.md) and [terraces](archive/ROADMAP_TERRACE.md).

- Measure near ground, water, sprites and post-processing, about half of the graphics time and never measured apart.
- Find the slow part of the ecosystem step seen on a weak laptop (48 ms a frame).
- World generator: inspect a region at full detail, and choose the planet's size.
- Show sculpted hills from far away.

## 6. Mind Arcade

- More facts, each reviewed by a person.
- An "offline ready" sign for the quiz packs.
- A screen-reader pass.

## Later

- Under the sea: [the marine plan](PEN_MARINE_ROADMAP.md) and [the freshwater pack](PEN_FRESHWATER.md).
- Underburrow, the mining game.
- Sharing Maluchrite levels by code.
- Splitting `WorldMap.tsx` and `ecosystem.ts`, a part at a time, when a change touches them.
