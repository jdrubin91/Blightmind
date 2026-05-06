# 🗺️ BLIGHTMIND: IMPLEMENTATION PLAN (V1.2)

**Source of Truth:** `GAME_DESIGN.md` | **Architecture Ref:** `ARCHITECTURE.md` | **Lore Ref:** `BLIGHT_LORE.md`

> Each task is self-contained. Check off `[x]` when complete. Run `npm run test` after every Phase to verify stability.  
> An agent reading this file MUST also read `PROMPT.md` before writing any code.

---

## 📊 Current State Audit

The following systems **already exist** and must be preserved/extended, not replaced:

| File | Status | Notes |
|---|---|---|
| `src/core/WorldState.ts` | ✅ Solid | 100x100 grid, CRDT-serialize ready. **Missing**: Heart-Stone tracking, finite Blight population counter |
| `src/core/HostManager.ts` | ✅ Solid | Offline drift simulation, schema migration |
| `src/core/TelemetryBuffer.ts` | ✅ Solid | Adaptive resistance working |
| `src/core/CombatEngine.ts` | ✅ Solid | Damage math working |
| `src/core/InputManager.ts` | ⚠️ Partial | Has keyboard + gamepad. **Missing**: Touch layer, `draw` action for bow, `dodge` action, `watch` (Tab) key |
| `src/entities/Player.ts` | ⚠️ Partial | Movement, scarf health, melee attack. **Missing**: Dodge roll, Neural Skills, Bow/Tracking Arrow, passive stun response |
| `src/entities/SpiderBot.ts` | ⚠️ Partial | Follow + auto-attack exist. **Broken**: Stun is player-triggered (Spacebar); must be passive. Cooldown is 3min, must be 4hr. Missing: Looting behavior, Weaver's Watch integration, upgrades |
| `src/entities/Stalker.ts` | ⚠️ Partial | Predictive AI, stun, pool-recycling. **Missing**: Alpha/pack role, Engagement Slots, Feral Alpha evolution, Mutator abilities |
| `src/entities/EnemyPool.ts` | ✅ Solid | Object pooling working |
| `src/network/NetworkManager.ts` | ❌ Stale | Still using Playroom Kit. Must be replaced with Gun.js |
| `src/scenes/BootScene.ts` | ✅ Solid | Asset loading + state init |
| `src/scenes/MainScene.ts` | ⚠️ Partial | Map, fog of war, combat transition. **Missing**: Trap placement, base fortifications, Blight Night event, Map Table UI |
| `src/scenes/CombatScene.ts` | ⚠️ Partial | Core combat works. **Missing**: Boss encounter flag, Bow draw mechanic, trap deployment, dungeon-mode loading |
| `src/ui/Minimap.ts` | ✅ Solid | Working minimap |
| `src/entities/Squire.ts` | ❌ Deprecated | Legacy. Do not extend. Reference only. |

---

## PHASE 1 — Foundation Cleanup & Core Mechanic Fixes
> **Goal**: Make existing systems match the V1.2 design spec exactly. No new features yet.

### 1.1 — Fix `InputManager.ts` ✅
- [x] Remove the `stun` key binding (Spacebar). The Panic Stun is now **passive**, not player-triggered.
- [x] Add `dodge` action: `Shift` key / Gamepad `RB` / Touch button.
- [x] Add `draw` action: Replace simple `attack` with a hold-to-charge mechanic. `drawHeld` becomes `true` on key-down, `drawRelease` becomes `true` on key-up.
- [x] Add `watch` action: `Tab` key / Gamepad `Select`.
- [ ] Add `TouchInput` class stub in `src/core/TouchInput.ts` that outputs the same `InputState` shape. *(deferred to Phase 8)*
- [x] Update `InputState` type in `src/types/index.ts` to include `dodge`, `drawHeld`, `drawRelease`, `watch`.
- [x] Write/update `InputManager.test.ts` to validate all new action mappings.

### 1.2 — Fix `SpiderBot.ts` (Critical) ✅
- [x] Remove the public `triggerPanicStun()` method (it was player-invoked via Spacebar).
- [x] Implement **Passive Guardian**: Add `checkPreLethalIntercept(playerHealth, incomingDamage)` method. Called by `CombatScene` before applying damage to the player. If `playerHealth - incomingDamage <= 0` and cooldown is ready, fire the stun.
- [x] Change cooldown from `180,000ms` (3min) to `14,400,000ms` (4hr). Store as an **absolute UTC timestamp** (`lastStunTriggeredAt: number`) not a duration.
- [x] Add `isBossEncounterActive: boolean` flag. When `true`, `checkPreLethalIntercept()` is a no-op.
- [x] Add `isDetached: boolean` flag. When detached (looting), the proximity check applies.
- [x] Implement `startLooting(resourceNode)` and `returnToPlayer()` stubs for Weaver's Watch integration.
- [x] Add `upgrades` object: `{ legServos: 0, capacitorTweak: 0, deepScan: false }`. Each applies permanent effects on `SpiderBot`.
- [x] Fix `getCooldownRemaining()` to use UTC timestamp math.
- [x] Write `SpiderBot.test.ts` covering: passive intercept trigger, boss-lock behavior, proximity rule when detached, cooldown UTC math.

### 1.3 — Fix `Player.ts` ✅
- [x] Add `neuralSkills: Set<string>` property (values: `'momentum'`, `'silentThread'`).
- [x] In `onDeath()`, call `this.neuralSkills.clear()` before emitting `player_death`.
- [x] Add `Dodge Roll`: On `dodge` input, apply a burst velocity in the current move direction. Implement a feel-based cooldown (internal timer, no UI). On overuse (> 3 in 2s), trigger a `'stumble'` state that locks movement for 400ms.
- [x] Remove `performAttack()` melee logic. The Weaver's primary weapon is the Bow.
- [x] Add `Bow` system:
  - [x] On `drawHeld` input: start a draw timer, tint Weaver slightly to show charging.
  - [x] On `drawRelease`: fire a `TrackingArrow` projectile in the aim direction.
  - [x] `TrackingArrow` is a `Phaser.Physics.Arcade.Image` that travels in a straight line and calls `tagEnemy(enemy)` on the first `Stalker` it overlaps.
  - [x] Tagged enemies emit `enemy_tagged` event for the scene/WorldState to handle (Task 1.4).
- [x] Update `drawScarf()` to fade colour at low health.
- [x] Write/update player tests: neural skill clearing on death, stumble state from dodge spam.

### 1.4 — Fix `WorldState.ts` ✅
- [x] Add `heartStoneHp: number = 100` property.
- [x] Add `isHeartStoneFallen: boolean = false` flag.
- [x] Add `totalBlightPopulation: number` — initialize based on grid analysis. This is the **finite** enemy count cap.
- [x] Add `taggedEnemyIds: Set<string>` for tracking arrow targets.
- [x] Add `worldAgeMs: number` — increments offline during `HostManager` simulation. Used for Blight Night difficulty scaling.
- [x] Update `serialize()` / `deserialize()` to include all new fields.
- [x] Write tests for Heart-Stone state, finite population counting, serialize round-trip.

---

## PHASE 2 — The Blight Hive (Enemy AI Overhaul)
> **Goal**: Replace single-Stalker AI with Pack Intelligence, Alphas, and Feral Alpha evolution.

### 2.1 — Create `src/entities/Alpha.ts`
- [ ] Extends `Stalker`.
- [ ] Has a `pack: Stalker[]` reference list.
- [ ] Implements `assignEngagementSlots()`: distributes pack members to flanking positions around the player using angular offset math (e.g., 8 slots at 45° increments).
- [ ] On death (`onDeath()`): emit `'alpha_killed'` event; subordinates switch to basic AI (`setTactical(false)`).
- [ ] Has `mutatorAbilities: string[]`. On combat init, if player count >= threshold, grant pack members `'hardenedBark'` or `'shadowStep'`.

### 2.2 — Extend `Stalker.ts` for Pack Role
- [ ] Add `isTactical: boolean = true` flag. When `false`, use simple chase instead of `predictivePathing`.
- [ ] Add `isAlpha: boolean = false` flag.
- [ ] Add `engagementSlot: number | null = null`. When set, target that angular position around the player instead of the player directly.
- [ ] Add `'hardenedBark'` mutator: requires 2 hits before taking damage (add `hitBuffer: number`).
- [ ] Add `'shadowStep'` mutator: on taking damage, dash sideways before resuming pursuit.
- [ ] Update `takeDamage()` to respect `hardenedBark`.

### 2.3 — Create `src/core/PackManager.ts`
- [ ] Manages the list of all active `Pack` objects in the world.
- [ ] Each `Pack`: `{ alpha: Alpha, members: Stalker[], state: 'hunting' | 'roaming' | 'rebuilding' }`.
- [ ] `update(delta)`: ticks all packs.
- [ ] **Feral Alpha Evolution**: Track lone survivors. If a `Stalker` has been alone for `2-3 in-game days` (configurable in-game time), spawn a new `Alpha` with 1–3 fresh `Stalker` recruits.
- [ ] Expose `getTotalEnemyCount()` for `WorldState.totalBlightPopulation` sync.
- [ ] Write `PackManager.test.ts`: solo survivor evolution timer, alpha death cascade, engagement slot distribution.

### 2.4 — Blight Storm Scaling
- [ ] In `CombatScene`, count connected players (`NetworkManager.getPlayerCount()`).
- [ ] If player count >= 8, trigger `blightStorm()`: reduce camera visibility radius (dark overlay with reduced alpha hole around player). Use a radial shader or nested masks.
- [ ] Add Alpha Mutator assignment at combat-start: if playerCount >= 4, call `alpha.assignMutator()`.

---

## PHASE 3 — Trap System
> **Goal**: Implement the finite 3-trap inventory and permanent crippling mechanics.

### 3.1 — Create `src/traps/TrapInventory.ts`
- [ ] Singleton per player. Holds exactly: `{ vineSnare: 1, glassSpikes: 1, noisemaker: 1 }`.
- [ ] `placeTrap(type, x, y)`: depletes the count (minimum 0). Traps are NOT restocked mid-dungeon.
- [ ] `restock()`: called only at base, not in dungeons.
- [ ] Write tests: trap depletion, restock restriction (can't restock in dungeon mode).

### 3.2 — Create `src/traps/VineSnare.ts`
- [ ] A `Phaser.Physics.Arcade.Image` placed in the world at player command.
- [ ] On enemy overlap: calls `enemy.stun(5000)` (roots for 5 seconds). One-use.

### 3.3 — Create `src/traps/GlassSpikes.ts`
- [ ] On enemy overlap: applies a **permanent** `speedPenalty` to that specific enemy instance (reduce `speed` property by 40%). One-use.
- [ ] Visual: a small pile of glass shards on the floor. Disappears after triggering.

### 3.4 — Create `src/traps/Noisemaker.ts`
- [ ] Has an `attractionRadius`. All enemies within radius enter a `'lured'` state and move toward the Noisemaker instead of the player for 8 seconds.
- [ ] After duration or if destroyed, enemies resume normal AI.

### 3.5 — Integrate into `CombatScene`
- [ ] Add `placeTrap` input binding: `Q` key + directional to select which trap.
- [ ] Place trap at cursor or player position on confirm.
- [ ] Add physics overlap groups for all three trap types.
- [ ] Write integration tests: Noisemaker lure duration, Glass-Spikes permanent speed reduction persisting after stun recovery.

---

## PHASE 4 — Base, Heart-Stone & Blight Night
> **Goal**: Implement the community hub, weekly siege event, and Soft Game Over.

### 4.1 — Establish the Base in `MainScene`
- [ ] Designate the central safe zone (grid center) as "Blue Heron Estates" base. Add a distinct visual tile or overlay.
- [ ] Create a `HeartStone` game object at the center. Render its HP as a shrinking radial aura (similar to scarf logic, but for the stone).
- [ ] Wire `WorldState.heartStoneHp` to the `HeartStone` visual.

### 4.2 — Fortification System
- [ ] Create `src/entities/Fortification.ts` (base class): `Wall`, `SpikePit`, `Pit`.
- [ ] In `MainScene`, allow the Weaver to place fortifications around the base perimeter using threads (currency).
- [ ] Fortifications persist in `WorldState` via the `beacons` list (repurpose or extend to `structures`).
- [ ] Offline defense: during `HostManager` offline simulation, fortifications reduce incoming Blight Night damage.

### 4.3 — Blight Night Event
- [ ] In `HostManager`, compute whether Blight Night should trigger: `isFriday() && isUTCEvening()`.
- [ ] **Deterministic trigger**: `Math.floor(Date.now() / (7 * 24 * 3600 * 1000))` epoch check. All clients compute the same value; Master Host broadcasts the start signal.
- [ ] In `MainScene`, spawn `BlightNightHorde` — non-pack "horde" enemies that swarm the Heart-Stone directly (no engagement slots, no alpha).
- [ ] **Difficulty**: Scale horde size by `WorldState.worldAgeMs`, not player count.
- [ ] **Reward**: On horde-enemy death, chance to drop `PureScarfThread` item on the map.
- [ ] **Opt-In**: Passive defense (offline fortifications) vs. active player defense. Both are valid.

### 4.4 — Soft Game Over
- [ ] When `heartStoneHp <= 0`: set `WorldState.isHeartStoneFallen = true`.
- [ ] All players respawn at **random, distant map edges** (BFS to find a non-MOUNTAIN, non-WATER cell > 30 cells from center).
- [ ] Lock the base grid zone as corrupted (flip to BLIGHT).
- [ ] On reclaim: players must fight through their own corrupted base halls (trigger a special `DungeonSession` for the base zone).
- [ ] Write tests: soft game over respawn position validation, base corruption flipping.

---

## PHASE 5 — Dungeons (Blight Arteries) & The Strain Heart Boss
> **Goal**: Implement the dungeon system with organic scaling and the segmented boss.

### 5.1 — Create `src/dungeons/DungeonSession.ts`
- [ ] Loads a dungeon layout from a pre-defined tilemap or procedurally generated corridor.
- [ ] Tracks `playerCount: number` at entry to determine:
  - Solo (1 player): unlock hidden vents and crawlspaces (`activateStealthRoutes()`).
  - Multiplayer (2+ players): enable "Synchro-Coordination" trigger plates.
- [ ] Sparky can be commanded (`Weaver's Watch`) to stand on a pressure plate while the Weaver crosses.

### 5.2 — Create `src/dungeons/BlightArtery.ts`
- [ ] Represents a single dungeon entry on the main map (from `WorldState.tunnels`).
- [ ] On entry: launches `DungeonScene` (new scene) additively on top of `MainScene`.
- [ ] Tracks which `StrainHeart` vessel has been broken (checkpoint persistence in `WorldState`).

### 5.3 — Create `src/scenes/DungeonScene.ts`
- [ ] Additive scene (same as `CombatScene`).
- [ ] Contains a corridor map with "Raid" pack encounters.
- [ ] Tracks the active `StrainHeart` boss instance.
- [ ] On player wipe: returns to `MainScene`, starts vessel regen timer.

### 5.4 — Create `src/dungeons/StrainHeart.ts`
- [ ] Three `BlightVessel` objects, each with independent HP.
- [ ] Breaking a vessel: saves checkpoint to `WorldState` (permanent). Triggers boss mutation.
- [ ] **Vessel Regeneration**: If players leave, start a real-time timer: `5% of vesselMaxHp per hour`. Use UTC timestamps. Stop regen on player re-entry.
- [ ] **Escalation per vessel broken**:
  - Vessel 1 broken: Boss gains +20% speed.
  - Vessel 2 broken: Boss gains a new "Blight-Fog" ability (radial dark cloud).
  - Vessel 3 broken: Kill the boss, trigger a purification cascade on the dungeon.
- [ ] Boss disables `SpiderBot.isBossEncounterActive = true` on entry; reset on exit.
- [ ] Write `StrainHeart.test.ts`: checkpoint persistence, regen rate math, escalation triggers.

---

## PHASE 6 — The Weaver's Watch (UI System)
> **Goal**: Build the primary diegetic UI for companion control, upgrades, and inventory.

### 6.1 — Create `src/ui/WeaversWatch.ts`
- [ ] A Phaser Scene launched additively on `Tab` / Gamepad `Select` / Watch icon (mobile).
- [ ] **Panels**:
  - [ ] **Sparky Panel**: Shows cooldown remaining (UTC math), current mode (following/looting), and upgrade options.
  - [ ] **Trap Inventory Panel**: Shows `{ vineSnare: N, glassSpikes: N, noisemaker: N }`.
  - [ ] **Map Table Panel**: Renders the 100x100 grid minimap. Tagged enemies appear as blurred "Heat Zones" (use a Phaser `Graphics` blur approximation or sprite overlay).
  - [ ] **Upgrade Panel**: Spend `PureScarfThread` on Sparky upgrades (Leg Servos, Capacitor Tweak, Deep-Scan).

### 6.2 — Integrate Map Table Heat Zones
- [ ] Tagged enemies (from Tracking Arrows) appear as pulsing blurred circles on the Map Table.
- [ ] Use `WorldState.taggedEnemyIds` to drive this.
- [ ] Heat zones fade over 10 minutes if the enemy has not been re-tagged.

---

## PHASE 7 — Networking (Gun.js Migration)
> **Goal**: Replace Playroom Kit with Gun.js for the zero-cost P2P mesh.

### 7.1 — Remove Playroom Kit
- [ ] `npm uninstall playroomkit`
- [ ] `npm install gun`
- [ ] Remove all `playroomkit` imports from `NetworkManager.ts`.

### 7.2 — Rewrite `src/network/NetworkManager.ts` as `GunAdapter.ts`
- [ ] Initialize a Gun instance with a community relay as fallback.
- [ ] Expose: `setWorldState(data)`, `onWorldState(cb)`, `setPlayerPos(id, x, y)`, `onPlayerPos(cb)`.
- [ ] All Gun writes use **namespaced paths**: `blightmind/<sessionId>/world`, `blightmind/<sessionId>/players/<id>`.

### 7.3 — Create `src/network/CRDTManager.ts`
- [ ] Implements CRDT merge strategies:
  - [ ] `mergeDiscovery(local, remote)`: G-Set union on `discovered` cells.
  - [ ] `mergeTraps(local, remote)`: G-Set union on placed traps.
  - [ ] `mergePlayerPos(local, remote)`: LWW on timestamp.
- [ ] Authoritative state (boss vessels, heart-stone HP) is NOT merged — only the Master Host writes these.

### 7.4 — Create `src/network/SessionManager.ts`
- [ ] Handles peer discovery and session lifecycle.
- [ ] `createSession()`: generates a `sessionId`, writes it to Gun.
- [ ] `joinSession(id)`: subscribes to Gun paths for that session.
- [ ] `electMaster()`: uses CRDT log height to determine who is Master after a host disconnect.

### 7.5 — Create `src/network/HandshakeClient.ts`
- [ ] Uses the GitHub API (public Gist or repo metadata) as a global anchor for Master Save Holder identity.
- [ ] `publishHandshake(sessionId, peerId)`: writes a JSON blob to a pre-configured Gist.
- [ ] `fetchHandshake(sessionId)`: reads it back. Used by joining players to find the session.

### 7.6 — Signaling Integration
- [ ] **Steam (PC)**: Document the Steamworks Matchmaking lobby flow. Add a `SteamSignaling` stub in `src/network/SteamSignaling.ts` (implemented via Electron/greenworks at build time).
- [ ] **Mobile**: Add a `FirebaseSignaling` stub in `src/network/FirebaseSignaling.ts` that writes SDP offers/answers to Firebase RTDB Free Tier.
- [ ] Write `NetworkManager.test.ts`: CRDT merge correctness, session election math.

---

## PHASE 8 — Platform Abstraction Layer
> **Goal**: Abstract platform-specific APIs so the same TypeScript codebase targets Steam, iOS, and Android.

### 8.1 — Create `src/platform/IPlatform.ts`
- [ ] Define the interface: `{ getSignedReceipt(): string | null, showAchievement(id), triggerHaptic(), getPlayerName(): string }`.

### 8.2 — Create `src/platform/WebPlatform.ts`
- [ ] Dev/fallback implementation. All methods are no-ops or return mock data.

### 8.3 — Create `src/platform/SteamPlatform.ts`
- [ ] Stub implementation. Calls `window.electronAPI.steam.*` (defined in Electron preload).
- [ ] Document Electron + `greenworks` setup in `MULTIPLAYER_ARCHITECTURE.md`.

### 8.4 — Create `src/platform/MobilePlatform.ts`
- [ ] Stub implementation using Capacitor plugins:
  - [ ] `@capacitor/haptics` for feedback on dodge roll and panic stun.
  - [ ] Native purchase receipt retrieval for IAP skin verification.

### 8.5 — Touch Input Layer
- [ ] Complete the `src/core/TouchInput.ts` stub from Phase 1.
- [ ] Implement a virtual joystick (left half of screen) and tap zones (right half: attack/dodge/watch).
- [ ] Output the same `InputState` shape. `InputManager` should accept a `TouchInput` source alongside keyboard/gamepad.
- [ ] Test on mobile viewport sizes.

---

## PHASE 9 — Aesthetic Verification (IAP Skins)
> **Goal**: Implement gossip-based receipt verification for zero-cost skin validation.

### 9.1 — Create `src/network/ReceiptGossip.ts`
- [ ] When a player equips a skin, broadcast their signed store receipt (JWS string) via Gun.js to all peers in the session.
- [ ] Other clients call `ReceiptVerifier.verify(receipt, productId)` to validate.

### 9.2 — Create `src/network/ReceiptVerifier.ts`
- [ ] Contains cached public keys for Apple, Google, and Steam.
- [ ] `verify(jws, productId)`: Validates the JWS signature using the appropriate public key. Returns `true` if valid and `productId` matches an owned skin.
- [ ] Write `ReceiptVerifier.test.ts` with mock JWS payloads for each store.

---

## PHASE 10 — Testing, Polish & Store Submission
> **Goal**: Full regression testing, performance audit, and cross-platform build verification.

### 10.1 — Complete Test Suite
- [ ] Ensure coverage exists for every file in `src/core/__tests__/` and `src/network/`.
- [ ] Add integration test: simulate a full Blight Night event (offline sim → Friday trigger → horde spawn → Heart-Stone HP).
- [ ] Add integration test: full death cycle (player death → Neural Skills cleared → Blight Surge → Fragment spawn → Fragment recovery).
- [ ] Run `npm run test`. All tests must pass before Phase 10.2.

### 10.2 — Performance Audit
- [ ] Profile `MainScene.renderGrid()` on a 100x100 grid. Confirm the 15x15 procedural window is functioning.
- [ ] Confirm `EnemyPool` has no GC stutters during a 16-enemy Blight Night.
- [ ] Confirm `SpiderBot` UTC cooldown math does not drift on device sleep/wake.

### 10.3 — Build Targets
- [ ] **Web (Dev)**: `npm run dev` — confirm all features functional.
- [ ] **Electron (Steam)**: Set up `electron/` directory. Configure `greenworks` binding. Build and test Steamworks Matchmaking lobby flow.
- [ ] **Capacitor (iOS/Android)**: `npx cap init`, `npx cap add ios`, `npx cap add android`. Sync build. Test touch input and Firebase signaling on device.

### 10.4 — Store Submission Prep
- [ ] Steam: Create a Steamworks App page, upload Electron build, configure P2P networking permissions.
- [ ] Apple App Store: Register Bundle ID, set up In-App Purchase products (skins), upload Capacitor build via Xcode.
- [ ] Google Play Store: Register App ID, set up In-App Purchase products, upload Capacitor build via Android Studio.
- [ ] Verify `ReceiptVerifier` public keys are current for all three stores.

---

## 🗃️ File Creation Checklist

New files to be created (does not exist yet):

- [ ] `src/core/TouchInput.ts`
- [ ] `src/entities/Alpha.ts`
- [ ] `src/core/PackManager.ts`
- [ ] `src/traps/TrapInventory.ts`
- [ ] `src/traps/VineSnare.ts`
- [ ] `src/traps/GlassSpikes.ts`
- [ ] `src/traps/Noisemaker.ts`
- [ ] `src/entities/Fortification.ts`
- [ ] `src/dungeons/DungeonSession.ts`
- [ ] `src/dungeons/BlightArtery.ts`
- [ ] `src/dungeons/StrainHeart.ts`
- [ ] `src/scenes/DungeonScene.ts`
- [ ] `src/ui/WeaversWatch.ts`
- [ ] `src/network/GunAdapter.ts`
- [ ] `src/network/CRDTManager.ts`
- [ ] `src/network/SessionManager.ts`
- [ ] `src/network/HandshakeClient.ts`
- [ ] `src/network/SteamSignaling.ts`
- [ ] `src/network/FirebaseSignaling.ts`
- [ ] `src/network/ReceiptGossip.ts`
- [ ] `src/network/ReceiptVerifier.ts`
- [ ] `src/platform/IPlatform.ts`
- [ ] `src/platform/WebPlatform.ts`
- [ ] `src/platform/SteamPlatform.ts`
- [ ] `src/platform/MobilePlatform.ts`
- [ ] `src/core/__tests__/SpiderBot.test.ts`
- [ ] `src/core/__tests__/PackManager.test.ts`
- [ ] `src/core/__tests__/StrainHeart.test.ts`
- [ ] `src/core/__tests__/ReceiptVerifier.test.ts`
- [ ] `src/core/__tests__/NetworkManager.test.ts`

Files to be significantly modified:

- [ ] `src/core/InputManager.ts` (Phase 1.1)
- [ ] `src/entities/SpiderBot.ts` (Phase 1.2)
- [ ] `src/entities/Player.ts` (Phase 1.3)
- [ ] `src/core/WorldState.ts` (Phase 1.4)
- [ ] `src/entities/Stalker.ts` (Phase 2.2)
- [ ] `src/network/NetworkManager.ts` → migrated to `GunAdapter.ts` (Phase 7.2)
- [ ] `src/scenes/MainScene.ts` (Phases 4, 5)
- [ ] `src/scenes/CombatScene.ts` (Phases 1, 3, 5)

Files to be **deleted** (deprecated):

- [ ] `src/entities/Squire.ts`
- [ ] `src/entities/WeepingMass.ts` *(verify not referenced before deleting)*
