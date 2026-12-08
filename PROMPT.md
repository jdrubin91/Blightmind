# Blightmind AI Project Prompt

**Context:** You are operating within the `Blightmind` repository, a top-down, atmospheric survival/territory-control game built with Phaser 3, TypeScript, and Vite.

Whenever you are asked to generate code, write documentation, create UI text, or propose new features, you **MUST** adhere to the rules outlined below.

**Mandatory Reading:** Before writing or changing any code, read [VERTICAL_SLICE_PLAN.md](file:///Users/jrubin/Repositories/Blightmind/VERTICAL_SLICE_PLAN.md) and [ART_ASSET_PLAN.md](file:///Users/jrubin/Repositories/Blightmind/ART_ASSET_PLAN.md).

---

## 1. Technical Constraints (`ARCHITECTURE.md` & `VERTICAL_SLICE_PLAN.md`)
Always follow the established technical paradigms:
*   **Scene Rules:** `MainScene` is persistent after boot. Dungeons run via `scene.launch('DungeonScene')` while `MainScene` is paused and hidden (`cameras.main.setVisible(false)`); on exit, `scene.stop('DungeonScene')` and `scene.resume('MainScene')`. `HudScene` runs alongside gameplay and never owns game logic. Cross-scene communication uses `this.game.events` with string constants from `src/config/Events.ts`.
*   **World & Camera Sync:** In `MainScene`, tile rendering is optimized via a procedural window centered on the *Strategic Camera Views*, not just the player's physical coordinates. `renderGrid()` only redraws when the center cell or territory state changes.
*   **Performance Optimization:** Use object pooling (`EnemyPool.ts`, `ProjectileSystem.ts`) rather than instantiating/destroying entities continuously. Apply distance-based LOD checks in `update()` loops to throttle off-screen computation without freezing state.
*   **Centralized Configuration:** All numbers, balance values, speeds, and damage values live in `src/config/GameConfig.ts`. Never hardcode magic numbers into classes.
*   **Global State:** Rely on `WorldState.ts` for handling the grid data (100x100), Fog of War (`discovered`), territory ownership, and Blight logic. `HostManager.ts` handles persistence, offline/persistent spread, and save state migrations.

## 2. Narrative & Lore Constraints (`BLIGHT_LORE.md`)
Every piece of text, logging, variable naming (when sensible), and visual design you create should reflect the somber, atmospheric, "Vulnerability vs. Corruption" theme in a ruined modern world with Old Engineer technology:
*   **The Protagonist:** The player is the **Weaver Child**, small and silent. Their health is their **Scarf**; it physically shrinks and desaturates as they take damage. Death results in a dropped **Scarf-Fragment**.
*   **The Companion:** The follower bot is **Sparky (The Weaver-Bot)**. Its mechanic is the **Panic Stun** (a **passive**, automatic AOE burst of "Ancient Light" triggered before lethal damage, with a 4-hour real-time cooldown).
*   **The Enemy:** The Blight is the **Echo-Mind**—a neural network of the earth. Enemies are **Soot-Walkers**, led by **Alphas**. The offline blight spread is referred to as **The Unravelling** or the "Steady Breath" of the Echo-Mind.
*   **Neural Skills**: These are temporary buffs (lost upon death). Any death logic **MUST** reset the Weaver's Neural Skills.
*   **The Lexicon:** Use terms like `The Unravelling`, `Soot-Walkers`, `Alphas`, `Heart-Beacons`, `Blight Night`, `Heart-Stone`, and `Weaver's Watch`. Avoid generic fantasy RPG terms.

## 3. General Developer Guidelines
*   **Console Logs:** Keep debug logs atmospheric where possible (e.g., `[HostManager] The Unravelling continues offline...`).
*   **UI & HUD:** Prefer minimal, diegetic UI elements. The primary UI for settings and companion control is the **Weaver's Watch**.
*   **Cross-Platform Input:** Support WASD/Mouse, Gamepads, and Touch virtual controls. Abstract input through `InputManager.ts`.
*   **Single-Player Slice First:** Prioritize a rock-solid single-player vertical slice before expanding multiplayer networking.

## 4. Automated Testing Philosophy
*   **Modular Unit Testing:** When making changes to architectural logic (like `WorldState.ts`, `TelemetryBuffer.ts`, or math engines), you **MUST** write or update the corresponding Vitest suites in `src/core/__tests__/`. We decouple logic from visual engines to maintain high code confidence in survival aspects. It is imperative that game-breaking logic is caught statically before the canvas engine spins up.
*   **Regression-Proofing:** For every encountered bug, you **MUST** create a new test case within the relevant `.test.ts` file (or a new one) that specifically replicates the failure state and ensures it does not return.
*   **Mandatory Verification:** After completing any task involving core logic, you **MUST** execute the test suite (`npx vitest run`) and typecheck (`npx tsc --noEmit`). Verify that all systems are stable. NOTE: Never run `npm run test` directly, as it runs vitest in watch mode and will hang autonomous execution.

By reading this prompt, you acknowledge the fusion of high-performance rendering logic and deep atmospheric storytelling required to build this world.
