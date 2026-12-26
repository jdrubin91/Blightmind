# Blightmind — Press Kit & Media Fact Sheet

> **Release**: Blightmind `V2.0` — Public Web Vertical Slice  
> **Status**: Ready for `launch-gate` audit and CEO external release sign-off  
> **Canonical Lore & Terminology**: Strictly aligned with [`BLIGHT_LORE.md`](../../BLIGHT_LORE.md)

---

## 1. Fact Sheet

| Field | Details |
| :--- | :--- |
| **Title** | **Blightmind** |
| **Tagline** | *"The Loom is Broken. The Blight Remembers."* |
| **Developer** | Blightmind Studio (Independent) |
| **Release Tier** | Free Public Web Vertical Slice (`V2.0`) |
| **Target Platforms** | Web Browser (Desktop & Mobile Web) via **GitHub Pages** and **itch.io** |
| **Input Support** | Keyboard + Mouse, Gamepad, Multi-Pointer Mobile Twin-Stick Touch (`?touch=1` or auto-detected) |
| **Genre** | Atmospheric Top-Down Survival-Attrition / Tactical Bow Action / Pixel Art |
| **Players** | Single-player *(post-slice 2–4 player family co-op is a future Phase 10 roadmap goal)* |
| **Estimated Playtime** | ~2–3 hours to clear all 3 **Blight Arteries** and reach the vertical-slice ending (plus free-roam continuation) |
| **Price & Business Model** | Free — zero ads, zero microtransactions, zero external tracking |
| **Tech Stack** | Phaser 3, TypeScript, Vite (static HTML5 bundle, local browser `localStorage` autosave) |
| **Visual Style** | Curated 64-color moody pixel art (Style Board v2), integer-scaled `1280×720` (`2×` world zoom), local OFL **`Pixelify Sans`** typography |
| **Audio** | 33 offline-synthesized PCM DSP sound effects + procedural WebAudio ambience, sparse synth motifs & proximity-scaled 60 bpm **Deep-Pulse** |
| **Content Notes** | Somber atmospheric tone; stylized ash-and-vine pixel combat with no gore, no profanity, and family-friendly browser access |

---

## 2. Elevator Pitch

### One-Sentence Hook
**Blightmind** is a somber, top-down pixel-art survival-attrition game where a silent **Weaver Child** and a relic brass spider-bot (**Sparky**) reclaim overgrown modern city ruins from a finite, learning planetary hive.

### Short Overview (Press Paragraph)
Set in **The Silent Weald**—a permanent twilight of concrete towers, rail viaducts, and fractured asphalt swallowed by violet-black vines—**Blightmind** pairs vulnerable, deliberate bow combat with persistent world attrition. Your living crimson **Scarf** *is* your health bar, fraying and draining toward ash-grey as you take damage. Alongside **Sparky**, an **Old Engineer** spider-bot that scavenges resources, holds dungeon pressure plates, and discharges stored **Ancient Light** in a life-saving **Panic Stun**, you thin out finite packs of adaptive **Soot-Walkers**, plant **Heart-Beacons** to push back **The Unravelling**, defend **Hollow Haven**'s **Heart-Stone** through **Blight Night** horde sieges, and descend into three pulsing underground **Blight Arteries** to shatter the multi-vessel **Strain Heart**.

---

## 3. World & Lore Overview (`BLIGHT_LORE.md`)

### The Silent Weald
The world did not end with a bang, but with a rhythmic, pulsing silence. Skeletal concrete towers, broken factories, abandoned vehicles, and rail viaducts rise through a sea of violet-black vines beneath a thick sky of drifting **Blight-Dust**. No human remains litter the streets—the Blight does not merely kill; it *assimilates*. Only isolated pockets where uncorrupted **White-Root** trees still endure emit enough faint light to hold the dark at bay.

### The Weaver Child & The First Thread
You play as a small, nameless, silent **Weaver Child**—the last flicker of uninfected life in a rewritten world. Wrapped around your neck is a crimson **Scarf** woven from the **First Thread**, acting as your literal vitality: long and vivid when whole, short, frayed, and desaturated when wounded. Because the child never speaks, emotion is carried by the whip of the scarf, the mechanical chirps of your companion, and the steady hum of the earth. Your recurve bow is carved from uncorrupted **White-Root** wood, loosing carved White-Root shafts for lethal disruption and light-threaded **Tracking Arrows** that stitch **Echo-Mind** nodes onto **Sparky**'s radar and your **Weaver's Watch** Map Table.

### Sparky (The Weaver-Bot)
A small brass-and-glass robotic spider left behind by the **Old Engineers**, **Sparky** is an anomaly built to protect the Weaver—hinting at a forgotten, half-failed Reset Protocol. Sparky is the only entity that remembers the world before. It scuttles with mechanical curiosity, detaches to harvest scrap, dead wood, and rubble, holds ancient membrane locks inside underground chambers, and releases stored **Ancient Light** in an emergency **Panic Stun** when its charge is about to fall.

### The Echo-Mind & The Steady Breath
The Blight is not a mindless spore cloud; it is **The Echo-Mind**—a calculating planetary neural network. Its creeping expansion (**The Unravelling**) moves like a slow, **Steady Breath** across unprotected ruins. Its foot soldiers, the **Soot-Walkers**, are humanoid forms of ash, vine, and shadow acting as white blood cells for a hostile planet:
* **The Lead & Predator Bursts**: Rather than blindly trailing behind you, alerted packs predict your trajectory and surge in coordinated sprints commanded by horned **Alphas** (or lone-survivor **Feral Alphas** and **Hardened Bark** / **Shadow-Step** **Mutators** as world age advances).
* **Telegraphed Adaptation**: Lean too heavily on a single damage type and the Echo-Mind learns, capping resistance at 35% with clear HUD/visual feedback—rewarding Tracking Arrow tags, full-draw White-Root pierces, Sparky zaps, and traps (**Vine-Snares**, **Glass-Spikes**, **Noisemakers**).
* **Hollow Haven & Blight Night**: Your sanctuary centers on the **Heart-Stone**. Purifying an underground **Blight Artery** provokes Dusk Threat—triggering a **Blight Night** siege led by armored **Signal-Alphas** whose defeat yields golden **Pure Scarf-Thread**.
* **Blight Arteries & The Strain Heart**: Deep beneath the ruined asphalt, concrete yields to pulsing organic corridors—the throat of the world—resounding with **The Deep-Pulse**. At the end of each artery waits the **Strain Heart**, a towering nerve-cathedral anchored by three destructible **Vessels**.

---

## 4. Art Direction & Audio Craft Notes

### Visual Craft (Style Board v2 & 64-Color Palette)
* **North Star**: Crisp, moody indie pixel art inspired by *Hyper Light Drifter*, *Eastward*, and *Death's Door*, grounded directly over the canonical ruined-city overworld painting (`assets/tiles/map.png`).
* **64-Color Master Palette (`assets/palette/blightmind_v2.png`)**: Expanded from an early 32-color prototype into a curated 64-color palette harmonized with `map.png` to deliver rich concrete, rust, brass, cloth, and twilight ramps while enforcing an unbroken visual readability rule:
  * **Weaver's Scarf** = the **only saturated crimson red** on screen.
  * **The Blight & Echo-Mind** = deep violet, dark plum, electric magenta, and warning ember.
  * **Old Engineer Relics & UI** = warm weathered brass paired with luminous teal glass.
* **4-Direction Craft + 8-Angle Aiming (`D4-rev`)**: Every character and enemy spritesheet (`ART-01..06`) focuses frame budgets on 4 crisp cardinal/¾ facings (`S`, `N`, `E` + mirrored `W`) for expressive silhouettes, anticipation, and smear frames, paired with 8-angle snapped `BowOverlay` aiming, integer `2×` pixel scaling (`pixelArt: true`, `roundPixels: true`), and tactile game-feel layers (35–50 ms hit-stop, 60 ms white hit-flash, directional knockback, squash/stretch, and an 8-node Verlet crimson scarf).
* **Weathered-Brass UI & Typography (`D22`)**: Bundles the open-source OFL **`Pixelify Sans`** typeface locally in `public/fonts/` across a diegetic brass-and-dark-glass tactical HUD, custom draw-charge reticle, 5-tab **Weaver's Watch**, and responsive `390×844` mobile twin-stick overlay.

### Audio Craft (Offline DSP + Procedural WebAudio)
* **33 Tactile Offline DSP SFX (`tools/audio/make_sfx.mjs`)**: Zero-dependency deterministic Node.js PCM synthesis (mono 16-bit `22050 Hz` WAVs, ~452 KB total) crafting organic bowstring tension, resonant White-Root releases, brass turret clicks, shattering glass spikes, Sparky chirps, and muffled ash dissolves—explicitly tuned to avoid harsh retro bleeps.
* **Runtime WebAudio Soundscape (`src/systems/AudioSystem.ts`)**: Looping filtered brown/pink ruin wind, warm detuned sub-drones, sparse twilight Dsus2 / D minor 9 synth phrases, and a proximity-scaled **60 bpm Deep-Pulse** (`1.0 Hz`) sub-heartbeat that rises cleanly as you approach an unpurified Blight Artery, descend underground, or brace for Blight Night.
* **Clean CC0 Swap Architecture (`assets/audio/CREDITS.md`)**: Every SFX cue and music/ambience slot is registered in `AssetManifest.ts` for drop-in replacement without touching gameplay code.

---

## 5. Exact Media & Visual Asset Manifest

All promotional art, style boards, and automated `qa_sheet.py`-verified visual proof artifacts live directly in the repository:

### Storefront Key Art & Banners
| Asset | Exact Path | Dimensions / Purpose |
| :--- | :--- | :--- |
| **itch.io Cover Art** | [`docs/marketing/cover_630x500.png`](cover_630x500.png) | `630×500` PNG — itch.io catalog thumbnail & storefront cover |
| **Hero / Press Banner** | [`docs/marketing/banner_1280x720.png`](banner_1280x720.png) | `1280×720` PNG — 16:9 press header, itch.io banner & social card |

### Style Board & Master Palette
| Asset | Exact Path | Purpose |
| :--- | :--- | :--- |
| **Style Board v2** | [`assets/style/style_board_v2.png`](../../assets/style/style_board_v2.png) | Canonical visual north star (Weaver, Sparky, Soot-Walker & Blight creep) |
| **64-Color Master Palette** | [`assets/palette/blightmind_v2.png`](../../assets/palette/blightmind_v2.png) | Locked 64-color swatch harmonized with `assets/tiles/map.png` |

### Production Proof Archive (`assets/style/proofs/art01..art07/`)
Each `ART-01..ART-07` directory packages a **4× pixel-crisp contact sheet**, an **animated preview GIF**, and a **2× in-game scene composite** suitable for press galleries, devlogs, and social breakdowns:

| Pack | Exact Directory | Featured Assets & Contents |
| :--- | :--- | :--- |
| **ART-01** | [`assets/style/proofs/art01/`](../../assets/style/proofs/art01/) | **The Weaver (4-dir v2 + Bow Overlay)** — `art01_contact_4x.png`, `art01_preview.gif`, `art01_map_composite_2x.png` |
| **ART-02** | [`assets/style/proofs/art02/`](../../assets/style/proofs/art02/) | **Sparky & Companion FX** — `art02_contact_4x.png`, `art02_preview.gif`, `art02_map_composite_2x.png` (4-dir scuttle/zap/loot, perched mini, Ancient Light Panic Stun ring) |
| **ART-03** | [`assets/style/proofs/art03/`](../../assets/style/proofs/art03/) | **Soot-Walker, Horned Alpha & Combat FX** — `art03_contact_4x.png`, `art03_preview.gif`, `art03_map_composite_2x.png` (arrows, tag marker, alert icons) |
| **ART-04** | [`assets/style/proofs/art04/`](../../assets/style/proofs/art04/) | **Overworld Territory, Props & Traps** — `art04_contact_4x.png`, `art04_preview.gif`, `art04_map_composite_2x.png` (16-tile NESW Blight creep, dithered fog, Heart-Beacons, tunnel mouths, resource nodes, Vine/Glass/Noise traps, Scarf-Fragment & Thread pickups) |
| **ART-05** | [`assets/style/proofs/art05/`](../../assets/style/proofs/art05/) | **Hollow Haven Base & Blight Night Threats** — `art05_contact_4x.png`, `art05_preview.gif`, `art05_map_composite_2x.png` (Heart-Stone + glow, fortifications, 8-angle brass turret, Blight Night horde & armored Signal-Alpha) |
| **ART-06** | [`assets/style/proofs/art06/`](../../assets/style/proofs/art06/) | **Blight Artery Dungeon & Strain Heart Boss** — `art06_contact_4x.png`, `art06_preview.gif`, `art06_map_composite_2x.png` (organic dungeon tileset, 192×192 Strain Heart, 64×64 Vessels, spores, slam telegraph & Blight-Fog) |
| **ART-07** | [`assets/style/proofs/art07/`](../../assets/style/proofs/art07/) | **Phase 7 Brass UI Pack & Key Art** — `art07_contact_4x.png`, `art07_preview.gif`, `art07_map_composite_2x.png` (Weaver's Watch frame, 9-slice brass panels, HUD icons, charge reticle, touch joysticks, Title & Ending key art) |

### Gameplay GIF & Screenshot Capture Shot List
For live-captured `1280×720` (`2×` integer zoom) trailer clips and storefront screenshots covering all 5 signature moments (Hollow Haven Awakening, Predator Burst Skirmish, Heart-Beacon Pushback, Blight Night Perimeter Siege, and Strain Heart Vessel Break), see [`docs/company/MARKETING.md` §4](../company/MARKETING.md#L126-L140).

---

## 6. Press & Community Usage Notes

* All screenshots, proof GIFs, cover/banner art, and audio clips in this press kit may be freely used for editorial coverage, indie showcases, streams, and community write-ups with credit to **Blightmind Studio**.
* **Canonical Spelling**: Always style as **Blightmind** (one word), **Hollow Haven**, **The Silent Weald**, **The Echo-Mind**, **Soot-Walkers**, **Heart-Stone**, **Heart-Beacons**, **Blight Arteries**, **Strain Heart**, and **Weaver's Watch**.
