# Blightmind Studio Architecture & Technical Invariants

> **Primary Technical Reference**: See root [ARCHITECTURE.md](file:///Users/jrubin/Repositories/Blightmind/ARCHITECTURE.md) and [VERTICAL_SLICE_PLAN.md](file:///Users/jrubin/Repositories/Blightmind/VERTICAL_SLICE_PLAN.md) §4. This studio document captures the operational invariants, verification commands, and structural boundaries enforced across all engineering and QA work.

---

## 1. Runtime & Build Environment

- **Engine**: Phaser 3 (`^3.80.1`), TypeScript (`^5.3.3`, `strict: true`), Vite (`^5.2.0`), Vitest (`^4.1.1`) + `happy-dom`.
- **Node/npm Path**: Installed at `/opt/homebrew/bin` (not on default non-login zsh `PATH`). Every shell command invoking Node/npm/npx MUST prefix:
  ```bash
  export PATH="/opt/homebrew/bin:$PATH"
  ```
- **Mandatory Verification Commands**:
  - `export PATH="/opt/homebrew/bin:$PATH" && npm run check` — runs `tsc --noEmit && vitest run` (fast headless gate, ~3s).
  - `export PATH="/opt/homebrew/bin:$PATH" && npm run build` — runs `tsc && vite build` (production bundle check in gitignored `dist/`).
  - `.venv/bin/python tools/art/qa_sheet.py <sheet>` — automated pixel/alpha/palette/jitter validator for spritesheets.
- **Forbidden Command**: Never run `npm run test` (Vitest watch mode hangs autonomous agents).

---

## 2. Non-Negotiable Architecture Rules

1. **Persistent Overworld + Additive Scenes**:
   - `BootScene` -> `PreloadScene` (loads `AssetManifest.ts`, initializes `HostManager` save before scene start) -> `TitleScene`.
   - `MainScene` is persistent after game start. Dungeons launch additively via `scene.launch('DungeonScene')` while `MainScene` is paused and its main camera hidden (`cameras.main.setVisible(false)`).
   - `HudScene` runs alongside gameplay at zoom `1.0` and never owns game simulation state.
   - `WeaversWatch` pauses `MainScene` physics while open and cleanly resumes on close.
2. **Typed Event Bus**:
   - All cross-scene communication goes through `this.game.events` using constants in [src/config/Events.ts](file:///Users/jrubin/Repositories/Blightmind/src/config/Events.ts). Ad-hoc event string literals are prohibited.
3. **Single Source of Tunables**:
   - Every balance number, speed, damage curve, cooldown, cost, and radius lives in frozen [src/config/GameConfig.ts](file:///Users/jrubin/Repositories/Blightmind/src/config/GameConfig.ts).
4. **Asset Manifest Integrity**:
   - Every texture, spritesheet, and audio key is declared in [src/config/AssetManifest.ts](file:///Users/jrubin/Repositories/Blightmind/src/config/AssetManifest.ts) and validated on disk by [AssetManifest.test.ts](file:///Users/jrubin/Repositories/Blightmind/src/core/__tests__/AssetManifest.test.ts).
5. **Pixel Fidelity & Performance**:
   - Native pixel rendering (`pixelArt: true`, `roundPixels: true`, `antialias: false`) with camera zoom (`GameConfig.world.cameraZoom`). Never use `setAngle()` on 64×64 character sprites; use [DirectionSnap.ts](file:///Users/jrubin/Repositories/Blightmind/src/core/DirectionSnap.ts).
   - Object pooling (`EnemyPool`, `ProjectileSystem`), dirty-flag grid rendering (never redraw 100×100 cells per frame), and distance-based AI LOD.
6. **Persistence & Migrations**:
   - `WorldState` (`100×100` grid, finite population, tags, `PlayerProfile`, `arteryProgress`) + `HostManager` / `SaveSystem` (`blightmind_world_state` in LocalStorage). Every new profile field must migrate gracefully from older saves.
7. **Phase 10 Isolation**:
   - `src/network/*` (Gun.js/CRDT/signaling/receipts) and `src/platform/*` (Web/Steam/Mobile stubs) remain compiling and tested (`PlatformStubs.test.ts`, `NetworkManager.test.ts`) but are frozen until CEO unlocks Phase 10.

---

## 3. Systems Inventory

| System | Status | File |
| :--- | :--- | :--- |
| Combat & Damage / Panic Stun | Implemented | `src/systems/CombatSystem.ts` |
| Pooled Arrows & Turret Bolts | Implemented | `src/systems/ProjectileSystem.ts` |
| Enemy Awareness & Stealth | Implemented | `src/systems/AwarenessSystem.ts` |
| Finite Pack Spawning | Implemented | `src/systems/SpawnSystem.ts` |
| Blight Night Siege & Flow Field | Implemented | `src/systems/BlightNightSystem.ts` |
| Drops, Nodes & Sparky Looting | Implemented | `src/systems/LootSystem.ts` |
| Autosave & Lifecycle Persistence | Implemented | `src/systems/SaveSystem.ts` |
| Territory Creep, Reclamation & Beacons | **Pending (Phase 4.3)** | `src/systems/TerritorySystem.ts` |
| Contextual First-Time Tutorial | **Pending (Phase 7.4)** | `src/systems/TutorialSystem.ts` |
| SFX, Ambient & Deep-Pulse Audio | **Pending (Phase 8.3)** | `src/systems/AudioSystem.ts` |

---

## 4. Studio Integrity Invariant Test

[src/core/__tests__/StudioOrg.test.ts](file:///Users/jrubin/Repositories/Blightmind/src/core/__tests__/StudioOrg.test.ts) runs inside `npm run check` and enforces:
- Valid `.agents/plugins/blightmind-studio/plugin.json` schema.
- `rules/AGENTS.md` existence and `< 24 KB` Antigravity rule cap.
- Valid frontmatter on all 5 studio agents (`mainAgent: true`, `subagent: true`) and structural read-only enforcement on `qa-playtest-lead.md`.
- Valid frontmatter on all 3 cross-functional skills (`feature-lifecycle`, `launch-gate`, `daily-autopilot`).
- Presence of all 7 `docs/company/` files and valid `AUTOPILOT.md` control settings.
