# 🗺️ BLIGHTMIND — VERTICAL SLICE PLAN (V2.0)

> **Audience:** Autonomous coding agents (Gemini) executing this plan phase-by-phase.
> **Supersedes:** `IMPLEMENTATION_PLAN.md` (V1.2). That file is now **reference only**; its Phases 7–10 (networking, platforms, IAP, store builds) are deferred to **Phase 10** here.
> **Companion doc:** `ART_ASSET_PLAN.md` — the art bible, pipeline and full asset manifest. Read it before any art task.

---

## 0. HOW TO USE THIS PLAN (READ FIRST — EVERY SESSION)

1. Read, in order: `PROMPT.md` → this file → `ART_ASSET_PLAN.md` (if the task touches art) → the specific source files named in the task.
2. Execute **one phase (or one numbered sub-section) per session**. Do not start a phase until the previous phase's **Acceptance Criteria** pass.
3. Tick checkboxes `[x]` in this file as you complete tasks. Add a one-line note under a task if you deviated from it and why.
4. **Verification commands (mandatory after every sub-section):**
   ```bash
   npx tsc --noEmit          # must exit 0
   npx vitest run            # must be all green. NOTE: `npm run test` is WATCH MODE and will hang an agent. Never use it.
   ```
   For gameplay changes, also run `npm run dev` (port 5173) and verify in the browser (open `http://localhost:5173/?debug=1`). Capture a screenshot for anything visual.
5. Never delete working systems without replacing them in the same sub-section. Never leave the game in a non-booting state at the end of a session.
6. Keep lore vocabulary from `BLIGHT_LORE.md` in all player-facing text and console logs.
7. When a decision is not covered here, choose the simplest option that keeps the game playable, and record it in **§12 Decision Log** at the bottom of this file.

---

## 1. LOCKED DESIGN DECISIONS (resolved with the project owner)

| # | Topic | Decision |
|---|---|---|
| D1 | Scope | **Single-player web vertical slice first.** Networking (Gun.js/CRDT), Steam/Capacitor, IAP receipts are deferred to Phase 10 (optional). Keep existing network/platform stub files compiling but do not expand them. |
| D2 | Setting | **Post-apocalyptic modern ruins overgrown by the Blight, plus "Old Engineer" tech** (robots, brass-and-glass machines, salvaged turrets). `assets/tiles/map.png` (ruined city/coast) is canonical. Remove "Medieval" wording everywhere. "Stone keeps of the elders" → "concrete towers of the Old World". |
| D3 | Dungeons/Boss | **One dungeon system**: `DungeonScene` (tile-based rooms) ending in the **Strain Heart** boss (3 vessels). `NexusScene`, `CombatScene` and `WeepingMass` are retired (their useful bits merged in). `weeping_mass.png` concept becomes the Strain Heart core art. |
| D4 | Player rendering | **One full-body 8-direction sprite that faces the AIM direction**, plus a small **bow/arms overlay** sprite. Walk-cycle speed follows velocity. Legs/torso split from GDD §10 is dropped — update the GDD. |
| D5 | Art tool | Agent's built-in **`generate_image`** tool → cleaned by `assets/remove_background.py` → sliced/normalized by new scripts in `tools/art/`. See `ART_ASSET_PLAN.md`. |
| D6 | Arrows | **Two arrow types**: **Damage Arrow** (infinite, damage scales with draw time) and **Tracking Arrow** (limited charges, low damage, tags enemy → Sparky pulse + Map Table heat zone, tagged enemies take +25% damage). |

---

## 2. CURRENT STATE AUDIT (as of this plan)

`npx tsc --noEmit` passes, `npx vitest run` passes (22 files / 134 tests). **But the game is not playable.** Most V1.2 systems exist as isolated, unit-tested classes that are not wired into the running game.

### 2.1 Game-breaking bugs (fix in Phase 1)
| # | Bug | Location |
|---|---|---|
| B1 | **Player cannot damage anything.** Nothing emits `player_attack`; `TrackingArrow.onHitEnemy()` is never connected to a physics overlap. | `Player.ts`, all scenes |
| B2 | Texture `tracking_arrow` is never loaded → green "missing texture" box. | `BootScene.ts`, `Player.ts` |
| B3 | **Save is overwritten every boot**: `BootScene.create()` calls `worldState.loadFromMapGrid()` unconditionally, after `HostManager` restored the save. Also `hostManager.initialize()` is async inside a load `complete` handler — `create()` does not await it (race). | `BootScene.ts` |
| B4 | **Death is meaningless**: on `player_death`, `MainScene.syncPlayer(x,y,true)` re-shows the player at the death spot and spawns the fragment at the same spot → instant `recoverFragment()` (dist < 40). Player also stays `isDead` until recovery. | `MainScene.ts`, `Player.ts` |
| B5 | Sparky renders as the **child** (`'player_atlas'` frame 32 on a single 512×512 image). | `SpiderBot.ts` |
| B6 | Traps use placeholder textures `child`, `stalker`, `spider_bot`. | `src/traps/*.ts` |
| B7 | Left mouse click both **fires the bow** (`InputManager` uses `activePointer.isDown`) and **launches scenes** (`MainScene` `pointerdown` → `deployCombat`). | `InputManager.ts`, `MainScene.ts` |
| B8 | `E` is handled twice (InputManager `interact` + MainScene `keydown-E`). `TAB` is handled by both MainScene and WeaversWatch → open/close race. | `MainScene.ts`, `WeaversWatch.ts` |
| B9 | `R` key **wipes localStorage** in normal play. | `MainScene.ts` |
| B10 | `renderGrid()` (up to 31×31 cells + image pool + tunnel distance loop per cell) runs **every frame**. | `MainScene.update()` |
| B11 | Adaptive resistance: if the player only uses arrows (one damage type), `TelemetryBuffer` gives enemies **80% resistance** → game becomes unwinnable. | `TelemetryBuffer.ts` |
| B12 | `spawnFromTunnels()` spawns an enemy at every tunnel every 10s, forever, ignoring the finite population; off-screen enemies are frozen by frustum culling, so they pile up at tunnel mouths. | `MainScene.ts`, `Stalker.ts` |
| B13 | Blight cells farther than 12 cells from a tunnel render as **healthy green** → the map lies about ownership. | `MainScene.renderGrid()` |
| B14 | Heart-Stone is never damaged (`damageHeartStone` unused); Soft Game Over never triggers; horde has no attack. | `MainScene.ts`, `BlightNightHorde.ts` |
| B15 | Map Table heat zones are placed by hashing the enemy ID, not by real position. | `WeaversWatch.ts`, `WorldState.ts` |
| B16 | Player progression (Sparky upgrades/cooldown, max scarf, trap counts, neural skills, fragment) is not persisted. `SpiderBot.serialize()` exists but is unused. | `WorldState.ts`, `HostManager.ts` |
| B17 | Non-integer sprite scaling (`setDisplaySize(48,48)` on 64px art; `setDisplaySize(32,32)` on 640px art) → shimmer and mismatched physics bodies. | entities |
| B18 | `node_modules/` and `dist/` are tracked by git (no `.gitignore`). | repo root |

### 2.2 What is solid and should be kept
`WorldState` (grid, heart-stone, tags, world age, serialize), `HostManager` (save/load, offline drift, Blight Night epoch), `TelemetryBuffer` (after B11 fix), `DirectionSnap`, `PlayerSpriteConfig`, `TrapInventory` + trap classes (logic), `PackManager`/`Alpha`/`Stalker` mutators (logic), `StrainHeart`/`BlightArtery`/`DungeonSession` (logic), `Fortification` records, `SignalAlpha`/`BlightNightHorde` (logic), `InputManager` (after B7/B8 fixes), `TouchInput` (prototype), the Vitest suite.

### 2.3 Existing art inventory
| Asset | Status |
|---|---|
| Weaver child, 64×64, 8 dirs: `Breathing_Idle` (4f), `Walk` (6f), 8 rotations | ✅ Good. Keep. Repack into a spritesheet. |
| `tiles/map.png` 1536×1024 overworld painting | ✅ Canonical. Stretched to the square world (accept). |
| `tiles/*.png` ~32 decor tiles (grass, trees, blight plants, rifts) | ⚠️ Usable as blight decor. The healthy-grass decor clashes with the city map; stop scattering it on HUMAN cells. |
| `stalker.png` 640×640 | ❌ Baked dark background, wrong scale, not the lexicon's "humanoid Soot-Walker". Replace. |
| `spider_bot*.png`, `child*.png`, `childv2*` | ⚠️ Concept refs only. Sparky needs a real sheet. |
| `weeping_mass.png` | ⚠️ Baked **checkerboard** (fake transparency). Use as a concept reference for the Strain Heart only. |
| `tileset.png` | ❌ Unused. Ignore. |
| Audio | ❌ None. |
| UI art, fonts | ❌ None. |

---

## 3. TARGET: THE VERTICAL SLICE GAME LOOP

This defines "functional game". Every phase serves this loop.

1. **Title screen** → *Continue* / *New Weave* / *Settings*.
2. Player wakes at the **Heart-Stone** in **Hollow Haven** (grid centre). Contextual tutorial prompts teach move / aim / draw / dodge / interact.
3. **Overworld:** explore under fog of war. Blight zones hold **Soot-Walker packs** (Alpha + 2–5 members). Enemies have **awareness**: they roam slowly (~90) until they detect the Weaver (sight/noise radius), then hunt using **Predator Burst** sprints (~175–185 vs Weaver 160, broken by Glass-Spikes or killing the Alpha) plus predictive "Lead" AI and engagement slots (D10).
4. **Combat:** Damage Arrows (draw to charge), Tracking Arrows (3 free charges recharged at Heart-Stone & Heart-Beacons; pulse tagged enemies through fog/on-screen via Sparky + minimap/Map Table heat blur, +25% damage — D11), dodge roll (feel-based cooldown, stumble on spam), 3 traps (Vine-Snare, Glass-Spikes, Noisemaker), Sparky (auto-zap + passive **Panic Stun** on a 10–15m active cooldown, upgradable to ~5m — D12). Echo-Mind adaptive resistance (35% cap) is visibly telegraphed and countered by Tracking Arrows / White-Root / traps (D15).
5. **Rewards:** killed enemies drop **threads**; clearing a pack **reclaims** nearby cells (HUMAN). Sparky can be sent to loot **resource nodes** (scrap/wood/stone → threads). Threads buy **Heart-Beacons** (stop the Unravelling locally + act as forward supply outposts for trap restock & free Tracking Arrow recharge — D11), **fortifications**, **Sparky upgrades**, and trap restocks.
6. **The Unravelling:** blight slowly re-spreads into unprotected HUMAN cells in real time; offline drift is capped to a gentle atmospheric nudge (max 6–10 unprotected frontier cells, zero offline Heart-Stone destruction — D12).
7. **Blight Arteries (3 tunnels):** enter → `DungeonScene` (rooms, packs, pressure-plate puzzle using Sparky, crawlspace shortcut) → **Strain Heart** boss (3 vessels, permanent checkpoints, mutations, Sparky stun disabled). Victory purifies the tunnel region and grants a permanent reward (+20 max scarf) and a **permanent Neural Skill unlock** (D14).
8. **Blight Night:** purely gameplay-driven (no Friday UTC clock — D12). Purifying a Blight Artery triggers Dusk Threat and starts a **generous 3–5 minute prep countdown once the Weaver returns near Hollow Haven** (D13, plus debug F1). Slow horde marches on the Heart-Stone; walls block, turrets fire, Signal-Alphas buff the horde and drop bounty.
9. **Death:** the scarf tears → **Scarf-Fragment** drops where you died; respawn at the Heart-Stone with −20 max scarf (min 30), Blight Surge flips 3 cells. Walk back to the fragment to restore max scarf. If a fragment is lost on double-death, lost max scarf can always be mended at the Heart-Stone using Threads/Pure Scarf-Thread; Neural Skills are permanently kept (D14).
10. **Soft Game Over:** Heart-Stone at 0 HP → respawn at a far map edge, base corrupted → reclaim via a special base dungeon.
11. **Win (slice ending):** purify all 3 Blight Arteries → ending sequence "The Echo-Mind recedes… for now." → stats screen → continue playing (free roam).

---

## 4. TARGET ARCHITECTURE (end state of Phase 1–7)

```
src/
  main.ts                    Phaser config (Scale.FIT, 1280x720, pixelArt, roundPixels)
  config/
    GameConfig.ts            ALL balance numbers & tunables (single source; no magic numbers in entities)
    DebugFlags.ts            ?debug=1 parsing + debug hotkeys registry
  assets/
    AssetManifest.ts         Every texture/spritesheet/audio key, path, frame size, animation defs
  scenes/
    BootScene.ts             Minimal: load the loading-bar asset + font, then PreloadScene
    PreloadScene.ts          Loads AssetManifest with a progress bar, creates all animations globally
    TitleScene.ts            New / Continue / Settings
    MainScene.ts             Overworld (persistent; paused + hidden while a dungeon runs)
    HudScene.ts              Always-on overlay (scarf, arrow type/charges, traps, prompts, Sparky state)
    DungeonScene.ts          Tilemap dungeon + Strain Heart (also base-reclaim mode)
    WeaversWatch.ts          (moved to scenes/ or kept in ui/) pause-style overlay
    EndingScene.ts           Victory / stats
  systems/
    CombatSystem.ts          Shared: arrow↔enemy overlaps, damage application, telemetry, panic stun, Sparky targeting
    ProjectileSystem.ts      Pooled arrows (damage + tracking) & turret bolts
    AwarenessSystem.ts       Enemy detection (sight radius, noise, Silent Thread)
    SpawnSystem.ts           Pack spawning bound to finite population + blight zones
    TerritorySystem.ts       Reclaim on pack clear, Unravelling ticks, beacon protection
    BlightNightSystem.ts     Waves, horde pathing to Heart-Stone, structure damage, rewards
    LootSystem.ts            Resource nodes, drops, pickups, Sparky looting jobs
    SaveSystem.ts            Thin wrapper over HostManager; autosave cadence; profile data
    AudioSystem.ts           SFX/music helpers with volume settings
  entities/  (Player, BowOverlay, SpiderBot, Stalker, Alpha, BlightNightHorde, SignalAlpha, StrainHeartBoss, ResourceNode, ScarfFragment, Fortification views)
  traps/     (unchanged logic + real visuals)
  dungeons/  (DungeonGenerator.ts new; DungeonSession, BlightArtery, StrainHeart logic kept)
  core/      (WorldState, HostManager, TelemetryBuffer, InputManager, TouchInput, DirectionSnap, PackManager…)
  ui/        (Minimap, WeaversWatch panels, PromptText, NineSlice helpers)
tools/art/   (python pipeline scripts — see ART_ASSET_PLAN.md)
```

**Scene rules (replaces the CombatScene guidance in `PROMPT.md`):**
- `MainScene` is never `scene.start`-ed away from after boot. Dungeons are `scene.launch('DungeonScene')` while `MainScene` is `scene.pause()`d and its cameras hidden (`cameras.main.setVisible(false)`); on exit `scene.stop('DungeonScene')` + `scene.resume('MainScene')`.
- `HudScene` is launched once alongside `MainScene` and reads state via the registry / events; it never owns game logic.
- All cross-scene communication uses `this.game.events` (global) with names defined in `src/config/Events.ts` (string constants) — no ad-hoc string literals.

---

## PHASE 0 — Repo Hygiene, Guardrails & Doc Reconciliation
> **Goal:** a clean, agent-friendly repo where the docs agree with the locked decisions.

### 0.1 Git hygiene
- [x] Create `.gitignore`: `node_modules/`, `dist/`, `.venv/`, `.DS_Store`, `*.log`, `assets/_raw/` (raw generator output, see art plan), `coverage/`.
- [x] `git rm -r --cached node_modules dist` and all `.DS_Store` files (do **not** delete them from disk). Commit as `chore: untrack build artifacts`.
- [x] Remove the duplicate zip `assets/sprites/A_child_with_a_flowing_scarf_and_tattered_clothing.zip` from git (keep the extracted folder).

### 0.2 Scripts & tooling
- [x] `package.json` scripts: add `"test:run": "vitest run"`, `"typecheck": "tsc --noEmit"`, `"check": "tsc --noEmit && vitest run"`. Keep `test` as-is for humans.
- [x] Fix `index.html`: title `Blightmind`, meta description (atmospheric one-liner), remove `/vite.svg` icon reference (add a generated favicon in Phase 7), add `<noscript>`.
- [x] `recreate_venv.sh`: relax the Python requirement to `>=3.10` (pick the first available `python3.1x`), keep `pillow`, add `numpy`. Document in README: `./recreate_venv.sh && source .venv/bin/activate`.

### 0.3 Config & debug scaffolding
- [x] Create `src/config/GameConfig.ts` exporting a frozen nested object. Move every magic number from entities/scenes into it as you touch them (player speed 160, dodge impulse 320, arrow speed, stun radius 200, 4h cooldown, cell size 40, margin 80, unravelling interval 60000, spawn interval, etc.).
- [x] Create `src/config/Events.ts` with string constants for every event currently used (`player_death`, `stalker_defeated`, `enemy_tagged`, `panic_stun`, …) and replace literals as files are touched.
- [x] Create `src/config/DebugFlags.ts`: `isDebug = new URLSearchParams(location.search).has('debug')`. In debug only: `F1` trigger Blight Night, `F2` +500 threads, `F3` reveal whole map, `F4` god mode toggle, `F5` teleport to nearest unpurified tunnel, `F6` kill all visible enemies, `F9` wipe save + reload (replaces the `R` key — **B9**), plus an FPS/entity-count text overlay.
- [x] `main.ts`: `scale: { mode: Phaser.Scale.FIT, autoCenter: Phaser.Scale.CENTER_BOTH, width: 1280, height: 720 }`, `render: { pixelArt: true, roundPixels: true, antialias: false }`. Remove the hard 4400 physics width/height (scenes set bounds).

### 0.4 Documentation reconciliation (per §1)
- [x] `GAME_DESIGN.md`: rewrite §10 for D4 (single 8-dir body facing aim + bow overlay, no setAngle on characters, overlay uses 3 drawn angles + flips). Add a §2 note on D6 (two arrow types). Note the slice's accelerated Blight Night option.
- [x] `BLIGHT_LORE.md`: apply D2 (modern ruins + Old Engineer tech); fix the stray `+*` on the Weaver's Bow line; reconcile "threads of light that do not kill" with D6 → *"Damage Arrows are White-Root shafts; Tracking Arrows are threads of light that stitch the Echo-Mind's nodes."*
- [x] `ARCHITECTURE.md`: replace the scene lifecycle section with §4 of this plan; remove CombatScene/Nexus references; add the systems list.
- [x] `PROMPT.md`: replace the "Additive Scenes / CombatScene" bullet with the §4 scene rules; replace `npm run test` with `npx vitest run`; add "Read VERTICAL_SLICE_PLAN.md".
- [x] `README.md`: update stack (remove Gun.js as current; mark as planned), controls table, debug flags, art pipeline pointer.
- [x] `IMPLEMENTATION_PLAN.md`: add a banner at top: "Superseded by VERTICAL_SLICE_PLAN.md — reference only."

**Acceptance:** `npm run check` green; `git status` shows no `node_modules`/`dist`; game still boots at `?debug=1` and F-keys log their actions.

---

## PHASE 1 — Make the Core Loop Actually Work (placeholder art allowed)
> **Goal:** you can walk, aim, shoot, kill, die, respawn, save and reload. Use simple generated textures (`this.make.graphics().generateTexture(...)`) wherever art is missing; Phase 3 swaps them.

### 1.1 Boot & persistence (B3, B16)
- [x] Split `BootScene` → `BootScene` (instantiate WorldState/HostManager, register in registry) + `PreloadScene` (asset loading with progress bar) per §4. Use `AssetManifest.ts` as the single source of loading (start it with the existing assets).
- [x] Persistence order in `PreloadScene.create()` (make it `async` work via a promise chain, then `scene.start('TitleScene')` only after resolution):
  1. `const hadSave = hostManager.hasSave()` (add method).
  2. If **no save**: `worldState.loadFromMapGrid(mapGrid)` → then `hostManager.initialize()` (which will save).
  3. If save: `await hostManager.initialize()` only (never call `loadFromMapGrid`).
- [x] Add `PlayerProfile` to `WorldStateData`: `{ maxScarf, currentMaxScarf, scarf, neuralSkills: string[], sparky: SpiderBot.serialize() shape, traps: TrapCounts, trackingArrows: number, fragment: {x,y}|null, lastPos: {x,y}|null, stats: { kills, deaths, tunnelsPurified, playTimeMs } }`. Default it in `WorldState`, include in `serialize/deserialize`, migrate missing fields in `HostManager`.
- [x] `SaveSystem`: autosave every 30s, on scene transitions, on `visibilitychange` hidden, and on `beforeunload`.
- [x] Tests: `SaveSystem`/`WorldState` round-trip of `PlayerProfile`; "boot with existing save does not reload map grid" (regression for B3).

### 1.2 Rendering scale (B17)
- [x] All character sprites render at **native art size** (no `setDisplaySize`). Camera zoom does the scaling: overworld `cameras.main.setZoom(2)` (tunable in GameConfig).
- [x] Set physics bodies in native pixels against the 64×64 frame (Player: body 20×14 at the feet, offset to the foot area; origin `(0.5, 0.85)`).
- [x] UI text/HUD lives in `HudScene` at zoom 1 so it stays crisp.

### 1.3 Input cleanup (B7, B8)
- [x] `InputManager`: draw = **left mouse button** (via `pointer.leftButtonDown()`) or `F` or pad A/RT. Add `switchArrow` (key `Q`/mouse wheel/pad Y) and `placeTrap` with trap select keys `1`,`2`,`3` (pad D-pad) — replaces the facing-based trap selection in `CombatScene`. `interact` becomes **edge-triggered** (`JustDown`). `watch` stays `TAB`.
- [x] Remove `MainScene`'s raw `keydown-E`, `keydown-TAB`, `keydown-R` and the `pointerdown → deployCombat` handler. Replace with one `InteractionResolver` in MainScene that, on `input.interact`, picks the highest-priority context in range: tunnel entrance → fragment → structure repair/place → beacon placement → resource node (send Sparky). Show the current context as a HUD prompt (`[E] Descend into the Artery`).
- [x] `WeaversWatch` toggling is owned by one place only (MainScene polls `input.watch` → toggles; the Watch scene closes itself via its own `ESC`/close button and emits `watch_closed`). Pause MainScene physics while the Watch is open.
- [x] Update `InputManager.test.ts`.

### 1.4 Bow, arrows & damage (B1, B2, D6)
- [x] Create `ProjectileSystem` with two `Phaser.Physics.Arcade.Group` pools (`damageArrows`, `trackingArrows`, ~40 / ~10). Replace `new TrackingArrow(...)` in `Player.fireArrow()` with `projectiles.fire(type, x, y, aimX, aimY, charge01)`. Arrow sprites rotate with `setRotation` (allowed for small projectiles), lifetime 900ms.
- [x] Draw charge: `charge01 = clamp((now - drawStart) / GameConfig.bow.fullDrawMs (700), 0, 1)`. Release below `minDrawMs (150)` = no shot (fizzle). Damage `lerp(8, 30, charge01)`; speed `lerp(380, 720, charge01)`; at `charge01 === 1` the arrow becomes a **White-Root** shot (damage type `HOLY`, pierces 1 enemy), otherwise `PIERCE`.
- [x] While drawing, Weaver move speed ×0.55 (vulnerability pillar).
- [x] Tracking Arrow: damage 4, type `PIERCE`, consumes 1 charge (`GameConfig.bow.trackingCharges = 3`, restock at Heart-Stone interact for 10 threads each). On hit: `enemy.tag()` → enemy shows a tag marker, takes +25% damage from all sources, emits `enemy_tagged` with `{ enemyId, x, y }`.
- [x] Create `CombatSystem` (one instance per gameplay scene) that registers: arrows↔enemies overlap, arrows↔boss/vessels overlap, enemy melee → `SpiderBot.checkPreLethalIntercept` → `player.takeDamage`, `panic_stun` AoE, Sparky targeting/zap. **Delete the triplicated listener blocks** in MainScene/CombatScene/NexusScene/DungeonScene and use `CombatSystem` instead.
- [x] Every damage call logs `telemetryBuffer.logDamage(type, amount)`.
- [x] Tests: charge→damage curve, fizzle threshold, tracking charge depletion/restock, tagged damage multiplier.

### 1.5 Adaptive resistance fix (B11)
- [x] `TelemetryBuffer.getResistanceProfile()`: cap at `GameConfig.telemetry.maxResistance = 0.35`; only start resisting a type once its share > 0.5; resistance = `(share - 0.5) * 0.7`. Damage types used in the slice: Damage Arrow `PIERCE`, full-draw `HOLY`, Glass-Spikes/Sentry `SLASH`/`FIRE`, Sparky zap `BLUNT` (electrical "Ancient Light" is HOLY only for the Panic Stun). This rewards variety without blocking progress.
- [x] Update `TelemetryBuffer.test.ts` (existing expectations will change — update them and add "single-type spam never exceeds 35%").

### 1.6 Death, fragment & respawn (B4)
- [x] On `player_death`: freeze input, play death VFX (placeholder: fade + scarf particles), after 1.5s: spawn `ScarfFragment` entity at death position (persist in profile), apply `blightSurge()`, then **respawn at the Heart-Stone** with `health = currentMaxScarf` (already reduced by 20, min 30) and Neural Skills cleared. `isDead=false`.
- [x] Touching the fragment → `recoverFragment()` restores `currentMaxScarf = maxScarf`, does **not** restore Neural Skills. Fragment shows on minimap.
- [x] Dying again before recovery: the old fragment is lost (the Echo-Mind consumes it) — log it atmospherically.
- [x] Update `Player.test.ts` regression: "fragment is not recovered on the respawn frame".

### 1.7 Sparky & traps placeholders (B5, B6)
- [x] `SpiderBot` uses texture key `sparky` (placeholder generated texture until Phase 3). Sparky zap: 4 `BLUNT` damage every 1.2s to the nearest enemy within 140px (re-enable damage; the old "no damage" rebalance is reverted).
- [x] Panic Stun grants the Weaver the **1.5× speed buff for 3s** (wire the currently-ignored `panic_stun_speed_buff` event into `Player`).
- [x] Traps use keys `trap_vine`, `trap_glass`, `trap_noise` (placeholder generated textures). Traps placed at the player's feet; overlaps registered by `CombatSystem`.

### 1.8 Performance (B10, B12)
- [x] `renderGrid()` only when the camera's centre cell changes, or when `territoryDirty` is set (cell ownership changed, structure built, beacon placed). Precompute `distanceToNearestTunnel[r][c]` once on load/purify.
- [x] Temporarily cap overworld enemies to 12 active and stop the per-tunnel 10s spawner (full fix in Phase 4).

### 1.9 Retire dead scenes (D3, part 1)
- [x] Remove `CombatScene` and `NexusScene` from the scene list and delete their files + tests (`CombatScene.test.ts`). Tunnel interaction launches `DungeonScene` (it will be a flat arena with the existing `WeepingMass` re-homed as a temporary boss until Phase 6). Keep `WeepingMass.ts` until Phase 6 replaces it.

**Acceptance (play-test in browser, `?debug=1`):**
1. Fresh boot → title → overworld; close tab, reopen → *Continue* restores position, threads, explored fog.
2. Shoot enemies with charged arrows; they flash, die, drop threads; HUD numbers change.
3. Tracking arrow tags an enemy (marker visible), charges decrement.
4. Die → respawn at Heart-Stone with reduced max scarf; walk to fragment → restored.
5. Panic Stun fires once before a lethal hit (then shows 4h cooldown in HUD).
6. 60 FPS in the overworld with 12 enemies (debug overlay).
7. `npm run check` green.

---

## PHASE 2 — Art Pipeline Tooling & Style Lock
> **Goal:** a repeatable, scriptable path from `generate_image` output to Phaser-ready spritesheets. **Follow `ART_ASSET_PLAN.md` §2–§4 exactly.**

- [x] 2.1 Create `tools/art/` with: `process_sheet.py`, `pack_sheet.py`, `palette_quantize.py`, `qa_sheet.py`, `make_preview.py`, `repack_pixellab.py` (specs in the art plan). Reuse functions from `assets/remove_background.py` by importing it (move it to `tools/art/remove_background.py` and leave a thin shim at the old path).
- [x] 2.2 Create `assets/palette/blightmind.png` (32-colour palette swatch, defined in the art plan) and a style reference board `assets/style/style_board.png` (generated: the Weaver, Sparky, a Soot-Walker and a blight tile side by side). This board is passed as a reference image to **every** future `generate_image` call.
- [x] 2.3 Repack the existing Weaver frames with `repack_pixellab.py` into `assets/sprites/weaver/weaver_idle.png` (8 rows × 4 cols) and `weaver_walk.png` (8 rows × 6 cols) + JSON; switch `PlayerSpriteConfig`/`AssetManifest` to `load.spritesheet` (eliminates ~80 HTTP requests).
- [x] 2.4 Create `AssetManifest.ts` schema: `{ key, type: 'image'|'spritesheet'|'audio', path, frameWidth?, frameHeight?, anims?: [{ key, row?, start, end, frameRate, repeat }] }` and a `registerAnimations(scene)` helper called once in `PreloadScene`.
- [x] 2.5 Add a Vitest test `AssetManifest.test.ts` that asserts every manifest path exists on disk (`fs.existsSync`) and keys are unique — prevents missing-texture regressions (B2).

**Acceptance:** running `python tools/art/process_sheet.py --help` etc. works in the venv; repacked Weaver animates identically in-game; asset test green.

---

## PHASE 3 — Art Production Batch 1 (characters, combat, pickups) + Integration
> **Goal:** replace every placeholder the player sees in moment-to-moment combat. Produce assets from `ART_ASSET_PLAN.md` §5 rows tagged **P1**. For each asset: generate → process → QA → add to manifest → integrate → screenshot.

- [x] 3.1 **Weaver additions**: bow overlay (3 angles × 3 draw frames), dodge roll, hurt, death/unravel, stumble. Implement `BowOverlay` entity: positioned at the hand offset per direction (table in art plan), uses snapped aim angle; flips for mirrored directions; draws with `drawHeld` frames (rest→half→full by charge). Body sprite faces the **aim** direction; walk anim frameRate = `clamp(speed/16, 4, 12)`; when moving opposite to aim, play walk anim reversed (`anims.playReverse`) for a backpedal read.
- [x] 3.2 **Scarf**: keep the procedural `Graphics` scarf but restyle per art plan (2px wide, 3-tone gradient from the palette, sine-wave flutter, length ∝ health ratio, desaturates under 35%). This is the primary diegetic health display.
- [x] 3.3 **Sparky** sheet (idle, scuttle, zap, perched-on-back mini, loot) + Panic Stun VFX sprite ring. Perched state: when following and within 24px, Sparky snaps to the Weaver's back (render the small perched frame at a back offset, depth below/above by facing).
- [x] 3.4 **Soot-Walker** (replaces stalker.png), **Alpha** variant, death dissolve + stunned/lured states. Add shadow ellipse under all characters (one shared `shadow` texture).
- [x] 3.5 Arrows (damage, white-root, tracking), impact sparks, tag marker, hit-flash shader-free approach (`setTintFill(0xffffff)` for 60ms).
- [x] 3.6 Traps (vine, glass, noisemaker: idle + trigger anims), threads pickup, Scarf-Fragment, resource nodes.
- [x] 3.7 Particles: blight dust (ambient, screen-space, slow drift), death ash, footstep dust.
- [x] 3.8 Remove all `generateTexture` placeholders introduced in Phase 1 that now have art; delete unused legacy images from the manifest (keep files in `assets/legacy/`).

**Acceptance:** zero placeholder/missing textures in overworld combat (verify with a screenshot set: idle, walking 8 dirs, drawing bow 4 aim dirs, dodge, enemy pack fight, trap triggers, death). `qa_sheet.py` passes for every new sheet.

---

## PHASE 4 — Overworld Gameplay Systems
> **Goal:** the overworld is a game: stealth, packs, finite enemies, territory, economy.

### 4.1 Awareness & stealth (`AwarenessSystem`)
- [x] Enemy states: `roam` (wander within home zone) → `suspicious` (heard noise; walks to the noise point) → `hunt` (sees the Weaver; current predictive AI) → `return` (lost target for 5s). *(Verified wired in `MainScene.ts` + `Stalker.ts`, `2026-12-18`.)*
- [x] Detection: sight radius 220px (×0.6 if the Weaver is standing still, ×0.5 with **Silent Thread**), noise events: firing a full-draw arrow (radius 260), dodge (120), trap trigger (200), Noisemaker (its lure radius). Alpha shares `hunt` with its pack. *(Verified `AwarenessSystem.ts` + `GameConfig.ts`, `2026-12-18`.)*
- [x] Replace the camera-frustum freeze in `Stalker.update` with a **distance LOD**: > 900px from the Weaver → tick every 500ms with cheap roam; never fully frozen. *(Verified `Stalker.ts:120-128`, `2026-12-18`.)*
- [x] Show a small "!" / "?" icon above enemies on state change (art: `ui_alert` sheet). *(Wired `assets/sprites/fx/alert_icons.png` into `AssetManifest.ts` & `Stalker.ts` (`0='!'`, `1='?'`, `2='zZ'`); verified live in Chrome `2026-12-23`.)*

### 4.2 Packs & finite population (`SpawnSystem` + `PackManager`)
- [x] At new game, generate **pack homes**: for each BLIGHT cluster (flood-fill over BLIGHT cells), place 1 pack per ~120 blight cells, min 10 cells from the base, deterministic by a world seed stored in `WorldState`. Persist packs as records `{ id, homeR, homeC, alive: number, alphaAlive: boolean, crippled: {speedMul}[] }`. *(Bounded to 30 packs / 120 pop on `map_grid.json` via `P1-4`.)*
- [x] Spawn packs only when the Weaver is within 25 cells of the home (stream in/out); despawned packs keep their persisted state (attrition persists — GDD §4).
- [x] `WorldState.totalBlightPopulation` = sum of pack members; decrement on kill (`decrementBlightPopulation`); never spawn beyond it. Glass-Spikes speed penalties persist on the pack record.
- [x] Wire `PackManager` into `MainScene`: Alpha death → members lose tactics; Feral Alpha evolution uses **world age** (2–3 in-game days = configurable real time, default 2h for the slice). *(Note: `MainScene` instantiates `PackManager` without `recruitFactory`/`alphaFactory` callbacks for lone-survivor evolution.)*
- [x] Mutators by **world age tier** (not player count in single-player): tier 2 → hardenedBark, tier 3 → shadowStep.

### 4.3 Territory (`TerritorySystem`) (B13)
- [x] Render true ownership: HUMAN cells show the map.png untouched (no decor scatter); BLIGHT cells get the **blight creep overlay** tiles + blight decor from existing `tiles/blight*.png`; edges use the creep edge tiles (art plan). Undiscovered cells keep the fog texture (soft edge, art plan). *(Pooled 4-bit NESW `blight_creep` & Bayer `fog` autotiling wired in `MainScene.ts` & `AssetManifest.ts`; verified live in Chrome `2026-12-23`.)*
- [x] Clearing a pack (all members + alpha dead) flips BLIGHT cells within radius 4 of its home to HUMAN, +10 threads per cell (existing `updateCell` behaviour), camera flash, "The Steady Breath falters here." toast. *(Extracted into `src/systems/TerritorySystem.ts`, verified live in Chrome `2026-12-18`.)*
- [x] Unravelling: every 90s pick a HUMAN frontier cell; skip if within a beacon's radius 3, purified zone, or base. Visual: creep spreads with a 1s alpha tween. *(Plus `D12` offline drift capped at `<= 8` unprotected frontier cells in `HostManager.ts`.)*
- [x] Heart-Beacon placement costs 50 threads, needs a HUMAN cell, max 8. Beacons are physical entities (art) with a light radius. *(Grounded `ART-04` `beacon` sprite + `beacon_lit` anim + `D11` outpost supply wired in `TerritorySystem.ts`, verified live Chrome `2026-12-23`.)*

### 4.4 Economy & looting (`LootSystem`)
- [x] Enemy drops: 3–6 threads (Alpha 15) as magnetized pickups (only within 40px — no long-range magnet, per GDD "no passive magnet looting").
- [x] **Resource nodes** (scrap pile, dead tree, rubble) spawned deterministically on HUMAN cells near ruins (use map_grid + seed), 3 charges each, respawn after 30 min real time. *(Replaced with `ART-04` `resource_nodes` 3×3 sprites + >=2-cell spacing in `LootSystem.ts`; verified live Chrome `2026-12-23`.)*
- [x] **Sparky looting**: interact near a node (or Watch command) → Sparky detaches (`startLooting`), walks to the node, plays loot anim 3s per charge, returns; threads awarded on return. While detached, the Panic Stun proximity rule applies (already implemented). Watch filter toggles which node types Sparky auto-loots when idle within 150px. *(Auto-loot filter persisted on `PlayerProfile.autoLootFilter` & wired in `WeaversWatch.ts` + `LootSystem.ts`, `2026-12-21`.)*
- [x] Trap restock at the Heart-Stone: 15 threads per trap (restricted in dungeons — existing `restock(isDungeonMode)`). *(Also enabled at `D11` forward Heart-Beacons via `TerritorySystem.ts`.)*

### 4.5 Map Table & tagging (B15)
- [x] `WorldState.tagEnemy(id, r, c)` stores last-known cell; tagged enemies update their cell each second. Watch Map Table renders blurred heat zones at real cells, fading over 10 min. Sparky pulses red (tint pulse + chirp SFX) when a tagged enemy is within 300px. *(Implemented & verified in Chrome `2026-12-21`: real `taggedLocations`, `TAGGED_ENEMY_MOVED`, `TAGGED_ENEMY_PULSE`, `Minimap` tagged overlay, `WeaversWatch` real heat zones, & `HudScene` 300px ping chip.)*

**Acceptance:** a 15-minute play session where you can sneak past a pack, lure it with a Noisemaker into Glass-Spikes, clear it, see territory flip, loot with Sparky, place a beacon, and watch the Unravelling get blocked by it. Population counter (debug overlay) only decreases. Tests for pack generation determinism, population accounting, territory flip radius, unravelling protection.

---

## PHASE 5 — Base, Fortifications & Blight Night
> **Goal:** Hollow Haven is a place you defend.

- [x] 5.1 **Heart-Stone** entity with art (3 damage states + glow anim), HP bar in HUD when near or under attack. Interact menu at the stone: restock traps, restock tracking arrows, open Watch upgrades.
- [x] 5.2 **Fortification build mode** (replaces facing-based type selection): interact on a perimeter cell opens a radial picker (Wall 30, Sentry 45, Spike Pit 25, Pit 20 threads). Structures are real game objects: walls are **static physics bodies** that block horde & enemies; turrets have a rotating head (8 snapped frames) and fire `ProjectileSystem` bolts (FIRE, 6 dmg, 1/s, range 3 cells); spike pits damage & slow; pits root for 2s. Damage states at 66%/33%. Repair via interact (existing costs).
- [x] 5.3 **Blight Night trigger**: keep `HostManager.shouldTriggerBlightNight()` (Friday UTC 18–23) and add `GameConfig.blightNight.accelerated = true` → also triggers 2 min after each tunnel purification and via debug F1. Pre-warning: 30s HUD countdown, sky darkens (camera tint tween + vignette), music sting.
- [x] 5.4 **BlightNightSystem**: waves (3 waves, 30s apart) spawning at the 4 nearest blight frontiers; horde paths toward the Heart-Stone using a simple **flow field** on the cell grid (BFS from the stone, walls cost 50, recomputed when structures change). Horde attacks the first structure blocking it (10 dmg/1.5s) or the stone (5 dmg/1.5s). Horde speed 60 (< Weaver 160 → kiting works). Horde re-targets the Weaver if hit by her within 200px (kiting hook).
- [x] 5.5 **Signal-Alphas**: 1–2 per wave, speed 90, aura grants horde 30% damage reduction within 120px (existing `applyArmorReduction`), drop **Pure Scarf-Thread** (+50 threads, gold pickup) — the only Blight Night bounty.
- [x] 5.6 Wave size = `4 + floor(worldAgeDays)` (existing) capped at 30. Night ends when all waves are dead → dawn transition, +threads reward, autosave.
- [x] 5.7 **Soft Game Over**: stone at 0 → cinematic (shake, white flash, "The Heart-Stone shatters."), `corruptBaseZone()`, respawn via `findRespawnCellFarFromBase()`, base cells interact → base-reclaim `DungeonScene` (Phase 6 mode). Reclaim restores stone to 50 HP (existing logic).
- [x] 5.8 Offline: keep `calculateFortificationMitigation`; if a Blight Night window passed while offline, apply mitigated damage to the stone on boot and show a "While you slept…" report.

**Acceptance:** trigger F1 → survive 3 waves by kiting + turrets; let one wave hit an undefended stone to verify damage; force stone to 0 (debug) → soft game over → reclaim works. Tests: flow field with walls, wave sizing, signal-alpha reward, offline mitigation report.

---

## PHASE 6 — Dungeons (Blight Arteries) & the Strain Heart
> **Goal:** three handcrafted-feeling, procedurally assembled dungeons, each ending in the Strain Heart.

- [x] 6.1 **`DungeonGenerator.ts`** (pure TS, unit-tested): seeded by `hash(tunnel.r, tunnel.c, worldSeed)`. Output a 2D tile array (32px tiles) of 6–8 rooms connected by corridors on a grid (room templates: entry, pack room ×3, puzzle room, crawlspace bypass, pre-boss rest, boss arena 22×16). Guarantee connectivity (BFS test). Output spawn points, pressure plates, doors, vents, boss position.
- [x] 6.2 **Dungeon tileset** (art plan P2) rendered via `Phaser.Tilemaps` from the generated array (`make.tilemap({ data, tileWidth: 32 })`), with a wall collision layer and a decor layer (veins, pustules). Camera zoom 2. Darkness: a full-screen `RenderTexture` darkness layer with a light hole around the Weaver (radius 140) + small lights on veins — "the throat of the world".
- [x] 6.3 **Puzzle room**: two pressure plates; a membrane door opens while both are held. Solo: command Sparky (interact on a plate → `DungeonSession.assignSparkyToPressurePlate`) to sit on one while the Weaver stands on the other. The **crawlspace vent** (solo only — `activateStealthRoutes`) bypasses the second pack room.
- [x] 6.4 **Pack rooms**: 1 pack each (Alpha + 3–4), doors seal on entry ("the walls clench") and open when cleared. No trap restock inside (existing rule).
- [x] 6.5 **`StrainHeartBoss` entity** using `StrainHeart` logic: central heart (192×192, pulsing) is invulnerable; 3 **vessels** (64×64) around the arena are the targets, one active at a time (glowing). Attacks: (a) **spore volley** — 8-way slow projectiles, telegraphed 0.8s; (b) **tendril slam** — red ground telegraph circle at the Weaver's position, 1.2s delay; (c) summons 2 Soot-Walkers every 20s. Mutations per broken vessel (existing escalation): +20% attack speed; then **Blight-Fog** (darkness radius shrinks to 90 and a fog cloud drifts); third vessel broken → death sequence (8-frame collapse + purification wave).
- [x] 6.6 Boss rules: Sparky Panic Stun disabled (existing `onEncounterEnter`); broken vessels persist via `BlightArtery` checkpoints **in WorldState** (persist `arteryProgress[tunnelKey] = { brokenVessels: string[], vesselHp: number[], regenStartedAt }` — currently they live only in memory); regen 5%/hour when absent (existing `applyRegen` on entry).
- [x] 6.7 **Rewards**: purify tunnel (existing `purifyNexus` → rename `purifyArtery`, radius 6), +20 permanent max scarf, grant a random Neural Skill not already owned, trigger accelerated Blight Night timer, stats++. If all 3 purified → `EndingScene`.
- [x] 6.8 **Base-reclaim mode**: same generator with a "corrupted estate" theme flag, 3 rooms, no boss, final room has a corrupted Heart-Stone to purge (hit it 10 times).
- [x] 6.9 Delete `WeepingMass.ts`, `WeepingMass.test.ts`; move any useful bits into `StrainHeartBoss`.
- [x] 6.10 Exiting: dying in a dungeon returns you to the overworld at the tunnel mouth (fragment drops **inside the dungeon** — store `fragment.scope = tunnelKey`; it appears at the dungeon entry room on re-entry).

**Acceptance:** complete one artery end-to-end without debug keys; wipe on the boss after breaking 1 vessel and verify the checkpoint survives a page reload. Tests: generator connectivity/determinism, vessel persistence, regen math with persisted timestamps, reward application.

---

## PHASE 7 — UI/UX, Onboarding & Screens
> **Goal:** a stranger can pick it up and understand it.

- [x] 7.1 **TitleScene**: key art background (art plan), logo, menu (Continue disabled if no save; New Weave asks for confirmation if a save exists), Settings (master/music/SFX volume, screen shake toggle, show-controls), Credits. Gamepad + keyboard navigable. *(Completed `2026-12-26`: `ART-07` `ui_title_bg` `1280×720` + `ui_logo` `640×160` wired & verified live on production `dist/`.)*
- [x] 7.2 **HudScene** (diegetic-leaning, minimal): top-left scarf glyph + numeric only when damaged; bottom-centre arrow selector (damage/tracking with charges) + draw-charge arc around the cursor reticle; bottom-right 3 trap slots with counts; Sparky icon (ready/cooldown h:m, detached state); threads counter; context prompt line; toast queue for lore messages; minimap restyled with a frame. *(Completed `2026-12-24`: weathered-brass `HudScene` cards + scarf bar + `minimap` frame + `D15`/`D11` chips + `ChargeReticle` draw-charge arc shipped & Chrome-verified.)*
- [x] 7.3 **Weaver's Watch** redesign using the brass watch-face art: tabs Sparky / Traps / Map Table / Upgrades / Neural Skills; gamepad navigable; pauses MainScene. Fix live trap counts (currently static at open). *(Completed `2026-12-23`: centered 5-tab brass `WeaversWatch.ts` w/ Sparky mode selector, Traps/Arrows, Map Table, Upgrades, & Sanctuary/Log, `1–5`/arrow keys; verified live Chrome.)*
- [x] 7.4 **Tutorial**: a `TutorialSystem` with ordered steps triggered by first-time events (move, aim, draw, kill, tracking arrow, trap, Sparky loot, beacon, tunnel). Each shows a single prompt line in the HUD with key/pad glyphs per active device; persists completion in profile; skippable in Settings. *(Completed `2026-12-24`: 8-step `TutorialSystem.ts` + desktop/touch glyphs + persistent `PlayerProfile.tutorialProgress` + Pause/Settings Skip/Restart verified live Chrome.)*
- [x] 7.5 **Reticle & cursor**: custom crosshair texture (CSS `cursor: none` on canvas, Phaser-drawn reticle) that grows with draw charge. *(Completed `2026-12-24`: `ChargeReticle.ts` in `MainScene` & `DungeonScene` w/ dynamic brass->White-Root draw ring & clean cursor restore on overlays/menus.)*
- [x] 7.6 **Pause menu** (`ESC`/Start): Resume, Settings, Controls, Save & Quit to Title. *(Completed `2026-12-24`: `ESC`/button Settings modal pausing `MainScene`/`DungeonScene` w/ `[ RESUME ]`, volumes, shake, aim-snap, tutorial skip/restart, synced controls, & `[ SAVE & QUIT TO TITLE ]` verified live Chrome; `TitleScene` `7.1` save-overwrite confirmation also complete, leaving only `ART-07` key art.)*
- [x] 7.7 **EndingScene**: art panel + stats (time, kills, deaths, cells reclaimed) → Continue free roam / Title. *(Completed `2026-12-24`: added `Cells Reclaimed` stat + clickable `[ CONTINUE FREE ROAM ]` / `[ RETURN TO TITLE ]` alongside keyboard shortcuts; `ending_bg` key art queued in `ART-07`.)*
- [x] 7.8 **Touch controls** (mobile web): finish `TouchInput` with rendered dual joysticks (art), dodge & interact & trap buttons; enable when `this.sys.game.device.input.touch` and no keyboard input in the last 10s. Use per-pointer tracking (`pointer.id`) — the current implementation reads `activePointer`, which breaks with two thumbs. *(Completed `2026-12-24`: multi-pointer twin-stick `activePointers: 4`, center-deadzone cancel, `1.65×` portrait `390×844` responsive buttons + `1.35×` HUD scaling + dismissible landscape tip verified live Chrome `60–61 FPS`; optional brass UI sprite polish queued in `ART-07`.)*
- [x] 7.9 Typography: bundle a pixel font locally (e.g., **Pixelify Sans** or **Silkscreen**, OFL) under `public/fonts/`, load via CSS `@font-face` + `document.fonts.load` before Phaser text is created. *(Bundled `@fontsource/pixelify-sans` OFL `woff2` weights 400/600/700 in `public/fonts/`, `@font-face` in `index.html`, `loadGameFonts()` in `BootScene.ts` — verified loaded in Chrome `2026-12-23`.)*

**Acceptance:** new player flow from Title → tutorial complete in < 5 min without reading docs (have the browser agent attempt it with only on-screen prompts). Mobile emulation (Chrome devtools iPhone 14) is playable.

---

## PHASE 8 — Audio
> `generate_image` cannot make audio. Use **CC0** sources or procedural generation; record every file's source & license in `assets/audio/CREDITS.md`.

- [x] 8.1 SFX via **jsfxr** presets baked offline: add `tools/audio/make_sfx.mjs` (devDependency `jsfxr`) that writes `.wav` → convert to `.ogg` + `.mp3` (ffmpeg if available; else ship wav). List in art plan §7. *(Completed `2026-12-25`: zero-dep Node DSP `tools/audio/make_sfx.mjs` generating `33` tactile mono 22050 Hz WAVs in `assets/audio/sfx/`, registered in `AssetManifest.ts`, documented in `assets/audio/CREDITS.md`.)*
- [x] 8.2 Ambient & music: CC0 tracks (e.g., from OpenGameArt/Kenney/freesound CC0 filter) — overworld ambience (wind + distant hum), dungeon drone ("the Deep-Pulse", heartbeat at 60bpm), Blight Night combat track, boss track, title theme. If no network access for downloads, generate simple drones with the WebAudio API in `AudioSystem` (oscillators + noise + lowpass) as a fallback. *(Completed `2026-12-25`: somber procedural WebAudio wind/sub-drone + minor/suspended synth motifs + CC0 `setMusicSlot` swap API.)*
- [x] 8.3 `AudioSystem`: volume buses (master/music/sfx), music crossfades per context, positional falloff for SFX by distance to the Weaver, unlock audio on first input (browser autoplay policy). *(Completed `2026-12-25`: `AudioSystem.ts` wired to `GameSettings` `SETTINGS_CHANGED`, `calculateDistanceAttenuation()`, rate-limiter, & first-gesture unlock.)*
- [x] 8.4 Deep-Pulse proximity: heartbeat volume ∝ 1/distance to the nearest unpurified tunnel (replaces the current background-colour hack). *(Completed `2026-12-25`: `computeDeepPulseProximity()` 60 bpm sub-bass heartbeat updated in `MainScene` & `DungeonScene`.)*

---

## PHASE 9 — Balance, QA, Performance & Deploy
- [x] 9.1 Balance pass with `GameConfig` only: target times — first pack kill < 3 min, first artery cleared ~25–40 min, full slice 2–3 h. Document the targets and final numbers in the Decision Log. *(Completed `2026-12-26`: audited all `D10–D15` tunables & locked invariants in `BalancePacing.test.ts`; recorded in §12 Decision Log.)*
- [x] 9.2 Integration tests (Vitest, logic-level): full death cycle; full Blight Night (offline + online); artery completion persistence; save migration from a V1.2 save blob (fixture in `src/core/__tests__/fixtures/`). *(Completed `2026-12-26`: `VerticalSliceIntegration.test.ts` + `src/core/__tests__/fixtures/save_v1_2.json` + hardened `HostManager`/`WorldState` V1.2 migration.)*
- [x] 9.3 Browser QA checklist (browser subagent, recorded): boot, new game, tutorial, combat in 8 directions, traps, Sparky looting, beacon vs Unravelling, artery + boss, Blight Night, soft game over + reclaim, ending, reload persistence, gamepad (if available), mobile emulation. File bugs as checkboxes in §11. *(Completed `2026-12-26`: full production `dist/` live Chrome verification `5/5/5/5/5` `PASS` across desktop `1280×720` & mobile `390×844`/`844×390 ?touch=1`, `0` errors.)*
- [x] 9.4 Performance: 60 FPS on a mid laptop with 30 horde + 6 turrets; no GC sawtooth in DevTools memory over 5 min; texture memory budget (pack small sprites into a single atlas via `pack_sheet.py --atlas` if load count > 60). *(Completed `2026-12-26`: `59.7 FPS` sustained over 3s with `30` active Blight Night Horde + `6` active Sentry Turrets, bounded display list `1489 -> 1539`, `60.5 FPS` mobile.)*
- [x] 9.5 Production build `npm run build`; ensure `base: './'` works; deploy to **GitHub Pages** (zero cost) via a GitHub Actions workflow `.github/workflows/pages.yml`. Add the URL to README. *(Completed `2026-12-26`: `vite.config.ts` `vendor-phaser` chunk split + `copyRuntimeAssetsPlugin()` copying `dist/assets/`, `.github/workflows/pages.yml`, `npm run package:itch` -> `13.04 MB` itch.io zip, `README.md` updated with `https://jdrubin91.github.io/Blightmind/`; awaiting CEO `INBOX-004` public publish sign-off.)*

---

## PHASE 10 — (DEFERRED / OPTIONAL) Multiplayer & Platforms
Only after the slice ships. Use `IMPLEMENTATION_PLAN.md` Phases 7–10 and `MULTIPLAYER_ARCHITECTURE.md` as the reference. Prerequisite refactor: move all authoritative mutations (`WorldState` writes) behind a command interface (`applyCommand(cmd)`) so the same commands can be replicated over Gun.js later. Capacitor (mobile) before Electron/Steam: the touch controls from 7.8 make a web→Capacitor wrap cheap.

---

## 11. BUG / FOLLOW-UP BACKLOG
*(Executors append here. Format: `- [ ] [Phase N] short description — file:line`)*

### M4 Launch-Gate & `ART-07` Production `dist/` Chrome Playtest (`2026-12-26` — Verdict: **`PASS` · `launch-gate` `GO`**)
> Independent read-only `qa-playtest-lead` rubric scores: Code/Tests **`5/5`** | Art/Pixel **`5/5`** | Core Loop **`5/5`** | Balance/Perf **`5/5`** | Lore/UX **`4/5`**. Automated `npm run check` (`44/44` test files, `336/336` tests), `npm run build` (`vendor-phaser` chunk + `dist/assets/` copy, `0` warnings), and `qa_sheet.py --allow-fx` (`30/30` frames across all 6 `ART-07` UI sets) passed. Live Chrome verification against the **production `dist/` bundle (`vite preview`)** confirmed **`802` HTTP responses with `0` HTTP `>=400`**, `0` console/page errors, all `10/10` `ART-07` `ui_*` textures + `Pixelify Sans` weights `400/600/700`, crisp `TitleScene` (`ui_title_bg` + `ui_logo`), `HudScene` (`ui_icons`), 5-tab `WeaversWatch` (`ui_watch_frame` + tab icons), `ChargeReticle` (`ui_reticle` `0->1->2->3->0`), `EndingScene` (`ui_ending_bg`), mobile `390×844` & `844×390 ?touch=1` brass joysticks (`60.5 FPS`), Phase 9.4 siege stress test (**`60.1 avg FPS` / `59.9 p5` / `59.5 min FPS`**, `maxFrameMs: 16.8ms` over `4,011ms` with **`30` Horde + `2` Signal-Alphas + `6` Sentry Turrets**, bounded display list `1489 -> 1665 -> 1619`), and **ALL 7/7 Friday QA fixes (`P1-13`, `P1-14`, `P2-13`, `P2-14`, `P2-15`, `P2-16`, `Polish-2`) VERIFIED FIXED LIVE**. Zero open `P0`/`P1`/`P2` bugs; 3 minor post-slice `Polish` items logged (`Polish-3..5`).

### M3 Audio & `ART-06` Dungeon/Strain Heart Live Chrome Playtest (`2026-12-25` — Verdict: **`PASS WITH WARNINGS`**)
> Rubric scores: Code/Tests **`5/5`** | Art/Pixel **`4/5`** | Core Loop **`3/5`** | Balance/Perf **`5/5`** | Lore/UX **`4/5`**. Automated `npm run check` (`42/42` files, `318/318` tests), `npm run build`, and `qa_sheet.py` (`62/62` on `ART-06`) passed. Live Chrome (`1280×720` normal + `?debug=1` + `390×844 ?touch=1`) verified `33/33` SFX WAVs loaded with `0` errors, WebAudio autoplay unlock (`suspended -> running`), live Settings gain bus changes, 60 bpm Deep-Pulse proximity scaling, crisp `ART-06` `dungeon_tiles`/`strain_heart`/`vessel`/`boss_spore`/`slam_telegraph` rendering at `60.3–60.9 FPS`, and Save/Quit/Continue stability. Logged 2 `P1 Major` `DungeonScene` findings (`P1-13`, `P1-14`), 4 `P2 Minor` (`P2-13..16`), and 1 `Polish` (`Polish-2`) at the `40/40` weekly cap for `2026-W53`.

### M2 UI/UX, Mobile Touch & `ART-05` Live Chrome Playtest (`2026-12-24` — Verdict: **`PASS`**)
> Final rubric scores: Code/Tests **`5/5`** | Art/Pixel **`5/5`** | Core Loop **`5/5`** | Balance/Perf **`5/5`** | Lore/UX **`5/5`**. Automated `npm run check` (`41/41` files, `309/309` tests), `npm run build`, and `qa_sheet.py` (`7/7` on `ART-05`) passed. Live Chrome (`1280×720` normal + `?debug=1` + `390×844 ?touch=1`) verified untinted animated `ART-05` `heart_stone`/`fortifications`/`turret_head`/`horde`/`signal_alpha` (`120px` magenta aura), `TutorialSystem`, `ChargeReticle`, `P2-12` `390×844` centering + `1.65×`/`1.35×` touch/HUD scaling, and post-fix `P0-6`/`P0-7`/`P1-12` (`[ SAVE & QUIT TO TITLE ]` -> `TitleScene` Overwrite Confirm / Continue -> `MainScene` re-entry with `0` errors at `60 FPS`).

### M1/M2 Live Overworld & Mobile Touch Chrome Playtest (`2026-12-23` — Verdict: **`PASS`**)
> Final rubric scores: Code/Tests **`5/5`** | Art/Pixel **`5/5`** | Core Loop **`5/5`** | Balance/Perf **`5/5`** | Lore/UX **`4/5`**. Automated `npm run check` (`39/39` files, `294/294` tests), `npm run build`, and `qa_sheet.py` (`9/9` on `ART-04`) passed. Live Chrome (`1280×720` normal + `?debug=1` + `390×844 ?touch=1`) confirmed `0` console/page/network errors across `174` textures, `Pixelify Sans` loaded, pooled `blight_creep`/`fog`/`beacon`/`tunnel_mouth`/`resource_nodes`/`alert_icons`, weathered-brass `HudScene`/Settings & 5-tab `WeaversWatch`, `P2-10` Wave 1 spawn radius `9.00–9.22` cells, `P2-11` focus/buttons, and post-fix `P0-5`/`P1-10`/`P1-11` 2-finger twin-stick charge/fire/deadzone-cancel at `60–61 FPS`.

### M1 Live Overworld Browser Playtest & Targeted Re-Verification (`2026-12-22` — Verdict: **`PASS`**)
> Final M1 overworld rubric scores: Code/Tests **`5/5`** | Art/Pixel **`5/5`** | Core Loop **`5/5`** | Balance/Perf **`4/5`** | Lore/UX **`4/5`**. Automated `npm run check` (`38/38` files, `275/275` tests) & `npm run build` passed, `qa_sheet.py` (`10/10` on `ART-02`/`ART-03`) passed, and live Chrome (`1280×720` normal + `?debug=1` + `390×844` mobile sanity) confirmed `60 FPS`, `0` errors across `165` loaded assets, `GameFeel` (`hitStopMs <= 50`, `60ms` white flash, knockback, squash/stretch, 8-node Verlet scarf), `P2-9` Watch non-overlap, `P2-1` Sparky delivery, and post-fix `P1-8` (`DungeonScene` world/camera bounds), `P1-9` (`Stalker` single `1.25×` tagged multiplier), & `F1` Chrome focus (`preventDefault()`).

### M0 Live Browser Spot Re-Verification (`2026-12-17` — Verdict: **`PASS`** · `D9` M0 Gate CLEARED)
> Final M0 rubric scores: Tests/Hygiene **`5/5`** | Art/Pixel **`4/5`** | Core Loop/Persistence **`5/5`** | Balance/Perf **`4/5`** | Lore/UX **`4/5`**. Automated `npm run check` (`36/36` files, `239/239` tests) and `npm run build` passed. Live Chrome confirmed `P0-1b`, `P1-7`, and `P2-7` **VERIFIED FIXED** (`0` console/page errors, full 3-vessel Strain Heart boss defeat + Blight-Fog + artery purification, full-viewport darkness under `HudScene`, reliable 12ms sub-frame taps). Logged 1 non-blocking `P2 Minor` (`P2-8`) for post-M0 backlog.

### M0 Live Browser Re-Verification (`2026-12-16` @ `614afbc` — Verdict: `FAIL (BLOCKER)` · 11/12 Fixes Verified)
> Updated rubric scores: Tests/Hygiene `4/5` (was 3) | Art/Pixel `4/5` (was 3) | Core Loop/Persistence `2/5` (was 1) | Balance/Perf `4/5` (was 2) | Lore/UX `3/5` (was 2). Automated `npm run check` (`36/36` files, `235/235` tests), `npm run build`, and `qa_sheet.py` (`6/6`) all passed. Live Chrome confirmed `P0-2`, `P0-3`, `P0-4`, `P1-1..4`, `P2-2`, `P2-3`, `P2-5`, and `Polish-1` fixed; live Strain Heart arrow combat exposed 1 remaining `P0` (`P0-1b`) + 1 new `P1` (`P1-7`) + 1 new `P2` (`P2-7`).

### M0 Live Browser Baseline Audit (`2026-12-08` @ `94923e7` — Verdict: `FAIL (BLOCKER)`)
> Rubric scores: Tests/Hygiene `3/5` | Art/Pixel `3/5` | Core Loop/Persistence `1/5` | Balance/Perf `2/5` | Lore/UX `2/5`. Automated `npm run check` (32/32 files, 201/201 tests) & `npm run build` passed; live Chrome playtest exposed the following runtime bugs:

**`P0 Blocker` (Must fix before `TerritorySystem` / M1 expansion):**
- [x] [Phase 1/5/6] **P0-1: Combat hit-registration broken for Alphas, Blight Night horde, turret bolts, fortifications & Strain Heart vessels** — Fixed `2026-12-09` (`lead-engineer`); live Chrome `2026-12-16` verified overworld `Alpha`, `BlightNightHorde`, `SignalAlpha`, `turretBolts`, and `FortificationEntity` walls FIXED, while exposing `P0-1b` on Strain Heart vessels below.
- [x] [Phase 1/6] **P0-1b: Strain Heart Boss vessels crash on Weaver arrow hit (`TypeError: enemy.takeDamage is not a function`)** — Fixed `2026-12-17` (`lead-engineer`): switched `CombatSystem.registerBossTarget` to Phaser's native `(sprite, group)` order + added `resolveProjectileOverlap()` guard (`CombatSystem.test.ts`, `DungeonEncounter.test.ts`); **VERIFIED FIXED in live Chrome `2026-12-17`** (full 3-vessel arrow combat + tracking tag + Blight-Fog + artery purification with `0` errors).
- [x] [Phase 1/4] **P0-2: Traps unplaceable in live play & split trap inventory stores** — Fixed `2026-12-10` (`lead-engineer`), **VERIFIED FIXED in live Chrome `2026-12-16`**.
- [x] [Phase 6] **P0-3: Dungeon pack-room door softlock & 60-object/sec `renderDarknessLayer` memory leak** — Fixed `2026-12-09` (`lead-engineer`), **VERIFIED FIXED in live Chrome `2026-12-16`** (`children.list.length` flat `[1862, 1862, 1862]`, doors seal/unseal/stay open cleanly).
- [x] [Phase 1] **P0-4: Save/Continue fails to hydrate player & Sparky; fresh boot enables Continue; New Voyage grants 500 free threads** — Fixed `2026-12-10` (`lead-engineer`), **VERIFIED FIXED in live Chrome `2026-12-16`** (real reload round-trip verified).

**`P1 Major`:**
- [x] [Phase 1/7] **P1-1: Minimap & `MainScene` fixed UI clipped off-screen by `cameraZoom = 2`** — Fixed `2026-12-14` (`lead-engineer`): moved `Minimap` into `HudScene` at `zoom = 1.0` (top-right corner below `SPARKY`, fed via `Events.TERRITORY_UPDATED` and hidden in `DungeonScene`), removing clipped `MainScene` screen-fixed UI (`HudScene.test.ts`; pending M0 live-browser re-verify).
- [x] [Phase 1/7] **P1-2: `MainScene.update()` erases one-shot `hud_prompt` toasts on the next frame** — Fixed `2026-12-14` (`lead-engineer`): split `Events.HUD_INTERACT_PROMPT` (`[E]` bottom-center prompt) from `Events.HUD_PROMPT` (top-center timed `toastTimer` + fade in `HudScene`), eliminating frame-by-frame toast wiping (`HudScene.test.ts`).
- [x] [Phase 0/5] **P1-3: `DebugFlags.install()` never called (`F2–F6, F9` dead) & `F1` active outside `?debug=1`; debug `POS` off by margin** — Fixed `2026-12-14` (`lead-engineer`): wired `DebugFlags.install(this, ...)` + `uninstall()` in `MainScene`, gated `F1` (`BlightNightSystem`) behind `DebugFlags.enabled`, enforced `DebugFlags.enabled` on `isGodMode`, and subtracted `GameConfig.world.margin` in `HudScene` so Heart-Stone spawn reports `POS: [50:50]` (`MainScene.test.ts`, `BlightNightSystem.test.ts`, `HudScene.test.ts`).
- [x] [Phase 4] **P1-4: Pack generation explosion (403 packs / 1,612 enemies on fresh `map_grid.json`)** — Fixed `2026-12-14` (`lead-engineer`): added `GameConfig.packs` (`minClusterSizeCells: 12`, `minInterPackDistanceCells: 8`, `maxPacks: 35`) and updated `WorldState.generatePacks()` to filter 1-cell specks and prioritize major contiguous Blight clusters within the `300`-enemy budget (`SpawnSystem.test.ts`).
- [x] [Phase 4/5/7] **P1-5: CEO Gameplay Cohesion Decisions (`D10–D15`) unimplemented on `main`** — Implemented `2026-12-21` (`lead-engineer`, verified in Chrome `qa-playtest-lead`): Predator Burst (`90/180/45` w/ Alpha & Glass-Spikes breaks, `D10`), Heart-Beacon outpost + `D11` 300px/fog pulse, `12m -> 5m` active Panic Stun & removed Friday UTC clock (`D12`), post-Artery `pendingBlightNight` -> `4m` Hollow Haven prep countdown (`D13`), Heart-Stone/Watch scarf mending + permanent Neural Skills + `blightSurge(3)` + boss-room-only Panic Stun lock (`D14`), and telegraphed 35% Echo-Mind adaptation chip/sheen (`D15`).
- [x] [Phase 7.8] **P1-6: Mobile viewport (`390×844`) renders tiny `390×219px` letterboxed strip with unreadable text & no touch controls** — Fixed `2026-12-24` (`lead-engineer`): shipped multi-pointer twin-stick `TouchInput` (`1.65×` portrait buttons / `1.5×` stick scale), `1.35×` compact HUD scaling, dismissible portrait tip (`y = 148`), & removed `#game-container` double centering (`TouchInput.ts`, `HudScene.ts`, `index.html`); **VERIFIED FIXED in live Chrome `2026-12-24`** (`390×844 ?touch=1` centered `top: 312px`, `0` errors).
- [x] [Phase 6/7] **P1-7: `DungeonScene` darkness `RenderTexture` clips to top-left quadrant & renders above `HudScene`** — Fixed `2026-12-17` (`lead-engineer`): brought `HudScene` to top on dungeon launch/create (and `WeaversWatch`/`EndingScene` above `HudScene`), sized `darknessTexture` & `fogSprite` to `640×360` at `(640, 360)` under `zoom = 2` with 1:1 world-pixel cutout (`DungeonEncounter.test.ts`); **VERIFIED FIXED in live Chrome `2026-12-17`** (`qa_dungeon_reverify.png`, `qa_dungeon_boss_reverify.png`, `1862` flat object count).
- [x] [Phase 6] **P1-8: `DungeonScene` leaves Phaser's default `1280×720` physics/world bounds, pinning Weaver & misaligning camera/light cutout on Artery entry** — Fixed `2026-12-22` (`lead-engineer`): set `physics.world.setBounds` & `cameras.main.setBounds` to `layout.width * TILE` × `layout.height * TILE` before spawning `Player`, added immediate `preRender()`/`scrollX/scrollY` cutout fallback (`DungeonScene.ts`, `DungeonEncounter.test.ts`); **VERIFIED FIXED in live Chrome `2026-12-22`** (centered `[40:81]` entry + free north walk `[40:81] -> [40:73]`).
- [x] [Phase 1/4] **P1-9: Tracking Arrow `+25%` tagged damage bonus applied twice on `Stalker`/`Alpha` (`1.5625×` total)** — Fixed `2026-12-22` (`lead-engineer`): removed duplicate `taggedDamageMultiplier` multiplication inside `Stalker.takeDamage` so `CombatSystem` stays single source (`1.25×`) (`Stalker.ts`, `Stalker.test.ts`); **VERIFIED `2026-12-22`**.
- [x] [Phase 7.8] **P0-5 & P1-10: `?touch=1` bow draw fizzles every frame & 2nd touch pointer dropped** — Fixed `2026-12-23` (`lead-engineer`): decoupled touch vs non-touch `drawRelease` reconciliation after `touchInput.poll()` + `activePointers: 4` (`InputManager.ts`, `main.ts`, `TouchInput.ts`, `InputManager.test.ts`, `TouchInput.test.ts`); **VERIFIED FIXED in live Chrome `2026-12-23`**.
- [x] [Phase 7.8] **P1-11: `?touch=1` deadzone-cancel leaves `player.isDrawing === true` (charge tint & `0.55×` speed stuck)** — Fixed `2026-12-23` (`lead-engineer`): cleared `isDrawing`, charge tint, and `bowOverlay` when `!input.drawHeld && !input.drawRelease && this.isDrawing` (`Player.ts`, `Player.test.ts`); **VERIFIED FIXED in live Chrome `2026-12-23`**.
- [x] [Phase 7.6/5] **P0-6: `[ SAVE & QUIT TO TITLE ]` crashes `MainScene` shutdown (`BlightNightSystem.hordeGroup.clear` / `SpawnSystem` on destroyed groups)** — Fixed `2026-12-24` (`lead-engineer`): guarded `group.children` & `entity.scene` in `BlightNightSystem.destroy()` / `SpawnSystem.destroy()` and stopped active/paused overlays in `HudScene.saveAndQuitToTitle()` (`BlightNightSystem.test.ts`, `HudScene.test.ts`); **VERIFIED FIXED in live Chrome `2026-12-24`**.
- [x] [Phase 7.1] **P1-12: `TitleScene` Overwrite Confirm & Controls modals invisible/unclickable on second open** — Fixed `2026-12-24` (`lead-engineer`): restored visibility on all `confirmModalObjects` & `controlsModalObjects` children in `showOverwriteConfirmModal()` / `showControlsModal()` (`TitleScene.ts`, `SaveSystem.test.ts`); **VERIFIED FIXED in live Chrome `2026-12-24`**.
- [x] [Phase 1/7] **P0-7: Re-entering `MainScene` after `[ SAVE & QUIT TO TITLE ]` crashes `renderGrid()` on stale destroyed `tileImages`** — Fixed `2026-12-24` (`lead-engineer`): extracted `resetPooledRenderState()` across `MainScene` `init()` + `'shutdown'` (plus `DungeonScene` & `HudScene` array/handle cleanup) (`MainScene.ts`, `MainScene.test.ts`); **VERIFIED FIXED in live Chrome `2026-12-24`**.
- [x] [Phase 6] **P1-13: Sealed `DungeonScene` membrane doors call `collider.setSize(TILE * 3, TILE)` *before* `refreshBody()`, resetting hitbox width back to `32×32` and allowing edge bypass** — Fixed `2026-12-26` (`lead-engineer`): called `refreshBody()` before `(collider.body as StaticBody).setSize(TILE * 3, TILE, true)` (`DungeonScene.ts`, `DungeonEncounter.test.ts`); **VERIFIED FIXED in live Chrome `2026-12-26`** (`doorWidths: [96, 96]`).
- [x] [Phase 6] **P1-14: `DungeonScene` Sparky puzzle-plate hold calls `setPosition()` without switching `SpiderBot` to `'guard'` mode, so `followTarget()` walks Sparky off the plate on the next frame** — Fixed `2026-12-26` (`lead-engineer`): set `spiderBot.setBehaviorMode('guard', plate.x, plate.y)` + recall & room-clear latch (`DungeonScene.ts`, `SpiderBot.ts`, `SpiderBot.test.ts`); **VERIFIED FIXED in live Chrome `2026-12-26`** (`guardMode: 'guard'`, `sparkyDistAfter: 2px`, `puzzleCleared: true`).

**`P2 Minor` & `Polish`:**
- [x] [Phase 0/1] **P2-1: ~25+ ad-hoc event string literals & drifted balance constants outside `Events.ts` / `GameConfig.ts`** — Completed `2026-12-23` (`lead-engineer`): centralized remaining constants from `MainScene.ts`, `EnemyPool.ts`, `FortificationEntity.ts`, `BlightNightSystem.ts` into `GameConfig.ts` + zero ad-hoc literals outside `Events.ts`.
- [x] [Phase 1/5] **P2-2: Keys `1/2/3` conflict (trap selection vs perimeter build) & sub-frame `JustDown` tap drop** — Fixed `2026-12-10` (`lead-engineer`): moved perimeter build hotkeys to `Z/X/C/V` and added drop-proof `keydown` latches in `InputManager.ts` for `1/2/3/T`.
- [x] [Phase 4.4] **P2-3: Detached Sparky shadow while looting** — Fixed `2026-12-14` (`lead-engineer`): extracted `SpiderBot.syncShadow()` and updated shadow/depth across `handleLootingUpdate()` and `handleReturningUpdate()` (`SpiderBot.test.ts`).
- [x] [Phase 7] **P2-4: `WeaversWatch` hardcoded for `800×450` on `1280×720` canvas & Controls modal inaccuracies** — Fixed `2026-12-23` (`lead-engineer`): `WeaversWatch` centered 5-tab brass UI (`1280×720`) + `TitleScene`/`HudScene` controls synced (`Z/X/C/V` + `B` Repair); **VERIFIED `2026-12-23`**.
- [x] [Phase 7] **P2-5: Missing `/favicon.ico` causes 1 console 404 per boot** — Fixed `2026-12-11` (`art-ux-director`): generated `public/favicon.ico` (16×16 + 32×32 Weaver red-scarf/brass emblem).
- [ ] [Phase 2] **P2-6: Art QA cleanup (`assets/_raw/sparky/frames/preview/contact.png` stray file + `--allow-fx` flag in `qa_sheet.py`) & overworld visual clutter** — Partial `2026-12-11` (`art-ux-director`): added `--allow-fx` to `tools/art/qa_sheet.py` and verified `assets/_raw/sparky/frames/preview/contact.png` is absent; overworld visual clutter (`MainScene.ts:982-1007`, `LootSystem.ts:278`, `BlightNightHorde.ts:19`) remains. (`art-ux-director` / `lead-engineer`)
- [x] [Phase 1] **P2-7: Sub-frame `JustDown` tap drops remain for `E`, `SPACE`, `Q`, `TAB`, `M`** — Fixed `2026-12-17` (`lead-engineer`): extended drop-proof `keydown-*` latches + `destroy()` cleanup in `InputManager.ts` (`InputManager.test.ts`); **VERIFIED FIXED in live Chrome `2026-12-17`** (12ms taps verified for `Q`/`SPACE`/`TAB`/`E`/`T`).
- [x] [Phase 1/6] **P2-8: Full-draw piercing arrow (`pierceCount = 1`) can double-hit wide `48×48` Strain Heart vessels across consecutive physics frames** — Fixed `2026-12-18` (`lead-engineer`): added per-projectile `hitTargets: Set<unknown>` cleared on `fire()`/`recycle()` (`ProjectileSystem.ts`, `CombatSystem.ts`, `CombatSystem.test.ts`, `ProjectileSystem.test.ts`); **VERIFIED FIXED in live Chrome `2026-12-18`** (`30` dmg single-hit steps across full 3-vessel boss clear).
- [x] [Phase 7] **P2-9: `WeaversWatch` minor UI overlaps (`[ X ]` vs `THREADS:`, `[Capacitor Tweak]` vs `Lv 0/3`, active toast vs header)** — Fixed `2026-12-22` (`lead-engineer`): centered `1280×720` Watch frame, right-aligned `Lv X/3` column, and shifted `HudScene` toast to bottom while Watch open (`WeaversWatch.ts`, `HudScene.ts`, `WeaversWatch.test.ts`, `HudScene.test.ts`); **VERIFIED FIXED in live Chrome `2026-12-22`**.
- [x] [Phase 5] **P2-10: Blight Night Wave 1 spawns `3` cells (`120px`) from Heart-Stone, reaching melee before tactical intercept** — Fixed `2026-12-23` (`lead-engineer`): added `GameConfig.blightNight.minWaveSpawnRadiusCells = 9` w/ fallback (`BlightNightSystem.ts`, `BlightNightSystem.test.ts`); **VERIFIED FIXED in live Chrome `2026-12-23` (`9.00–9.22` cells)**.
- [x] [Phase 0/7] **P2-11: Debug/UI minor polish (`DebugFlags` `F2–F6/F9` `preventDefault()`, `TitleScene` `NEW VOYAGE` frame-1 pointer leak, `HudScene` prompt vs Watch backdrop & dusk-threat toast spacing)** — Fixed `2026-12-23` (`lead-engineer`): added `preventDefault()` across all `DebugFlags` hotkeys, `'pointerup'` on `TitleScene` buttons, Watch/Settings prompt suppression + `toastY = 44`; **VERIFIED FIXED in live Chrome `2026-12-23`**.
- [x] [Phase 7.8] **P2-12: Portrait `390×844` mobile `Scale.FIT` scales canvas to `390×219px` (`0.305×`), shrinking HUD labels (~3.7px CSS) & touch buttons (~15.8px CSS)** — Fixed `2026-12-24` (`lead-engineer`): `compactPortraitScale: 1.65`, `compactStickScale: 1.5`, `hudCompactScale: 1.35`, `portraitTipText` at `y = 148`, & removed `#game-container` double vertical flex shift (`index.html`, `TouchInput.ts`, `HudScene.ts`); **VERIFIED FIXED in live Chrome `2026-12-24`**.
- [x] [Phase 6] **P2-13: Broken Strain Heart `vessel` stays solid white after `syncVesselStates()` calls `setActive(false)` before `60ms` `triggerWhiteHitFlash` `clearTint()` runs** — Fixed `2026-12-26` (`lead-engineer`): explicit `clearTint()` on broken vessels + deactivated non-destroyed guard in `triggerWhiteHitFlash` (`GameFeel.ts`, `StrainHeartBoss.ts`); **VERIFIED FIXED in live Chrome `2026-12-26`** (`v0Active: false`, `v0IsTinted: false`).
- [x] [Phase 6] **P2-14: `DungeonScene` `darknessTexture` (`depth 40`) and `fogSprite` (`depth 39`) render behind `y`-sorted enemies/alert icons (`depth 200..2500`), showing foes outside the light hole** — Fixed `2026-12-26` (`lead-engineer`): centralized `GameConfig.dungeon` depths (`fogDepth: 4800`, `darknessDepth: 4900`, `reticleDepth: 5000`, `headerDepth: 5100` > `maxRoomY = 2880`); **VERIFIED FIXED in live Chrome `2026-12-26`**.
- [x] [Phase 0/6] **P2-15: `?debug=1` `F6` clear-enemies hotkey is only installed on paused `MainScene`, not active `DungeonScene`** — Fixed `2026-12-26` (`lead-engineer`): installed `DebugFlags.install` (`F6`) + `uninstall` in `DungeonScene.ts`; **VERIFIED FIXED in live Chrome `2026-12-26`** (`beforeF6: 4 -> afterF6: 0`).
- [x] [Lore/Phase 7] **P2-16: Player-facing `'holy'` damage label renders as `HOLY` (`ADAPTING TO HOLY (35%)` / `30 HOLY dmg`) instead of `WHITE-ROOT` per `BLIGHT_LORE.md`** — Fixed `2026-12-26` (`lead-engineer`): added `formatDamageTypeLabel()` mapping `'holy' -> 'WHITE-ROOT'` across `HudScene.ts` & `WeaversWatch.ts` (`LoreCompliance.test.ts`); **VERIFIED FIXED in live Chrome `2026-12-26`** (`hasRawHoly: false`).
- [x] [Lore] **Polish-1: Minor lore copy slips** — Fixed `2026-12-14` (`lead-engineer`): updated `Player.ts` (`"The Weaver has fallen"`), `DungeonScene.ts` (`"White-Root sanctuary node"`), and `WeaversWatch.ts` (`"Threads: ..."` / `"Insufficient Threads."`) with `LoreCompliance.test.ts`.
- [x] [Phase 6] **Polish-2: `DungeonScene` header `BLIGHT ARTERY — THE THROAT OF THE WORLD` (`depth 25`) clips under `darknessTexture` (`depth 40`)** — Fixed `2026-12-26` (`lead-engineer`): moved header to `GameConfig.dungeon.headerDepth = 5100`; **VERIFIED FIXED in live Chrome `2026-12-26`**.
- [x] [Polish / Phase 7] **Polish-3: `WeaversWatch` Tab 2 (`TRAPS & ARROWS`) right-column bullet `• Full draw (>= 700ms): 30 WHITE-ROOT dmg + knockback.` kisses inner right brass border by ~2–4px** — Fixed `2026-12-26` (`lead-engineer`): wrapped copy onto 2 lines w/ `wordWrap: { width: 296 }` and realigned `tracking_arrow` icon (`src/ui/WeaversWatch.ts:397-420`).
- [x] [Polish / Phase 7] **Polish-4: `EndingScene` displays `Expedition Time: 1 minutes` instead of singular `1 minute`** — Fixed `2026-12-26` (`lead-engineer`): formatted `< 1 minute` / `1 minute` / `${mins} minutes` (`src/scenes/EndingScene.ts:86-101`).
- [x] [Polish / Phase 9.5] **Polish-5: `dist/assets/sprites/` copies unused legacy prototype PNGs (`childv2*.png`, `spider_botv2.png`, ~3.8 MB) & `HudScene` top-right Threads spool sits left-aligned while `THREADS: N` is right-aligned** — Fixed `2026-12-26` (`lead-engineer`): excluded 8 unreferenced legacy prototype files in `vite.config.ts` (trimming itch zip `13.04 MB -> 9.36 MB`, `71/71` manifest assets verified) and dynamically anchored `HudScene.threadsIcon` `6px` left of `THREADS: N` (`src/scenes/HudScene.ts:256-270`).

---

## 12. DECISION LOG
*(Executors append decisions not covered above. Format: `- YYYY-MM-DD — decision — reason`)*

- 2026-10-21 — Single-player web slice first; networking deferred — owner decision D1.
- 2026-10-21 — Setting = modern ruins + Old Engineer tech; map.png canonical — owner decision D2.
- 2026-10-21 — One dungeon system (DungeonScene + Strain Heart); CombatScene/NexusScene/WeepingMass retired — owner decision D3.
- 2026-10-21 — Single 8-dir body facing aim + bow overlay — owner decision D4.
- 2026-10-21 — Art via generate_image + tools/art pipeline — owner decision D5.
- 2026-10-21 — Two arrow types (damage infinite, tracking limited) — owner decision D6.
- 2026-10-21 — Adaptive resistance capped at 35% so single-weapon play stays winnable — plan author (fixes B11).
- 2026-12-08 — **D7 (Audience & M1 Release Channel)**: Built for founder & family; Milestone 1 targets a free public Web Vertical Slice on GitHub Pages + itch.io first (desktop + phone browser access) — CEO alignment (`INBOX-002`).
- 2026-12-08 — **D8 (Mobile Touch in M1)**: Full mobile touch controls (`TouchInput` Phase 7.8 + `390×844` QA) remain a mandatory Milestone 1 launch requirement — CEO alignment.
- 2026-12-08 — **D9 (Execution Order)**: Run a `qa-playtest-lead` live-browser baseline audit on `main` FIRST before building `TerritorySystem`, then execute M1 (Phase 4) → M2 (Phase 7) → M3 (Phase 8) → M4 (Phase 9) — CEO alignment.
- 2026-12-08 — **D10 (Predator Burst Combat)**: Wild Soot-Walkers roam slow (~90) and sprint faster than the Weaver (~175–185 vs 160) in short hunt bursts or when Alpha-led; Glass-Spikes & killing the Alpha break their speed advantage — CEO alignment.
- 2026-12-08 — **D11 (Forward Outpost Loop)**: Heart-Beacons double as forward supply outposts (trap restock + free Tracking Arrow recharge). Tracking Arrows recharge free at Heart-Stone & Heart-Beacons (3 charges/trip) and pulse tagged enemies through fog/on-screen via Sparky + minimap/Map Table heat blur — CEO alignment.
- 2026-12-08 — **D12 (Session-Friendly Timers & Capped Offline Drift)**: Sparky Panic Stun moves from 4h real-time to 10–15m active play (upgradable to ~5m). Zero offline Heart-Stone destruction; offline Unravelling capped to 6–10 unprotected frontier cells. Blight Night is purely gameplay-driven (no Friday UTC clock) — CEO alignment.
- 2026-12-08 — **D13 (Blight Night Prep Countdown)**: Purifying a Blight Artery triggers Dusk Threat and starts a generous 3–5 minute prep countdown only once the Weaver returns near Hollow Haven — CEO alignment.
- 2026-12-08 — **D14 (Death Stakes & Recovery)**: Death drops Scarf-Fragment (−20 max Scarf, min 30) + Blight Surge (3 cells), but lost max Scarf can always be mended at the Heart-Stone using Threads/Pure Scarf-Thread if lost on double-death; Artery Neural Skills are permanent unlocks — CEO alignment.
- 2026-12-08 — **D15 (Telegraphed Adaptive Resistance)**: Keep 35% adaptive resistance cap with clear visual sheen + HUD/Watch indicator (*"Echo-Mind adapting to Pierce"*), countered cleanly by Tracking Arrows, White-Root (`HOLY`), Sparky, or traps — CEO alignment.
- 2026-12-08 — **D16 (Home Sanctuary Rename / Privacy Scrub)**: Renamed home sanctuary to **Hollow Haven** across all code, tests, comments, lore, and docs; zero real-world address references anywhere in repo — CEO alignment.
- 2026-12-08 — **D17 (Phase 10 Horizon)**: Keep Family Co-op (2–4 players) as a real post-slice Phase 10 goal—keep network stubs compiling and keep `WorldState` mutations clean without building multiplayer in Milestone 1 — CEO alignment.
- 2026-12-08 — **D18 (Autopilot Art & Audio Policy — `INBOX-001`)**: Autopilot may generate, process, and wire art & audio onto `auto/week-YYYY-Www` (never `main`), gated by `qa_sheet.py` and mandatory Visual Proof Cards (4× contact sheet + animated GIF + in-game `map.png` composite) marked `[AWAITING FEEDBACK]` in `docs/company/UX_ART_LOG.md` and daily reports for iterative CEO feedback — CEO + `art-ux-director` alignment.
- 2026-12-08 — **D19 (Visual North Star & Placeholder Baseline)**: Keep `map.png` as world anchor; treat all current sprites, props, tiles, and boss sheets as placeholder pending iterative fine-tuning. Produce **Style Board v2** (*Hyper Light Drifter* / *Eastward* / *Death's Door* crisp moody pixel art) for CEO sign-off before replacing sheets one-by-one — CEO + `art-ux-director` alignment.
- 2026-12-08 — **D20 (Curated 48–64 Color Master Palette)**: Expand from 32 colors to a curated 48–64 color master palette harmonized directly with `map.png`, strictly preserving readability locks (Weaver red scarf = only saturated red; Blight = violet/magenta/ember; Old Engineer tech = warm brass + teal glass) — CEO + `art-ux-director` alignment.
- 2026-12-08 — **D4 (Revised — 4 Crisp Directions + 8-Angle Bow + Game-Feel Juice)**: Use 4 crisp cardinal/¾ directions (S, N, E + mirrored W — 3 drawn facings per sheet) for Weaver, Sparky, and enemy animations to maximize pose craft (anticipation, smear, follow-through), while keeping 8-angle bow aiming (`BowOverlay`) and tactile Phaser game-feel juice (hit-stop, knockback, squash/stretch, particles, fluid scarf) — CEO + `art-ux-director` alignment.
- 2026-12-08 — **D21 (Proportional Slow-Drip Art Pacing)**: Once Style Board v2 is approved, allocate ~25–30% of `weekly_budget_pct` to slow, iterative art/audio craft alongside engineering/QA, scaling proportionally whenever `weekly_budget_pct` increases — CEO + `art-ux-director` alignment.
- 2026-12-08 — **D22 (Brass-Framed Tactical HUD & `Pixelify Sans`)**: Phase 7 UI uses compact weathered-brass & dark-glass diegetic icon badges (including the `D15` Echo-Mind adaptive resistance chip) and bundles local OFL `Pixelify Sans` in `public/fonts/` — CEO + `art-ux-director` alignment.
- 2026-12-08 — **D23 (Mobile Twin-Stick Touch Ergonomics)**: Per-pointer (`pointer.id`) dual-thumb touch controls: left move stick, right drag-to-aim/charge & release-to-fire (center-deadzone cancel), right-arc thumb buttons (Dodge, Interact, Trap, Arrow Toggle), and toggleable gentle aim-snap assist for phone play — CEO + `art-ux-director` alignment.
- 2026-12-08 — **D24 (Moody Synthesized Soundscape + Swap Slots)**: Phase 8 SFX use offline Node DSP / filtered-`jsfxr` synthesis (tactile/moody, never harsh 8-bit bleeps) paired with somber procedural WebAudio ambience, sparse synth motifs, and proximity-scaled 60 bpm Deep-Pulse, keeping clean swap slots for future CC0/custom music tracks — CEO + `art-ux-director` alignment.
- 2026-12-26 — **Phase 9.1 Verified Vertical Slice Pacing Targets & Final `GameConfig.ts` Numbers (`BalancePacing.test.ts`)**: Locked speed ladder (`Horde 60 < Stalker roam 90 < Glass-Spikes crippled burst 108 < Weaver 160 < Predator Burst 180 < Momentum 192 < Dodge 320`, `<35%` burst duty cycle), combat TTK (`Soot-Walker 30 HP`: 1 full-draw / 2 at 35% adaptation; `Alpha 90 HP`: 3 full-draw / `<=4` adapted+tagged; `Strain Heart`: 3×`120 HP` vessels = 4 full-draw/vessel, 12 total -> first pack kill `< 3 min`, first Artery `~25–40 min`, 3-Artery vertical slice `~2–3h`), Thread economy (conservative pack clear covers Heart-Beacon `50T` + Scarf Mend `40T` + 3 Trap restocks `45T`; `-20` death penalty / `+20` mend / `30 HP` floor), and `D12/D13/D15` timers (`12m -> 5m` Panic Stun, `<=8` offline drift cap, `4m` return-to-Hollow-Haven Blight Night prep, 3 waves × 30s `[4..30]`, `35%` adaptation cap, finite `<=140` population) — `lead-engineer` + `qa-playtest-lead`.
- 2026-12-28 — **V3.0 Reboot + `D26` Autonomous Studio Mandate & `V3-M2` Progress**: V2.0 vertical slice shipped cleanly and retired into `docs/company/V3_REBOOT_PLAN.md` (`INBOX-005`/`006` + `D25` + `D26`). `V3-M1` (`hollow_courtyard`) completed `100%` (`e6663fb`/`a5f0ccc`/`cc08ce4`); `V3-M2.1 + V3-M2.2` (`awakening_approach` Cold Open, `hollow_haven` Sanctuary Hub, `V3-ART-08` NPCs/`48×48` portraits/extruded tiles, Workbench, Loom-Altar Relics, Journal & Bestiary/Codex) reached `75%` of `V3-M2` with `52/52` test files (`371/371` tests) & Blind Real-Input Chrome QA `PASS` (`5/5/5/5/5/5`).
- 2026-12-29 — **`V3-M2` `100%` DONE + `V3-M3.1` Zone 1 (`Overgrown Avenue` & `Heart-Beacon` Outpost)**: Shipped `V3-M2.3` (3-Slot Save Select modal + reactive `'sanctuary'`/combat audio stems + `4` Forge/Relic/Quest/Barricade DSP cues) & `V3-M3.1` (`overgrown_avenue.ts` `56×34`, ignitable `Heart-Beacon`, 1-click Fast Travel, Sanctuary shortcut gate, `Split-Shaft` vault, `Subway Sump` metro descent & `V3-ART-09a`), passing `53/53` test files (`377/377` tests) & Blind Real-Input Chrome QA `PASS` (`5/5/5/5/5/4`, `0` P0/P1 bugs).
- 2026-12-30 — **`V3-M3.2` (`Subway Sump` Blight Artery Dungeon #1 + `V3-ART-09b` + HUD `[P2]` Fix)**: Signed off **`V3-ART-09b`** (`world_tileset_subway_extruded` `272×136`, `subway_props` `4/4` `qa_sheet.py` PASS, & `sunken_conductor` `384×192` 18-frame boss sheet `[APPROVED — Art Director D26]`), shipped handcrafted 7-room `subway_sump.ts` (`48×36`, Bow/Sparky dual-trigger Capacitor Switch bridge & bulkhead puzzles, destructible Blight Cysts, Relic #5 `conduit_arc_coil`, return shortcut lever, Drowned Terminal Heart-Beacon checkpoint, Quest Ch. V), & polished `V3HudScene` 3/4-digit Threads vs `[ESC]` spacing + toast/banner separation (`54/54` test files, `385/385` tests, Blind Real-Input Chrome QA `PASS` `5/4/5/5/5/5`, `0` P0/P1 bugs).
- 2026-12-31 — **`V3-M3` `100%` DONE (`V3-M3.3` Boss #1 *The Sunken Conductor*, `platform_zero_vault`, & Blooming Hollow Haven)**: Shipped `platform_zero_vault.ts` (`32×24` Boss Arena linked via beacon-unsealed Platform Zero Bulkhead `(46, 27..28)`), multi-phase `'sunken_conductor'` Boss #1 (`340 HP / 120 Posture`, telegraphed Rail-Cleave lane, Conduit Shockwave + Phase II `<= 55%` violet mortars, `CORE EXPOSED!` `1.5×` stagger, `conductor_dissolve`), bottom-center Boss HP/Posture HUD bar (auto-hiding cleanly on pause/dialogue/stations), Relic #6 `conductor_resonator` (`+10` Max HP & posture break synergy), procedural Boss DSP cues, Quest Ch. V completion + `artery_1_severed` Codex & Bestiary `#4`, and **Blooming Hollow Haven** visual/dialogue evolution (`MOSS_GRASS`, expanded `WHITE_ROOT_BLOOM`, glowing `haven_bloom_*` saplings, Sunken Rail Yard preview), passing `55/55` test files (`393/393` tests), clean `93`-module Vite build, and Blind Real-Input Chrome QA **`PASS` `5/5/5/5/4/5`** (`0` P0/P1 bugs).
- 2027-01-01 — **`V3-M4.1` (`Sunken Rail Yard` Zone 2, `V3-ART-09 Part 1`, `Stitch-Stalker` & `Signal-Alpha`, Relics #7–#8 & Multi-Beacon Fast Travel)**: Built & signed off **`V3-ART-09 (Part 1)`** (`world_tileset_railyard_extruded` `272×136`, `railyard_props` `4/4`, `stitch_stalker` `6/6`, `signal_alpha_v3` `6/6` `qa_sheet.py` PASS `[APPROVED — Art Director D26]`), shipped `sunken_railyard.ts` (`56×36`, tileset-aware `CollisionUtil`, gated via `artery_1_severed` at Overgrown Avenue North Viaduct `(29, 4)`), dual Crossing Signal bridge/barrier switches, fast **Stitch-Stalker** ambushers + **Signal-Alpha** commanders (`210px` violet Relay Aura + Pulse Slam/Echo-Orbs), Relics #7–#8 (`stitch_stride`, `signal_breaker`), Multi-Beacon Fast Travel, 2-column `MetaModalOverlay` (`8` Relics / `6` Chapters / `6` Bestiary / `7` Codex), and Quest Ch. VI, passing `56/56` test files (`399/399` tests), clean `94`-module Vite build, and Blind Real-Input Chrome QA **`PASS` `5/5/5/5/5/4`** (`61 FPS`, `0` P0/P1 bugs).
