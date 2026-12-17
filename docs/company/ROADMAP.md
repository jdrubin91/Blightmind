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
- **Status**: `IN PROGRESS` (Live-browser re-verify `2026-12-16` @ `614afbc` confirmed **11/12 fixes VERIFIED FIXED**; exposed 1 remaining `P0-1b` Strain Heart arrow-overlap arg swap + `P1-7` dungeon darkness/HUD bug; surgical hotfix + 1u spot re-verify will clear `D9` gate)
- **Key Deliverables**:
  - [x] `qa-playtest-lead` full live-browser baseline audit on current `main` (`?debug=1` + clean boot) covering Phases 1–3, 5, and 6, logging P0/P1/P2 findings in `VERTICAL_SLICE_PLAN.md` §11 (`2026-12-08` @ `94923e7`).
  - [x] Fix `P0-1` (Combat hit-registration for Alphas/Horde/Turrets/Fortifications/Boss) & `P0-3` (Dungeon pack-room softlock & `renderDarknessLayer` leak) + 14 Vitest regression tests (`2026-12-09` @ `828ab4b`).
  - [x] Fix remaining `P0 Blocker` bugs (`P0-2` Trap placement & unified inventory, `P0-4` Save/Continue hydration & New Voyage reset) + 11 Vitest regression tests (`2026-12-10` @ `ce15dc1`).
  - [x] Fix top `P1` runtime/UX blockers (`P1-1` HudScene Minimap at zoom `1.0`, `P1-2` split timed toast vs `[E]` prompt, `P1-3` `DebugFlags.install()` + `F1` `?debug=1` gate + `[50:50]` `POS`, `P1-4` bounded `generatePacks()`, `P2-3` Sparky looting shadow, `Polish-1` lore copy) + 9 Vitest regression tests (`2026-12-14` @ `08ea4a2`).
  - [ ] Fix live-QA blocker `P0-1b` (`CombatSystem.ts` Phaser `(boss, arrow)` arg swap) + `P1-7` (`DungeonScene` `HudScene` z-order & full-viewport darkness) + `P2-7` (`InputManager` `keydown` latches), then run targeted `qa-playtest-lead` spot re-verify to clear `FAIL (BLOCKER)` before M1 `TerritorySystem` (`D9`).
  - [ ] Apply CEO gameplay-cohesion updates (`D10–D15`) cleanly alongside Phase 4/7 work.

### M1: Overworld Completion & Audit (Phase 4 Reconciliation)
- **Owner**: `lead-engineer` + `art-ux-director` | **Gate**: `qa-playtest-lead`
- **Status**: `IN PROGRESS` (AwarenessSystem, SpawnSystem, LootSystem implemented & unit-tested; checkboxes & TerritorySystem remain)
- **Key Deliverables**:
  - [ ] Audit Phases 4.1, 4.2, 4.4 (`AwarenessSystem`, `SpawnSystem`, `LootSystem`) wiring in `MainScene.ts` and reconcile `VERTICAL_SLICE_PLAN.md` checkboxes.
  - [ ] Implement `src/systems/TerritorySystem.ts` (true HUMAN vs BLIGHT creep overlay rendering, pack-clear radius-4 reclamation, 90s Unravelling ticks, Heart-Beacon protection up to 8 beacons + forward supply/free Tracking Arrow recharge per D11, capped offline drift 6–10 cells per D12) + unit tests.
  - [ ] Complete 4.5 Map Table real-cell heat zones + Sparky 300px tagged-enemy pulse + fog/on-screen tag pulse (D11).
  - [ ] Implement Predator Burst wild enemy pacing (D10), session-friendly 10–15m Panic Stun & return-to-Hollow-Haven 3–5m Blight Night prep trigger (D12/D13), and Heart-Stone scarf mending + permanent Neural Skills (D14).
  - [ ] Remaining P2 overworld art (`blight_creep`, `fog`, `beacon`, `tunnel_mouth`, `resource_nodes`, `horde`, `signal_alpha`, `alert_icons`) + slow-drip placeholder art replacement per `D18–D21` (`ART-00` Master Palette v2 + Style Board v2 **`[APPROVED]`** `2026-12-12` with *"more flowy scarf"* note; `ART-01` Weaver 4-dir unlocked at ~25–30% of `weekly_budget_pct`).
  - [ ] `qa-playtest-lead` 15-minute overworld browser playtest.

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

## Next Autopilot Safe-Lane Queue (Active — `2026-W51`)

> *ART-00 (`28065d4`):* CEO **`[APPROVED]`** `2026-12-12` (*"I want the scarf to be more flowy"* -> applied to `ART-01`).
> *M0 Live-Browser Re-Verify (`2026-12-16`):* `11/12` fixes verified in Chrome; `P0-1b` + `P1-7` + `P2-7` queued next.

1. **[2 units | `lead-engineer`]** **M0 Final Blocker Hotfix (`P0-1b` + `P1-7` + `P2-7`)**: Fix Phaser 3 `(boss, arrow)` overlap arg swap in `CombatSystem.ts:86-95`, call `scene.bringToTop('HudScene')` + fix `DungeonScene` `darknessTexture` origin/zoom coverage, and add `keydown` latches for `E`/`SPACE`/`Q`/`TAB`/`M` in `InputManager.ts` — with Vitest regression tests.
2. **[1 unit | `qa-playtest-lead`]** Targeted live-browser M0 spot re-verify (Strain Heart arrow hit + dungeon darkness/HUD screenshot) to flip M0 to `PASS WITH WARNINGS` and clear `D9` gate.
3. **[3 units | `lead-engineer` + `qa-playtest-lead`]** Implement `src/systems/TerritorySystem.ts` + `TerritorySystem.test.ts` (pack-clear reclamation, 90s Unravelling, capped offline drift 6–10 cells per D12, Heart-Beacon radius-3 shielding + forward supply/free Tracking Arrow recharge per D11) and reconcile Phase 4.1/4.2/4.4 checkboxes in `VERTICAL_SLICE_PLAN.md`.
4. **[2 units | `art-ux-director`]** **ART-01: The Weaver (4-dir S/N/E + mirrored W)** with a longer, **more flowy crimson scarf** (CEO `2026-12-12` note) + 8-angle `bow_overlay` + game-feel juice tuning spec for `lead-engineer` (`D4-rev`, `D18–D21`).
5. **[3 units | `lead-engineer` + `qa-playtest-lead`]** Wire Phase 4.5 Map Table real-cell heat zones + Sparky 300px/fog pulse (D11), plus CEO gameplay-cohesion updates (D10 Predator Burst, D12 10–15m active Panic Stun & remove Friday UTC/offline Heart-Stone damage, D13 return-to-Hollow-Haven 3–5m Blight Night prep timer, D14 scarf mending + permanent Neural Skills + `blightSurge()`, D15 telegraphed adaptive resistance).
6. **[2 units | `marketing-storefront`]** Finalize GitHub Pages + itch.io vertical-slice storefront copy and 5-shot GIF capture brief in `docs/company/MARKETING.md` (locked per D7/INBOX-002).
