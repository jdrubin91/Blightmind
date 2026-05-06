# Blightmind — Survival Attrition

**Mission:** A 100×100 persistent world survival game. A zero-infrastructure-cost, cross-platform (Steam/iOS/Android) experience featuring 1–16 player P2P multiplayer.

---

## Technical Stack
- **Engine**: Phaser.js (TypeScript/Vite)
- **Networking**: Gun.js (P2P State Sync) + CRDT
- **Discovery**: Steam Matchmaking (PC) / Firebase Free Tier (Mobile)
- **Platform**: Steam, iOS, Android
- **Input**: Unified Controller & Touch API (WASD + Gamepad + Touch)

---

## Project Structure (For Data Scientists)

This project follows an **ECS-pattern (Entity Component System)** style for performance and clarity:

- `src/core/WorldState.ts`: The primary **Data Model**. It represents the 100x100 territory as a 2D matrix (Tensor) of ownership states.
- `src/core/HostManager.ts`: The **State Controller**. It handles offline drift and Master Save Holder negotiation via GitHub API.
- `src/core/TelemetryBuffer.ts`: The **Adaptive Learning Model**. Tracks damage frequency and generates enemy resistance profiles.
- `src/network/`: The **Decentralized Sync Layer**. Manages Gun.js peers and CRDT conflict resolution.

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
- The game state is synced via **Gun.js** using CRDTs to ensure P2P consistency.
- **Local Persistence** (LocalStorage) acts as a high-speed local cache and fallback for offline play.
- When the game reboots, the `HostManager` calculates the time delta and simulates the offline world-state drift.