# Blightmind — Tactical Medieval Combat

**Mission:** A 10×10 persistent world survival game where the environment reclaims territory when you sleep.

---

## Technical Stack
- **Engine**: Phaser.js (TypeScript/Vite)
- **Networking**: Playroom Kit (Stubbed for Host/Guest Sync)
- **Platform**: Multi-platform (Steam Deck, Mobile, Desktop)
- **Input**: Unified Controller API (WASD + Gamepad)

---

## Project Structure (For Data Scientists)

This project follows an **ECS-pattern (Entity Component System)** style for performance and clarity:

- `src/core/WorldState.ts`: The primary **Data Model**. It represents the 10x10 territory as a 2D matrix (Tensor) of ownership states.
- `src/core/HostManager.ts`: The **State Controller**. It calculates the offline drift:
    - **Simulation Equation**: `Cells_Reclaimed = Total_Offline_Time / 6.0`
    - It uses a **BFS Frontier Expansion** to identify which human-owned cells are most vulnerable to Blight reclamation.
- `src/core/TelemetryBuffer.ts`: The **Adaptive Learning Model**. It tracks the frequency of damage types (Categorical Data) and generates a resistance profile (Weights) for unit spawning.

---

## Getting Started

1. **Install Dependencies**:
   ```bash
   npm install
   ```

2. **Run Development Server**:
   ```bash
   npm run dev
   ```

3. **Deploy (Production Build)**:
   ```bash
   npm run build
   ```

---

## Combat Simulation
- **Movement**: Normalized 8-directional vectors.
- **Hitboxes**: AABB (Axis-Aligned Bounding Box) overlap detection.
- **Adaptive Resistance**: The `Stalker` units use the `TelemetryBuffer` to calculate a `Final_Damage = Base_Damage * (1 - Resistance)`. 
    - The more you use a specific tactic (e.g., Slash), the higher the Blight's resistance to it becomes.

---

## Dev Logs & Persistence
- The game state is saved automatically to **Local Persistence** (LocalStorage) upon every cell capture.
- When the game reboots, the `HostManager` calculates the time delta and simulates the offline world-state drift.