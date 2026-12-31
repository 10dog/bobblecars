# Proper Car Football (carfooty) — Agent Guide

Turn-based car football. Plain ES modules, zero build step. The only runtime dependency is Three.js, loaded from a CDN by the import map in `index.html`.

## Commands

- `npm run dev` — starts the local static server at `http://localhost:3000`
- `npm test` — runs deterministic physics tests (`node --test tests/*.test.mjs`)

## Module Layout

- `index.html`, `style.css` — page shell and HUD styles
- `src/rules.js` — pure game rules and deterministic physics (`TUNE`, `Match`). **No DOM, no rendering, no `Math.random()`.**
- `src/bot.js` — AI move search using `Match.clone()`; `think()`/`botUse()` run synchronously (Node tests), `thinkAsync()` uses the worker
- `src/bot-worker.js` — runs `think()` off the main thread
- `src/bots.js` — small maths helpers and the WebAudio synthesizer
- `src/toon.js` — cel-shading kit: toon materials, ink outlines, `bake()` for merging parts, `fade()`, thumbnails
- `src/cars.js` — the five car clubs: models, juice, cosmetic wear, thumbnails
- `src/props.js` — power-up pieces, traffic cones, supply crate, corner bumpers
- `src/stage.js` — Three.js scene: camera, pitch, crowd, goals, ball, decals, particles, pointer-to-pitch picking, venues (`setVenue`)
- `src/crowd.js` — home/away fans, scarves and handheld signs
- `src/park.js` — the Sunday League park: ground, railings and scenery
- `src/venues.js` — the Sports Hall, 5-a-Side Cage and Winter Pitch: ground pictures and scenery (`VENUES` in `src/stage.js` wires them up)
- `src/challenges.js` — Set Pieces puzzles and their judging (pure, no DOM); screens are in `src/game.js`
- `src/tutorial.js` — the guided first-to-2 match against Barry: banner lines (`LINES`), set crates, his visible arrows (pure, no DOM)
- `src/stats.js` — lifetime stats and achievements reducer, shared by the browser and `accounts.mjs` (pure)
- `src/profile.js` — saves and syncs stats, draws the Your Record screen
- `src/net.js`, `rooms.mjs` — online client and room rules, including reconnecting; `server.mjs` (local) and `worker.mjs` (Cloudflare) both run `rooms.mjs`
- `accounts.mjs`, `migrations/` — guest and Google accounts on Cloudflare D1
- `src/saves.js` — spots goal-line saves by a car, piece or power-up (pure)
- `src/replays.js` — plays match logs back and keeps the last few matches in `localStorage` (pure)
- `src/debug.js` — debug overlay (`D` key), hitboxes, forecast, live `TUNE` sliders, replay viewer (Replays tab)
- `src/game.js` — screens, input/aiming, HUD, Training mode, power-up signals, replays, main loop, Set Pieces and online flow

## Invariants

- Keep `src/rules.js` 100% deterministic so forecast, replay, and future multiplayer stay in sync.
- Pre-launch dev: prefer clean renames and schema changes over legacy workarounds; flag any data wipe plainly up front.
- One camera, in `src/stage.js`. Pitch `(x, y, height)` is world `(x, height, z)`; models face +X.
- Keep cars, props, and wear cosmetic: they read the match state and never change it.
- Anything that changes a match outside the `Match` rules (such as a one-turn crate pool) must go in the match log and be honoured by `openTurn()` in `src/replays.js`, or replays drift.
- Hitboxes in `src/rules.js` must match what is drawn in `src/stage.js`, `src/cars.js`, and `src/props.js`.
- Run `npm test` after any change to `src/rules.js` or `src/bot.js`.
- Update `PATCHNOTES.md` for player-facing gameplay, balance, or behaviour changes (including replays/modes): plain-English bullets, no internal variable names, no paragraphs. For numeric changes use `Name: old -> new` without extra words like "increased"/"reduced". Group related changes with a short `Reason:` bullet; skip purely cosmetic/UI styling tweaks.
- Bump `BUILD` in `src/version.js` (and `package.json`) on each player-facing deploy, put that version number in the `PATCHNOTES.md` heading, and report it when deployed.

## Screenshots & Visual Verification (Strict)

- Do not take screenshots for physics, rules, or AI changes (`src/rules.js`, `src/bot.js`) — verify those with `npm test` and logs.
- Only take screenshots when verifying visual or layout changes (`src/stage.js`, `src/cars.js`, `src/props.js`, `src/game.js`, `style.css`), and only after finishing the change (not after every small edit).
- Keep screenshots small (`~600px` wide max). Never capture or inspect full-resolution full-page screenshots — resize down or crop tightly to the specific region being checked (e.g., one corner bumper or the HUD bar) before inspecting.
- Batch visual checks into 1–2 targeted captures instead of taking multiple redundant shots.
