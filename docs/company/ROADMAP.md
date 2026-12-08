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

### M1: Overworld Completion & Audit (Phase 4 Reconciliation)
- **Owner**: `lead-engineer` + `art-ux-director` | **Gate**: `qa-playtest-lead`
- **Status**: `IN PROGRESS` (AwarenessSystem, SpawnSystem, LootSystem implemented & unit-tested; checkboxes & TerritorySystem remain)
- **Key Deliverables**:
  - [ ] Audit Phases 4.1, 4.2, 4.4 (`AwarenessSystem`, `SpawnSystem`, `LootSystem`) wiring in `MainScene.ts` and reconcile `VERTICAL_SLICE_PLAN.md` checkboxes.
  - [ ] Implement `src/systems/TerritorySystem.ts` (true HUMAN vs BLIGHT creep overlay rendering, pack-clear radius-4 reclamation, 90s Unravelling ticks, Heart-Beacon protection up to 8 beacons) + unit tests.
  - [ ] Complete 4.5 Map Table real-cell heat zones + Sparky 300px tagged-enemy pulse.
  - [ ] Remaining P2 overworld art (`blight_creep`, `fog`, `beacon`, `tunnel_mouth`, `resource_nodes`, `horde`, `signal_alpha`, `alert_icons`) — *subject to `INBOX-001` art autopilot policy*.
  - [ ] `qa-playtest-lead` 15-minute overworld browser playtest.

### M2: UI/UX, Onboarding & Mobile Touch (Phase 7)
- **Owner**: `art-ux-director` + `lead-engineer` | **Gate**: `qa-playtest-lead`
- **Status**: `NEXT` (`assets/ui/` currently empty; `TitleScene`, `HudScene`, `EndingScene` have functional placeholder text UI)
- **Key Deliverables**:
  - [ ] Bundle local OFL pixel font (`Pixelify Sans` or `Silkscreen`) in `public/fonts/` and wire `document.fonts.load`.
  - [ ] Phase 7 UI art pack (`assets/ui/`: `watch_frame`, `panel_9slice`, `buttons`, `icons`, `reticle`, `joystick`, `title_bg`, `logo`, `ending_bg`, `favicon`) — *subject to `INBOX-001`*.
  - [ ] Diegetic `HudScene` upgrade, custom charge reticle, Pause menu (`ESC`/Start), and Settings (volumes, screen shake, controls).
  - [ ] `WeaversWatch` 5-tab brass redesign with live trap counts & gamepad navigation.
  - [ ] `TutorialSystem` (ordered first-time contextual prompts, persisted, skippable).
  - [ ] Multi-touch `TouchInput` per-pointer dual-thumb joysticks + mobile emulation QA (`390×844`).

### M3: Audio & Atmosphere (Phase 8)
- **Owner**: `art-ux-director` + `lead-engineer` | **Gate**: `qa-playtest-lead`
- **Status**: `QUEUED` (`assets/audio/` and `AudioSystem.ts` do not exist yet)
- **Key Deliverables**:
  - [ ] `tools/audio/make_sfx.mjs` (`jsfxr` deterministic SFX set from `ART_ASSET_PLAN.md` §7) + `assets/audio/CREDITS.md`.
  - [ ] `src/systems/AudioSystem.ts` (master/music/SFX buses, distance falloff, browser autoplay unlock, WebAudio procedural ambient & 60 bpm proximity-scaled Deep-Pulse).
  - [ ] Wire SFX hooks into combat, traps, Sparky, UI, fortifications, Blight Night, and Strain Heart.

### M4: Balance, Full QA Sweep & Public Vertical Slice Ship (Phase 9)
- **Owner**: `qa-playtest-lead` + `lead-engineer` + `marketing-storefront` | **Gate**: `launch-gate` + CEO Sign-Off
- **Status**: `QUEUED` (*target storefront pending CEO + `game-director` decision `INBOX-002`*)
- **Key Deliverables**:
  - [ ] `GameConfig.ts` balance pass (first pack kill < 3m, first artery 25–40m, full slice 2–3h).
  - [ ] Logic integration tests (full death cycle, Blight Night online/offline, artery checkpoint persistence, V1.2 save migration fixture).
  - [ ] Full `QA_RUBRIC.md` browser QA pass (desktop + mobile) and 60 FPS stress test (30 horde + 6 turrets).
  - [ ] Production build + target release channel setup (e.g., GitHub Pages workflow / itch.io web build per `INBOX-002`) + storefront copy/GIFs.

### M5: Post-Slice Expansion (Phase 10 — Deferred)
- **Status**: `PARKED` (CEO Escalation Gate required to unlock)
- **Scope**: Authoritative `applyCommand(cmd)` refactor, Gun.js/CRDT 1–16 player co-op sync, Capacitor mobile wrap, Electron/Steam wrap & receipt gossiping.

---

## Next Autopilot Safe-Lane Queue (Ready Once Unpaused)

1. **[2 units | `lead-engineer`]** Audit Phase 4.1/4.2/4.4 wiring in `MainScene.ts`, reconcile `VERTICAL_SLICE_PLAN.md`, and list exact gaps for `TerritorySystem.ts`.
2. **[3 units | `lead-engineer` + `qa-playtest-lead`]** Implement `src/systems/TerritorySystem.ts` + `TerritorySystem.test.ts` (pack-clear reclamation, 90s Unravelling, Heart-Beacon radius-3 shielding).
3. **[2 units | `lead-engineer` + `qa-playtest-lead`]** Wire Phase 4.5 Map Table real-cell heat zones + Sparky 300px tagged-enemy pulse + unit tests.
4. **[2 units | `art-ux-director`]** Author Phase 7 UI/HUD/Watch visual layout & pixel-font spec (`docs/company/UX_ART_LOG.md`) ready for `HudScene`/`WeaversWatch` upgrade.
5. **[2 units | `marketing-storefront`]** Draft initial vertical-slice storefront copy and 5-shot GIF capture brief in `docs/company/MARKETING.md` (aligned after `INBOX-002`).
