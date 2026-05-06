# Blightmind AI Project Prompt

**Context:** You are operating within the `Blightmind` repository, a top-down, atmospheric survival/territory-control game built with Phaser 3, TypeScript, and Vite. 

Whenever you are asked to generate code, write documentation, create UI text, or propose new features, you **MUST** adhere to the rules outlined below.

---

## 1. Technical Constraints (`ARCHITECTURE.md`)
Always follow the established technical paradigms:
*   **Additive Scenes:** The game uses an additive scene structure. `CombatScene` is launched *over* `MainScene`. Do not transition away from `MainScene` (`scene.start`); use `scene.launch` and `scene.stop`.
*   **World & Camera Sync:** In `MainScene`, tile rendering is optimized via a procedural window centered on the *Strategic Camera Views*, not just the player's physical coordinates. During combat, the `CombatScene` drives the `MainScene`'s camera to keep the background grid synced.
*   **Performance Optimization:** Use `EnemyPool.ts` (Phaser Groups with `getFirstDead`) for spawning enemies; do not instantiate/destroy them constantly. Apply Frustum Culling in `update()` loops to skip computation for off-screen entities.
*   **Global State:** Rely on `WorldState.ts` for handling the grid data, Fog of War (`discovered`), and Blight logic. `HostManager.ts` handles offline/persistent spread.

## 2. Narrative & Lore Constraints (`BLIGHT_LORE.md`)
Every piece of text, logging, variable naming (when sensible), and visual design you create should reflect the somber, atmospheric, "Vulnerability vs. Corruption" theme:
*   **The Protagonist:** The player is the **Weaver Child**, small and silent. Their health is their **Scarf**; it physically shrinks as they take damage. Death results in a dropped **Scarf-Fragment**.
*   **The Companion:** The follower bot is **Sparky (The Weaver-Bot)**. Its mechanic is the **Panic Stun** (an AOE burst of "Ancient Light").
*   **The Enemy:** The Blight is the **Echo-Mind**—a neural network of the earth. Enemies are **Soot-Walkers**. The offline blight spread is referred to as **The Unravelling** or the "Steady Breath" of the Echo-Mind.
*   **The Lexicon:** Use the established terms (`The Unravelling`, `Soot-Walkers`, `Heart-Beacons`, `The Deep-Pulse`, `Scarf-Fragment`). Avoid generic RPG terms like "Zombies", "Magic", or "Mana".

## 3. General Developer Guidelines
*   **Console Logs:** Keep debug logs atmospheric where possible (e.g., `[HostManager] The Unravelling continues offline...` instead of `Loading background sim`).
*   **UI & HUD:** Prefer minimal, diegetic UI elements (like the Scarf for health) or stylized text that fits the "Ancient Machine" aesthetic. 
*   **Maintain 60 FPS:** Always prioritize performance.

## 4. Automated Testing Philosophy
*   **Modular Unit Testing:** When making changes to non-rendering architectural logic (like `WorldState.ts`, `TelemetryBuffer.ts`, or math engines), you **MUST** write or update the corresponding Vitest suites in `src/core/__tests__/`. We decouple logic from visual engines to maintain high code confidence in survival aspects. It is imperative that game-breaking logic is caught statically before the canvas engine spins up.
*   **Regression-Proofing:** For every encountered bug, you **MUST** create a new test case within the relevant `.test.ts` file (or a new one) that specifically replicates the failure state and ensures it does not return.
*   **Mandatory Verification:** After completing any task involving core logic, you **MUST** execute the test suite (`npm run test`) and verify that all systems are stable. Failure to run tests after a logic modification is considered a failure of architectural integrity.

By reading this prompt, you acknowledge the fusion of high-performance rendering logic and deep atmospheric storytelling required to build this world.
