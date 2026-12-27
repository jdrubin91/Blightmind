# Blightmind Studio Roadmap — V3.0 "Real Game" Reboot

> **Source of Truth**: Full reboot post-mortem & architecture live in [V3_REBOOT_PLAN.md](file:///Users/jrubin/Repositories/Blightmind/docs/company/V3_REBOOT_PLAN.md). Quality & anti-cheat gates live in [QA_RUBRIC.md](file:///Users/jrubin/Repositories/Blightmind/docs/company/QA_RUBRIC.md).
> **Status (`2026-12-26`)**: **ACTIVE — `V3-M1` IN PROGRESS** (CEO approved `INBOX-005` Option A; V2.0 retired after hands-on playtest; salvaged art/audio/engine foundations now powering V3.0).

---

## V2.0 Salvaged Foundation (Engine, Palette, Art & Audio Assets Kept)

- **Kept & Reused**: TypeScript + Phaser 3 + Vite 5 + Vitest 4 (`336` baseline tests) + GitHub Pages CI, Master Palette v2 (`64c`), approved sprites (`weaver_*`, `bow_overlay`, `sparky`, `heart_stone`, `beacon`, `tunnel_mouth`, `strain_heart`, `vessel`, `dungeon_tiles` `32×32`, `ui/*`, `Pixelify Sans`), `AudioSystem.ts` + 33 DSP SFX WAVs, and `GameFeel.ts`.
- **Permanently Scrapped**: `map.png` stretched overworld, `100×100` grid cells, bright yellow/cyan debug squares, floating world text labels, uncollided legacy bushes, mindless seek-and-collide `Stalker` AI, dodge-stumble lock, and spreadsheet Watch/fortification timers.

---

## Active V3.0 "Real Game" Milestones (`V3-M1` Active — CEO Approved `INBOX-005` Option A)

### V3-M1: The 2-Minute Fun Gate (Handcrafted Courtyard + Core Combat Proof)
- **Owner**: `art-ux-director` + `lead-engineer` | **Gate**: **HARD CEO Human Playtest Sign-Off** (`INBOX-006`) + `qa-playtest-lead` (`PASS` `5/4/4/4/4/4`)
- **Status**: `IN PROGRESS` *(5/6 deliverables built & real-input QA **`PASS`** `2026-12-26`; awaiting CEO 2-Minute Human Fun Gate Sign-Off in `INBOX-006` before unlocking `V3-M2`)*
- **Key Deliverables**:
  - [x] **`V3-ART-01` & `V3-ART-02`**: Handcrafted `32×32` `world_tileset_avenue.png` (cracked asphalt, mossy cobbles, 2-tile ¾ walls with cast shadows, fences/pillars) & `ruin_props_destructibles.png` (cars, lamps, consoles, breakable crates, swaying foliage) (`2026-12-26`, `[AWAITING FEEDBACK]`).
  - [x] **`V3-ART-03` & `V3-ART-04`**: Weaver melee slash arc FX + `impacts.png` + ground telegraph decals + Zone 1 enemy telegraph/attack sprites (`Soot-Lunger`, `Spore-Lobber`, `Ash-Brute`) (`2026-12-26`, `qa_sheet.py` `37/37` PASS).
  - [x] **Tiled-Compatible Multi-Layer `ZoneLoader` + `hollow_courtyard.json`** (`40×30` tiles @ `32px`): real collision, Y-sorting, Sanctuary Alcove, Broken Plaza, Collapsed Cloister, Breakable Crates, Relic Chest, Lore Terminal, and Shortcut Lever + Gate (zero `map.png`, zero grid squares) (`2026-12-26`).
  - [x] **`PlayerStateMachine` + `InputBuffer` (`120ms`) + `CameraRig`**: 3-hit Loom-Blade melee combo -> Thread Energy -> quick/charged White-Root Bow (never fizzles), i-frame Dash with dash-cancel (zero stumble), Mending Spool heal, and cursor/stick look-ahead (`2026-12-26`).
  - [x] **Enemy FSM + `Steering` + `EncounterDirector`**: LOS raycasts, 8-ray obstacle avoidance, boid separation, max 2 simultaneous melee tokens, and 3 fully telegraphed archetypes (`Soot-Lunger`, `Spore-Lobber`, `Ash-Brute`) (`2026-12-26`).
  - [x] **`V3-M1B / V3-M1C / V3-M1D` — High-Craft Animations, Flowing Wind-Scarf, Slingshot Drag-Bow, Click-to-Use, Auto-Sparky & Independent 360° Acrobatic Dodge-Roll**: 6-frame blinking Weaver idle + collar-clean Run/Bow/Dash + 24-frame directional somersault `weaver_roll.png` (`V3-ART-05..07`, `qa_sheet.py` `100%` PASS), shared `WindField` + 14-node shaded Verlet flowing crimson scarf (`ScarfCloth` w/ somersault whip), Drag-the-Screen Slingshot Bow + deadzone cancel, Click/Tap-to-Use world & HUD pills, Automatic Sparky Stun/Loot + Auto-Mend, and Option 1 Independent-Direction Roll (`RMB`/`Space` → cursor on desktop, `< 170ms` right-screen directional flick on mobile, roll-cancel out of bow draw) (`2026-12-27`, Blind Real-Input Chrome QA **`PASS` `5/5/5/4/4/5`**, `364/364` tests, `0` P0/P1/P2 errors).
  - [ ] **CEO 2-Minute Human Fun Gate Sign-Off (`INBOX-007`)** *(Hard gate: `V3-M2` stays locked until CEO confirms `V3-M1C` hits the high-quality indie bar)*.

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

## Next Autopilot Safe-Lane Queue (Awaiting CEO `INBOX-006` 2-Minute Fun Gate Sign-Off)

1. **[CEO Gate | `INBOX-006`]** **V3-M1 2-Minute Human Fun Gate Sign-Off**: CEO playtests `hollow_courtyard` live at `https://jdrubin91.github.io/Blightmind/` and approves `V3-M1` + `V3-ART-01..04` (or requests combat/visual feel tweaks) before unlocking `V3-M2`.
2. **[4 units | `art-ux-director` + `lead-engineer`]** **V3-M2 Hollow Haven Hub & Playable 2-Min Cold Open** *(unlocked after `INBOX-006`)*: playable awakening sequence, `V3-ART-05` NPC portraits/HUD art, Workbench upgrades, Relic altar, Quest Journal & Bestiary/Codex.
3. **[3 units | `lead-engineer`]** **V3-M2 3-Slot Save Select & Expanded V3 DSP Audio** *(unlocked after `INBOX-006`)*: Title 3-slot Save UI, reactive Exploration/Combat/Boss audio stems, & 10 new melee/telegraph/crate/heal DSP cues.
