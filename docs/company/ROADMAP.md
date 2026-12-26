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
- **Status**: `DONE` (Phase 4.1–4.5 systems, **`D10–D15` gameplay cohesion**, M1 Game-Feel Juice, `ART-01..03` `[APPROVED]`, `ART-04` `[AWAITING FEEDBACK]` wired live, & Chrome `PASS` `5/5/5/5/4` complete!)
- **Key Deliverables**:
  - [x] Audit Phases 4.1, 4.2, 4.4 (`AwarenessSystem`, `SpawnSystem`, `LootSystem`) wiring in `MainScene.ts` and reconcile `VERTICAL_SLICE_PLAN.md` checkboxes (`2026-12-18`).
  - [x] Implement `src/systems/TerritorySystem.ts` (pack-clear radius-4 reclamation, 90s Unravelling ticks + `1s` alpha pulse, Heart-Beacon protection up to 8 beacons + `D11` forward supply/free Tracking Arrow recharge, `D12` capped offline drift `<= 8` unprotected cells + zero offline Heart-Stone damage) + `TerritorySystem.test.ts` + `P2-8` piercing-arrow dedupe (`2026-12-18`, Chrome `PASS`).
  - [x] Complete 4.5 Map Table real-cell heat zones + Sparky 300px tagged-enemy pulse + fog/on-screen tag pulse (D11) + Watch node-type auto-loot filter toggle (`2026-12-21`, Chrome `PASS`).
  - [x] Implement Predator Burst wild enemy pacing (D10), session-friendly 12m→5m Panic Stun & return-to-Hollow-Haven 4m Blight Night prep trigger (D12/D13), Heart-Stone/Watch scarf mending + permanent Neural Skills + boss-room-only Panic Stun lock (D14), and telegraphed 35% Echo-Mind resistance (D15) (`2026-12-21`, Chrome `PASS`).
  - [x] Remaining P2 overworld art (`blight_creep`, `fog`, `beacon`, `tunnel_mouth`, `resource_nodes`, `traps`, `pickups`, `scarf_fragment`) + slow-drip placeholder art replacement per `D18–D21` (**`ART-00..03` `[APPROVED]`; `ART-04` delivered & wired live `2026-12-23` as `[AWAITING FEEDBACK]` in `UX_ART_LOG.md`**).
  - [x] `qa-playtest-lead` 15-minute overworld browser playtest. *(Completed `2026-12-22`, re-verified with `ART-04` + `?touch=1` `2026-12-23` -> **`PASS`**, rubric `5/5/5/5/4`, `60–61 FPS`, `0` errors.)*

### M2: UI/UX, Onboarding & Mobile Touch (Phase 7)
- **Owner**: `art-ux-director` + `lead-engineer` | **Gate**: `qa-playtest-lead`
- **Status**: `DONE` (**`100%`** — `Pixelify Sans`, weathered-brass HUD & 5-tab `WeaversWatch`, `TutorialSystem`, `ChargeReticle`, Pause/Settings/Overwrite/Ending flows, multi-pointer `TouchInput`, AND **`ART-07` Phase 7 Brass UI & Key Art Pack (`assets/ui/`)** all wired & verified live on production `dist/` in Chrome **`5/5/5/5/5`** `2026-12-26`)
- **Key Deliverables**:
  - [x] Bundle local OFL **`Pixelify Sans`** (`D22`) in `public/fonts/` and wire `document.fonts.load` (`2026-12-23`).
  - [x] Phase 7 UI art pack (`assets/ui/`: `watch_frame`, `panel_9slice`, `buttons`, `icons`, `reticle`, `joystick`, `title_bg`, `logo`, `ending_bg`, `favicon`) — delivered & wired live (`ART-07`, `qa_sheet.py` `30/30` frames PASS, `[AWAITING FEEDBACK]` in `UX_ART_LOG.md`, `2026-12-26`).
  - [x] Diegetic weathered-brass & dark-glass tactical `HudScene` (`D22`, including Echo-Mind resistance chip per `D15`), custom charge reticle, Pause menu (`ESC`/Start w/ Save & Quit + New Voyage overwrite confirm), and Settings (volumes, screen shake, controls, tutorial skip/restart, mobile aim-snap toggle) (`2026-12-24`, `ART-07` icons/reticle wired `2026-12-26`).
  - [x] `WeaversWatch` 5-tab brass redesign with live trap counts & keyboard/mouse navigation (`2026-12-23`, `ART-07` `watch_frame` + tab icons wired `2026-12-26`).
  - [x] `TutorialSystem` (8 ordered first-time contextual prompts, persisted on `PlayerProfile`, skippable/restartable in Settings, desktop + touch copy) (`2026-12-24`, Chrome `PASS`).
  - [x] Multi-touch `TouchInput` (`D8`/`D23`): per-pointer twin-stick draw-and-release (center-deadzone cancel), right-arc thumb buttons (Dodge, Interact, Trap, Arrow Toggle), optional gentle aim-snap assist, and `390×844` portrait responsive scaling QA (`2026-12-24`, `ART-07` brass joysticks verified at `60.5 FPS` `2026-12-26`).

### M3: Audio & Atmosphere (Phase 8)
- **Owner**: `art-ux-director` + `lead-engineer` | **Gate**: `qa-playtest-lead`
- **Status**: `DONE` (`tools/audio/make_sfx.mjs` generating `33` moody DSP WAVs, `assets/audio/CREDITS.md`, `src/systems/AudioSystem.ts` w/ Settings buses, autoplay unlock, filtered wind/drone, 60 bpm Deep-Pulse, & gameplay/UI hooks shipped & Chrome-verified `2026-12-25`)
- **Key Deliverables**:
  - [x] `tools/audio/make_sfx.mjs` (offline Node DSP / filtered-`jsfxr` moody SFX set per `D24`) + `assets/audio/CREDITS.md` (`2026-12-25`).
  - [x] `src/systems/AudioSystem.ts` (master/music/SFX buses, distance falloff, browser autoplay unlock, somber procedural WebAudio ambience + sparse synth motifs + proximity-scaled 60 bpm Deep-Pulse, with clean swap slots for future CC0/custom tracks per `D24`) (`2026-12-25`).
  - [x] Wire SFX hooks into combat, traps, Sparky, UI, fortifications, Blight Night, and Strain Heart (`2026-12-25`, Chrome-verified).

### M4: Balance, Full QA Sweep & Public Vertical Slice Ship (Phase 9)
- **Owner**: `qa-playtest-lead` + `lead-engineer` + `marketing-storefront` | **Gate**: `launch-gate` + CEO Sign-Off
- **Status**: `DONE` (**`100%` Vertical Slice Release Candidate READY — `launch-gate` `GO`**, awaiting CEO Go/No-Go public publish sign-off in `INBOX-004`)
- **Key Deliverables**:
  - [x] `GameConfig.ts` balance pass aligned with D10–D15 (first pack kill < 3m, first artery 25–40m, full slice 2–3h) — audited & locked in `BalancePacing.test.ts` (`2026-12-26`).
  - [x] Logic integration tests (full death & Heart-Stone mending cycle, gameplay-driven Blight Night, artery checkpoint persistence, V1.2 save migration fixture) — shipped in `VerticalSliceIntegration.test.ts` + `save_v1_2.json` (`2026-12-26`).
  - [x] Full `QA_RUBRIC.md` browser QA pass (desktop + `390×844` / `844×390` mobile) and 60 FPS stress test (30 horde + 6 turrets) — independently verified live on production `dist/` preview by `qa-playtest-lead` (`60.1 avg / 59.5 min FPS` 30-horde+2-alpha+6-turret siege / `60.5 FPS` mobile, `802` HTTP / `0` errors, all 7/7 Friday fixes & 10/10 `ART-07` UI assets verified, rubric **`5/5/5/5/4` `PASS`**, `2026-12-26`).
  - [x] Production build (`base: './'`) + GitHub Pages deploy workflow + itch.io web bundle & storefront copy/GIFs — shipped `vite.config.ts` (`vendor-phaser` chunk + `dist/assets/` copy), `.github/workflows/pages.yml`, `npm run package:itch`, `README.md`, `docs/marketing/{ITCH_STORE_PAGE,PRESS_KIT,DEVLOG_01_VERTICAL_SLICE}.md`, `cover_630x500.png`, & `banner_1280x720.png` (`2026-12-26`).

### M5: Post-Slice Expansion — Family Co-op (Phase 10 — Deferred)
- **Status**: `PARKED` (CEO Escalation Gate required to unlock; confirmed real post-slice goal per D17)
- **Scope**: Authoritative `applyCommand(cmd)` refactor for clean 2–4+ player family co-op (Gun.js/CRDT sync), plus optional Capacitor mobile wrap. Keep existing network stubs compiling and keep `WorldState` mutations clean during M1–M4.

---

## Next Autopilot Safe-Lane Queue (Post-Vertical-Slice — Awaiting CEO `INBOX-004` Sign-Off)

> *Shipped `2026-12-26` (CEO `+35%` Saturday Sprint — `20/35` bonus units used, `60/75` `2026-W52` total):* **M0–M4 Web Vertical Slice (`V2.0`) `100%` COMPLETE** — `ART-06` `[APPROVED]`, **ART-07 Brass UI & Key Art Pack (`[AWAITING FEEDBACK]`)**, all 7 Friday QA fixes (`P1-13/14`, `P2-13..16`, `Polish-2`), Phase `9.1/9.2/9.5` balance/integration/deploy pipeline, full storefront kit (`docs/marketing/`), & production `dist/` live Chrome **`PASS` (`5/5/5/5/5`, `59.7 FPS` siege / `60.5 FPS` mobile, `336/336` tests, `0` errors)** -> **`launch-gate` `GO`**.

1. **[CEO Gate | `INBOX-004`]** **Public Web Vertical Slice Release Sign-Off**: CEO reviews `ART-07` proof card + `INBOX-004` to approve enabling GitHub Pages (`https://jdrubin91.github.io/Blightmind/`) and uploading `release/blightmind-vertical-slice-web.zip` to itch.io (or requests pre-launch tweaks).
2. **[1–2 units | `art-ux-director` / `lead-engineer`]** **CEO Feedback & Polish Sweep (if requested)**: address any `ART-07` visual tweaks or playtest notes from founder & family playtesting.
3. **[CEO Gate | `D17`]** **Phase 10 Family Co-op Scoping**: remains `PARKED` until explicitly unlocked by CEO after the public Web Vertical Slice ships.
