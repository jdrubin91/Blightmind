# Devlog #01 — Stepping Into the Silent Weald: Blightmind Web Vertical Slice (V2.0)

> **Draft Status**: Ready for `launch-gate` review and CEO launch-day publishing (GitHub Pages + itch.io)

**The Loom is broken. The Blight remembers.**

Today we are opening the doors to **Blightmind V2.0 — Public Web Vertical Slice**: a free, zero-install, single-player browser experience you can play right on desktop or on your phone.

For the past several weeks, our small studio has been focused on one simple goal: turning an ambitious prototype of overgrown concrete ruins, a silent **Weaver Child**, and an **Old Engineer** brass spider-bot (**Sparky**) into a cohesive, tactile, start-to-finish 2–3 hour vertical slice that our family and friends can pick up without reading a manual.

Here is a look at what changed along the way—and what is waiting for you inside **The Silent Weald**.

---

## 1. Rebuilding the World from the Ground Up (`ART-00` through `ART-07`)

Early builds of Blightmind had a familiar indie problem: working systems underneath mixed placeholder sprites, inconsistent scales, and a cramped 32-color palette that fought against our canonical ruined-city map (`map.png`).

Instead of patching sprites piecemeal, we paused to lock **Style Board v2 (`ART-00`)**—an atmospheric, high-contrast pixel-art direction inspired by *Hyper Light Drifter*, *Eastward*, and *Death's Door*, built on a curated **64-color master palette** harmonized directly with the fractured asphalt and concrete towers of `map.png`.

We enforced three strict visual rules across every single replacement pass (`ART-01` through `ART-07`):
1. **One Red to Rule Readability**: The Weaver's trailing **First Thread** crimson **Scarf** is the *only* saturated red on screen. Even in the thickest **Blight Night** chaos, your eye finds your character—and your remaining health—instantly.
2. **4 Crisp Facings + 8-Angle Aiming**: Rather than spreading animation frames thin across 8 rigid character rotations, we shifted the Weaver, Sparky, Soot-Walkers, Alphas, Horde, and Signal-Alphas to **4 expressive hand-crafted facings** (`S`, `N`, `E` + mirrored `W`) with real anticipation and follow-through, while keeping crisp **8-angle White-Root bow aiming**.
3. **Every Corner Cohesive**: From autotiled violet-black **Blight Creep** and Bayer-dithered fog (`ART-04`), to rotating 8-angle brass Sentry Turrets and armored **Signal-Alphas** (`ART-05`), to the pulsing 192×192 **Strain Heart** boss and organic **Blight Artery** tileset (`ART-06`), all the way to our weathered-brass HUD, **Weaver's Watch**, key art, and bundled **`Pixelify Sans`** typography (`ART-07`), every sprite was run through automated palette and alpha-fringe QA before hitting the live build.

---

## 2. Making Vulnerability Feel Fair, Tactile & Tense

Blightmind is not a power fantasy—you are a small child outmatched in raw strength by a planetary neural network (**The Echo-Mind**). Making that feel *thrilling* rather than frustrating took careful combat and pacing work:

* **Weighty Bow Combat**: Holding draw slows your stride to 55% while your custom brass-to-teal charge reticle tightens. Release at full draw for a piercing **White-Root** shaft backed by crisp 35–50 ms hit-stop, 60 ms white hit-flashes, directional knockback, subtle squash-and-stretch, and an 8-node Verlet scarf that whips opposite your dodge roll.
* **Predator Bursts & Finite Attrition**: Wild **Soot-Walkers** roam slowly until alerted, then surge in coordinated **Predator Bursts** led by horned **Alphas** while predicting your movement (**The Lead**). Because every pack belongs to a finite population, every **Glass-Spikes** snare that permanently cripples a runner and every cleared pack genuinely reclaims the map cell by cell.
* **Telegraphed Echo-Mind Adaptation**: Spam one damage type and the Echo-Mind adapts—capped cleanly at 35% with clear HUD chips and enemy sheen so you know *why*, nudging you to weave in light-threaded **Tracking Arrows** (+25% damage and Sparky radar pulses), **Vine-Snares**, Sparky zaps, or full-draw White-Root pierces.
* **Session-Friendly Stakes**: **Sparky**'s life-saving **Ancient Light** **Panic Stun** runs on a 12-minute active cooldown (upgradable down to 5 minutes via the **Weaver's Watch**, and locked inside Strain Heart boss arenas). **Heart-Beacons** double as forward supply outposts so long expeditions stay brisk. Purifying a **Blight Artery** triggers Dusk Threat, giving you a generous 4-minute prep countdown once you return near **Hollow Haven** before **Blight Night** waves march on the **Heart-Stone**. And if you step away from the browser, offline **Unravelling** drift is gently capped so you never return to a destroyed base.
* **Sound You Can Feel**: Our Phase 8 audio pass pairs **33 bespoke offline DSP sound effects** with a somber procedural WebAudio bed of ruin wind, sparse twilight synth motifs, and a proximity-scaled **60 bpm Deep-Pulse** heartbeat that grows louder as you approach an unpurified **Blight Artery**.

---

## 3. Built for Family-Friendly Browser Play (Desktop, Gamepad & Phone)

One of our earliest locked goals was making sure anyone—whether on a desktop monitor, with a controller on the couch, or holding a phone—could launch a single link and start exploring in seconds:

* **Zero Install, Local Auto-Save**: Open the web build, click **New Voyage**, and your world, Heart-Stone fortifications, Artery checkpoints, and Weaver upgrades save automatically in your browser.
* **True Multi-Touch Twin-Stick Play**: On mobile viewports (including `390×844` portrait screens), Blightmind enables per-pointer twin-stick controls—left floating stick to move, right thumb drag-to-aim and release-to-fire (drag back to center to cancel), right-arc buttons for Dodge, Interact, Quick-Trap, and Arrow Toggle, plus a toggleable gentle **aim-snap assist** in Settings.
* **Learn by Playing**: An 8-step contextual tutorial adapts its prompts to your active input device and stays out of your way—or can be skipped/replayed anytime from the Pause menu (`Esc`).
* **Honest Scope**: This `V2.0` release is strictly our **single-player** vertical slice. Shared family co-op (2–4 players) and standalone native builds remain on our post-slice Phase 10 horizon once we learn from your feedback here.

---

## Play the Vertical Slice & Tell Us What You Think

* **Play in Browser (GitHub Pages)**: `[Link added at launch]`
* **Play on itch.io**: `[Link added at launch]`

If you take a walk through **Hollow Haven** and descend into your first **Blight Artery**, we would love to hear:
1. How did the bow draw rhythm, dodge feel, and mobile twin-stick aiming hold up on your setup?
2. Did **Predator Burst** sprints, **Echo-Mind** adaptation warnings, and **Heart-Beacon** outposts make sense without checking the controls screen?
3. Which moment stuck with you—your first pack clear, your first **Blight Night** defense, or facing the **Strain Heart**?

Thank you for walking the Silent Weald with us. Mind your Scarf—and keep Sparky close.
