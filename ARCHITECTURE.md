# Blightmind Architecture & Technical Reference

This document serves as a comprehensive "brain dump" of the Blightmind repository. It is designed to rapidly re-contextualize AI agents or new developers on the current state of the game, architectural patterns, and unique mechanics, preventing the need to re-read the entire source base.

---

## 🏗️ Core Stack
* **Engine:** Phaser 3
* **Language:** TypeScript
* **Bundler:** Vite
* **Persistence:** Gun.js + LocalStorage (Fallback/Seed)
* **Networking:** Gun.js P2P Mesh
* **Cross-Platform:** Capacitor (iOS/Android) + Electron (Steam)

---

## 🗺️ Global State & Persistence

### `WorldState` (`src/core/WorldState.ts`)
The ultimate source of truth for the game data.
* **Grid:** Manages a `100x100` matrix of `TerritoryCell` objects.
* **Cells (`src/types/index.ts`):** Contain `row`, `col`, `owner` (HUMAN, BLIGHT, MOUNTAIN, WATER), `discovered` (Fog of War toggle), and `capturedAt`.
* **Telemetry:** Tracks cumulative damage dealt by the player (e.g., SLASH, PIERCE) to fuel the adaptive enemy resistance system.
* **Mechanics Handled:** `blightSurge()` (flips 3 HUMAN cells to BLIGHT as a death penalty), Inventory (supplies).

### `HostManager` (`src/core/HostManager.ts`)
* **Role:** Handles offline progression, "Master Save Holder" negotiation, and session authority.
* **Master Negotiation**: Uses the GitHub API as a global handshake anchor to determine which peer holds the most authoritative world state.
* **Offline Simulation:** Calculates time elapsed since last save and simulates the spread of the Blight.

### `TelemetryBuffer` (`src/core/TelemetryBuffer.ts`)
* **Role:** Acts as a data-science layer. It calculates an evolving "Resistance Profile" for enemies. If the player spams a specific damage type, the Blightmind adapts and gives newly spawned enemies damage reduction against it.

---

## 🎬 Scene Lifecycle & Scene Rules

The game uses a **Persistent Overworld + Additive Scene Architecture** (see [VERTICAL_SLICE_PLAN.md](file:///Users/jrubin/Repositories/Blightmind/VERTICAL_SLICE_PLAN.md) §4). Legacy scenes (`CombatScene`, `NexusScene`) have been retired in favor of direct overworld combat and dedicated `DungeonScene` runs.

### Scene Hierarchy:
* **`BootScene`**: Minimal bootstrapper. Loads initial loading-bar asset and font, then boots `PreloadScene`.
* **`PreloadScene`**: Loads the master `AssetManifest` with a graphical progress bar, initializes global animations, restores saved game state via `HostManager`, and boots `TitleScene`.
* **`TitleScene`**: Main menu for New Weave, Continue (enabled if save exists), and Settings.
* **`MainScene` (Overworld)**:
  * Persistent overworld encompassing the 100×100 territory grid.
  * Never `scene.start`-ed away from after game start.
  * Real-time direct combat with Stalkers, Alphas, and Blight packs.
  * When entering a Blight Artery dungeon, `MainScene` is paused (`scene.pause()`) and its camera hidden (`cameras.main.setVisible(false)`), then resumed when the dungeon concludes.
* **`HudScene` (Always-On Overlay)**:
  * Launched additively alongside `MainScene` at native 1x zoom for razor-sharp typography.
  * Displays Scarf Health, selected arrow type and charges, draw reticle charge arc, trap quick-slots, Sparky status, and contextual interaction prompts.
  * Reads state reactively via `this.game.events`; never owns game simulation logic.
* **`DungeonScene` (Blight Arteries & Base Reclaim)**:
  * Tilemap-based Artery crawl culminating in the multi-vessel **Strain Heart** boss encounter.
  * Launched additively over `MainScene`.
  * Also serves as the base-reclaim arena during a Heart-Stone Soft Game Over.
* **`WeaversWatch`**:
  * Modal interface for companion upgrades, trap fabrication, map telemetry, and Neural Skill management.
  * Pauses `MainScene` physics when opened; cleanly resumes on close.
* **`EndingScene`**:
  * Epilogue, run metrics, and transition back to title or free roam once all 3 Arteries are cleansed.

### 📐 Scene Rules & Cross-Scene Communication
1. **No `scene.start` Destroy Transitions**: `MainScene` maintains overworld state and is never destroyed during gameplay.
2. **Standardized Event Bus**: All cross-scene and decoupling communication must use `this.game.events` with string constants declared in [Events.ts](file:///Users/jrubin/Repositories/Blightmind/src/config/Events.ts). Ad-hoc event string literals are forbidden.
3. **Decoupled Systems Architecture**: Complex mechanics are encapsulated in discrete systems in `src/systems/`:
   * `CombatSystem`: Arrow↔enemy overlaps, damage application, telemetry, panic stun, Sparky targeting.
   * `ProjectileSystem`: Pooled Damage and Tracking arrows, trajectory physics, and particle trails.
   * `AwarenessSystem`: Vision cones, noise traps, stealth radii, and Silent Thread detection.
   * `SpawnSystem`: Pack spawning strictly tethered to the finite Blight population.
   * `TerritorySystem`: Cell reclamation on pack defeat, periodic unravelling ticks, and beacon shielding.
   * `BlightNightSystem`: Weekly / accelerated siege waves, horde pathing to Heart-Stone, and fortifications.
   * `LootSystem`: Resource drops, thread harvesting, and Sparky retrieval tasks.
   * `SaveSystem`: Thin persistence wrapper over `HostManager` with autosave cadence.
   * `AudioSystem`: Atmospheric soundscapes and feedback SFX with unified volume control.

---

## 👾 Entity Ecosystem

* **Blight Surge Death Logic:** At 0 HP, `onDeath` emits `player_death`. It permanently reduces `currentMaxHealth` by 20, **clears all Neural Skills**, hides the player, and signals the CombatScene to abort and penalize the world.

### `Weaver Mechanics`
* **Dodge Roll**: Uses a "feel-based" cooldown with no UI icon. Over-use triggers a "stumble" animation, leaving the Weaver vulnerable.
* **Neural Skills**: Temporary buffs (Momentum, Silent Thread) that are lost upon death.
* **The Bow**: Infinite ammo, high draw-time. Fires Tracking Arrows that "tag" enemies for Sparky and the Map Table.

### `SpiderBot` (The Defensive Companion)
* **Role:** Replaced the legacy `Squire`. Managed via the **Weaver's Watch**.
* **Auto-Attack:** Fires an event targeting the nearest enemy on a cooldown.
* **Active Looting**: Physically detaches to gather resources (wood, metal, stone) based on filters.
* **Panic Stun (Passive Guardian):** 
    * **Trigger**: Automatically fires exactly before the Weaver takes lethal damage.
    * **Proximity Rule**: Guaranteed protection only when Sparky is on the Weaver's back or within close proximity.
    * **Effect**: Grants 1.5x Movement Speed multiplier to facilitate escape.
    * **Cooldown**: Strict **4-hour real-time cooldown**, tracked via absolute UTC timestamps.
    * **Restriction**: Automatically disabled during Boss encounters.
* **Permanent Upgrades**: Inherited across deaths (Leg Servos, Capacitor Tweak, Deep-Scan).

### `Stalker` (The Adaptive Enemy)
* **Predictive AI:** Does *not* move directly towards the player. Uses `predictivePathing()` to read the player's `body.velocity` and plots an intercept course 1.0 seconds ahead of the player's trajectory.
* **Frustum Culling:** Skips all complex AI and tracking logic if they are currently outside of the camera's viewport, heavily optimizing large mob encounters.
* **Stun State:** Bypasses all updates and physics while `isStunned == true`.

### `EnemyPool` (Performance Optimizer)
* Pre-allocates 100 Stalkers on memory boot.
* Uses `getFirstDead(false)` to recycle enemies rather than instantiating/destroying them, eliminating Javascript Garbage Collection micro-stutters during high-density wave clears.

---

## ⌨️ Controls & Input (`InputManager.ts`)

Centralizes all control schemes into a unified `InputState` polled continuously by entities.

* **Movement:** WASD / Gamepad Left Stick
* **Attack/Bow:** `F` key (Hold for Draw) / Mouse Left Click / Gamepad A
* **Interact:** `E` key / Gamepad B / Tap (Contextual)
* **Weaver's Watch:** `Tab` key / Gamepad Select / Watch Icon (Mobile)
* **Map Screen:** `M` key / Gamepad Start / Map Button (Mobile)

---

## 🛰️ Networking & Zero-Cost Infrastructure

### P2P Mesh (Gun.js)
The game uses a serverless architecture where each 1–16 player session forms an isolated P2P mesh.
* **Signaling**: Steam Matchmaking API (Steam) or Firebase Free Tier (Mobile) is used to exchange SDP packets and bootstrap the Gun.js mesh.
* **CRDT Consistency**: State changes (territory capture, trap placement) are modeled as CRDT deltas to ensure eventual consistency without a central server.
* **Aesthetic Verification**: Player skins are validated by gossiping signed store receipts (Apple/Google/Steam) over the mesh for local verification.

---

## 🏰 Base & Blight Night

### The Heart-Stone
The central core located in Hollow Haven. Its destruction triggers a **Soft Game Over**.
* **Soft Game Over**: Players respawn at random map edges and must "crawl" back to reclaim their corrupted sanctuary.

### Blight Night (Gameplay-Driven Siege)
A siege triggered by purifying Blight Arteries (per CEO decisions D12/D13; no Friday UTC offline destruction).
* **Trigger**: Purifying a Blight Artery puts the world into Dusk Threat and begins a 3–5 minute prep countdown once the Weaver returns near Hollow Haven.
* **Mechanics**: A sluggish horde siege where walls, turrets, and kiting defend Hollow Haven. **Difficulty scales with world age**, not player count.
* **Rewards**: Signal-Alphas drop **Pure Scarf-Thread** during the siege.

---

## 🪤 Attrition & Trap System
* **Inventory**: Fixed 1x slot for Vine-Snare, Glass-Spike, and Noisemaker.
* **Persistence**: Traps cause permanent debuffs (slows, damage) to finite Blight packs, enabling long-term attrition strategies.

---

## 🩸 Dungeons (Blight Arteries)
* **Organic Scaling**: Solo players gain access to crawlspaces; squads require synchronized trigger activation.
* **The Strain Heart (Boss)**: Segmented health vessels create permanent checkpoints. Vessels regenerate 5%/hour when players are not engaged.
    * **Escalation**: The boss **mutates** with every broken vessel, gaining speed, new attacks, or "Blight-Fog" abilities.

## 🧪 Automated Testing Suite (`vitest`)

We use **Vitest** for modular, high-speed unit testing. Core logic is decoupled from Phaser’s canvas to allow for headless verification of game-critical systems.

### 1. Logic Isolation
*   **`WorldState.test.ts`**: Verifies grid generation, safe-zone offsets, and deterministic terrain noise.
*   **`TelemetryBuffer.test.ts`**: Validates the adaptive resistance curves and damage frequency logging.
*   **`CombatEngine.test.ts`**: Headless checking of high-lethality damage multipliers and collision math.

### 2. Mocking Guidelines
*   **Phaser Dependencies**: When testing classes that interact with the engine (like `InputManager`), use `vi.fn()` to mock the scene hierarchy.
*   **State Verification**: Tests should focus on state transitions (e.g., "threads" increasing after capture) rather than visual pixel correctness.
