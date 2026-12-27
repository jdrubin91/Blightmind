# Blightmind V3.0 QA, Balance & Real-Game Playtest Rubric

> **Owner**: `qa-playtest-lead` (strictly read-only on production code) & `game-director`
> **Purpose**: Every V3.0 milestone review, feature handoff, and `launch-gate` audit is scored against these **6 categories** and **6 Non-Negotiable Automatic `FAIL (BLOCKER)` Rules**. Passing unit tests, FPS benchmarks, or synthetic `page.evaluate()` checks is **NEVER** sufficient for a `PASS`.

---

## Verdict Definitions (Hardened V3.0)

- **`PASS`**: All **6** categories score **`≥ 4/5`**, **zero** Automatic `FAIL (BLOCKER)` rules trigger, **zero** `P0 Blocker` bugs exist, AND the **Blind Real-Input Playtest Protocol** (zero `page.evaluate` state manipulation) is completed with uncropped visual proof.
- **`PASS WITH WARNINGS`**: Zero Automatic `FAIL (BLOCKER)` triggers, zero `P0 Blocker` bugs, no category `< 3/5`, all `P1 Major` issues logged with an owner. *(Never eligible for milestone unlock or public launch if Category 2, 3, or 4 is `< 4/5`.)*
- **`FAIL (BLOCKER)`**: Any Automatic `FAIL (BLOCKER)` trigger below, any `P0 Blocker` bug, failing `npm run check` / `npm run build`, broken core loop, save corruption, or any category `≤ 2/5`.

---

## Non-Negotiable Automatic `FAIL (BLOCKER)` Rules

If **ANY** of the following is true in normal play (without `?debug=1`), the build is an immediate **`FAIL (BLOCKER)`** regardless of test count or FPS:

1. **Debug / Programmer Geometry in Normal Play**: ANY debug grid lines, cell outlines (e.g., yellow frontier boxes, cyan base boxes), placeholder solid-color terrain rectangles, or raw floating debug labels (`SCRAP (3/3)`, `HEART-STONE 100/100`) visible when `?debug=1` is off.
2. **Untelegraphed Enemy Damage**: ANY enemy that damages the player via silent proximity/contact glide without a visually readable wind-up telegraph (`≥ 300ms` anticipation pose + visual danger tell + dodgeable hitbox + post-attack recovery window).
3. **Blurry Stretched Backdrop / Broken Pixel Scale**: ANY blurry non-pixel stretched image (`map.png`) behind crisp pixel-art sprites, or broken non-integer pixel shimmer.
4. **Unguided / Empty First 60 Seconds**: A new player clicking *New Game* with zero prior knowledge cannot see a clear landmark/path, an active short-term objective, and interactive world props within 5 seconds, or hits an unreadable dead-end in the first 60 seconds.
5. **Synthetic / Cheated QA Sign-Off**: ANY QA report claiming `PASS` by using `page.evaluate()` teleports, injected stats, skipped combat, or `?debug=1` shortcuts in place of real keyboard/mouse/touch gameplay. (`?debug=1` is allowed *only* as a secondary regression/stress tool after the clean-boot real-input run passes.)
6. **Silent / Unresponsive Core Actions**: Melee slashing, drawing/firing the bow, dashing, healing, landing a hit, taking damage, or killing an enemy without synchronized visual + audio + game-feel feedback.

---

## Category 1: Automated Tests, Build & Architecture (1–5)

- [ ] `export PATH="/opt/homebrew/bin:$PATH" && npm run check` exits `0` with zero skipped/broken tests (`tsc --noEmit` + all Vitest suites including `AssetManifest.test.ts` and `StudioOrg.test.ts`).
- [ ] `export PATH="/opt/homebrew/bin:$PATH" && npm run build` exits `0` with clean relative bundle (`base: './'`) and zero missing runtime assets in `dist/`.
- [ ] Zero ad-hoc event string literals outside `src/config/Events.ts`; zero hardcoded balance magic numbers outside `src/config/GameConfig.ts`.
- [ ] Zero uncaught browser console errors, page errors, or HTTP `>= 400` responses during live play.
- [ ] Every bug fix includes a targeted Vitest regression test.

## Category 2: World Craft, Readability & Zero Debug Clutter (1–5)

- [ ] Every active spritesheet and tileset passes `.venv/bin/python tools/art/qa_sheet.py` (Palette v2 64c, zero magenta residue, crisp integer scaling `pixelArt: true`, `roundPixels: true`).
- [ ] Handcrafted `32×32` multi-layer pixel-art tilemaps with solid terrain colliders (walls, pillars, trees, cliffs, water banks — player and enemies cannot glide through obstacles).
- [ ] True Y-sorting & cast shadows on props/characters, atmospheric lighting/particles, clear figure-ground contrast (Weaver red scarf = only saturated red), and **zero** debug grids or floating permanent world text.
- [ ] Proximity-only diegetic `[E]` interact badge; breakable props and visual storytelling make every zone feel like a real handcrafted place.

## Category 3: Moment-to-Moment Combat Feel & Enemy Design (1–5)

- [ ] Tight, responsive Player FSM with `120ms` input buffering: 3-hit Loom-Blade melee combo (generates Thread Energy), quick-shot & charged White-Root Bow (never silently fizzles), crisp i-frame Dash with dash-cancel (zero stumble freeze), Estus-style Mending Spool heal, and Sparky tactical Arc-Pulse.
- [ ] Distinct enemy archetypes with full FSM loops (`idle -> alert -> reposition -> windup_telegraph -> attack -> recover -> staggered -> dead`), LOS raycasts (no aggro through walls), obstacle steering, boid separation, and Attack Token cap (max 2 simultaneous melee attackers — no mindless dogpiles).
- [ ] Every enemy attack has a clear, dodgeable wind-up telegraph (`450–750ms` pose + flash/ground danger ring/lane) and an explicit recovery punish window.
- [ ] Synchronized game feel: hit-stop, directional knockback, hit-sparks/slash arcs, damage numbers/enemy wound feedback, and camera aim look-ahead.

## Category 4: Full-Game Depth & Player Journey (1–5)

- [ ] Atmospheric playable 2-minute cold-open onboarding (no dry 8-box tutorial walls).
- [ ] Clear active Quest/Objective tracker, NPCs / Lore Terminals (`BLIGHT_LORE.md`), Illustrated World Map (`M`) with landmarks & Heart-Beacon fast travel, Bestiary/Lore Codex.
- [ ] Meaningful progression: chests, shortcuts, equippable gameplay-altering Relics, Workbench upgrades, and Sanctuary visual evolution.
- [ ] Distinct handcrafted multi-room Blight Artery Dungeons with puzzles, shortcuts, and unique multi-phase Bosses leading to a real Ending.
- [ ] 3-Slot Save System (`SaveManager` v3) reliably persists zone, stats, relics, flags, unlocked gates, quests, and bosses across full page reload.

## Category 5: Balance, Pacing & Performance (1–5)

- [ ] Real-input playtest hits fair pacing targets (engaging first fight < 2 min, crisp fair TTK, rewarding Mending Spool & Thread Energy economy, zero unfair spike deaths or bullet-sponge slog).
- [ ] Sustained ~60 FPS in exploration, dense combat, dungeons, and boss arenas with bounded display-list & memory hygiene (zero runaway object leaks).

## Category 6: UX, Controls, Lore & Cross-Device Ergonomics (1–5)

- [ ] Minimalist action-adventure HUD (Scarf HP segments, Mending Spool, Dash pips, compact weapon/ability dock, Threads, 1-line objective) — zero box-wall telemetry clutter or text overlaps.
- [ ] Smooth, conflict-free controls across Desktop (`WASD` + Mouse), Gamepad (proper rising-edge latches), and Mobile Touch (`390×844` & `844×390 ?touch=1` responsive thumb controls).
- [ ] 100% `BLIGHT_LORE.md` lexicon compliance (modern ruins + Old Engineer tech; zero generic medieval fantasy leaks) and crisp `Pixelify Sans` typography.
- [ ] Reactive audio mix (Exploration / Combat / Boss stems + tactile DSP SFX) with working Settings volume buses and autoplay unlock.

---

## Mandatory Blind Real-Input Playtest Protocol (Zero Cheating)

Every V3.0 milestone QA sign-off MUST include:
1. **Clean-Boot Real-Input Run (No `?debug=1`, cleared `localStorage`)**: Driven exclusively via real user input events (`WASD`, mouse aim/click/hold/release, `Space`, `Q/R`, `E`, `Tab`, `M`, `Esc`, touch drags).
2. **4 Mandatory Uncropped Viewport Screenshots**: (a) first-frame spawn, (b) mid-combat enemy telegraph & player attack/dash, (c) exploration landmark/prop/interactable, (d) Shrine/Map/Dialogue or Boss arena.
3. **Brutally Honest 5-Bullet Cold-Start Player Critique**: *"Would a stranger keep playing this for 20 minutes on itch.io? If not, what broke immersion first?"*

---

## `V3-M1` 2-Minute CEO Human Playtest Gate (Hard Unlock Criteria)

Before `V3-M2` starts, the CEO must be able to open the live build in a fresh tab (no `?debug=1`) and confirm every box below in under 2 minutes:
- [ ] **0:00–0:15 — First Frame**: Zero yellow/cyan grid squares, zero blurry `map.png`, zero floating `SCRAP (3/3)` / `HEART-STONE 100/100` labels; crisp handcrafted pixel courtyard with warm lighting and clear sightline.
- [ ] **0:15–0:30 — Physical World**: Solid collision with ruin walls, pillars, cars, and obstacles; clean Y-sorting behind tall props; clear subtle objective & interactable crates/shrine.
- [ ] **0:30–0:50 — Crisp Action Kit**: Snappy 3-hit Loom-Blade melee combo generating Thread Energy, responsive quick/charged Bow (never fizzles), i-frame Dash with dash-cancel (zero stumble), and Mending Spool heal.
- [ ] **0:50–1:30 — Fair, Readable Enemies**: Soot-Lunger, Spore-Lobber, and Ash-Brute route around cover (never glide through walls or stack), show unmistakable wind-up telegraphs (`450–700ms` + danger ring/glint), leave real punish windows, and react with punchy hit-stop/knockback/sparks.
- [ ] **1:30–2:00 — "I Want to Keep Playing"**: Opening the Relic Chest, pulling the Shortcut Lever to open the brass Cloister Gate, resting at the Heart-Stone Shrine, and reading a Lore Terminal feels like the real opening 2 minutes of an indie action-adventure game.
