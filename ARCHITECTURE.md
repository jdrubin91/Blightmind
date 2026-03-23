# Blightmind Architecture & Technical Reference

This document serves as a comprehensive "brain dump" of the Blightmind repository. It is designed to rapidly re-contextualize AI agents or new developers on the current state of the game, architectural patterns, and unique mechanics, preventing the need to re-read the entire source base.

---

## 🏗️ Core Stack
* **Engine:** Phaser 3
* **Language:** TypeScript
* **Bundler:** Vite
* **Persistence:** `localStorage` (via JSON serialization)

---

## 🗺️ Global State & Persistence

### `WorldState` (`src/core/WorldState.ts`)
The ultimate source of truth for the game data.
* **Grid:** Manages a `100x100` matrix of `TerritoryCell` objects.
* **Cells (`src/types/index.ts`):** Contain `row`, `col`, `owner` (HUMAN, BLIGHT, MOUNTAIN, WATER), `discovered` (Fog of War toggle), and `capturedAt`.
* **Telemetry:** Tracks cumulative damage dealt by the player (e.g., SLASH, PIERCE) to fuel the adaptive enemy resistance system.
* **Mechanics Handled:** `blightSurge()` (flips 3 HUMAN cells to BLIGHT as a death penalty), Inventory (supplies).

### `HostManager` (`src/core/HostManager.ts`)
* **Role:** Handles offline progression and schema migrations.
* **Offline Simulation:** When the game boots, it calculates time elapsed since last save and simulates the spread of the Blight across the grid mechanically.
* **Schema Migration:** Capable of resizing grids (e.g., 50x50 to 100x100) or initializing new properties (like the Fog of War `discovered` flag on legacy saves).

### `TelemetryBuffer` (`src/core/TelemetryBuffer.ts`)
* **Role:** Acts as a data-science layer. It calculates an evolving "Resistance Profile" for enemies. If the player spams a specific damage type, the Blightmind adapts and gives newly spawned enemies damage reduction against it.

---

## 🎬 Scene Lifecycle

The game relies on an **Additive Scene Architecture** to create seamless transitions between exploration and combat.

### `BootScene`
* Preloads assets (`child`, `spider_bot`, `stalker`, `tileset`).
* Instantiates `WorldState` and `HostManager`.
* Loads save data and executes offline Blight simulation before pushing to the `MainScene`.

### `MainScene` (Strategic Map / Infinite Horizon)
* **The World View:** A seamless 4400x4400 pixel physics world encompassing the 100x100 grid.
* **The Player:** The "Child with Scarf" acts as the physical cursor. The camera tracks them via `startFollow`.
* **Procedural Window Rendering:** To maintain 60 FPS, the `renderGrid()` method only draws a `15x15` window of cells centered on the *Camera Viewport* (`cam.scrollX / scrollY`), not the player position.
* **Fog of War:** Uses an 8-cell discovery radius. Undiscovered cells are blacked out. The global `Minimap` updates in real-time as new coordinates are logged.
* **Combat Transition:** Combat is triggered by clicking adjacent infected nodes. The `CombatScene` is launched *additively* (`this.scene.launch`). The strategic player is `setVisible(false)` and `setActive(false)` to prevent visual doubling.
* **Death Recovery:** Monitors `fragmentPos`. If a player dies, a physical red "Scarf Fragment" is spawned on the world map. Touching it triggers `player.recoverFragment()` to restore max HP.

### `CombatScene` (Tactical Overlay)
* **The Arena:** Triggers on top of `MainScene`. It enforces a pinned screen-space shroud (Alpha 0.6 Black/Grey) to dim the strategic map without cutting away from it.
* **Synchronization:** In the `update` loop, it forces the `MainScene`'s camera to match the `CombatScene`'s camera scroll, ensuring the background grid moves cleanly behind the fight.
* **Scaling Difficulty:** Enemy count and stats scale linearly based on the Euclidean distance from the center safe zone [50, 50].
* **Entity Spawning:** Instantiates the combat `Player` and `SpiderBot` at exact global coordinates matching the `MainScene`. Pulls enemies from the `EnemyPool`.

---

## 👾 Entity Ecosystem

### `Player` (The Child with Scarf)
* **Visual Health:** The player's health is not a UI bar. A dynamic Phaser Graphics polygon is drawn behind the player (`drawScarf()`). Its length physically shrinks relative to `health / currentMaxHealth`.
* **Hitbox System:** Uses an invisible, independent `Rectangle` offset by the player's current velocity vector to register attacks.
* **Blight Surge Death Logic:** At 0 HP, `onDeath` emits `player_death`. It permanently reduces `currentMaxHealth` by 20, hides the player, and signals the CombatScene to abort and penalize the world.

### `SpiderBot` (The Defensive Companion)
* **Role:** Replaced the legacy `Squire`.
* **Auto-Attack:** Fires an event targeting the nearest enemy on a cooldown.
* **Panic Stun (Mechanic):** Pressing `Spacebar` triggers an expanding 200px AOE radius. Any enemy inside has their `stun(duration)` method called. Operates on a strict 180,000ms (3 minute) cooldown, tracked on the combat HUD.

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
* **Attack:** `F` key / Mouse Left Click / Gamepad A
* **Panic Stun (SpiderBot):** `Spacebar` / Gamepad X
* **Interact:** `E` key / Gamepad B
* **Map Screen:** `M` key / Gamepad Start

9. **Continuous Testing:** All strategic and tactical logic (WorldState, Telemetry, Combat math) MUST have a corresponding `.test.ts` file in `src/core/__tests__`. Use `npm run test` to verify the state machines before pushing rendering changes.

---

## 🧪 Automated Testing Suite (`vitest`)

We use **Vitest** for modular, high-speed unit testing. Core logic is decoupled from Phaser’s canvas to allow for headless verification of game-critical systems.

### 1. Logic Isolation
*   **`WorldState.test.ts`**: Verifies grid generation, safe-zone offsets, and deterministic terrain noise.
*   **`TelemetryBuffer.test.ts`**: Validates the adaptive resistance curves and damage frequency logging.
*   **`CombatEngine.test.ts`**: Headless checking of high-lethality damage multipliers and collision math.

### 2. Mocking Guidelines
*   **Phaser Dependencies**: When testing classes that interact with the engine (like `InputManager`), use `vi.fn()` to mock the scene hierarchy.
*   **State Verification**: Tests should focus on state transitions (e.g., "threads" increasing after capture) rather than visual pixel correctness.
