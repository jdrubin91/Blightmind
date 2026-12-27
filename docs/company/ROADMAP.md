# Blightmind Studio Roadmap — V3.0 "Real Game" Reboot

> **Source of Truth**: Full reboot post-mortem & architecture live in [V3_REBOOT_PLAN.md](file:///Users/jrubin/Repositories/Blightmind/docs/company/V3_REBOOT_PLAN.md). Quality & anti-cheat gates live in [QA_RUBRIC.md](file:///Users/jrubin/Repositories/Blightmind/docs/company/QA_RUBRIC.md).
> **Status (`2026-12-26`)**: **AUTOPILOT PAUSED** pending CEO approval of `INBOX-005` (`V3.0 Reboot Plan`). V2.0 was honestly retired after hands-on playtest confirmed it was a flat debug-grid tech prototype rather than a real playable game.

---

## V2.0 Salvaged Foundation (Engine, Palette, Art & Audio Assets Kept)

- **Kept & Reused**: TypeScript + Phaser 3 + Vite 5 + Vitest 4 (`336` baseline tests) + GitHub Pages CI, Master Palette v2 (`64c`), approved sprites (`weaver_*`, `bow_overlay`, `sparky`, `heart_stone`, `beacon`, `tunnel_mouth`, `strain_heart`, `vessel`, `dungeon_tiles` `32×32`, `ui/*`, `Pixelify Sans`), `AudioSystem.ts` + 33 DSP SFX WAVs, and `GameFeel.ts`.
- **Permanently Scrapped**: `map.png` stretched overworld, `100×100` grid cells, bright yellow/cyan debug squares, floating world text labels, uncollided legacy bushes, mindless seek-and-collide `Stalker` AI, dodge-stumble lock, and spreadsheet Watch/fortification timers.

---

## Active V3.0 "Real Game" Milestones (`0%` — Awaiting CEO Sign-Off on `INBOX-005`)

### V3-M1: The 2-Minute Fun Gate (Handcrafted Courtyard + Core Combat Proof)
- **Owner**: `art-ux-director` + `lead-engineer` | **Gate**: **HARD CEO Human Playtest Sign-Off** + `qa-playtest-lead` (Real-Input)
- **Status**: `QUEUED` *(Starts immediately upon CEO approval of `INBOX-005`)*
- **Key Deliverables**:
  - [ ] **`V3-ART-01` & `V3-ART-02`**: Handcrafted `32×32` `world_tileset_avenue.png` (cracked asphalt, mossy cobbles, 2-tile ¾ walls with cast shadows, fences/pillars) & `ruin_props_destructibles.png` (cars, lamps, consoles, breakable crates, swaying foliage).
  - [ ] **`V3-ART-03` & `V3-ART-04`**: Weaver melee slash arc FX + `impacts.png` + ground telegraph decals + Zone 1 enemy telegraph/attack sprites (`Soot-Lunger`, `Spore-Lobber`, `Ash-Brute`).
  - [ ] **Tiled-Compatible Multi-Layer `ZoneLoader` + `hollow_courtyard.json`** (`40×30` tiles @ `32px`): real collision, Y-sorting, Sanctuary Alcove, Broken Plaza, Collapsed Cloister, Breakable Crates, Relic Chest, Lore Terminal, and Shortcut Lever + Gate (zero `map.png`, zero grid squares).
  - [ ] **`PlayerStateMachine` + `InputBuffer` (`120ms`) + `CameraRig`**: 3-hit Loom-Blade melee combo -> Thread Energy -> quick/charged White-Root Bow (never fizzles), i-frame Dash with dash-cancel (zero stumble), Mending Spool heal, and cursor/stick look-ahead.
  - [ ] **Enemy FSM + `Steering` + `EncounterDirector`**: LOS raycasts, 8-ray obstacle avoidance, boid separation, max 2 simultaneous melee tokens, and 3 fully telegraphed archetypes (`Soot-Lunger`, `Spore-Lobber`, `Ash-Brute`).
  - [ ] **Minimalist V3 `HudScene` + `SaveManager` v3 + Expanded Melee/Telegraph SFX** + Blind Real-Input QA `PASS` + **CEO 2-Minute Human Fun Sign-Off**.

### V3-M2: Hollow Haven Hub, Playable 2-Min Cold Open & Meta Systems
- **Owner**: `lead-engineer` + `art-ux-director` | **Gate**: `qa-playtest-lead` (Real-Input)
- **Status**: `QUEUED` *(Locked until `V3-M1` passes CEO Human Fun Gate)*
- **Key Deliverables**:
  - [ ] Playable 2-minute cold-open awakening sequence (zero 8-box tutorial walls) flowing seamlessly into Hollow Haven Sanctuary.
  - [ ] **`V3-ART-05`**: Scarf HP segments, Mending Spool/Stamina HUD art, brass `[E]` proximity keycap, and pixel NPC sprites + `48×48` portraits (*Archivist-Unit 04*, *Loom-Keeper Automaton*).
  - [ ] Hollow Haven Hub interactables: Heart-Stone Shrine (rest/refill/save), Workbench gear upgrades, Loom-Altar Relic slots, Dialogue/Lore Terminal overlay, Quest/Objective Journal, and Bestiary/Codex.
  - [ ] 3-Slot Save Select screen (`blightmind_v3_slot_1..3`) & desktop/gamepad/mobile touch refinement.

### V3-M3: Zone 1 (Overgrown Avenue) + Artery Dungeon #1 + Boss #1
- **Owner**: `lead-engineer` + `art-ux-director` | **Gate**: **CEO Playtest #2** + `qa-playtest-lead`
- **Status**: `QUEUED`
- **Key Deliverables**:
  - [ ] Multi-screen handcrafted **Overgrown Avenue** (cover, secret Relic chests, destructibles, lore terminals, unlockable Hub shortcut, Heart-Beacon checkpoint).
  - [ ] Handcrafted 6–8 room **Subway Sump** Blight Artery dungeon (combat arenas, Bow + Sparky circuit puzzle, mid-dungeon shortcut).
  - [ ] Bespoke multi-phase Boss #1 (**The Sunken Conductor**) + visible Hollow Haven visual bloom/evolution upon victory.

### V3-M4: Zone 2 (Sunken Rail Yard) + Artery #2 + Boss #2 + Illustrated World Map
- **Owner**: `lead-engineer` + `art-ux-director` | **Gate**: `qa-playtest-lead` (Real-Input)
- **Status**: `QUEUED`
- **Key Deliverables**:
  - [ ] **`V3-ART-06`** Flooded concrete/steel Rail Yard biome tileset & props + Sparky rail-bridge circuit switches.
  - [ ] New enemy archetypes (**Stitch-Stalker** assassin & **Signal-Alpha** commander) + 4 new gameplay-altering Relics.
  - [ ] Handcrafted **Freight Concourse** dungeon + Boss #2 (**The Loom-Widow**).
  - [ ] Illustrated World Map (`M`) with discovered zones, quest markers, completion tracking, and **Heart-Beacon Fast Travel**.

### V3-M5: Zone 3 (Glass Conservatory) + Artery #3 + Final Boss & Ending
- **Owner**: `lead-engineer` + `art-ux-director` | **Gate**: `qa-playtest-lead` (Real-Input)
- **Status**: `QUEUED`
- **Key Deliverables**:
  - [ ] **`V3-ART-07`** Shattered twilight Glass Conservatory biome tileset, moonlight shafts, and dense Echo-Mind tendrils.
  - [ ] Handcrafted **Cathedral Root** endgame dungeon + 3-phase **Strain Heart** climax arena.
  - [ ] Playable blooming Hollow Haven epilogue walk, illustrated Ending screen, completion stats, & post-game free roam / Relic cleanup.

### V3-M6: Full Polish, Reactive Audio Mix & True Public Launch
- **Owner**: All Leads | **Gate**: `launch-gate` (V3.0 Rubric) + CEO Final Sign-Off
- **Status**: `QUEUED`
- **Key Deliverables**:
  - [ ] Full 3-act combat/economy balance pass & 3-stem reactive WebAudio mix (Exploration / Combat / Boss).
  - [ ] Complete Desktop, Gamepad, and Mobile Touch (`390×844` & `844×390`) ergonomics & 60 FPS pass.
  - [ ] Fresh V3.0 real-gameplay trailer GIFs, screenshots, storefront copy update, and public GitHub Pages + itch.io launch.

---

## Next Autopilot Safe-Lane Queue (PAUSED Pending CEO Approval of `INBOX-005`)

1. **[4 units | `art-ux-director`]** **V3-ART-01 & V3-ART-02: Handcrafted 32×32 Courtyard/Avenue Tileset & Ruin Props**: replace `map.png` forever with modular ground/¾ walls/shadows, cars, lamps, consoles, and breakable crates.
2. **[4 units | `lead-engineer`]** **V3-M1 Engine & Courtyard Slice (`M1.1–M1.3`)**: `ZoneLoader`, `hollow_courtyard.json`, `InputBuffer`, `PlayerStateMachine` (3-hit melee -> Thread Energy -> Bow, i-frame Dash, Mending Spool), & `CameraRig`.
3. **[4 units | `art-ux-director` + `lead-engineer`]** **V3-M1 Combat FX & Telegraphed Enemies (`M1.4–M1.5`)**: `V3-ART-03/04` slash arcs/impacts/telegraphs, `Steering` + `EncounterDirector` + `Soot-Lunger`/`Spore-Lobber`/`Ash-Brute`, minimalist V3 HUD, & `SaveManager` v3.
4. **[2 units | `qa-playtest-lead`]** **V3-M1 Blind Real-Input Playtest & CEO 2-Minute Fun Gate**: verify all 6 Automatic Blocker rules & prepare live build for CEO hands-on sign-off.
