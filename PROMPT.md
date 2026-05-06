# Blightmind AI Project Prompt

**Context:** You are operating within the `Blightmind` repository, a top-down, atmospheric survival/territory-control game built with Phaser 3, TypeScript, and Vite. 

Whenever you are asked to generate code, write documentation, create UI text, or propose new features, you **MUST** adhere to the rules outlined below.

---

## 1. Technical Constraints (`ARCHITECTURE.md`)
Always follow the established technical paradigms:
*   **Additive Scenes:** The game uses an additive scene structure. `CombatScene` is launched *over* `MainScene`. Do not transition away from `MainScene` (`scene.start`); use `scene.launch` and `scene.stop`.
*   **World & Camera Sync:** In `MainScene`, tile rendering is optimized via a procedural window centered on the *Strategic Camera Views*, not just the player's physical coordinates. During combat, the `CombatScene` drives the `MainScene`'s camera to keep the background grid synced.
*   **Performance Optimization:** Use `EnemyPool.ts` (Phaser Groups with `getFirstDead`) for spawning enemies; do not instantiate/destroy them constantly. Apply Frustum Culling in `update()` loops to skip computation for off-screen entities.
*   **Global State:** Rely on `WorldState.ts` for handling the grid data (100x100), Fog of War (`discovered`), and Blight logic. `HostManager.ts` handles offline/persistent spread and "Master Save Holder" negotiation via GitHub API.
*   **Multiplayer & Networking:**
    * **Decentralized First:** Use **Gun.js** for P2P data syncing. No central game server is permitted.
    * **Consistency:** Use **CRDT** patterns for world deltas and trap placement.
    * **Zero-Cost Scaling:** Utilize Steam Matchmaking for PC and Firebase (Free Tier) or PeerJS for Mobile signaling.
    * **Trust Model:** The "Master Save Holder" is the soft authority for contested states (enemy health, boss vessels).

## 2. Narrative & Lore Constraints (`BLIGHT_LORE.md`)
Every piece of text, logging, variable naming (when sensible), and visual design you create should reflect the somber, atmospheric, "Vulnerability vs. Corruption" theme:
*   **The Protagonist:** The player is the **Weaver Child**, small and silent. Their health is their **Scarf**; it physically shrinks as they take damage. Death results in a dropped **Scarf-Fragment**.
*   **The Companion:** The follower bot is **Sparky (The Weaver-Bot)**. Its mechanic is the **Panic Stun** (a **passive**, automatic AOE burst of "Ancient Light" triggered before lethal damage).
*   **The Enemy:** The Blight is the **Echo-Mind**—a neural network of the earth. Enemies are **Soot-Walkers**, led by **Alphas**. The offline blight spread is referred to as **The Unravelling** or the "Steady Breath" of the Echo-Mind.
*   **Neural Skills**: These are temporary buffs (lost upon death). Any death logic **MUST** reset the Weaver's Neural Skills.
*   **The Lexicon:** Use terms like `The Unravelling`, `Soot-Walkers`, `Alphas`, `Heart-Beacons`, `Blight Night`, `Heart-Stone`, and `Weaver's Watch`. Avoid generic RPG terms.

## 3. General Developer Guidelines
*   **Console Logs:** Keep debug logs atmospheric where possible (e.g., `[HostManager] The Unravelling continues offline...`).
*   **UI & HUD:** Prefer minimal, diegetic UI elements. The primary UI for settings and companion control is the **Weaver's Watch**.
*   **Cross-Platform Input:** Support WASD, Gamepads, and **Touch Regions/Joysticks** for mobile. Abstract input through `InputManager.ts`.
*   **Zero-Cost Infrastructure:** Never propose features that require a paid backend (e.g., dedicated servers, paid DBs). Use P2P gossip and signed receipt verification for IAP/Skins.

## 4. Automated Testing Philosophy
*   **Modular Unit Testing:** When making changes to non-rendering architectural logic (like `WorldState.ts`, `TelemetryBuffer.ts`, or math engines), you **MUST** write or update the corresponding Vitest suites in `src/core/__tests__/`. We decouple logic from visual engines to maintain high code confidence in survival aspects. It is imperative that game-breaking logic is caught statically before the canvas engine spins up.
*   **Regression-Proofing:** For every encountered bug, you **MUST** create a new test case within the relevant `.test.ts` file (or a new one) that specifically replicates the failure state and ensures it does not return.
*   **Mandatory Verification:** After completing any task involving core logic, you **MUST** execute the test suite (`npm run test`) and verify that all systems are stable. Failure to run tests after a logic modification is considered a failure of architectural integrity.

By reading this prompt, you acknowledge the fusion of high-performance rendering logic and deep atmospheric storytelling required to build this world.
