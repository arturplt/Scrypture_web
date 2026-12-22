# Mind Arcade roadmap

> **Archived 2026-12-22, no longer kept up to date.** Replaced by ../ROADMAP.md (Mind Arcade).

The quiz hosted by Bóbr (`/apps/quiz`). Specs: `~/Downloads/scrypture-universal-quiz-spec.md` (universal engine) and the earlier GeoQuiz spec. Engine in `src/quiz/`, screen in `src/screens/MindArcade.tsx`, save in `src/domain/quizsave.ts`, data pipelines in `scripts/quiz-data/`.

## Done

| Area | State |
|---|---|
| Engine | Seeded generator, 5 answer kinds (choice, number, set, word), session rules, scoring, no repeated questions (also across rounds) |
| Modes | Classic, Last Stand, Quickfire (clock stops while you read the answer), Don't Match Bóbr |
| Topics | Math (13 templates), Geography (14, 195 states, flags), Science (tables + facts), General (facts), Words (13, 50k-word list) |
| Progress | Mind XP (30/day cap), achievements (3), best scores, per-kind hit table, sync merge, Bóbr chat entry |
| Data | GeoNames + flag-icons (MIT) + SCOWL, built by scripts, licences shipped in `public/quiz/` |

## Phase 3: return-visit features (done)
1. **Daily Challenge**: one seeded round per UTC day, same for everyone; streak counter in `QuizSave`; one achievement.
2. **Mastery review**: use the saved per-kind hit rates to repeat weak kinds more often; a "Practise mistakes" mode.
3. **Tidy**: drop the duplicate "Answer / For example" lines, number pad for numeric answers, word-prompt difficulty tuning.

## Phase 4: more ways to answer (done)
4. **Multi-select** ("tick all neighbours of X") and **Name Them All** (collect many valid answers toward a target; needs per-question answer tracking in the session).
5. **Ranking** (order 3-5 items by area, population, atomic number; buttons, never drag-only) and **Matching** (pair countries with capitals).
6. **Category Chain** (each answer must relate to the last and not repeat: a bordering country, or a word starting with the last letter) and **Mystery Answer** (clues, score falls as more are revealed).

## Phase 5: more content (partly done: currencies, cities, landmarks, physical geography, spelling, ~100 more facts; a Challenges list to check them)
7. **Geography facts**: hemispheres, equator/tropics, currencies, official languages, flag features (stars, crescent, colours; hand-curated and reviewed).
8. **Curated science, history and general facts**: grow from ~60 towards a few hundred; every fact reviewed by you (hand-written, not checked against a dataset).
9. **Spelling corrections** (needs a misspellings list), **cities, mountains, rivers, lakes, landmarks** (new datasets and licences to confirm).

## Phase 6: maps (done: tap a country, shapes, pin the capital; outlines from Natural Earth 1:110m)
10. The globe is procedural: no countries to pick. Needs a real boundary dataset (Natural Earth, simplified) and a flat 2D map view, then select-a-country, pin placement with distance scoring, silhouettes. Largest size and design cost; decide after phase 5.

## Quality gates (run alongside every phase)
- **Offline**: test the geography and word packs with the network off; add an "offline ready" indicator.
- **Phone**: type answers with the app's on-screen keyboard; check small screens.
- **Accessibility**: screen reader pass, high contrast, reduced motion, visible focus; the flag-picking questions are visual by nature.
- **Performance**: measure generation time (p95), retained memory, chunk sizes on weak hardware; budgets: quiz code < 100 KB, data < 1 MB per topic pack.
- **Content safety**: review the word blocklist and fact wording before each data refresh.
- **Provenance**: keep `public/quiz/sources.json` and the licence files in step with every new dataset.

## Decisions to revisit
- Whether map questions are worth the extra data and view (phase 6).
- Whether to add a Polish names/UI-data layer (names are English-only for now).
- Whether results should ever count for anything competitive (today: honest local play, nothing server-checked).
