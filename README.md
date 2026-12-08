# Blightmind — Survival Attrition

**Mission:** A 100×100 persistent world survival game set in overgrown modern ruins. An atmospheric blend of real-time attrition combat, territorial reclamation, and defensive base management against the adaptive Blightmind.

> **Current Milestone:** Single-Player Web Vertical Slice (see [VERTICAL_SLICE_PLAN.md](file:///Users/jrubin/Repositories/Blightmind/VERTICAL_SLICE_PLAN.md)). Multiplayer mesh (Gun.js/CRDT) and native wrapping (Capacitor/Steam) are architected and deferred to Phase 10.

---

## Technical Stack
- **Engine**: Phaser 3 (TypeScript / Vite)
- **Viewport**: 1280×720 FIT, Pixel Art mode (`pixelArt: true`, `roundPixels: true`)
- **Persistence**: LocalStorage with automatic periodic autosave & offline drift simulation via `HostManager`
- **Networking (Planned Phase 10)**: Gun.js (P2P State Sync) + CRDT mesh
- **Testing**: Vitest (`npx vitest run`) + TypeScript (`npm run typecheck`)

---

## 🎮 Controls

| Action | Keyboard / Mouse | Gamepad | Mobile Touch |
| :--- | :--- | :--- | :--- |
| **Movement** | `W` / `A` / `S` / `D` | Left Thumbstick | Virtual Joystick |
| **Aim** | Mouse Cursor | Right Thumbstick / Move Dir | Aim Vector |
| **Draw / Fire Bow** | Left Mouse Button (Hold) / `F` | Right Trigger / `A` Button | Fire Button (Hold) |
| **Switch Arrow** | `Q` / Mouse Scroll | `Y` Button / D-Pad Up | Ammo Switcher Icon |
| **Dodge Roll** | `Space` | `B` Button | Dodge Button |
| **Interact** | `E` (Contextual prompt) | `X` Button | Tap Context Prompt |
| **Quick Trap 1 (Vine-Snare)** | `1` | D-Pad Left | Trap Slot 1 |
| **Quick Trap 2 (Glass-Spikes)** | `2` | D-Pad Down | Trap Slot 2 |
| **Quick Trap 3 (Noisemaker)** | `3` | D-Pad Right | Trap Slot 3 |
| **Weaver's Watch** | `Tab` / `ESC` | View / Select Button | Watch Icon |
| **Map Screen** | `M` | Menu / Start Button | Map Icon |

---

## 🛠️ Developer Hotkeys & Debug Mode

Launch the web build with `?debug=1` query parameter (e.g. `http://localhost:5173/?debug=1`) to enable cheat shortcuts and diagnostics:

| Key | Debug Action | Description |
| :--- | :--- | :--- |
| `F1` | **+100 Pure Thread** | Adds 100 thread supplies to inventory |
| `F2` | **+50 All Traps** | Refills all 3 trap types to 50 |
| `F3` | **Purify Artery** | Immediately purifies current Artery / cleanses tunnel |
| `F4` | **Trigger Blight Night** | Immediately forces the weekly Blight Night horde siege |
| `F5` | **Toggle Godmode** | Weaver becomes invulnerable to all damage |
| `F6` | **Cycle Teleport** | Teleports player between Base `[50, 50]` and the 3 Arteries |
| `F9` | **Toggle Overlay** | Shows live diagnostics (FPS, population, camera pos, state) |

---

## 🎨 Art & Audio Pipeline

- **Art Direction**: 32-color curated palette, post-apocalyptic modern ruins with overgrown flora and Old Engineer technology.
- **Master Art Plan**: See [ART_ASSET_PLAN.md](file:///Users/jrubin/Repositories/Blightmind/ART_ASSET_PLAN.md) for color palettes, prompt recipes, and the P1–P3 asset manifest.
- **Python Art Tools**: Located in `tools/art/`:
  - `remove_background.py`: Chroma-key & alpha cleanup for raw generator outputs.
  - `quantize_palette.py`: Strict color quantization against the canonical palette.

---

## 🚀 Getting Started

1. **Install Dependencies**:
   ```bash
   npm install
   ```

2. **Run Quality Verification (Headless)**:
   ```bash
   npm run check       # Runs typecheck (tsc) + vitest run
   ```

3. **Run Local Dev Server**:
   ```bash
   npm run dev
   ```

4. **Production Build**:
   ```bash
   npm run build
   ```