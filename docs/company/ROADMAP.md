# Blightmind Studio Roadmap — V3.0 "Real Game" Reboot

> **Source of Truth**: Full reboot post-mortem & architecture live in [V3_REBOOT_PLAN.md](file:///Users/jrubin/Repositories/Blightmind/docs/company/V3_REBOOT_PLAN.md). Quality & anti-cheat gates live in [QA_RUBRIC.md](file:///Users/jrubin/Repositories/Blightmind/docs/company/QA_RUBRIC.md).
> **Status (`2027-01-01`)**: **ACTIVE — `V3-M1` DONE (`100%`) · `V3-M2` DONE (`100%`) · `V3-M3` DONE (`100%`) → `V3-M4` IN PROGRESS (`25%`)** (Full studio execution autonomy active under `D25` + `D26`: `art-ux-director` owns internal visual/audio sign-off; `game-director` + `qa-playtest-lead` advance `V3-M1 → V3-M6` continuously toward a finished, high-craft playable product).

---

## V2.0 Salvaged Foundation (Engine, Palette, Art & Audio Assets Kept)

- **Kept & Reused**: TypeScript + Phaser 3 + Vite 5 + Vitest 4 (`399` current tests) + GitHub Pages CI, Master Palette v2 (`64c`), approved sprites (`weaver_*`, `bow_overlay`, `sparky`, `heart_stone`, `beacon`, `tunnel_mouth`, `strain_heart`, `vessel`, `dungeon_tiles` `32×32`, `ui/*`, `Pixelify Sans`), `AudioSystem.ts` + 33 DSP SFX WAVs, and `GameFeel.ts`.
- **Permanently Scrapped**: `map.png` stretched overworld, `100×100` grid cells, bright yellow/cyan debug squares, floating world text labels, uncollided legacy bushes, mindless seek-and-collide `Stalker` AI, dodge-stumble lock, and spreadsheet Watch/fortification timers.

---

## Active V3.0 "Real Game" Milestones (`D25` + `D26` Full Autonomous Execution)

### V3-M1: The 2-Minute Fun Gate (Handcrafted Courtyard + Core Combat Proof)
- **Owner**: `art-ux-director` + `lead-engineer` | **Gate**: Internal Studio Gate (`art-ux-director` visual sign-off + `qa-playtest-lead` Blind Real-Input Chrome QA `PASS` + `game-director` progression)
- **Status**: `DONE` *(100% — 7/7 deliverables shipped, `V3-M1E` grounded combat roll + interaction/flick/preload polish verified via Blind Real-Input Chrome QA **`PASS` `5/5/5/4/4/5`**, `51/51` files / `365/365` tests, & `V3-ART-01..07b` signed off by `art-ux-director` under `D26` `2026-12-28`)*
- **Key Deliverables**:
  - [x] **`V3-ART-01` & `V3-ART-02`**: Handcrafted `32×32` `world_tileset_avenue.png` (cracked asphalt, mossy cobbles, 2-tile ¾ walls with cast shadows, fences/pillars) & `ruin_props_destructibles.png` (cars, lamps, consoles, breakable crates, swaying foliage) (`2026-12-26`, `art-ux-director` `[APPROVED]` under `D26`).
  - [x] **`V3-ART-03` & `V3-ART-04`**: Weaver slash/bow FX + `impacts.png` + ground telegraph decals + Zone 1 enemy telegraph/attack sprites (`Soot-Lunger`, `Spore-Lobber`, `Ash-Brute`) (`2026-12-26`, `qa_sheet.py` `37/37` PASS, `[APPROVED]` under `D26`).
  - [x] **Tiled-Compatible Multi-Layer `ZoneLoader` + `hollow_courtyard.json`** (`40×30` tiles @ `32px`): real collision, Y-sorting, Sanctuary Alcove, Broken Plaza, Collapsed Cloister, Breakable Crates, Relic Chest, Lore Terminal, and Shortcut Lever + Gate (zero `map.png`, zero grid squares) (`2026-12-26`).
  - [x] **`PlayerStateMachine` + `InputBuffer` (`120ms`) + `CameraRig`**: Bow-first Slingshot Drag-Bow (`WHITE-ROOT` / `SHOCK-BOLT` / `VINE-BARB`, never fizzles), Thread Energy loop, i-frame Dodge-Roll with roll-cancel (zero stumble), Auto-Mend Spool, and cursor/stick look-ahead (`2026-12-26..27`).
  - [x] **Enemy FSM + `Steering` + `EncounterDirector`**: LOS raycasts, 8-ray obstacle avoidance, boid separation, max 2 simultaneous melee tokens, and 3 fully telegraphed archetypes (`Soot-Lunger`, `Spore-Lobber`, `Ash-Brute`) (`2026-12-26`).
  - [x] **`V3-M1B / V3-M1C / V3-M1D` — High-Craft Animations, Flowing Wind-Scarf, Slingshot Drag-Bow, Click-to-Use, Auto-Sparky & Independent 360° Dodge-Roll**: 6-frame blinking Weaver idle + collar-clean Run/Bow/Dash (`V3-ART-05..07`, `qa_sheet.py` `100%` PASS), shared `WindField` + 14-node shaded Verlet flowing crimson scarf (`ScarfCloth`), Drag-the-Screen Slingshot Bow + deadzone cancel, Click/Tap-to-Use world & HUD pills, Automatic Sparky Stun/Loot + Auto-Mend, and Option 1 Independent-Direction Roll (`2026-12-27`).
  - [x] **`V3-M1E` — Grounded 6-Frame Combat Roll (`V3-ART-07b`), Tap/Click Interactions, Pure Flick-Only Roll, Mobile Preload Fix & `D26` Studio Sign-Off**: Rebuilt grounded shoulder-tuck combat roll (`18/18` `qa_sheet.py` PASS), fixed left-half touch taps & dialogue tap-advance, pure right-screen flick roll (zero `ROLL` button), fast V3 manifest + background SFX streaming + stall watchdog (`e6663fb`, `a5f0ccc`), Blind Real-Input Chrome QA **`PASS` `5/5/5/4/4/5`** (`0` P0/P1/P2 bugs), & `art-ux-director` `D26` sign-off on `V3-ART-01..07b` (`2026-12-28`).

### V3-M2: Hollow Haven Hub, Playable 2-Min Cold Open & Meta Systems
- **Owner**: `lead-engineer` + `art-ux-director` | **Gate**: Internal Studio Gate (`art-ux-director` visual sign-off + `qa-playtest-lead` Blind Real-Input Chrome QA `PASS` + `game-director` progression)
- **Status**: `DONE` *(100% — `4/4` deliverables complete & Exit Gate verified via Blind Real-Input Chrome QA **`PASS` `5/5/5/5/5/4`**, `53/53` files / `377/377` tests, `0` P0/P1 bugs on `2026-12-29`; `V3-M3` unlocked!)*
- **Key Deliverables**:
  - [x] Playable 2-minute cold-open awakening sequence (`awakening_approach.ts` — Blight Vine Barricade, Auto-Sparky Cradle, Causeway Soot-Lungers, Sanctuary Gate, zero 8-box tutorial walls) flowing seamlessly into Hollow Haven Sanctuary (`2026-12-28`).
  - [x] **`V3-ART-08`**: `archivist_npc.png` & `loom_keeper_npc.png`, `48×48` dialogue portraits (`hub_portraits.png`), Hub station sprites (`hub_stations.png`: Workbench, Loom-Altar, Portal Plinth, Barricade), and `1px`-extruded seam-free `world_tileset_avenue_extruded.png` (`2026-12-28`, `qa_sheet.py` `14/14` PASS, **`[APPROVED — Art Director D26]`**).
  - [x] Hollow Haven Hub (`hollow_haven.ts`) & Meta Systems: Heart-Stone Shrine (attune/rest/save), Workbench upgrades (`bowLevel`/`spoolLevel`/`cloakLevel`), Loom-Altar Relic slots (`static_dash`, `thread_siphon`, `split_shaft`, `sparky_overclock`), Dialogue portraits + NPC triggers, Quest Journal (`J`), Bestiary/Lore Codex (`B`), & bidirectional Sanctuary ↔ Courtyard portals (`2026-12-28`, Chrome QA **`5/5/5/5/5/5`**).
  - [x] 3-Slot Save Select screen (`blightmind_v3_slot_0..2` on `TitleScene` w/ isolated Play & safe inline Erase confirm), reactive `'sanctuary'` / combat-intensity WebAudio stems + `4` Forge/Relic/Quest/Barricade DSP cues, & `V3-M2` Studio Exit Gate `PASS` (`2026-12-29`).

### V3-M3: Zone 1 (Overgrown Avenue) + Artery Dungeon #1 + Boss #1
- **Owner**: `lead-engineer` + `art-ux-director` | **Gate**: Internal Studio Gate (`art-ux-director` visual sign-off + `qa-playtest-lead` Blind Real-Input Chrome QA `PASS` + `game-director` progression)
- **Status**: `DONE` *(100% — `3/3` deliverables complete & `V3-M3` Studio Exit Gate verified via Blind Real-Input Chrome QA **`PASS` `5/5/5/5/4/5`**, `55/55` files / `393/393` tests, `0` P0/P1 bugs on `2026-12-31`; `V3-M4` unlocked!)*
- **Key Deliverables**:
  - [x] Multi-screen handcrafted **Overgrown Avenue** (`overgrown_avenue.ts`, `56×34` tiles w/ `V3-ART-09a` Concrete Jersey Barriers, Shattered Bus-Stop Kiosk, White-Root Conduit Pylon, Boulevard Signpost & pulsing sunken `subway_entrance` stairwell `6/6` `qa_sheet.py` PASS `[APPROVED — Art Director D26]`), cover combat encounters, `Split-Shaft` Relic chest, Sanctuary shortcut lever/gate, **Heart-Beacon** forward outpost, one-click **Fast Travel**, & Quest Ch. IV (`2026-12-29`).
  - [x] Handcrafted 7-room **Subway Sump** Blight Artery dungeon (`subway_sump.ts`, `48×36` tiles entered from `avenue_subway_entrance` w/ `V3-ART-09b` `world_tileset_subway_extruded` `1px`-extruded tiles, `subway_props` Capacitor Switches / Conduit Plinths / Blight Cysts, & `sunken_conductor` boss sprite prep `[APPROVED — Art Director D26]`), Bow + Sparky dual-trigger Capacitor Switch bridge/bulkhead circuit puzzles, Relic #5 (`conduit_arc_coil` Arc Coil), mid-dungeon return shortcut, Drowned Terminal Heart-Beacon, Quest Ch. V, & `[P2]` HUD 3/4-digit Threads/`[ESC]` + toast/banner separation (`2026-12-30`, Chrome QA `PASS` `5/4/5/5/5/5`).
  - [x] Bespoke multi-phase Boss #1 (**The Sunken Conductor** inside `platform_zero_vault.ts` `32×24`: telegraphed Rail-Cleave lunge, Conduit Shockwave + Phase II violet Blight mortars, `CORE EXPOSED!` posture break stagger window, `conductor_dissolve`, Boss HP/Posture HUD bar hiding cleanly on pause/modal, Relic #6 `conductor_resonator` `+10` Max HP & posture break, Quest Ch. V complete, & procedural Boss DSP SFX) + visible **Blooming Hollow Haven** visual evolution (`MOSS_GRASS` lawns, expanded `WHITE_ROOT_BLOOM`, glowing `haven_bloom_*` saplings, celebratory Archivist/Loom-Keeper dialogue, Chrome QA **`PASS` `5/5/5/5/4/5`** on `2026-12-31`).

### V3-M4: Zone 2 (Sunken Rail Yard) + Artery #2 + Boss #2 + Illustrated World Map
- **Owner**: `lead-engineer` + `art-ux-director` | **Gate**: Internal Studio Gate (`art-ux-director` visual sign-off + `qa-playtest-lead` Blind Real-Input Chrome QA `PASS` + `game-director` progression)
- **Status**: `IN PROGRESS` *(25% — `1/4` deliverables complete: `V3-ART-09 (Part 1)` + `V3-M4.1` Zone 2 `Sunken Rail Yard`, `Stitch-Stalker` & `Signal-Alpha`, Crossing Signals, Relics #7–#8 & Multi-Beacon Fast Travel shipped & QA-passed `5/5/5/5/5/4` on `2027-01-01`)*
- **Key Deliverables**:
  - [x] **`V3-ART-09 (Part 1)` & `V3-M4.1` Zone 2 (`Sunken Rail Yard`)**: `1px`-extruded steel/concrete viaduct tileset (`world_tileset_railyard_extruded.png`), `railyard_props.png`, & combat sheets `stitch_stalker.png` + `signal_alpha_v3.png` (`[APPROVED — Art Director D26]`), handcrafted `56×36` `sunken_railyard.ts` entered via `artery_1_severed`-gated North Viaduct Archway, dual Crossing Signal Switches extending Rail Bridges & barriers, **Stitch-Stalker** & **Signal-Alpha** (`210px` Relay Aura) archetypes, Relics #7–#8 (`stitch_stride`, `signal_breaker`), Multi-Beacon Fast Travel, 2-column `MetaModalOverlay` scaling, & Quest Ch. VI (`2027-01-01`, Chrome QA **`PASS` `5/5/5/5/5/4`**).
  - [ ] **`V3-ART-09 (Part 2)` + Relics #9–#10**: **Loom-Widow** boss sprite pack, Freight Concourse dungeon tiles/props, Illustrated World Map (`M`) parchment art, + 2 final Zone 2 Relics & `V3-M4.1` `[P2]` UX polish (`objectiveText` mobile wrap, zone respawn toast, `BLIGHT_BALLAST` tiling breakup).
  - [ ] Handcrafted **Freight Concourse** dungeon (Artery #2) + multi-phase Boss #2 (**The Loom-Widow**).
  - [ ] Illustrated World Map (`M`) with discovered zones, quest markers, completion tracking, and **Heart-Beacon Fast Travel**.

### V3-M5: Zone 3 (Glass Conservatory) + Artery #3 + Final Boss & Ending
- **Owner**: `lead-engineer` + `art-ux-director` | **Gate**: Internal Studio Gate (`art-ux-director` visual sign-off + `qa-playtest-lead` Blind Real-Input Chrome QA `PASS` + `game-director` progression)
- **Status**: `QUEUED`
- **Key Deliverables**:
  - [ ] **`V3-ART-10`** Shattered twilight Glass Conservatory biome tileset, moonlight shafts, and dense Echo-Mind tendrils.
  - [ ] Handcrafted **Cathedral Root** endgame dungeon + 3-phase **Strain Heart** climax arena.
  - [ ] Playable blooming Hollow Haven epilogue walk, illustrated Ending screen, completion stats, & post-game free roam / Relic cleanup.

### V3-M6: Full Polish, Reactive Audio Mix & True Public Launch
- **Owner**: All Leads | **Gate**: `launch-gate` (V3.0 Rubric) + **CEO Escalation Gate (External Public Storefront Launch)**
- **Status**: `QUEUED`
- **Key Deliverables**:
  - [ ] Full 3-act combat/economy balance pass & 3-stem reactive WebAudio mix (Exploration / Combat / Boss).
  - [ ] Complete Desktop, Gamepad, and Mobile Touch (`390×844` & `844×390`) ergonomics & 60 FPS pass.
  - [ ] Fresh V3.0 real-gameplay trailer GIFs, screenshots, storefront copy update, and public GitHub Pages + itch.io launch.

---

## Next Autopilot Safe-Lane Queue (`2027-W01` Monday Rollover — `V3-M4.2` -> `V3-M4.3`)

1. **[4 units | `art-ux-director` + `lead-engineer`]** **`V3-ART-09 (Part 2)` + `V3-M4.2` — Freight Concourse Dungeon #2 (`Artery #2`) & `[P2]` Mobile UX Polish**: build Freight Concourse tiles/props & *The Loom-Widow* boss sheet (`V3-ART-09 Part 2`), connect handcrafted Freight Concourse from `sunken_railyard` bulkhead, add Relics #9–#10, and fix `objectiveText` mobile wrap + zone respawn toast + `BLIGHT_BALLAST` tiling variety.
2. **[4 units | `lead-engineer` + `qa-playtest-lead`]** **`V3-M4.3` — Boss #2 (*The Loom-Widow*), Illustrated World Map (`M`) & `V3-M4` Studio Exit Gate**: multi-phase Loom-Widow fight + interactive Illustrated World Map (`M`) with Beacon Fast Travel & full Zone 2 Blind Real-Input Chrome QA (`PASS`).
