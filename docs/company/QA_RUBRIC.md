# Blightmind QA, Balance & Playtest Rubric

> **Owner**: `qa-playtest-lead` (strictly read-only on production code) & `game-director`
> **Purpose**: Every milestone review, gameplay feature handoff, and `launch-gate` audit is scored against these 5 categories. Passing unit tests alone is NEVER sufficient for a `PASS`.

---

## Verdict Definitions

- **`PASS`**: All 5 categories score ≥ 4/5 and **zero** `P0 Blocker` bugs exist.
- **`PASS WITH WARNINGS`**: Zero `P0 Blocker` bugs, no category < 3/5, and all `P1 Major` issues are logged with an owner.
- **`FAIL (BLOCKER)`**: Any `P0 Blocker` bug, failing `npm run check` / `npm run build`, broken core loop, save corruption, or any category ≤ 2/5.

---

## Category 1: Automated Tests & Code Hygiene (1–5)

- [ ] `export PATH="/opt/homebrew/bin:$PATH" && npm run check` exits `0` with zero skipped/broken tests (`tsc --noEmit` + all Vitest suites including `AssetManifest.test.ts` and `StudioOrg.test.ts`).
- [ ] `export PATH="/opt/homebrew/bin:$PATH" && npm run build` exits `0` with clean relative bundle (`base: './'`).
- [ ] Zero ad-hoc event string literals outside `src/config/Events.ts`; zero hardcoded balance magic numbers outside `src/config/GameConfig.ts`.
- [ ] `MainScene` persistence respected (never `scene.start`-ed away from after boot).
- [ ] Every bug fix includes a targeted Vitest regression test.

## Category 2: Art Pipeline & Pixel Fidelity (1–5)

- [ ] Every new/modified spritesheet passes `.venv/bin/python tools/art/qa_sheet.py` (0 semi-transparent pixels, 0 magenta residue, 0 out-of-palette colors, height variance ≤15%, centroid jitter ≤3px).
- [ ] All characters render at native pixel size with camera zoom (`pixelArt: true`, `roundPixels: true`); zero `setAngle()` on 64×64 characters.
- [ ] Zero green "missing texture" boxes or leftover Phase 1 `generateTexture` placeholders in live play.
- [ ] Visual hierarchy holds: Weaver red scarf stands out immediately; enemies read as violet/black silhouettes with ember/magenta eyes; shared shadows sit under feet.

## Category 3: Core Loop & Persistence (Live Browser Playtest, 1–5)

Verified via `browser` subagent at `http://localhost:5173/?debug=1` (and clean boot without `?debug=1`):
- [ ] **Boot & Persistence**: Fresh start -> Title -> Overworld -> reload tab -> *Continue* restores position, threads, explored fog, `PlayerProfile`, Sparky state, and artery checkpoints (no B3 map-grid overwrite).
- [ ] **Combat & Tracking**: Draw/charge Damage Arrow (fizzle <150ms, full-draw White-Root pierce), Tracking Arrow tags enemy (+25% damage, tag marker visible, charges decrement & restock at Heart-Stone), dodge roll & stumble cooldown feel right.
- [ ] **Sparky & Traps**: Sparky zaps nearby enemies, physically loots resource nodes, and triggers Panic Stun before lethal damage (with 1.5× speed buff and 10–15m active cooldown per D12; disabled in boss room). All 3 traps arm, trigger, and apply persistent effects; Heart-Beacons act as forward supply outposts (trap restock + free Tracking Arrow recharge per D11).
- [ ] **Death & Recovery**: Lethal hit drops Scarf-Fragment, applies Blight Surge, respawns Weaver at Heart-Stone with −20 max scarf (min 30); walking back restores max scarf (never recovers on respawn frame). Lost max scarf from double-death is mendable at the Heart-Stone using Threads; Neural Skills remain permanently unlocked (D14).
- [ ] **Blight Night & Soft Game Over**: `F1` / post-Artery return-to-Hollow-Haven countdown (3–5m per D13) launches siege waves that path around walls, turrets fire, Signal-Alphas buff horde & drop Pure Scarf-Thread; zero offline Heart-Stone destruction (D12); Heart-Stone at 0 HP in active play triggers Soft Game Over + base-reclaim dungeon.
- [ ] **Blight Artery & Strain Heart**: Seeded dungeon generates connected rooms, Sparky pressure-plate puzzle works, 3-vessel boss persists broken vessels across reload, clearing all 3 transitions cleanly to `EndingScene`.
- [ ] **Console Cleanliness**: Zero uncaught runtime errors or unhandled promise rejections in browser console.

## Category 4: Balance, Math & Performance (1–5)

- [ ] Adaptive resistance (`TelemetryBuffer`) never exceeds `GameConfig.telemetry.maxResistance` (35%) under single-weapon spam.
- [ ] Finite Blight population only decrements on kills, never spawns beyond cap, never goes negative.
- [ ] Pacing targets remain coherent in `GameConfig.ts` (first pack kill < 3 min, first artery 25–40 min, full vertical slice ~2–3 h).
- [ ] Performance holds ~60 FPS in overworld and during 30-entity Blight Night siege + 6 turrets; `renderGrid()` does not run every frame; no runaway GC sawtooth.

## Category 5: Lore, UX & Cross-Input Accessibility (1–5)

- [ ] All player-facing UI text, toasts, and logs conform to `BLIGHT_LORE.md` lexicon (modern ruins + Old Engineer tech; zero medieval fantasy terminology).
- [ ] New player can boot Title -> understand movement, aim, bow draw, dodge, traps, and Heart-Stone interactions within 5 minutes using only on-screen prompts.
- [ ] No input conflicts (left-click bow vs. UI, `E` interact, `Tab`/`ESC` Weaver's Watch & Pause).
- [ ] Mobile viewport (`390×844` iPhone 14 emulation) renders readable HUD and responsive touch controls (once Phase 7.8 lands).
