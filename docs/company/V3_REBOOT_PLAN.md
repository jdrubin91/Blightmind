# Blightmind V3.0 — "Real Game" Reboot Plan & Studio Post-Mortem

> **Date**: `2026-12-26` | **Authors**: `game-director`, `art-ux-director`, `lead-engineer`, `qa-playtest-lead` (Unified War Room)
> **Trigger**: CEO hands-on playtest of V2.0 (`https://jdrubin91.github.io/Blightmind/`) — *"The game isn't really playable. It's not even a full fledged game. It's basically a flat map with bright yellow squares and enemies just fly at you for no reason. If you need more time that's fine, but at the end I want a fully playable game — literally everything you would have in a game."*
> **Status**: `[APPROVED]` (`INBOX-005` Option A locked `2026-12-26`; Autopilot `active`, executing `V3-M1` immediately)

---

## 1. Brutal Post-Mortem: Why V2.0 Failed as a Real Game

We passed `336/336` unit tests, hit `60 FPS`, and marked `M0–M4` `100%` while shipping a **tech-demo systems harness**, not an actual game. Every lead owns a concrete piece of why V2.0 failed in the first 30 seconds of human play:

1. **Flat Blurry Image + Neon Programmer Grid (`MainScene.ts:141–143, 1231–1298`)**:
   - The "overworld" stretched a single `1536×1024` overview painting (`map.png`) across `4400×4400px` at `2×` zoom (`5.7×–8.6×` blurry distortion) with zero solid walls, cliffs, roads, or water collision.
   - `MainScene.ts:1294–1297` stroked raw `0xffff00` **bright yellow squares** around every Blight frontier cell and `0x88ddff` cyan boxes around the base; `MOUNTAIN`/`WATER` rendered as flat translucent rectangles with zero collision.
   - Permanent debug-style text labels (`HEART-STONE 100/100`, `SCRAP (3/3)`, `WOOD (3/3)`) and un-quantized May-2026 legacy bushes sat flat on the floor with no depth or shadows.
2. **Mindless Fly-At-You Enemies (`Stalker.ts:182–296`, `AwarenessSystem.ts:103–118`)**:
   - Enemies ran wall-blind Euclidean aggro, glided straight at the player through obstacles with zero steering or pack separation, played a single float loop, and dealt **instant zero-telegraph proximity damage** (`distance < 45` -> immediate HP subtraction). No wind-up, no danger tell, no dodge window, no recovery opening.
3. **Stiff, Unsatisfying Player Combat (`Player.ts:348–458`)**:
   - No melee attack; clicking the bow quickly (`< 150ms`) silently fizzled; holding draw slowed movement to `0.55×` for `700ms`; dodging lacked input buffering, dash-cancel, or intuitive direction, and punished 3 dodges with a `400ms` total-freeze stumble.
4. **Spreadsheet Menus & Timers Instead of an Adventure**:
   - No opening story hook, no environmental landmarks, no NPCs/chests/destructibles/shortcuts, no quest structure, and a giant telemetry-dashboard HUD (`398×96` text box + `240×190` minimap card) + 5-tab Watch spreadsheet + arbitrary tower-defense timers.
5. **Synthetic QA False Confidence**:
   - V2.0 QA verified textures, HTTP status codes, and `page.evaluate` end-states instead of blindly playing with real inputs and grading visual craft and human fun.

---

## 2. V3.0 Vision — "Literally Everything You Would Have in a Real Game"

**North Star**: *Hyper Light Drifter* × *A Link to the Past* × *Death's Door* — grounded strictly in `BLIGHT_LORE.md` (modern twilight ruins + Old Engineer brass/teal tech, the silent **Weaver Child**, brass spider-bot **Sparky**, the planetary **Echo-Mind**, **Heart-Stone**, and three **Blight Arteries**).

### Pillar 1: A Real Handcrafted Pixel-Art World (Zero `map.png`, Zero Grid Borders)
- **Canonical 32×32 Multi-Layer Tilemaps (`cameraZoom = 2`)** authored as Tiled-compatible JSON zones with real Arcade Physics collision layers and Y-sorted depth:
  - **Layer 0 (Ground & Decals)**: Seamless cracked asphalt, mossy flagstones, cobbled sanctuary stone, footpaths, puddles, organic encroaching Blight moss — zero square grid outlines.
  - **Layer 1 (3/4 Architecture & Collision)**: 2-tile-tall weathered brick/concrete walls with top caps + front facades + cast ground shadows, broken highway pillars, iron fences/gates, bridges, cliffs, and overhead arches that fade softly when walking beneath.
  - **Layer 2 (Y-Sorted Props & Destructibles)**: Streetlamps, rusted Old-World cars (real arrow cover!), brass Old Engineer consoles, chests, shortcut levers, glowing White-Root saplings, swaying grass/vines, and **breakable crates/canisters** that shatter into sparks and Threads.
  - **Layer 3 (Atmosphere & Lighting)**: Angled light shafts, warm flickering Heart-Stone & lantern glow pools, drifting dust/spores, soft vignette, and zero permanent floating world text (proximity-only `[E]` brass keycap pop-up).
- **Interconnected World Structure (4 Distinct Biome Palettes inside Master Palette v2)**:
  1. **Hollow Haven (Sanctuary Hub)**: Visually evolves as you sever each Artery; houses the **Heart-Stone** bonfire/checkpoint, **Workbench** (gear upgrades), **Loom-Altar** (Relic slots), **Map Board**, and **2 NPCs / Automata** (*Archivist-Unit 04* for Bestiary/Codex + *Loom-Keeper Automaton* for upgrades & story beats).
  2. **Zone 1 — Overgrown Avenue**: Ruined four-lane city boulevard, rusted car cover, storefronts, secret Relic chests, unlockable shortcut gate back to Hollow Haven, Heart-Beacon fast-travel point, and **Artery #1 (*Subway Sump*)**.
  3. **Zone 2 — Sunken Rail Yard**: Flooded concrete rail viaducts, boxcar corridors, Sparky-powered Old Engineer circuit bridges, elite patrols, and **Artery #2 (*Freight Concourse*)**.
  4. **Zone 3 — The Glass Conservatory**: Shattered twilight greenhouse domes, moonlight shafts, dense Echo-Mind nerve tendrils, and **Artery #3 (*The Cathedral Root*)**.
  5. **3 Distinct Handcrafted Blight Artery Dungeons**: 6–8 authored rooms each (combat arenas with cover, Bow + Sparky circuit puzzle, mid-dungeon shortcut, Relic room, and bespoke multi-phase Boss Arena).

### Pillar 2: Tactile Bow-First Combat & AAA Walking/Animation Craft (`INBOX-006` Option B Locked)
- **High-Craft Animation & Walking-Feel Standard**:
  - **8-frame fluid Weaver Run**, **6-frame breathing Idle**, **full-body 4-stage Bow Draw + 2-frame Release Recoil**, **6-frame Smear Dash with fading ghost afterimages**, and **multi-state Enemy Combat Animations** (stalk, physical crouch/overhead wind-up telegraph, stretched lunge/slam strike, stagger, and 6-frame ash dissolve).
  - **Buttery Locomotion**: Smooth acceleration/deceleration curves + wall corner-slide, footstep dust puffs & soft surface-aware footstep SFX synced to foot-plant frames, spring-damped crimson scarf, reactive swaying/rustling grass tufts, breathing streetlamp light halos, rising Heart-Stone motes, and drifting twilight spores.
- **Bow-First Control Kit (`PlayerStateMachine` + `120ms` Input Buffer)**:
  1. **Primary Right-Hand Action — Draw & Shoot Loom-Bow (`LMB` hold-and-release / Mobile Right Stick)**: Pulls the full-body Weaver bow draw (`draw_0 -> draw_1 -> draw_2 -> blazing full draw` at `450ms`) with crisp release recoil & follow-through. Quick tap (`< 180ms`) fires an instant snap-shot (**never fizzles!**).
  2. **Switch Arrow Type (`RMB` / `Q` / `1-3` / Mouse Wheel / Mobile `ARROW` pill)**:
     - **`WHITE-ROOT` (Infinite)**: Crisp snap shot -> piercing full-draw White-Root beam (`40` dmg, pierces `2`, heavy knockback & posture break; full-draw hits generate `+18` Thread Energy).
     - **`SHOCK-BOLT` (`20` Thread Energy)**: Old Engineer arc-lightning bolt — interrupts enemy telegraphs, stuns (`1.1s`), and chains teal lightning to nearby enemies.
     - **`VINE-BARB` (`15` Thread Energy)**: Roots target in glowing White-Root vines (`1.6s`) and tags it (`+25%` damage taken).
  3. **Crisp Invulnerable Dash (`Space` / `Shift` / Pad `A`)**: `180ms` silky smear dash with `150ms` i-frames, ghost afterimages, **dash-cancel** out of bow draw/recovery, and `+20` Thread Energy burst on a perfect dodge. **Dodge-stumble freeze permanently removed.**
  4. **Mending Spool Heal (`R` / Pad `LB`)**: 3–5 Estus-style charges (refilled at Heart-Stone & Heart-Beacons).
  5. **Sparky Tactical Arc-Pulse (`E` context / Skill button)**: Orbits physically, collects nearby Threads, interacts with shrines/terminals/chests/levers, and interrupts enemy charge-ups on cooldown.
  - **Camera Rig**: Smooth lerp + directional aim look-ahead (`±42px`) + subtle focus/recoil kick on bow release.
- **State-Machine Enemy AI + Attack Token Director (`max 2` simultaneous melee attackers)**:
  - Explicit FSM: `idle -> patrol -> alert (320ms ! tell) -> reposition (flank/orbit) -> windup_telegraph (450–750ms pose + flash + ground danger ring/lane) -> attack -> recover (450–700ms punish window) -> staggered -> dead`.
  - Tilemap **LOS raycasts** (no aggro through walls), **8-ray whisker obstacle avoidance**, and **boid separation** (enemies navigate around cover and never stack on one pixel).
  - **5 Distinct Archetypes**:
    1. **Soot-Lunger** (Skirmisher: `450ms` crouch + amber glint -> committed dash lunge -> punish window).
    2. **Spore-Lobber** (Artillery: holds range, `600ms` swell -> lobs arcing spore onto visible ground landing ring).
    3. **Ash-Brute** (Heavy Bruiser: front-armored, `700ms` overhead slam with shockwave ring -> flank or posture-break).
    4. **Stitch-Stalker** (Assassin: `550ms` crimson sightline lock -> high-speed dash strike).
    5. **Signal-Alpha** (Pack Commander: telegraphed rally buff ring + 3-bolt fan volley; interruptible with Charged Bow or Sparky).

### Pillar 3: Complete Indie Adventure Structure
- **Playable 2-Minute Cold Open** (no 8-box tutorial banners): Wake on the edge of Hollow Haven -> slash a vine barricade -> dash a gap -> wake Sparky -> defeat 2 telegraphed Soot-Lungers -> ignite the Heart-Stone -> title reveal over sanctuary.
- **Minimalist Action-Adventure HUD**: Top-left woven crimson Scarf health segments + Mending Spool charges + 3 Dash pips; bottom-left compact weapon/ability icon dock; top-right Threads count + Sparky gem + 1-line unobtrusive active Quest whisper (zero giant box walls, zero permanent minimap block).
- **Real Menus & Depth**:
  - **3 Save Slots** (`SaveManager` v3: zone, playtime, Arteries severed, delete/continue).
  - **Illustrated World Map (`M`)** with discovered zones, quest markers, chests/shortcuts, and **Heart-Beacon Fast Travel**.
  - **Quest Journal, Bestiary & Lore Codex** (pixel portraits, `BLIGHT_LORE.md` entries, enemy weaknesses).
  - **6–8 Gameplay-Altering Equippable Relics** (*Static Dash*, *Thread Siphon*, *Split Shaft*, *Sparky Overclock*, etc.) + Workbench weapon/bow/spool upgrades.
  - **3 Distinct Handcrafted Bosses** (*The Sunken Conductor* in Subway Sump, *The Loom-Widow* in Freight Concourse, *The Strain Heart* 3-phase climax in Cathedral Root) -> playable blooming Hollow Haven epilogue & illustrated Ending.
  - **Reactive Audio**: 3 crossfading WebAudio stems (Exploration / Combat Tension / Boss) + expanded DSP SFX (3-pitch melee slashes, telegraph cues, crate smash, heal stitch, footsteps).
  - **Clean Desktop + Gamepad + Mobile Touch** controls (fixed gamepad edge latches, refined mobile right-thumb arc with Slash + drag-aim Bow + Dash + Heal + contextual Interact).

---

## 3. Salvage vs. Scrap Matrix

| ✅ Salvage & Reuse (Paid-For Quality Assets & Engine) | 🗑️ Scrap & Retire Immediately (V2.0 Root Causes) |
| :--- | :--- |
| TypeScript + Phaser 3 + Vite 5 + Vitest 4 + GitHub Pages CI | `assets/tiles/map.png` stretched overworld & `100×100` grid |
| Master Palette v2 (`blightmind_v2.png` 64c) + `tools/art/` QA | `MainScene.ts` neon yellow (`0xffff00`) & cyan (`0x88ddff`) boxes |
| Approved sprites: `weaver_*`, `bow_overlay`, `sparky`, `heart_stone`, `beacon`, `tunnel_mouth`, `strain_heart`, `vessel`, `dungeon_tiles` (`32×32`), `ui/*`, `Pixelify Sans` | 34 un-quantized May-2026 legacy bushes/trees & pre-v2 sprite clutter |
| Extended sprites: `sootwalker`, `alpha`, `horde`, `signal_alpha` (add telegraph/attack frames) | Straight-line seek-and-collide `Stalker.ts` & instant proximity damage |
| `AudioSystem.ts` + 33 DSP WAVs (`make_sfx.mjs`) + `GameFeel.ts` | Floating `HEART-STONE 100/100` / `SCRAP (3/3)` world text labels |
| `src/network/*` & `src/platform/*` (kept compiling untouched) | 5-tab spreadsheet `WeaversWatch`, tower-defense fortifications, `BlightNightSystem` siege timers, background `TerritorySystem` Unravelling drift, dodge-stumble lock |

---

## 4. V3.0 Playable-First Milestone Roadmap

**Iron Gate Rule**: No milestone unlocks until the prior milestone passes **real-input QA** (zero `page.evaluate` cheating, zero Automatic Blocker triggers in `QA_RUBRIC.md` v3). **`V3-M1` is a hard CEO Hands-On Playtest Gate.**

| Milestone | Scope & Deliverables | Hard Exit Gate |
| :--- | :--- | :--- |
| **`V3-M1`** *(Immediate First Build)* | **The 2-Minute Fun Gate — `hollow_courtyard` Playable Combat & Visual Proof**:<br>• **Art (`V3-ART-01..04`)**: `world_tileset_avenue.png` (`32×32` ground/walls/shadows), `ruin_props_destructibles.png` (cars, lamps, crates, consoles), `combat_melee_fx.png` (slash arcs, `impacts.png`, ground telegraphs), Zone 1 enemy telegraph/attack sprites (`Soot-Lunger`, `Spore-Lobber`, `Ash-Brute`).<br>• **Eng (`M1.1–M1.6`)**: Tiled-compatible `ZoneLoader` + `hollow_courtyard.json` (`40×30` tiles: Sanctuary Alcove, Broken Plaza, Collapsed Cloister, Shortcut Lever + Gate, Relic Chest, Lore Terminal, Breakable Crates), `PlayerStateMachine` (`120ms` input buffer, 3-hit melee -> Thread Energy -> Bow, i-frame dash-cancel, Mending Spool, `CameraRig` look-ahead), `Steering` + `EncounterDirector` (max 2 melee tokens) + 3 telegraphed enemy archetypes, clean minimalist V3 HUD, `SaveManager` v3, reactive melee/telegraph SFX. | **HARD CEO HUMAN PLAYTEST SIGN-OFF.** CEO plays the courtyard live (fresh tab, no `?debug=1`) and confirms it looks, moves, and fights like a real indie game. Zero work on `V3-M2` until YES. |
| **`V3-M2`** | **Hollow Haven Hub, 2-Min Playable Cold Open & Core Meta Loop**:<br>• Playable awakening intro -> Hollow Haven sanctuary hub with Heart-Stone Shrine, Workbench upgrades, Loom-Altar Relic slots, *Archivist-Unit 04* & *Loom-Keeper* NPCs (`V3-ART-05` portraits), Quest/Objective Journal, Bestiary/Lore Codex, and 3-Slot Save Select screen. | Clean boot -> 3-slot save -> cold open -> hub loop verified live on desktop & mobile touch. |
| **`V3-M3`** | **Zone 1 (*Overgrown Avenue*) + Artery Dungeon #1 (*Subway Sump*) + Boss #1 (*Sunken Conductor*)**:<br>• Multi-screen handcrafted Overgrown Avenue (cover, secret chests, destructibles, lore terminals, shortcut back to Hub, Heart-Beacon) -> 6–8 room handcrafted Subway Sump dungeon (Bow + Sparky circuit puzzle, shortcut) -> multi-phase *Sunken Conductor* boss -> Hollow Haven visibly blooms/evolves. | **CEO Playtest #2**: Full 20–30 minute end-to-end indie adventure vertical slice passes without a single debug artifact. |
| **`V3-M4`** | **Zone 2 (*Sunken Rail Yard*) + Artery #2 (*Freight Concourse*) + Boss #2 (*Loom-Widow*) + Illustrated World Map**:<br>• Flooded rail biome (`V3-ART-06`), Sparky rail-bridge switches, `Stitch-Stalker` + `Signal-Alpha` enemies, Freight Concourse dungeon + *Loom-Widow* boss, full Illustrated World Map (`M`) with Heart-Beacon fast travel, + 4 new Relics. | Full Zone 1 -> Zone 2 progression, fast travel, and Boss #2 verified via real-input QA. |
| **`V3-M5`** | **Zone 3 (*Glass Conservatory*) + Artery #3 (*Cathedral Root*) + Final Boss (*Strain Heart* 3-Phase) & Ending**:<br>• Shattered twilight greenhouse zone (`V3-ART-07`), Cathedral Root dungeon, 3-phase *Strain Heart* finale, playable blooming Hollow Haven epilogue walk, illustrated Ending cinematic, stats, & post-game continue. | Complete start-to-credits real-input playthrough (~1.5–2.5 hour full indie game). |
| **`V3-M6`** | **Final Polish, Balance, Reactive Audio Mix & True Public Launch**:<br>• Full 3-act difficulty/economy pacing pass, reactive exploration/combat/boss music stems, desktop/gamepad/mobile touch polish, 60 FPS zero-error audit, fresh V3.0 screenshots/trailer GIFs, and live GitHub Pages + itch.io launch. | Final CEO Launch Sign-Off (`QA_RUBRIC.md` v3 `PASS` across all 6 categories). |

---

## 5. Immediate Next Step (Once CEO Approves `INBOX-005`)

As soon as you approve this plan and flip autopilot back to `active` (or tell us to start right away), our team immediately executes **`V3-M1`** in strict order:
1. **`art-ux-director`** builds **`V3-ART-01` (`world_tileset_avenue.png`)**, **`V3-ART-02` (`ruin_props_destructibles.png`)**, **`V3-ART-03` (`combat_melee_fx.png`)**, and **`V3-ART-04` (Zone 1 enemy telegraph/attack sprites)** with Visual Proof Cards.
2. **`lead-engineer`** builds **`ZoneLoader` + `hollow_courtyard.json`**, **`PlayerStateMachine` + `InputBuffer` + `CameraRig`**, **`Steering` + `EncounterDirector` + 3 telegraphed enemy archetypes**, minimalist V3 `HudScene`, and `SaveManager` v3 (retiring the V2 grid `MainScene` from default boot).
3. **`qa-playtest-lead`** runs the new **Blind Real-Input Playtest Protocol** (zero `page.evaluate` cheating!) and enforces all 6 Automatic Blocker rules before handing `V3-M1` to the CEO for the **2-Minute Human Fun Gate**.
