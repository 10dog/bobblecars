# Patch Notes

## v0.2.18 (2027-01-02) — Fullscreen PWA bars fix and Go sideways button
- Restored fullscreen PWA display so top and bottom green system bars are hidden in the installed app.
- Restored the `Go sideways` button when a phone opens upright, locking sideways directly without forcing Web Fullscreen unless needed, and never unlocking orientation when minimizing.

## v0.2.17 (2027-01-02) — Landscape-only lock without fullscreen warnings
- Kept the game strictly landscape-only (never rotates the pitch into portrait) while keeping Web Fullscreen requests and orientation-unlock-on-minimize removed so the PWA stays in landscape without fullscreen warnings or repeat prompts.

## v0.2.16 (2027-01-02) — Remove mobile rotate gate and fullscreen loop
- Removed the blocking "Play in landscape / Go sideways" prompt, Web Fullscreen requests, and orientation-unlock-on-minimize behaviour that caused fullscreen warnings and repeat prompts when switching away from the PWA.
- Switched the PWA manifest to `standalone` landscape mode and enabled automatic portrait/landscape pitch layout so the game plays cleanly in either orientation without nagging.

## v0.2.15 (2027-01-02) — Cleaner Slim and Line aim guides
- Removed the white centre stripe from `Slim` so it is simply a clean skinnier arrow.
- Removed the arrowhead from `Line` so it is a pure pulsing line matching the arrow's length and angle.

## v0.2.14 (2027-01-02) — Aim guide styles and quick Settings button
- Removed the long full-roll dotted sightline during matches.
- Added an `Aim guide` setting in Settings with three styles: `Arrow` (classic), `Slim + Line` (skinnier arrow with a crisp centre line), and `Line` (a clean line matching the arrow's exact length and angle).
- Added a quick `Settings` button to the top-right corner bar during matches and Training, and grouped Settings into `Controls`, `Match & Display`, and `Audio`.

## v0.2.13 (2027-01-02) — Training tools, top-down view, clearer sightline, and debug panel overhaul
- Fixed Training toolbar button highlighting so active toggles (`Aim`, `Move`, `Top-Down`, `Hitboxes`, `Forecast`, `Opponents`) stand out in bright gold instead of blending into the pitch.
- Added right-click + drag in Training to reposition any car, the ball, or placed items without leaving `Aim` mode.
- Added `Top-Down` (`C`), `Hitboxes` (`H`), and 6 quick setup templates (`Kick-off`, `Straight Shot`, `Cut / Slice Shot`, `Long Shot`, `Wall / Corner Bank`, `Tight Pack`) to Training.
- Brightened and thickened the dashed ground sightline and added dark outlines to Training forecast dots so both read clearly on every pitch.
- Redesigned the `D` debug panel with toggle pills, speed presets, a `Top-Down` toggle, per-slider reset badges, `Cars` tab naming, and a cleaner live readout.

## v0.2.12 (2027-01-02) — Aiming accuracy and readability
- Fixed aiming near the ball warping vertically (which caused dragging just below the ball to pull the aim backwards and dragging through the ball to jump); aiming now stays on one flat ground plane across the whole pitch.
- Slimmed down the aim arrow so the head no longer covers the ball up close, and added a subtle dashed ground sightline for the active car showing its straight-line path and roll distance.
- Replaced the faint oversized ball planning ring with a crisp true-size ground footprint ring under the ball so its real turf position is clear against the 3D camera angle.

## v0.2.11 (2027-01-02) — Stability, host controls, crate spacing, and two-pass GIFs
- The 3 offered formations are now derived deterministically from the match seed, kickoff number, and side, so refreshing, reconnecting online, or resuming a saved Career match always offers the exact same 3 choices.
- Fixed live resync failures leaving online clients stuck in a reconnecting state, and unified remaining phase/replay teardowns.
- Only the room host can return an online match to the lobby; non-hosts see Leave room in the match menu and can open Match Items in the lobby in read-only mode to see which items are enabled.
- Supply crate spacing: 2 -> 3 turns (2 full turns between drops, keeping the 2-crate pitch cap).
- Debug panel (`D`) is now restricted to local development and admin accounts.
- Goal `Save GIF` now exports both replay angles (full-speed normal camera followed by close-up slow-mo) in one GIF at the existing quality.

## v0.2.10 (2027-01-01) — Online sync, reconnect speed, and menu stability
- Opening the menu or Settings during an online match no longer pauses replays or blocks automatic turn lock-in when the clock runs out.
- Closing Settings while picking a formation returns to the same 3 choices without reshuffling, or drops straight into aiming if kickoff already happened.
- Fixed Local 2P `Esc` -> Resume on the hand-over screen returning to an empty pitch instead of the hand-over prompt.
- Online matches now resync cleanly if a kickoff or launch arrives while a turn or save replay is still finishing, without losing saved match highlights.
- Skipped winning-goal replays online now go straight to Full Time instead of formation picking, and late skip signals no longer interrupt formation picking.
- Co-op formation waiting now shows "Waiting for teammate to pick formation" for the non-picking teammate and preserves early opponent-ready status.
- Silent benched hosts now time out and hand over CPU host duties automatically, and late formation messages can no longer apply to a future kickoff.
- Silent disconnect detection: 24s -> 10s in the foreground, with miss-counting paused while the tab is backgrounded and an immediate 2.5s check when returning or coming back online.
- Room silent timeout: 30s -> 20s.
- Added a top-level reconnecting banner that stays visible over menus and formation pickers.

## v0.2.9 (2027-01-01) — Cleaner title screen layout
- Kept `Proper Car Football` on a single line across desktop and mobile landscape.
- Grouped the title screen into primary play modes (`Career League`, `Quick Match`, `Online Room`), a separated `Practice` row (`Tutorial`, `Training`, `Set Pieces`), and a lighter utility strip (`Your Record`, `How to Play`, `Settings`).
- Removed the duplicate sound toggle from the title card (sound remains in Settings and the in-match mute button).

## v0.2.8 (2027-01-01) — Floodlit default lighting
- Default lighting: Afternoon -> Floodlit.

## v0.2.7 (2027-01-01) — Move live URL to 10dog.com/games/carfooty
- Moved the live game URL to `10dog.com/games/carfooty` and redirected old `games.10dog.com/proper-car-footy` links to the new address.

## v0.2.6 (2027-01-01) — Fix saved Career match soft-lock and Main Menu pause option
- Fixed a bug where resuming a saved Career League or Car Cup match after a power-up had been played could corrupt the pitch into an empty stadium with no cars.
- Resuming a corrupted saved match now recovers cleanly to the Season Hub instead of soft-locking.
- Added `Main menu (save match)` to the Pause menu in Career matches, and updated the title screen to show `Continue Match` instead of forcing you straight back into a match on load.

## v0.2.5 (2027-01-01) — Title screen Google sign-in
- Added a Sign in with Google button (or your signed-in account pill) to the bottom of the title screen so accounts are easy to find without opening Your Record.

## v0.2.4 (2027-01-01) — iPad scaling, crowd polish, and Graphics setting
- Fixed tablet/iPad HUD scaling: iPads no longer fall into the phone-shrunk layout and now get larger touch targets for Ready, Next Car, power-ups, and menu buttons.
- Extended Stadium side stands so the crowd no longer cuts off at the bottom on 4:3 iPad screens.
- Crowd polish: softened the home/away split into a gradual 60/40 blend with no hard cut-off, cut back handheld sign counts and spread them out, and stopped scarves from lifting off fans' heads.
- Added a Graphics quality setting (`Low`, `Med`, `High`) in Settings to lower resolution and shadows on warmer devices.

## v0.2.3 (2027-01-01) — Club Elo ratings, league table xG, and account sync fixes
- Replaced fixed end-of-season club strength adjustments with a match-by-match club Elo rating (starting at 1575–1425 across the 16 clubs, average 1500).
- Player league matches update Elo at half weight, and every club pulls 15% back toward 1500 between seasons so form cycles naturally without clubs getting stuck at extremes.
- Added `xG` and `Elo` columns to the Season Hub league tables, with full `GF–GA` and `xG–xGA` lines in each club's tooltip.
- Signed-in accounts now always load their server Career and active Season across devices (overwriting stale local saves), warn before overwriting an active guest season on Google sign-in, and clear local league data on sign-out.
- Fixed the "New version available" banner firing on fresh loads or when you are already running the latest build.

## v0.2.2 (2026-12-31) — Balanced home/away league schedule
- Fixed a league schedule bug where one club in an 8-team division played all 7 league matches away (and two clubs played 6 at home). Every club now gets 3 or 4 home matches and 3 or 4 away matches per season.

## v0.2.1 (2026-12-31) — Build version on title screen and Season table order
- Added the build version (`v0.2.1`) to the bottom of the title screen next to Privacy so you can tell which build is live.
- Season Hub dual-table view now always shows Premier Division on the left and Sunday League on the right.

## v0.2.0 (2026-12-31) — Fullscreen PWA, League resume, formation peek, and pitch polish
- Installed mobile apps now launch fullscreen without top/bottom bars or repeated "Viewing full screen" popups when tapping menu buttons.
- Added an in-app update banner so installed apps show a one-tap reload pill when a new build lands.
- Formation picker: hold down anywhere outside the formation box to fade it out and see the pitch behind it.
- Sunday League and Car Cup matches now save after every turn and automatically resume where you left off if you close or reload the app.
- Added Pause -> Abandon match (0–3 forfeit) for League and Cup matches.
- Signed-in accounts now sync career unlocks, active seasons, and full match history to the new `carfooty-db` database.
- Online rooms now run on separate per-room servers instead of sharing a 200-player global limit.
- Added `VAN DIESEL` to the Stadium pitchside boards, renamed Golden Goal to Sudden Death, and toned down the heavy mud and jagged chalk lines on The Park pitch.
- Sunday League: finishing in the top 3 now qualifies for the Car Cup (1st still wins the League Title and Crown).
- Added 6 new league clubs (16 total): 99 Whippy FC (Ice Cream Van), Tow-tal Football (Breakdown Truck), ST United (Fiesta ST), Scorpion FC (Abarth 500), Racing Green Rovers (Triumph TR6 Convertible), and Seven Stars FC (Caterham Seven).
- Career League now runs as two 8-club divisions (Premier Division at the Stadium, Sunday League at the Park), 7 rounds per season, with 2 promoted and 2 relegated each season and both divisions simulated in parallel.
- Club picker now groups teams by their current division in your Career pyramid and shows Crown pips on clubs you have won a league with.
- League Crown now unlocks per club: only clubs you have won a league title with can wear it.
- Match logs and season/career syncs now queue locally and retry when reconnecting or returning from the background, preventing dropped match records or stale server saves.
- Match stats now track both home and away sides: xG (broader shot quality), xGOT (on-target shot quality), xGA and post-shot xG faced (goals prevented), assists across turns (plus long-ball and cross assists), and per-pair block filtering so pile-ups no longer overcount blocks.
- Saved replay GIFs now use descriptive filenames with mode/season, 3-letter club codes, and score (e.g. `S1-442-3-1-BOY.gif`, `QP-VAN-2-0-BUS.gif`).
- Added a one-word playstyle keyword to every club in the club picker, Season Hub fixture ticket, and league table tooltips.
- Swapped home and away crowd ends so each team attacks their own fans' end, and removed the wooden sticks from handheld crowd signs so they sit held up by the crowd.

## 2026-12-30 — Tutorial, save replays, and club car cleanup
- Added a Tutorial on the title screen, next to Training and Set Pieces: a real first-to-2 match against Barry.
  - Turns 1 to 3 have no clock, and Barry draws his arrows on the pitch so you can see his plan and react to it.
  - The first crate is always Boost and the second is always Big Lad, whatever your Match Items are set to.
  - From turn 4 Barry hides his arrows and the clock starts.
  - Tutorial matches do not count towards your record or season.
- Added save replays: when a close goal-line clearance or a power-up keeps out a shot that was going in, you see it again for a couple of seconds before the next turn. You can skip it, and it never plays with reduced motion on.
- Late Run can now be placed on any car, yours or the opponent's.
- Save GIF on mobile now downloads the image file directly instead of opening the share sheet.
- Your Record now also tracks xG (expected goals), assists, clearances, blocks, posts/crossbar hits, bumpers used, and goals against per club.
- Added `CASH 4 GOALS` (yellow) and `TERRY'S TRACTORS` (green) pitchside billboards in the Stadium, and replaced Van United's `CASH OR GOALS` crowd sign.
- Fixed green top and bottom bars sticking after minimising and returning to the game on mobile.
- In online rooms each player watches and skips save replays on their own. Spectators do not see them.
- Saves in Your Record now only count when that car really stopped a goal.
- Shared replay links now play back exactly what happened in the match.
- Reason: Tiny rounding differences could make a replay drift away from the real match.
- Your last 20 matches are kept on this device. Open them from the Replays tab in the debug panel (`D`) to jump between turns, slow down, and move the camera.
- Renamed Muscle Soccer Club to Muscle Car Soccer Club.
- Floodlit nights: all clubs now show balanced headlights and beams, while dark cars keep a softer under-body light pool and lit taxi sign so they stay dark without disappearing.
- Moved the desktop scoreboard to the top-left, the same as on phones.

## 2026-12-30 — Three new pitches
- Added three pitches you can pick for Quick Match, Training and Online rooms. They all play exactly the same as the Stadium and the Park:
  - Sports Hall: a varnished wooden court with fans up on the balcony, and tyres that squeak when they slide. It is always evenly lit, whatever your Lighting setting.
  - 5-a-Side Cage: floodlit astro turf inside a wire cage, with fans pressed up outside it.
  - Winter Pitch: frosty grass with bright orange lines, falling snow, and fans in coats and bobble hats. Flakes are switched off if your device asks for reduced motion.
- Shared replays now remember which pitch the match was played on.

## 2026-12-30 — UI refresh, club crests, and Sunday League newspaper
- Added a Pitch setting (`Stadium` / `Park`) in Settings alongside the Match Lobby switcher; Set Pieces now always play in the regular Stadium, and returning to the title screen restores your chosen pitch.
- Made Proper Car Football installable as a PWA with the league crest as the app icon.
- Replaced menus and buttons with a cleaner bevelled frame style and new lettering (`Barlow Condensed` and `DM Sans`), and fixed buttons that previously clipped or overlapped their text.
- Upgraded all 12 club badges to distinct, crisp silhouettes that stay readable at scoreboard and picker sizes.
- Replaced the Sunday League hub with a 2-page local newspaper (`The Sunday Banger`) that flips between Front Page (match-driven headline, goal still photo with replay button, and next matchday ticket) and Table & Fixtures (full league table, who is playing who in the round, and squad sheet).

## 2026-12-30 — Set Pieces, Park pitch, two-pass replays, reconnecting, and Your Record
- Pitch view is now always horizontal (landscape) — resizing a window no longer flips the pitch vertically.
- `Escape` now steps back out of every menu/modal as well as opening and closing the pause menu in a match.
- Formation picker heading now says `Pick formation`.
- Crowd handheld signs: 21 -> 7 in the Stadium, 8 -> 3 at the Park, slightly smaller with natural hand-held tilt, kept clear of edges, and added `I PAID £10 FOR THIS`.
- Fixed kickoff banners overlapping the aiming hint bar at the top of the pitch.
- Added Set Pieces on the title screen: 12 one- or two-turn puzzles with set positions, scripted opponents, and a tick for each one you beat. Failed attempts restart with your last arrows still there; press `R` to start again at any time.
- Added a muddy Park pitch:
  - Sunday League matches are played at the Park.
  - Car Cup matches are played at the Stadium.
  - Quick Match and Online rooms can pick either.
  - Both pitches play exactly the same.
- Goal replays: 1 pass -> 2 passes. The first is at full speed from the normal camera, the second is the slow-motion close-up. Skipping (or an online skip vote) ends both.
- The crowd is now split into home and away fans in their club's colours, and only the scoring side's fans celebrate, including in replays.
- Press Ready again to unready and change your moves, as long as the other side has not locked in. The clock keeps running while you are locked, so it never buys extra time.
- Reason: One early click no longer costs you a turn.
- Supply crates now avoid repeats: nothing that is in another crate, in either player's hand, or was in one of the last 4 crates. With only a few items switched on in Match Items, the oldest ones come back first.
- Reason: The same item kept turning up back to back.
- Online: a player who loses connection mid-match keeps their place for 60 seconds, and refreshing the page puts you straight back into the match without a room code.
- Reason: A dropped connection used to end the match for everyone.
- Added Your Record on the title screen: lifetime wins, goals, saves, items used, club records, and 25 achievements. It saves automatically, with optional Google sign-in to keep it across devices.
- Fixed watching the highlights after a Quick Match counting that match more than once in your career totals.

## 2026-12-29 — Match Items picker & Training forecast shortcut
- Added a Match Items chooser in Settings and the Match Lobby to turn individual power-ups (or whole Pitch / Car / Match groups) on or off for supply crate drops. Turning all items off disables crate drops altogether.
- Online room hosts can set the room's active item pool from the lobby.
- Pressing `F` in Training now toggles the aiming forecast line on and off.
- Reason: Makes it easy to test, balance, or curate which items appear in a match and quickly clear the pitch view in Training.

## 2026-12-29 — 12 new power-ups, Training mode, and clearer signals
- New pitch power-ups:
  - Oil Slick: cars and the ball lose their grip for 0.8 seconds and slide much further.
  - Speed Camera: fast cars get flashed and slam on the brakes; slow cars and the ball pass through.
  - Roadworks Cones: three cones stop the ball; any car knocks the ones it hits flying.
  - Speed Bump: halves the speed of any car that crosses it; the ball rolls straight over.
  - Mini-Roundabout: sweeps cars round clockwise; the ball rolls straight over.
- New car power-ups, each for one of your cars:
  - Late Run: waits 0.4 seconds on the handbrake before setting off, with a traffic light above the car.
  - NOS: launches 1.45 times faster and leaves burning tyre tracks.
  - Handbrake: stops dead at its first hit on the ball or another car.
  - Honk: shoves nearby cars and the ball away at launch.
  - Magnet: gently bends close balls towards the bonnet.
- New instant power-ups:
  - Small Goals: goal width 210 -> 126 for one turn.
  - Through Ball: after its first touch the ball passes through every car. It bounces off a red barrier across your opponent's goal, while your own goal stays open.
- Reason: More ways to set traps, time runs, and clear crowded corners.
- Boost now sits on a flat rectangle the same size as the Ramp instead of a round pad, and works across the whole rectangle.
- Added brake lights whenever a car is held or braking.
- Swap Goals, Big Bumpers, Move Ball, and Small Goals now play a half-second show on the pitch with their own sound, and every instant power-up gets a banner saying what it does.
- Reason: Makes it obvious what was just played and which way it points.
- Added Training on the title screen: drag the ball, cars, and pieces anywhere, use any power-up as often as you like, switch opponents and the forecast line on or off, and press Reset Setup (or R) to retry the same shot.
- Goals now play out on the normal view and pause for a beat before the replay.
- Replays can be skipped with a click or any key; online rooms show the vote (`Skip 1/2`) and skip once everyone playing agrees.
- Computer-only league results now follow each club's style: Double Deckers play tight, low-scoring games and Tractor Boys play high-scoring ones, with every club still about equally likely to win.
- The computer picks which car gets a power-up by trying each one first.
- Fixed online matches against the computer sometimes showing its power-ups in different places on each screen.

## 2026-12-29 — Sunday League, The Car Cup, upgraded AI playstyles, and League Crown
- Added Sunday League single-player season mode: pick a club, play all 9 rivals in a saved round-robin table, and track per-car goals and saves across your squad (`#1`–`#4`).
- Added The Car Cup: finishing 1st in the Sunday League unlocks a 3-match single-elimination cup against 3rd place, 2nd place, and a Cup Boss in the Final (`Scuderia Veloce` or `Gaffer United`). Beating a Cup Boss unlocks it as a playable club.
- Added the League Crown roof topper cosmetic (unlocked and auto-equipped on winning the Sunday League, toggleable in the lobby and season hub) with tracked goals, wins, and saves while worn.
- Upgraded the CPU AI with football role search (shots, bank shots, tackles, keeper cover), multi-round hill-climbing refinement, adversarial reply checks, simulated power-up placement, background pre-thinking while you aim, and consistent hidden playstyles for every club.
- Added a skull button in CPU skill selectors (Quick Match, Online rooms, and Sunday League) to pick the Boss AI tier directly.
- Removed the constant background crowd loop and random terrace drums/chants; crowd audio now only reacts to match events (goal roars, close-chance swell, cheers, near-miss "ooh"s, big crash boos, and full-time applause).
- Reason: Gives solo play a full season-to-cup progression loop, stronger and more varied AI opponents, and concrete rewards for winning.

## 2026-12-29 — Real recorded match sound
- Replaced the synth crowd, crashes, kicks, posts, and whistle with real recordings, with several versions of the main sounds so they do not repeat back to back.
- Added a subtle real stadium crowd behind every match that swells as the ball gets close to goal, plus occasional distant drums and chants.
- Added goal roars followed by the scoring club's car horn, "ooh" reactions on near misses, occasional boos on huge crashes, and applause at full time.
- Added a different real engine for all 10 clubs: a rev at launch and a driving sound that follows car speed (silent while planning).
- Added an Engines volume control in Settings.
- Reason: Makes matches sound like a real ground and each club sound like its own car.

## 2026-12-29 — Formations, tooltips, replay/GIF quality, Settings redesign, and audio polish
- Added 6 new formations: 6 -> 12 total (3 Attack: Wings, Spear, Twin; 3 Defence: Wall, Wedge, Counter); each kickoff randomly offers 3 of the 6 for your role.
- Added instant hover tooltips for held power-ups, opponent mystery power-ups, placed field items and supply crates on the pitch, HUD buttons, lobby clubs/kits, and Settings options.
- Upgraded goal replays to a dynamic sweeping camera that drops lower and tracks the ball toward goal, rebuilt GIF export with an adaptive 256-colour palette (640px, 20 fps), and locked replay recording to exact 60 Hz physics snapshots with crates and 3D ball spin.
- Redesigned Settings into a compact two-column no-scroll layout, removed Ball style (locked to Classic), hid touch-only options on desktop, and allowed clicking outside modals or pressing Escape to close them.
- Upgraded Afternoon lighting with a lower sun angle for clearer car shadows and gradual golden-hour drift over a match (warming floodlights on in long matches).
- Added kit-matched rectangular underglow and a real underbody point light underneath The Boy Racers (`90s Rally`) during Floodlit night matches.
- Added car-class pitch and weight variety to car-on-car hits, separated ball-on-post (crisp ring) and ball-on-crossbar (higher ring) from car-on-post (dull bumper clunk), and balanced effects volume down to sit more comfortably.
- Reason: Fixed washed-out GIFs and inaccurate replays, made Settings readable at a glance, brought planning and Afternoon matches to life, and made collisions easier to read by ear.

## 2026-12-28 — Proper Car Football rebrand, 10-car roster, and home/away kits
- Renamed the game to Proper Car Football.
- Expanded the club roster: 7 -> 10 clubs — kept White Van (Van United), 4x4 (4x4x2s), and Pickup (Flatbed FC); replaced Beetle, Hatch, Saloon, and Estate with Double Decker (Double Deckers), Black Cab (Black Cabs), Mini (The Minis), Tractor (Tractor Boys), 90s Rally (The Boy Racers), Muscle Car (Muscle Soccer Club), and Camper (The Campers).
- Added home and away kit colours for every club: both sides always default to Home in the lobby (tap your car to pick Away) with a clear warning banner only on hard colour clashes (Away auto-switches at kick-off if still clashing).
- Restored Van United default colour to amber-yellow (`#f2b838`) with white away, and Double Deckers away to classic green.
- Fixed Save GIF on desktop to download directly instead of opening the OS share sheet, and changed Pause -> Back to lobby to return multiplayer rooms to the lobby together.
- Replaced the lobby arrow carousel with a 2x5 club grid so all 10 teams are selectable without scrolling.
- Updated pixel-art club shields for all 10 clubs.
- Restricted drag-to-continue aiming (picking up from a selected car's existing arrow) to touch devices so mouse dragging on desktop always starts a fresh aim.
- Fixed text inputs (player name and room code) losing focus immediately on click and triggering keyboard shortcuts while typing.
- Reason: Gives the game a distinct British Sunday-league identity, clearer car silhouettes, and faster club selection.

## 2026-12-28 — Controls, replays, tension, audio channels, and balance pass
- Auto-selects your closest unaimed car to the ball at the start of each turn.
- Added an Action Buttons layout option in Settings (`Sides` default on touch, `Bottom` default on desktop) placing Next Car on the left and Ready + Power-up on the right below the goals (~1/4 up from the bottom).
- On touch devices, placing a field power-up now offsets the preview above your thumb and adds rotate and confirm (`Place` / `Cancel`) buttons.
- First crate spawn: Turn 1 -> Turn 2 (then every 2 turns, up to 2 crates); removed crate countdown text from the scoreboard.
- Dragging again while a car is selected now continues from its existing arrow distance and angle instead of resetting to zero.
- Double-tapping anywhere on screen while a car is selected clears its arrow.
- Moved your held power-up button next to Ready at the bottom-right, and faded overlapping HUD bars while dragging or when the ball or cars pass underneath.
- Goal replays show the scoring turn with a short pre-launch beat and longer post-goal tail (`0.9s -> 1.7s`), slow down automatically around key moments, support online skip voting, and can be exported as GIFs or shared via highlight links at full time.
- Added a shared tension lookahead for live dramatic slow-mo on close goal-line shots, saves, and post hits (toggleable in Settings, on by default).
- Removed the looping white-noise ambient crowd track, replaced noise-based crowd cues with low formant swells, and added independent Effects, Crowd, and UI audio controls in Settings.
- Beach Ball size: 26 -> 19; weight: 0.30 -> 0.34; upward pop on hit: 0.45 -> 0.22; gravity: 0.45 -> 0.68; floor bounce: 0.75 -> 0.52; crossbar check now uses the top of the ball.
- Big Lad launch speed: 70% -> 85%.
- Power-up crate odds now use rarity tiers instead of equal odds (tactical pieces are more common; Swap Goals, Move Ball, Move Car, and Beach Ball are rarer).
- Reason: Fixed screen-edge thumb aiming, cleared HUD overlap, gave replays proper build-up and sharing, removed audio static, and rebalanced Beach Ball, Big Lad, and crate timing.

## 2026-12-27 — Full design, HUD, placement, crates, and audio pass
- Power-up crates now stack up to two on the pitch (one per halfway pad) instead of replacing an uncollected crate.
- Ramp size: 46x38x18 -> 40x32x15; Block size: 30x30x27 -> 26x26x24.
- Relaxed field power-up placement so pieces can be placed closer to the goal line and around cars using exact rotated bounds, while still blocking corner bumper zones.
- Online, activating a power-up after an opponent has locked moves now unlocks their turn with at least 5 seconds to adjust.
- Renamed Big Head to Big Lad and Move Player to Move Car.
- Default match lighting switched to bright Afternoon (with Floodlit Night in Settings); widened car silhouettes slightly, added ground contact shadows, unified 3D outlines, raised car-to-turf contrast, and blocked picking identical clubs on both sides.
- Rebuilt match HUD around the active phase: removed the reserved bottom bar on desktop, split the mobile scoreboard into the top corner, hid the empty power-up slot, hid Ready/Clock outside planning, defaulted solo vs CPU turn clock to Off, and replaced instant-quit Menu with a Pause/Settings overlay.
- Stripped settings off the title screen into a shared Settings modal, seated solo players automatically on Home in the lobby, remembered Attack and Defence formations separately per side, added a kickoff callout, and alternated Local 2P aiming order each turn.
- Renamed all seven clubs to place-style names with 3-letter codes and rebuilt pixel-art club shields and league crest at crisp integer scales.
- Upgraded goal replays with letterbox overlay, smooth ball-tracking zoom, strike and goal-line slow-mo, and recorded match audio playback.
- Replaced distorted UI/match tones with clean audio channels and compact sound effects (referee whistle, goal horn, hollow goalpost ping, metal crunches, and reactive crowd swells/gasps on big hits, post hits, near-misses, and goal-line saves), plus saved mute and volume control.
- Added one-tap fullscreen landscape lock on Android ("Go sideways" on the upright screen and automatic on Play/Kick off), unlocking orientation automatically when exiting fullscreen.
- Reason: Cleared legacy HUD clutter that shrank the pitch, made cars much easier to read, fixed restrictive power-up placement and crate overwriting, and gave matches proper football feedback.

## 2026-12-26 — Stadium lighting, two new clubs, hidden enemy power-ups, and mobile polish
- Added two new car clubs: Bypass Saloons (Saloon) and Greenlane 4x4s (4x4).
- Opponent power-ups are now hidden until activated (both in the HUD and on crate pickup).
- Moved your power-up card to the top-left to keep the pitch larger, and added an optional Next Car button (`Left thumb`, `Right thumb`, or `Off`).
- Replaced the always-on yellow pointers over cars with a subtle ring on your selected car and quiet dashed ground rings for your own cars during co-op planning (with softer arrows for teammates).
- Rebalanced night-stadium lighting so the sweeping floodlights show on the pitch again, added subtle grass/dirt flecks while driving, varied car idle rhythms, added launch wheelspin during countdown, and made the crowd react to big hits.
- Compacted mobile landscape menus (title, online, and match lobby) so they fit without scrolling.
- Reason: Restored stadium atmosphere and subtlety, hid opponent power-up info, and made phone play comfortable without scrolling or reaching across the screen.

## 2026-12-26 — Clearer online teams
- Online, your own cars have a yellow ring and pointer.
- Your teammate's arrows show as soon as they place them. Opponents still can't see them.
- Reason: It was hard to tell your cars from your teammate's.

## 2026-12-26 — Ramp, block and repairs
- Ramp is now a plain slope: it never adds speed, and has no lip. Slow cars and balls roll back down.
- Ramp and Block are both about 17% smaller.
- Cars and pitch are repaired after every goal: damage and tyre marks are cleared.
- Reason: Ramp was booting the ball away, and wear carried over between goals.

## 2026-12-25 (0e6e642) — Goal replays
- Goal replays now only show the scoring turn, cut cleanly after the goal board, and play forward at normal speed with brief slow-mo at the goal line.
- Reason: Replays were pulling in footage from the previous turn and snapping backwards without a cut.

## 2026-12-25 (453f806) — Wall bounces & spin
- Spinning ball no longer gains speed when bouncing off a wall.
- Spin angle bend off walls: 0.35 -> 0.22
- Reason: Wall bounces were speeding up unpredictably when the ball had spin.

## Earlier physics pass (54418af) — Speed, friction & spin
- Max launch speed: 520 -> 600
- Car ground friction: 55 -> 170
- Car wall bounce: 0.75 -> 0.50
- Ball ground friction: 26 -> 18
- Added side-spin to the ball on glancing hits (curves rolls and bends wall bounces).
- Reason: Made cars stop crisper, let the ball roll further, and added spin.
