# Blightmind — Survival Attrition (V2.0 Web Vertical Slice)

**A persistent 100×100 territory survival-attrition game set in overgrown modern ruins.** Play as **The Weaver** alongside **Sparky** (your weathered-brass Weaver-Bot), hunt adaptive **Soot-Walker** packs, fortify **Hollow Haven** around the **Heart-Stone**, descend into **Blight Arteries** to shatter the **Strain Heart**, and hold the line through **Blight Night**.

- **Play Live (GitHub Pages):** [https://jdrubin91.github.io/Blightmind/](https://jdrubin91.github.io/Blightmind/)
- **Mobile Touch Preview:** Append `?touch=1` (e.g., `?touch=1` or `http://localhost:5173/?touch=1`)
- **Debug Mode:** Append `?debug=1` for live telemetry HUD & developer hotkeys

> **Current Milestone:** Single-Player Web Vertical Slice V2.0 (see [VERTICAL_SLICE_PLAN.md](VERTICAL_SLICE_PLAN.md)). Phase 10 multiplayer mesh (Gun.js/CRDT) and native wrappers (Capacitor/Steam) remain scaffolded and deferred.

---

## Core Vertical Slice Features

- **100×100 Persistent Overworld**: Real-time territory reclamation, fog-of-war discovery, Heart-Beacon forward outposts (50 Threads, radius 3), finite Blight population, and bounded offline drift (`<= 8` cells, zero offline Heart-Stone damage).
- **Loom-Bow & Adaptive Combat**: Charged White-Root arrows (30 dmg + knockback), Tracking Arrows (+25% vulnerability + 10-minute Map Table heat zones + Sparky 300px proximity ping), and 3 deployable field traps (`Vine-Snare`, `Glass-Spikes`, `Noisemaker`).
- **The Echo-Mind**: Tracks your damage mix and adapts resistance up to a 35% cap, telegraphed on HUD and inside the Weaver's Watch.
- **Blight Arteries & Strain Heart Boss**: Multi-room procedural dungeons with sealed membrane corridors, Sparky pressure-plate puzzle, solo stealth crawlspace bypass, White-Root sanctuary node, and 3-vessel Strain Heart boss encounters with checkpoint persistence.
- **Hollow Haven & Blight Night**: Perimeter fortifications (`Wall`, `Sentry Turret`, `Spike Pit`, `Pit`), gameplay-driven Dusk Threat -> 4-minute Hollow Haven prep countdown -> 3-wave siege with Signal-Alpha armor auras, Soft Game Over, and Base Reclaim dungeon.
- **Weaver's Watch & Diegetic Audio**: 5-tab weathered-brass pocket watch (`Sparky`, `Traps & Arrows`, `Map Table`, `Upgrades`, `Sanctuary & Log`), pause/settings modal (`ESC`), and procedural WebAudio SFX + 60 bpm Deep-Pulse heartbeat.

---

## Technical Stack

- **Engine**: Phaser 3 (TypeScript `strict: true`, Vite 5 with vendor chunk splitting)
- **Viewport**: 1280×720 FIT, native pixel art (`pixelArt: true`, `roundPixels: true`)
- **Persistence**: LocalStorage autosave + backwards-compatible V1.2 schema migration via `HostManager`
- **Testing**: Vitest (`npm run check` = `tsc --noEmit && vitest run`)

---

## Controls

| Action | Keyboard / Mouse | Gamepad | Mobile Touch (`?touch=1`) |
| :--- | :--- | :--- | :--- |
| **Movement** | `W` / `A` / `S` / `D` | Left Stick | Left Virtual Stick |
| **Aim** | Mouse Cursor | Right Stick / Move Dir | Right Virtual Stick |
| **Draw / Fire Loom-Bow** | Hold Left Click / `F` | Right Trigger / `A` | Right Stick Hold & Release |
| **Switch Arrow** | `Q` / Mouse Wheel | `Y` / D-Pad Up | `Q` Arc Button |
| **Dodge Roll** | `Space` | `B` | `DODGE` Arc Button |
| **Interact / Place Sparky** | `E` | `X` | `E` Arc Button |
| **Select / Deploy Trap** | `1` / `2` / `3` + `T` | D-Pad + LB | `TRAP` Arc Button |
| **Weaver's Watch (5 Tabs)** | `Tab` (`1–5` / `←→` tabs) | Select / View | `WATCH` Button |
| **Pause / Settings** | `ESC` (or `[SETTINGS]` HUD button) | Start | `[SETTINGS]` Button |
| **Hollow Haven Perimeter Build** | `Z` Wall, `X` Sentry, `C` Spikes, `V` Pit, `B` Repair | — | — |
| **Base Shortcuts** | `R` Restock Traps, `U` Watch Upgrades | — | — |

---

## Developer Hotkeys (`?debug=1`)

Launch with `?debug=1` (e.g., `http://localhost:5173/?debug=1`) to enable the diagnostic HUD footer and developer hotkeys:

| Key | Action | Scope |
| :--- | :--- | :--- |
| `F1` | Trigger Blight Night (30s fast prep countdown) | Overworld (`MainScene`) |
| `F2` | Grant +500 Threads | Overworld & Dungeon |
| `F3` | Reveal Full 100×100 Map | Overworld (`MainScene`) |
| `F4` | Toggle Weaver God Mode | Overworld & Dungeon |
| `F5` | Teleport to Nearest Unpurified Artery | Overworld (`MainScene`) |
| `F6` | Clear Visible / Active Dungeon Enemies | Overworld & Dungeon |
| `F9` | Wipe LocalStorage Save & Reload | Global |

---

## Art & Audio Pipeline

- **Art Direction**: Curated 48–64 color Style Board v2 palette harmonized with `map.png`, modern overgrown ruins + weathered-brass Old Engineer tech (see [ART_ASSET_PLAN.md](ART_ASSET_PLAN.md) and [BLIGHT_LORE.md](BLIGHT_LORE.md)).
- **Python Art Pipeline (`tools/art/`)**: `.venv/bin/python tools/art/<script>.py` + sprite QA validator `qa_sheet.py`.
- **Audio Runtime**: WebAudio procedural SFX + ambient stems + 60 bpm Deep-Pulse wired in `src/systems/AudioSystem.ts`.

---

## Local Development & Packaging

1. **Install Dependencies**:
   ```bash
   npm install
   ```

2. **Typecheck & Run Full Test Suite**:
   ```bash
   npm run check        # Runs tsc --noEmit && vitest run
   ```

3. **Run Local Dev Server**:
   ```bash
   npm run dev          # http://localhost:5173/
   ```

4. **Production Build**:
   ```bash
   npm run build        # Outputs dist/ with vendor-phaser chunk split
   ```

5. **Package itch.io HTML5 Zip**:
   ```bash
   npm run package:itch # Builds dist/ -> release/blightmind-vertical-slice-web.zip (index.html at root)
   ```
