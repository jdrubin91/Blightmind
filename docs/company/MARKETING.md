# Blightmind — Positioning, Storefront Copy & GIF Capture Brief

> **Owner**: `marketing-storefront` (aligned with `game-director`, `art-ux-director`, `qa-playtest-lead`, and CEO)
> **Target Release (`INBOX-002` / `D7` / `D8`)**: **Free Public Web Vertical Slice on GitHub Pages + itch.io** (desktop browser + full mobile touch browser play, built for founder & family)
> **Status**: **Storefront Copy, Press Kit & Launch Devlog Ready for `launch-gate`** *(All deliverables drafted locally under `docs/marketing/`; external publishing gated on `launch-gate` audit & CEO sign-off)*

---

## 0. M4 Launch Deliverables Index (`docs/marketing/`)

| Deliverable | File Path | Status | Purpose |
| :--- | :--- | :---: | :--- |
| **itch.io Storefront Copy & Embed Spec** | [`docs/marketing/ITCH_STORE_PAGE.md`](../marketing/ITCH_STORE_PAGE.md) | **Ready for `launch-gate`** | Ready-to-paste itch.io metadata, `1280×720` HTML5 embed settings, body copy, Desktop/Gamepad/Mobile (`?touch=1`) controls table, tags & content rating |
| **Press Kit & Media Fact Sheet** | [`docs/marketing/PRESS_KIT.md`](../marketing/PRESS_KIT.md) | **Ready for `launch-gate`** | Fact sheet, elevator pitch, full `BLIGHT_LORE.md` overview, 64-color Style Board v2 / DSP audio craft notes & exact `cover`/`banner`/`art01..art07` asset manifest |
| **Launch Devlog #01** | [`docs/marketing/DEVLOG_01_VERTICAL_SLICE.md`](../marketing/DEVLOG_01_VERTICAL_SLICE.md) | **Ready for `launch-gate`** | Launch-day announcement introducing `V2.0` Web Vertical Slice, `ART-00..07` overhaul, tactical combat feel & family-friendly browser/mobile play |
| **Storefront Cover Art (`630×500`)** | [`docs/marketing/cover_630x500.png`](../marketing/cover_630x500.png) | **Art Track (`ART-07` / M4)** | itch.io catalog cover thumbnail |
| **Storefront / Press Banner (`1280×720`)** | [`docs/marketing/banner_1280x720.png`](../marketing/banner_1280x720.png) | **Art Track (`ART-07` / M4)** | 16:9 itch.io header banner & press kit hero image |

---

## 1. Positioning & Hook

### One-Line Tagline
> **"The Loom is Broken. The Blight Remembers."**

### Elevator Pitch
**Blightmind** is a somber, top-down survival-attrition game set in overgrown modern ruins. Playing as a silent **Weaver Child** whose living crimson **Scarf** *is* their health bar, you partner with **Sparky**—a relic brass-and-glass spider-bot built by the **Old Engineers**—to push back **The Unravelling**. Every **Soot-Walker** pack in the **Silent Weald** belongs to a finite, learning planetary neural network (**The Echo-Mind**) that predicts your trajectory, adapts to repetitive tactics, and defends three pulsing underground **Blight Arteries** anchored by the **Strain Heart**.

### Genre & Mood Pillars
- **Genre**: Atmospheric Top-Down Survival-Attrition / Tactical Bow Action / Pixel Art
- **Visual & Tone North Star**: Crisp, moody indie pixel art (*Hyper Light Drifter* / *Eastward* / *Death's Door*) grounded in a curated 48–64 color palette over ruined concrete towers, rail viaducts, and fractured asphalt (`map.png`).
- **Four Core Gameplay Pillars (True to Vertical Slice)**:
  1. **Vulnerability & Living Health**: Your trailing red **Scarf** (woven from the **First Thread**) shortens, frays, and desaturates as you take damage, tearing into a recoverable **Scarf-Fragment** if you fall. Drawing your **White-Root** bow slows your stride—every shot is a commitment.
  2. **Sparky, Physical Companion**: **Sparky** scuttles beside you, physically detaches to scavenge scrap/wood/stone nodes or hold dungeon pressure plates, and discharges stored **Ancient Light** in a life-saving **Panic Stun** when a lethal blow nears (10–15 min active cooldown, upgradable to ~5 min; disabled in boss arenas).
  3. **Finite Population & Tactical Attrition**: Soot-Walkers roam until alerted, hunt in **Predator Bursts**, anticipate your path (**The Lead**), and adapt up to a 35% resistance cap—countered cleanly by **Tracking Arrows**, full-draw **White-Root** pierces, **Glass-Spikes**, **Vine-Snares**, and **Noisemakers**. Cleared packs stay dead and reclaim cells back to **Hollow Haven**.
  4. **Fortify, Push Back, Descend**: Plant **Heart-Beacons** as forward supply outposts against the 90-second **Unravelling**, fortify **Hollow Haven**'s **Heart-Stone** for gameplay-driven **Blight Night** horde sieges, and purge all three **Blight Arteries** by shattering the multi-vessel **Strain Heart**.

### Honesty Guardrail (Slice vs. Vision)
- **Live in M4 Vertical Slice**: Single-player 100×100 overworld, 3 procedural **Blight Artery** dungeons + **Strain Heart** boss, **Blight Night** siege defense, **Weaver's Watch** upgrades/Map Table, offline Unravelling drift (capped at ≤ 8 frontier cells), desktop + gamepad + mobile touch controls.
- **Never Promise for Vertical Slice**: **Phase 10 Family Co-op (2–4 players)**, Gun.js/CRDT multiplayer, or native Steam/iOS/Android store builds. Those remain parked post-slice on `ROADMAP.md` (`D1`, `D17`).

### Strict `BLIGHT_LORE.md` Terminology Checklist

| Always Say (Canonical Lexicon) | Never Say (Banned Clichés / Wrong Lore) |
| :--- | :--- |
| **The Silent Weald**, ruined concrete towers, rail viaducts, fractured asphalt, weathered Old Engineer tech | "Medieval kingdom", "stone keeps of the elders", "ancient castles", "knights/peasants" |
| **The Weaver Child** (silent, nameless), **First Thread** scarf, **Scarf-Fragment** | "Hero/warrior", "HP potions", "dropped soul / corpse run", "mana" |
| **White-Root** bow & shafts (damage), **Tracking Arrows** (threads of light) | "Magic bow", "fire/ice/holy spells", "enchanted quiver" |
| **Sparky (The Weaver-Bot)**, Old Engineer brass-and-glass spider-bot, **Ancient Light** (**Panic Stun**) | "Pet drone", "magic familiar", "fairy", "laser turret companion" |
| **The Echo-Mind** (planetary neural network), **The Steady Breath**, **The Unravelling** | "Mindless fungus/mushrooms", "zombie plague", "undead curse", "evil dark lord" |
| **Soot-Walkers** (ash, vine, shadow), **Alphas**, **Feral Alphas**, **Signal-Alphas**, **Mutators** (**Hardened Bark**, **Shadow-Step**) | "Skeletons", "goblins", "orcs", "zombies", "mutants" |
| **Hollow Haven**, **Heart-Stone**, **Heart-Beacons** | "Starter village", "campfires", "save crystal", "mana pylon" |
| **Blight Arteries**, **The Deep-Pulse**, **Strain Heart** (3 vessels) | "Crypts", "catacombs", "necromancer lair", "Weeping Mass" |
| **Weaver's Watch**, **Pure Scarf-Thread**, **Neural Skills** | "Skill tree spellbook", "gold coins", "XP orbs" |

---

## 2. itch.io Storefront Page Draft

> *Full ready-to-paste storefront copy, HTML5 embed configuration (`1280×720`, fullscreen, mobile-friendly), tags, and content rating live in [`docs/marketing/ITCH_STORE_PAGE.md`](../marketing/ITCH_STORE_PAGE.md). Summary preserved below for quick studio reference.*

### Metadata & Fields
- **Title**: `Blightmind`
- **Short Tagline** *(108 / 120 chars)*:
  `A silent child and a brass spider-bot reclaim overgrown modern ruins from a finite, learning planetary hive.`
- **Release Classification**: Game (HTML5 / Playable in Browser)
- **Pricing**: Free (Public Web Vertical Slice)
- **Genre**: Survival / Action / Tactical
- **Tags** *(up to 10 itch.io tags)*:
  `pixel-art`, `top-down`, `survival`, `atmospheric`, `post-apocalyptic`, `bow`, `base-defense`, `stealth`, `singleplayer`, `browser`
- **Input Methods**: Keyboard + Mouse, Gamepad, Touch Screen (Mobile Web)
- **Session Length**: 2–3 hour vertical slice (auto-saves locally in browser)

### Atmospheric Storefront Description (itch.io Body Copy)

> **The Loom is broken. The Blight remembers.**
>
> The world did not end with a bang, but with a rhythmic, pulsing silence. Concrete towers and rail viaducts poke through violet-black vines beneath a permanent twilight of drifting **Blight-Dust**. You are a silent **Weaver Child**—the last flicker of uninfected life—guided only by **Sparky**, a weathered brass-and-glass spider-bot left behind by the **Old Engineers**.
>
> **Your Scarf Is Your Life.**  
> Woven from the First Thread, your crimson scarf trails behind every step. Take a hit and it shortens, frays, and drains to ash-grey. Fall in the wild and it tears into a **Scarf-Fragment**, leaving **Hollow Haven** weaker until you walk back to mend what was lost.
>
> **A Finite, Learning Enemy.**  
> The **Echo-Mind** is not a mindless blight—it is a planetary nervous system. Its **Soot-Walkers** stalk the ruins, predict your trajectory, surge in **Predator Bursts**, and adapt up to 35% against spammed attacks. Tag packs with light-threaded **Tracking Arrows**, slow their stride with **Glass-Spikes** and **Vine-Snares**, or draw your **White-Root** bow to full tension for a piercing strike. Every Soot-Walker pack you clear stays dead, reclaiming the Silent Weald cell by cell.
>
> **Push Back the Unravelling. Survive Blight Night.**  
> Plant **Heart-Beacons** as forward outposts to halt **The Steady Breath** and restock in the field. Fortify **Hollow Haven**'s **Heart-Stone** with walls, pits, and brass sentries before **Blight Night** brings a marching horde led by armored **Signal-Alphas**. Then descend into three pulsing **Blight Arteries**—solve pressure-plate locks alongside Sparky and shatter the multi-vessel **Strain Heart** to quiet the world… for now.

### Key Vertical-Slice Features (Bullet List)
- **Tactile Bow & Diegetic Health**: Charge White-Root arrows (slowing movement on draw), weave 8-direction backpedal shots, and read your health directly from your trailing procedural scarf.
- **Physical Spider-Bot Partner**: Send Sparky to scavenge scrap and dead-tree nodes, hold dungeon plates, zap nearby threats, and trigger a life-saving **Panic Stun** shockwave before lethal hits.
- **Persistent World Attrition**: Finite Soot-Walker packs across a 100×100 ruined city map, permanent limb-crippling traps, telegraphed Echo-Mind resistance, and a 90-second **Unravelling** push-and-pull (with gentle capped offline drift).
- **Forward Outposts & Siege Defense**: Build up to 8 **Heart-Beacons** for field resupply, fortify **Hollow Haven** with brass sentry turrets and spike pits, and kite **Blight Night** waves for **Pure Scarf-Thread**.
- **3 Procedural Blight Arteries**: Multi-room organic tunnels culminating in the 3-vessel **Strain Heart** boss with persistent vessel checkpoints and permanent **Neural Skill** unlocks.
- **Moody Synthesized Soundscape**: 33 bespoke offline DSP sound effects layered over procedural WebAudio ruin wind, sparse twilight synth motifs, and a proximity-scaled **60 bpm Deep-Pulse** heartbeat.
- **Zero-Install Desktop & Phone Play**: Plays in-browser with Keyboard/Mouse, Gamepad, or multi-pointer Twin-Stick Mobile Touch controls (`?touch=1` or auto-detected).

### Controls Summary (Desktop, Gamepad & Mobile Touch)
*(Synced with `InputManager.ts`, `TitleScene.ts`, and `TouchInput.ts`; full formatted storefront table in [`docs/marketing/ITCH_STORE_PAGE.md`](../marketing/ITCH_STORE_PAGE.md).)*

| Action | Keyboard & Mouse | Gamepad | Mobile Twin-Stick *(Auto / `?touch=1`)* |
| :--- | :--- | :--- | :--- |
| **Move** | `W` `A` `S` `D` | Left Stick | Left-thumb floating virtual stick |
| **Aim & Draw Bow** | `Mouse` + Hold `Left Click` (or `F`), release to fire | `Right Stick` + Hold `A` | Right-thumb drag to aim & charge; release to fire *(drag to center to cancel)* |
| **Switch Arrow (Damage / Tracking)** | `Q` or `Mouse Wheel` | `Y` | Arrow Toggle thumb button |
| **Dodge Roll** | `Space` | `RB` | Dodge thumb button |
| **Interact / Send Sparky / Descend** | `E` | `B` | Interact thumb button |
| **Select & Place Traps** | `1` / `2` / `3`, then `T` | `D-Pad Left/Down/Right`, then `X` | Trap thumb button / Watch slot |
| **Fortify Hollow Haven Perimeter** | `Z` Wall · `X` Sentry · `C` Spike Pit · `V` Pit · `B` Repair | `B` Context Interact | Context Interact at perimeter |
| **Weaver's Watch (Upgrades / Map Table)** | `Tab` | `Select / View` | Watch HUD button |
| **Quick Map / Pause & Settings** | `M` / `Esc` | `Start / Menu` | Pause / Settings HUD icon |

---

## 3. GitHub Pages Demo README / Landing Copy

> *Concise landing blurb for the GitHub Pages web demo (`base: './'`) and playable build header.*

### Playable Web Vertical Slice Blurb
**Blightmind (Web Vertical Slice)** — *The Loom is broken. The Blight remembers.*  
Explore a 100×100 ruined modern city as a silent Weaver Child alongside Sparky, your brass-and-glass spider-bot. Thin out finite Soot-Walker packs with White-Root arrows and field traps, plant Heart-Beacons to hold back the Unravelling, defend Hollow Haven during Blight Night sieges, and purge all three underground Blight Arteries. Progress autosaves locally in your browser.

### Controls Quickstart
- **Move & Dodge**: `WASD` + `Space` *(Touch: left-thumb stick + Dodge button)*
- **Aim, Charge & Fire**: Aim with `Mouse`, hold `Left Click` (`F`) to draw until your reticle flashes full **White-Root** pierce, release to fire *(Touch: right-thumb drag & release)*
- **Tracking Arrows & Traps**: `Q` / wheel to tag enemies (`+25%` damage + Sparky radar pulse); `1–3` + `T` to set Vine-Snares, Glass-Spikes, or Noisemakers
- **Interact & Fortify**: `E` near resource nodes, Heart-Beacons, Hollow Haven walls/turrets, or Blight Artery mouths
- **Weaver's Watch**: `Tab` for Sparky upgrades, Trap restock, Map Table heat zones, and Neural Skills

### Playtest Feedback Callout
Playing the vertical slice with us? Tell us:
1. **Controls & Feel**: Did bow charging, dodging, and mobile touch/aim feel responsive on your device?
2. **Clarity Without Docs**: Could you tell when **Predator Burst** sprints, **Echo-Mind** adaptation, and **Heart-Beacon** protection were active?
3. **Pacing**: How long did your first pack clear, first **Blight Artery**, and first **Blight Night** take?

*(Share notes directly in our playtest thread / feedback form linked below the canvas—every run helps tune the slice before full release.)*

---

## 4. 5-Shot GIF & Screenshot Capture Brief (M4 Trailer & Storefront)

> **Capture Standards (Coordinated with `art-ux-director` & `qa-playtest-lead`)**:
> - **Resolution & Zoom**: Native `1280×720` viewport at integer `2×` overworld/dungeon camera zoom (`pixelArt: true`, `roundPixels: true`, zero non-integer scaling shimmer).
> - **Style Target**: Capture only after `ART-01..07` + Phase 7 `Pixelify Sans` brass/dark-glass HUD land so clips show the locked 48–64 color *Hyper Light Drifter* / *Eastward* / *Death's Door* look.
> - **Loop Length**: **4–6 seconds** per GIF (clean start/end readability, 24–30 FPS export, < 8 MB each for itch.io). Capture a companion **1280×720 PNG screenshot** on the peak action frame of each shot.

| # | Moment & Narrative Beat | Exact Camera Framing & Environment | Required HUD / Visual State | Target Loop & Peak Screenshot Frame |
| :---: | :--- | :--- | :--- | :--- |
| **1** | **Hollow Haven Awakening & Sparky Perched** | Centered on the glowing **Heart-Stone** at Hollow Haven (`[50,50]`) framed by concrete ruin edges, brass-and-glass relic touches, and drifting twilight **Blight-Dust**. Weaver stands idle with full-length flowing crimson **Scarf**, then takes 3 slow steps south as **Sparky** detaches and scuttles behind. | **Full crimson Scarf** (100/100), crisp brass HUD corner badges, **Sparky Ready** ring, no debug overlay (`?debug=1` OFF). | **4.5s loop** — Peak frame: Sparky perched/hovering beside the glowing Heart-Stone while the Weaver's long scarf ripples in the twilight breeze. |
| **2** | **Predator Burst Skirmish & White-Root Pierce** | Overworld violet-black Blight frontier near fractured asphalt. An **Alpha** and 3 **Soot-Walkers** spot the Weaver (`!` alert) and trigger a fast **Predator Burst**; Weaver backpedals in 8-dir aim, drops **Glass-Spikes**, charges to full **White-Root** draw, and pierces two lined-up Soot-Walkers (white hit-flash + hit-stop + ash dissolve). | Partial frayed scarf (~65/100), **Tracking / White-Root reticle** at full charge, Echo-Mind adaptation chip visible if triggered, trap counter decrementing. | **5.5s loop** — Peak frame: White-Root arrow mid-pierce connecting two hit-flashed Soot-Walkers as red scarf trails opposite the aim vector. |
| **3** | **Heart-Beacon Outpost & 90s Unravelling Pushback** | Border between encroaching **Blight creep** tiles and reclaimed **map.png** city ruins. Weaver clears the last Soot-Walker of a pack (radius-4 cell reclamation flash + thread pickup), walks to a frontier cell, and plants a **Heart-Beacon** (`[E]`). End clip with a slow **Unravelling** violet creep tick halting cleanly at the beacon's warm light radius. | Context prompt `[E] Plant Heart-Beacon` → toast *"The Steady Breath falters here."*, minimap flipping violet → clean city tiles, Sparky scavenging a nearby scrap node. | **5.5s loop** — Peak frame: Beacon igniting warm brass/teal light ring pushing back the creeping violet Blight edge while Sparky loots nearby. |
| **4** | **Blight Night Siege at the Fortified Perimeter** | Hollow Haven under **Blight Night** twilight vignette tint. Brass **Sentry Turrets** rotate (8-dir) firing searing brass bolts across **Walls** and **Spike Pits** while a sluggish horde marches toward the Heart-Stone. Weaver kites the flank, sniping a glowing **Signal-Alpha** to drop golden **Pure Scarf-Thread**. | Heart-Stone HP bar visible in HUD, **Blight Night Wave 2/3** banner/counter, Sparky discharging cyan **Panic Stun** ring or zapping flankers. | **6.0s loop** — Peak frame: Crossfire of sentry bolts, Signal-Alpha aura, and Weaver mid-dodge roll with golden Pure Scarf-Thread popping onto asphalt. |
| **5** | **Blight Artery Dungeon & Strain Heart Vessel Break** | Inside a dark, pulsing **Blight Artery** (`DungeonScene`, 140px light hole around Weaver + glowing organic veins). **Strain Heart** (192×192 pulsing core) drops a red circular **Tendril Slam** telegraph; Weaver dodges clear and lands a charged shot shattering the active **Vessel** (64×64) in a shockwave burst. | Dungeon darkness vignette, **Vessel HP** / boss telegraph clearly legible, Sparky Panic Stun icon visibly locked/disabled in boss chamber. | **5.0s loop** — Peak frame: Red ground slam telegraph ring just outside Weaver's dodge trail as the glowing Strain Heart vessel fractures in sparks. |

---

## 5. Pre-Launch Escalation Note (`launch-gate`)

> [!IMPORTANT]
> **CEO Sign-Off Required Before Any External Publishing**
> Per `docs/company/CHARTER.md` §4 and `.agents/plugins/blightmind-studio/skills/launch-gate/SKILL.md`:
> - All copy, metadata, and capture briefs in this document are **local drafts only**.
> - **No agent** may create an itch.io account, upload a public build, configure external storefront pages, or announce a release autonomously.
> - External publishing to **GitHub Pages** (public repo pages) and **itch.io** remains strictly gated on:
>   1. Completion of **M1–M4** milestones (`ROADMAP.md`),
>   2. Full `launch-gate` audit across `lead-engineer`, `art-ux-director`, `qa-playtest-lead`, `marketing-storefront`, and `game-director`, and
>   3. Explicit **CEO approval** via `docs/company/CEO_INBOX.md` / in-app executive sign-off.
