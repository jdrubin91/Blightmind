# Blightmind Studio Roadmap

> **Source of Truth Alignment**: Tactical task checklists live in [VERTICAL_SLICE_PLAN.md](file:///Users/jrubin/Repositories/Blightmind/VERTICAL_SLICE_PLAN.md) and [ART_ASSET_PLAN.md](file:///Users/jrubin/Repositories/Blightmind/ART_ASSET_PLAN.md). This document tracks executive milestones, studio ownership, blockers, and autopilot queue priority.

---

## Current Baseline (As of 2026-12-08)

- **Branch / Health**: `main` clean at `40b7a0b` (`npm run check` passing: **31+ test files, 196+ tests**; `npm run build` green).
- **Completed Foundation (Phases 0–3, 5, 6)**:
  - Repo hygiene, `GameConfig.ts`, `Events.ts`, `DebugFlags.ts`, doc reconciliation (Phase 0).
  - Core combat loop, Boot/Preload/Save persistence, bow charge + tracking arrows, adaptive resistance cap (35%), Scarf-Fragment death recovery, Sparky Panic Stun (Phase 1).
  - Python 32-color pixel art pipeline (`tools/art/`), style board, `AssetManifest.ts` + existence test (Phase 2).
  - Core P1/P2 spritesheets: Weaver (idle/walk/dodge/hurt/stumble/death/bow), Sparky, Soot-Walker, Alpha, Traps, Pickups, Fortifications, Heart-Stone, Strain Heart & Vessels, Dungeon Tiles (Phase 3 + partial P2).
  - Base fortifications, Blight Night horde waves + Signal-Alphas + Soft Game Over (Phase 5).
  - Procedural `DungeonGenerator`, Blight Arteries, puzzle plates, `StrainHeartBoss` checkpoints & base-reclaim mode (Phase 6).

---

## Active Vertical Slice Milestones

### M0: Live Browser Baseline Audit & Gameplay Cohesion Prep (Immediate Gate)
- **Owner**: `qa-playtest-lead` + `lead-engineer` | **Gate**: `qa-playtest-lead`
- **Status**: `DONE` (**`PASS`** `5/4/5/4/4` in live Chrome `2026-12-17`; all `5/5` `P0 Blocker`s + `P1-1..4`/`P1-7`/`P2-2,3,5,7`/`Polish-1` verified fixed; **`D9` M0 gate CLEARED** — M1 `TerritorySystem` unlocked!)
- **Key Deliverables**:
  - [x] `qa-playtest-lead` full live-browser baseline audit on current `main` (`?debug=1` + clean boot) covering Phases 1–3, 5, and 6, logging P0/P1/P2 findings in `VERTICAL_SLICE_PLAN.md` §11 (`2026-12-08` @ `94923e7`).
  - [x] Fix `P0-1` (Combat hit-registration for Alphas/Horde/Turrets/Fortifications/Boss) & `P0-3` (Dungeon pack-room softlock & `renderDarknessLayer` leak) + 14 Vitest regression tests (`2026-12-09` @ `828ab4b`).
  - [x] Fix remaining `P0 Blocker` bugs (`P0-2` Trap placement & unified inventory, `P0-4` Save/Continue hydration & New Voyage reset) + 11 Vitest regression tests (`2026-12-10` @ `ce15dc1`).
  - [x] Fix top `P1` runtime/UX blockers (`P1-1` HudScene Minimap at zoom `1.0`, `P1-2` split timed toast vs `[E]` prompt, `P1-3` `DebugFlags.install()` + `F1` `?debug=1` gate + `[50:50]` `POS`, `P1-4` bounded `generatePacks()`, `P2-3` Sparky looting shadow, `Polish-1` lore copy) + 9 Vitest regression tests (`2026-12-14` @ `08ea4a2`).
  - [x] Fix live-QA blockers `P0-1b` (`CombatSystem.ts` Phaser `(boss, arrow)` arg swap), `P1-7` (`DungeonScene` `HudScene` z-order & full-viewport darkness), and `P2-7` (`InputManager` `keydown` latches) + 4 Vitest regression tests, and pass `qa-playtest-lead` live Chrome re-verification (`PASS` `5/4/5/4/4`, `2026-12-17`, clearing `D9`).

### M1: Overworld Completion & Audit (Phase 4 Reconciliation)
- **Owner**: `lead-engineer` + `art-ux-director` | **Gate**: `qa-playtest-lead`
- **Status**: `IN PROGRESS` (Phase 4.1–4.5 systems & **`D10–D15` gameplay cohesion** implemented & verified in Chrome `2026-12-21`; `ART-01` Weaver 4-dir rebuilt `[AWAITING FEEDBACK]`; game-feel juice, `ART-02..04` art & 15m overworld QA remain)
- **Key Deliverables**:
  - [x] Audit Phases 4.1, 4.2, 4.4 (`AwarenessSystem`, `SpawnSystem`, `LootSystem`) wiring in `MainScene.ts` and reconcile `VERTICAL_SLICE_PLAN.md` checkboxes (`2026-12-18`).
  - [x] Implement `src/systems/TerritorySystem.ts` (pack-clear radius-4 reclamation, 90s Unravelling ticks + `1s` alpha pulse, Heart-Beacon protection up to 8 beacons + `D11` forward supply/free Tracking Arrow recharge, `D12` capped offline drift `<= 8` unprotected cells + zero offline Heart-Stone damage) + `TerritorySystem.test.ts` + `P2-8` piercing-arrow dedupe (`2026-12-18`, Chrome `PASS`).
  - [x] Complete 4.5 Map Table real-cell heat zones + Sparky 300px tagged-enemy pulse + fog/on-screen tag pulse (D11) + Watch node-type auto-loot filter toggle (`2026-12-21`, Chrome `PASS`).
  - [x] Implement Predator Burst wild enemy pacing (D10), session-friendly 12m→5m Panic Stun & return-to-Hollow-Haven 4m Blight Night prep trigger (D12/D13), Heart-Stone/Watch scarf mending + permanent Neural Skills + boss-room-only Panic Stun lock (D14), and telegraphed 35% Echo-Mind resistance (D15) (`2026-12-21`, Chrome `PASS`).
  - [ ] Remaining P2 overworld art (`blight_creep`, `fog`, `beacon`, `tunnel_mouth`, `resource_nodes`, `traps`, `pickups`, `scarf_fragment`) + slow-drip placeholder art replacement per `D18–D21` (`ART-00` `[APPROVED]`; **`ART-01` Weaver 4-dir + `bow_overlay` delivered `2026-12-21`, `ART-02` Sparky + `panic_ring` & `ART-03` Soot-Walker/Horned Alpha/Combat FX delivered `2026-12-22` as `[AWAITING FEEDBACK]` in `UX_ART_LOG.md`**; `ART-04` queued next).
  - [x] `qa-playtest-lead` 15-minute overworld browser playtest. *(Completed `2026-12-22`: live Chrome `1280×720` + `?debug=1` + `390×844` mobile sanity + `DungeonScene`/`Stalker` `P1` fixes re-verified -> **`PASS`**, rubric `5/5/5/4/4`, `60 FPS`, `0` errors.)*

### M2: UI/UX, Onboarding & Mobile Touch (Phase 7)
- **Owner**: `art-ux-director` + `lead-engineer` | **Gate**: `qa-playtest-lead`
- **Status**: `QUEUED` (`assets/ui/` currently empty; `TitleScene`, `HudScene`, `EndingScene` have functional placeholder text UI; **full Mobile Touch 7.8 locked inside M1 release per D8**)
- **Key Deliverables**:
  - [ ] Bundle local OFL **`Pixelify Sans`** (`D22`) in `public/fonts/` and wire `document.fonts.load`.
  - [ ] Phase 7 UI art pack (`assets/ui/`: `watch_frame`, `panel_9slice`, `buttons`, `icons`, `reticle`, `joystick`, `title_bg`, `logo`, `ending_bg`, `favicon`) — paced via `D18–D21` with `[AWAITING FEEDBACK]` proof cards.
  - [ ] Diegetic weathered-brass & dark-glass tactical `HudScene` (`D22`, including Echo-Mind resistance chip per `D15`), custom charge reticle, Pause menu (`ESC`/Start), and Settings (volumes, screen shake, controls, mobile aim-snap toggle).
  - [ ] `WeaversWatch` 5-tab brass redesign with live trap counts & gamepad navigation.
  - [ ] `TutorialSystem` (ordered first-time contextual prompts, persisted, skippable).
  - [ ] Multi-touch `TouchInput` (`D8`/`D23`): per-pointer twin-stick draw-and-release (center-deadzone cancel), right-arc thumb buttons (Dodge, Interact, Trap, Arrow Toggle), optional gentle aim-snap assist, and mobile emulation QA (`390×844`).

### M3: Audio & Atmosphere (Phase 8)
- **Owner**: `art-ux-director` + `lead-engineer` | **Gate**: `qa-playtest-lead`
- **Status**: `QUEUED` (`assets/audio/` and `AudioSystem.ts` do not exist yet)
- **Key Deliverables**:
  - [ ] `tools/audio/make_sfx.mjs` (offline Node DSP / filtered-`jsfxr` moody SFX set per `D24`) + `assets/audio/CREDITS.md`.
  - [ ] `src/systems/AudioSystem.ts` (master/music/SFX buses, distance falloff, browser autoplay unlock, somber procedural WebAudio ambience + sparse synth motifs + proximity-scaled 60 bpm Deep-Pulse, with clean swap slots for future CC0/custom tracks per `D24`).
  - [ ] Wire SFX hooks into combat, traps, Sparky, UI, fortifications, Blight Night, and Strain Heart.

### M4: Balance, Full QA Sweep & Public Vertical Slice Ship (Phase 9)
- **Owner**: `qa-playtest-lead` + `lead-engineer` + `marketing-storefront` | **Gate**: `launch-gate` + CEO Sign-Off
- **Status**: `QUEUED` (**Locked Target per D7/INBOX-002: Free public Web Vertical Slice on GitHub Pages + itch.io**)
- **Key Deliverables**:
  - [ ] `GameConfig.ts` balance pass aligned with D10–D15 (first pack kill < 3m, first artery 25–40m, full slice 2–3h).
  - [ ] Logic integration tests (full death & Heart-Stone mending cycle, gameplay-driven Blight Night, artery checkpoint persistence, V1.2 save migration fixture).
  - [ ] Full `QA_RUBRIC.md` browser QA pass (desktop + `390×844` mobile) and 60 FPS stress test (30 horde + 6 turrets).
  - [ ] Production build (`base: './'`) + GitHub Pages deploy workflow + itch.io web bundle & storefront copy/GIFs.

### M5: Post-Slice Expansion — Family Co-op (Phase 10 — Deferred)
- **Status**: `PARKED` (CEO Escalation Gate required to unlock; confirmed real post-slice goal per D17)
- **Scope**: Authoritative `applyCommand(cmd)` refactor for clean 2–4+ player family co-op (Gun.js/CRDT sync), plus optional Capacitor mobile wrap. Keep existing network stubs compiling and keep `WorldState` mutations clean during M1–M4.

---

## Next Autopilot Safe-Lane Queue (Active — `2026-W52` @ `weekly_budget_pct: 40`)

> *Shipped `2026-12-21` (`8/40` units):* **ART-01 Weaver 4-dir + `bow_overlay` (`[AWAITING FEEDBACK]`)**, **Phase 4.5 + `D10–D15` + Watch Auto-Loot Filter (`263/263` tests, Chrome `PASS`)**, and **`docs/company/MARKETING.md` Storefront & GIF Capture Brief**.
> *Shipped `2026-12-22` (`9/40` units, `17/40` weekly spent):* **ART-02 Sparky + `panic_ring` & ART-03 Soot-Walker/Horned Alpha/Combat FX (`[AWAITING FEEDBACK]`)**, **M1 Game-Feel Juice (`UX_ART_LOG.md §4`) + `P2-9` Watch Overlap Fixes + `P2-1` Event Hygiene + `P1-8` `DungeonScene` Bounds & `P1-9` `Stalker` Tag Damage Fixes (`275/275` tests)**, and **M1 15-Minute Overworld Browser Playtest (`PASS`, `5/5/5/4/4`, `60 FPS`, `0` errors)**.

1. **[2 units | `art-ux-director`]** **ART-04: Overworld Territory & Props (Phase 4)** (`blight_creep` 40×40 autotile, `fog` 40×40 soft edges, `beacon`, `tunnel_mouth`, `resource_nodes`, `traps`, `pickups`, `scarf_fragment`) (`D18–D21`), plus any CEO `ART-01..03` revisions.
2. **[3 units | `lead-engineer` + `art-ux-director`]** **M2 Kickoff — Phase 7 Typography (`Pixelify Sans` OFL) & Diegetic Brass `HudScene` / `WeaversWatch` 5-Tab Redesign (`D22`)** + wire `ART-03` `alert_icons.png` once approved.
3. **[2 units | `art-ux-director`]** **ART-05: Blight Night Threats & Dungeon Boss Art (Phase 5/6)** (`horde`, `signal_alpha`, `turret`, `barricade`, `wall`, `strain_heart`, `dungeon_tiles`) (`D18–D21`).
4. **[2 units | `lead-engineer`]** **M1/M2 Polish & Touch Controls Kickoff (`D8`/`D23`)**: finish `P2-1` drifted balance constants (`MainScene`, `EnemyPool`, `FortificationEntity`, `BlightNightSystem`), `P2-10` Wave 1 minimum spawn radius, `P2-11` `DebugFlags` `preventDefault()` + pointer/toast polish, and begin Phase 7.8 mobile scaling & virtual sticks (`P1-6`).
5. **[2 units | `lead-engineer` + `art-ux-director`]** **M3 Kickoff — Moody DSP / WebAudio Soundscape (`SoundManager` Phase 8)**: bow draw tension, arrow impact, ambient wind/drone, Blight Night horn, and Sparky chirps.
