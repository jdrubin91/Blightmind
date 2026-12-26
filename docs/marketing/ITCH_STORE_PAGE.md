# Blightmind — itch.io Storefront Page (Ready-to-Paste)

> **Release Target**: Free Public Web Vertical Slice (`V2.0`) — HTML5 Browser Build (`itch.io` + `GitHub Pages`, per `D7`/`D8`)  
> **Status**: Ready for `launch-gate` audit and CEO publishing sign-off (local draft only)

---

## 1. itch.io Project Metadata Fields

| Field | Value |
| :--- | :--- |
| **Title** | `Blightmind` |
| **Project URL Slug** | `blightmind` |
| **Short Description / Tagline** *(108 / 120 chars)* | `A silent child and a brass spider-bot reclaim overgrown modern ruins from a finite, learning planetary hive.` |
| **Classification** | `Games` |
| **Kind of Project** | `HTML` (Playable in browser) |
| **Pricing** | `Free` *(No payments / optional donations off for family & public slice)* |
| **Release Status** | `Prototype` or `In development` *(Vertical Slice V2.0)* |
| **Genre** | `Survival` *(Secondary feel: Action / Tactical)* |
| **Tags** *(10 / 10 max)* | `pixel-art`, `top-down`, `survival`, `atmospheric`, `post-apocalyptic`, `bow`, `base-defense`, `stealth`, `singleplayer`, `browser` |
| **Average Session** | `A half-hour` to `A few hours` *(Full vertical slice runs ~2–3 hours; auto-saves locally in browser)* |
| **Multiplayer Features** | `None` *(Single-player vertical slice)* |
| **Inputs** | `Keyboard`, `Mouse`, `Gamepad (any)`, `Touchscreen` |
| **Accessibility** | `Configurable controls reference`, `Independent audio volume sliders`, `Screen shake toggle`, `Optional mobile aim-snap assist`, `Skippable/replayable contextual tutorial` |
| **Cover Image** | `docs/marketing/cover_630x500.png` (`630×500`) |
| **Banner / Header Image** | `docs/marketing/banner_1280x720.png` (`1280×720`) |

---

## 2. Recommended itch.io HTML5 Embed Settings

Configure these exact settings under **Edit Game → Embed options** when uploading the `dist/` ZIP bundle (`base: './'`):

- **Viewport dimensions**: `1280` × `720` px *(matches native Phaser `Scale.FIT` canvas aspect ratio)*
- **Embed in page**: `Click to launch in fullscreen` *(recommended on mobile)* or `Embed in page` with `Automatically start on page load` **unchecked** *(ensures the first click cleanly unlocks browser WebAudio ambience & DSP SFX)*
- **Mobile friendly**: **Checked** *(enables portrait/landscape scaling and automatic twin-stick touch controls; desktop users can also test touch mode via `?touch=1`)*
- **Fullscreen button**: **Checked** *(gives desktop and tablet players crisp integer-scaled play)*
- **Scrollbars**: **Unchecked**
- **SharedArrayBuffer support**: **Unchecked** *(not needed; keeps broad browser compatibility)*
- **Frame options**: Standard iframe; local progress saves automatically to browser `localStorage` (`blightmind_world_state` + `blightmind_settings`).

---

## 3. Ready-to-Paste Storefront Body Copy

> **The Loom is Broken. The Blight Remembers.**
>
> The world did not end with a bang, but with a rhythmic, pulsing silence. Concrete towers, rail viaducts, and fractured asphalt poke through violet-black vines beneath a permanent twilight of drifting **Blight-Dust**. You are a silent **Weaver Child**—the last flicker of uninfected life—guided only by **Sparky**, a weathered brass-and-glass spider-bot built by the **Old Engineers**.
>
> Your crimson **Scarf**, woven from the **First Thread**, *is* your life force. Push back **The Unravelling**, fortify **Hollow Haven**, and descend into three pulsing **Blight Arteries** to quiet the planetary neural network known as **The Echo-Mind**.

### What Awaits in the Silent Weald

* **Tactile Bow Combat & Living Scarf Health**  
  Face the ruins with crisp 4-direction character animation and 8-angle **White-Root** bow aiming. Drawing your bow slows your stride to a deliberate stalk—every shot is a commitment. Full-draw **White-Root** shafts pierce cleanly through lined-up foes with tactile hit-stop and knockback, while your flowing procedural crimson **Scarf** visibly shortens, frays, and drains toward ash-grey as you take damage. If you fall, your torn **Scarf-Fragment** stays behind to be recovered—or mended back at the **Heart-Stone**.
* **Sparky, Your Old Engineer Companion**  
  **Sparky** scuttles faithfully at your heels or perches on your back. Dispatch it to scavenge scrap piles, dead trees, and rubble for Threads, command it to hold pressure plates inside underground chambers, and rely on its close-range zaps during tight skirmishes. When a lethal blow draws near, Sparky discharges stored **Ancient Light** in a life-saving **Panic Stun** shockwave that freezes surrounding threats and grants a brief escape surge *(12-minute active cooldown, upgradable down to 5 minutes via the **Weaver's Watch**; locked inside Strain Heart boss chambers)*.
* **Finite Packs, Learning AI & Heart-Beacon Outposts**  
  Every **Soot-Walker** pack in this 100×100 ruined city belongs to a finite population. Packs roam until alerted, coordinate through horned **Alphas**, surge in **Predator Bursts**, anticipate your path (**The Lead**), and adapt up to a telegraphed 35% resistance against spammed attacks. Counter the Echo-Mind with light-threaded **Tracking Arrows** *(+25% damage + Sparky radar pulses + Map Table heat zones)*, **Vine-Snares**, permanent limb-crippling **Glass-Spikes**, and **Noisemakers**. Clear a pack and the ruins stay reclaimed—plant up to 8 **Heart-Beacons** as forward supply outposts to halt the 90-second **Unravelling** and restock in the field *(with gentle, capped offline drift so your sanctuary is never destroyed while you are away)*.
* **Blight Night Sieges at Hollow Haven**  
  Purifying a **Blight Artery** stirs Dusk Threat—once you return near **Hollow Haven**, a 4-minute preparation countdown begins. Reinforce the **Heart-Stone** perimeter with Walls, rotating 8-angle brass Sentry Turrets, Spike Pits, and Pits before marching hordes arrive under a darkened sky. Kite flankers off your defenses and hunt armored **Signal-Alphas** for golden **Pure Scarf-Thread**. Even if the Heart-Stone shatters, a corrupted-sanctuary reclaim mission lets you fight to restore your home.
* **Three Procedural Blight Arteries & The Strain Heart**  
  Step beneath the asphalt into the living veins of the planet. Solve two-plate membrane locks alongside Sparky, slip through solo crawlspace vents, survive sealed pack chambers, and confront the pulsing 3-vessel **Strain Heart**. Broken vessels persist as checkpoints across attempts, rewarding permanent max Scarf growth and permanent **Neural Skill** unlocks.
* **Moody Synthesized Soundscape & 60 bpm Deep-Pulse**  
  Built with 33 bespoke offline DSP sound effects—resonant bowstring draws, brass turret clicks, shattering glass, and muffled ash dissolves—layered over a somber procedural WebAudio wind-and-drone bed, sparse twilight synth motifs, and a proximity-scaled **60 bpm Deep-Pulse** heartbeat that intensifies as you approach an unpurified Artery.
* **Play Anywhere: Desktop, Gamepad & Mobile Twin-Stick Touch**  
  Zero install required. Play smoothly in your browser with Keyboard & Mouse, a USB/Bluetooth Gamepad, or full multi-touch **Mobile Twin-Stick** controls *(left floating move stick, right drag-to-aim/charge with center-deadzone cancel, right-arc thumb buttons, optional gentle aim-snap assist, and responsive portrait scaling)*.

---

## 4. Controls Reference

| Action | Keyboard & Mouse | Gamepad | Mobile Twin-Stick *(Auto / `?touch=1`)* |
| :--- | :--- | :--- | :--- |
| **Move** | `W` `A` `S` `D` | Left Stick | Left-thumb floating virtual stick |
| **Aim & Draw Bow** | `Mouse` + Hold `Left Click` (or `F`), release to fire *(full draw = piercing White-Root shot)* | `Right Stick` + Hold `A` | Right-thumb drag to aim & charge; release to fire *(drag back to center deadzone to cancel)* |
| **Switch Arrow (Damage / Tracking)** | `Q` or `Mouse Wheel` | `Y` | **Arrow** thumb button |
| **Dodge Roll** | `Space` | `RB` | **Dodge** thumb button |
| **Interact / Send Sparky / Descend** | `E` | `B` | **Interact** thumb button |
| **Select Trap (Vine / Glass / Noise)** | `1` / `2` / `3` | `D-Pad Left` / `Down` / `Right` | Cycle / select via **Weaver's Watch** or HUD slot |
| **Place Selected Trap** | `T` | `X` | **Trap** thumb button |
| **Fortify Hollow Haven Perimeter** | `Z` Wall · `X` Sentry · `C` Spike Pit · `V` Pit · `B` Repair | `E` / `B` Context Interact at perimeter | Context Interact near Hollow Haven perimeter |
| **Weaver's Watch (Sparky / Traps / Map / Upgrades)** | `Tab` *(close with `Esc` or `Tab`)* | `Select` / `View` | **Watch** HUD badge |
| **Quick Map / Pause & Settings** | `M` *(Map)* · `Esc` *(Pause & Settings)* | `Start` / `Menu` | **Pause / Settings** HUD icon |

> **First-Time Tip**: An 8-step contextual tutorial guides you through moving, charging a White-Root shot, tagging with Tracking Arrows, setting traps, dispatching Sparky, and planting your first Heart-Beacon—and can be skipped or replayed anytime in **Settings**.

---

## 5. Vertical Slice Scope & Honesty Note

This release is **Blightmind V2.0 — Public Web Vertical Slice**, a complete **single-player** 2–3 hour experience featuring the full 100×100 Silent Weald overworld, finite pack attrition, Heart-Beacon outposts, Hollow Haven fortifications, gameplay-driven Blight Night sieges, all three procedural Blight Arteries, the 3-vessel Strain Heart boss, and the slice ending with free-roam continuation.

*Multi-player family co-op and standalone native desktop/mobile store packages remain future post-slice goals on our roadmap and are **not** included in this web vertical slice.*

---

## 6. Content Rating & Family-Friendly Notes

* **Suggested Age / Content Guidance**: Suitable for older kids, teens, and adults *(comparable to E10+ / PEGI 7–12)*.
* **Combat Presentation**: Stylized top-down pixel art against abstract ash-and-vine constructs (**Soot-Walkers**, pulsing organic boss vessels). Defeated threats dissolve into ash and spores—no blood, no gore, no profanity.
* **Atmosphere**: Somber, tense post-apocalyptic twilight mood with mild jump-free suspense in dark underground tunnels.
* **Privacy & Monetization**: 100% free, zero ads, zero microtransactions, zero accounts, and zero external analytics/telemetry. Save data stays exclusively in your local browser storage.

---

## 7. Playtest Feedback Callout (Footer)

Playing **Blightmind** in your browser? Drop a comment below—every run shapes what comes next:
1. **Controls & Feel**: How did bow draw timing, dodging, and mobile twin-stick aiming feel on your device?
2. **Readability Without a Guide**: Were **Predator Burst** sprints, **Echo-Mind** adaptation warnings, and **Heart-Beacon** supply zones clear in the moment?
3. **Pacing**: How long did your first pack clear, first **Blight Artery**, and first **Blight Night** take?
