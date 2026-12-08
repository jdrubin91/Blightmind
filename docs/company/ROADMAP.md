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
- **Status**: `NEXT` (CEO Decision D9 — run BEFORE building `TerritorySystem`)
- **Key Deliverables**:
  - [ ] `qa-playtest-lead` full live-browser baseline audit on current `main` (`?debug=1` + clean boot) covering Phases 1–3, 5, and 6, logging any P0/P1 findings in `VERTICAL_SLICE_PLAN.md` §11.
  - [ ] Fix any P0 baseline blockers uncovered before Phase 4 expansion.
  - [ ] Apply CEO gameplay-cohesion updates (`D10–D15`: Predator Burst speeds, Heart-Beacon forward supply + free Tracking Arrows, 10–15 min active Panic Stun + capped offline drift, return-to-Hollow-Haven 3–5 min Blight Night prep timer, Heart-Stone scarf mending + permanent Neural Skills, telegraphed 35% adaptive resistance) cleanly alongside Phase 4/7 work.

### M1: Overworld Completion & Audit (Phase 4 Reconciliation)
- **Owner**: `lead-engineer` + `art-ux-director` | **Gate**: `qa-playtest-lead`
- **Status**: `IN PROGRESS` (AwarenessSystem, SpawnSystem, LootSystem implemented & unit-tested; checkboxes & TerritorySystem remain)
- **Key Deliverables**:
  - [ ] Audit Phases 4.1, 4.2, 4.4 (`AwarenessSystem`, `SpawnSystem`, `LootSystem`) wiring in `MainScene.ts` and reconcile `VERTICAL_SLICE_PLAN.md` checkboxes.
  - [ ] Implement `src/systems/TerritorySystem.ts` (true HUMAN vs BLIGHT creep overlay rendering, pack-clear radius-4 reclamation, 90s Unravelling ticks, Heart-Beacon protection up to 8 beacons + forward supply/free Tracking Arrow recharge per D11, capped offline drift 6–10 cells per D12) + unit tests.
  - [ ] Complete 4.5 Map Table real-cell heat zones + Sparky 300px tagged-enemy pulse + fog/on-screen tag pulse (D11).
  - [ ] Implement Predator Burst wild enemy pacing (D10), session-friendly 10–15m Panic Stun & return-to-Hollow-Haven 3–5m Blight Night prep trigger (D12/D13), and Heart-Stone scarf mending + permanent Neural Skills (D14).
  - [ ] Remaining P2 overworld art (`blight_creep`, `fog`, `beacon`, `tunnel_mouth`, `resource_nodes`, `horde`, `signal_alpha`, `alert_icons`) + slow-drip placeholder art replacement per `D18–D21` (gated by `ART-00` Palette v2 + Style Board v2 sign-off; ~25–30% of `weekly_budget_pct`, `[AWAITING FEEDBACK]` proof cards in `UX_ART_LOG.md`).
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

## Next Autopilot Safe-Lane Queue (Ready Once Unpaused)

1. **[3 units | `qa-playtest-lead`]** Run full live-browser baseline audit on `main` (`?debug=1` + clean boot) across Phases 1–3, 5, and 6; score against `QA_RUBRIC.md` and file any P0/P1 findings before Phase 4 expansion (per D9).
2. **[2 units | `lead-engineer`]** Audit Phase 4.1/4.2/4.4 wiring in `MainScene.ts`, reconcile `VERTICAL_SLICE_PLAN.md`, and fix any P0 baseline bugs found in Checkpoint 1.
3. **[3 units | `lead-engineer` + `qa-playtest-lead`]** Implement `src/systems/TerritorySystem.ts` + `TerritorySystem.test.ts` (pack-clear reclamation, 90s Unravelling, capped offline drift 6–10 cells per D12, Heart-Beacon radius-3 shielding + forward supply/free Tracking Arrow recharge per D11).
4. **[3 units | `lead-engineer` + `qa-playtest-lead`]** Wire Phase 4.5 Map Table real-cell heat zones + Sparky 300px/fog pulse (D11), plus CEO gameplay-cohesion updates (D10 Predator Burst, D12 10–15m active Panic Stun, D13 return-to-Hollow-Haven 3–5m Blight Night prep timer, D14 scarf mending + permanent Neural Skills, D15 telegraphed adaptive resistance).
5. **[2 units | `art-ux-director`]** Produce **ART-00: Master Palette v2 (48–64 colors harmonized with `map.png`) + Style Board v2** (*HLD / Eastward / Death's Door* target) with `map.png` ×2 composite proof card in `docs/company/UX_ART_LOG.md` (`[AWAITING FEEDBACK]` gate before slow-drip sprite rebuilds per `D18–D21`).
6. **[2 units | `marketing-storefront`]** Finalize GitHub Pages + itch.io vertical-slice storefront copy and 5-shot GIF capture brief in `docs/company/MARKETING.md` (locked per D7/INBOX-002).
