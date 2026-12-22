# Blightmind — Art, Audio & Game-Feel Log (`UX_ART_LOG.md`)

> **Owner**: `art-ux-director` | **Approver**: CEO (Founder)
> **Purpose**: Single source of truth for locked visual/UX/audio direction (`D4-rev`, `D18–D24`), proportional autopilot art pacing, placeholder replacement queue, and visual proof cards awaiting CEO feedback.

---

## 1. Locked Art, UX & Audio Direction (CEO Alignment — 2026-12-08)

| ID | Domain | Locked Decision |
| :--- | :--- | :--- |
| **D18** | **Autopilot Art & Audio Policy (`INBOX-001`, updated by `D25`)** | Autopilot **IS authorized** to generate, process, and wire pixel art (default backend: Antigravity's built-in `image-generator` subagent + `tools/art/`; `gemini-api` `nano-banana-3`/`lyria-3.5` and interactive Google Flow remain optional upgrades after evaluating `ART-00`) and audio directly onto `main` (per `D25`), subject to: (1) Palette v2 + Style Board v2 CEO sign-off before mass sprite replacement, (2) automated `qa_sheet.py` pass, and (3) publishing a **Visual Proof Card** (4× contact sheet + animated GIF + in-game `map.png` composite) marked `[AWAITING FEEDBACK]` in §3 below and in the daily executive report. |
| **D19** | **Visual North Star & Existing Art = Placeholder** | Keep `assets/tiles/map.png` as the world anchor. Treat **all current sprites, boss art, props, and tiles as placeholder** pending iterative rebuild and fine-tuning. Produce **Style Board v2** (crisp, moody indie pixel art in the vein of *Hyper Light Drifter* / *Eastward* / *Death's Door* — strong silhouettes, expressive proportions, cohesive lighting) for CEO sign-off before replacing sheets one-by-one. |
| **D20** | **Curated 48–64 Color Master Palette** | Expand from the cramped 32-color swatch to a curated **48–64 color master palette** (`assets/palette/blightmind_v2.png` / updated `blightmind.png`) harmonized directly with `map.png` (smoother cloth, skin, brass, stone, rust, snow, and sand ramps) while strictly preserving the readability hierarchy: **Weaver's red scarf = only saturated red on screen**, **Blight = deep violet/magenta/ember**, **Old Engineer tech = warm brass + teal glass**. |
| **D4 (Revised)** | **4 Crisp Directions + 8-Angle Bow Aiming + Game-Feel Juice** | Replace mandatory 8-dir character sheets with **4 crisp cardinal/¾ directions (Down, Up, Right + mirrored Left — only 3 drawn facings per sheet)** so frame budgets go into genuine anticipation, action smears, contact/passing poses, and follow-through. Keep **8-angle snapped bow aiming** (`BowOverlay`) and layer tactile Phaser juice (30–50ms hit-stop on heavy hits, white hit-flash, directional knockback, subtle squash/stretch, dust/ash/ember particles, fluid procedural scarf). |
| **D21** | **Proportional Slow-Drip Pacing** | Once Style Board v2 is signed off, allocate **~25–30% of `weekly_budget_pct`** to slow, iterative art/audio craft alongside engineering/QA (e.g., ~2–3 units/week at `10%` = 1 focused asset set + preview; scales automatically if CEO raises `weekly_budget_pct`). Always leave room for CEO-requested adjustment passes on previous assets before moving on. |
| **D22** | **Diegetic Brass-Framed Tactical HUD + `Pixelify Sans`** | Build Phase 7 UI (`HudScene`, `WeaversWatch`, `TitleScene`, `EndingScene`, Pause/Settings) with compact weathered-brass & dark-glass icon badges: scarf bar + subtle numeric readout, arrow toggle + tracking charges, 3 trap slots with live counts, Sparky readiness ring, threads counter, and a compact **Echo-Mind adaptive resistance chip (`D15`)**. Bundle local OFL **`Pixelify Sans`** in `public/fonts/`. |
| **D23** | **Mobile Twin-Stick Touch Ergonomics (`D8`)** | Per-pointer multi-touch (`pointer.id`): left thumb = floating movement stick; right thumb = drag to aim & charge bow (with crisp aim arc), **release to fire**, drag back to center deadzone to cancel. Dedicated right-arc thumb buttons for **Dodge, Interact, Quick-Trap, and Arrow Toggle**, plus a **toggleable gentle aim-snap assist** in Settings for phone play (`390×844`). |
| **D24** | **Moody Synthesized Soundscape (Clean Swap Slots)** | Phase 8 SFX use an offline Node DSP / filtered-`jsfxr` generator (resonant bow twangs, brass clicks, crisp impacts, muffled ash deaths — never harsh raw 8-bit bleeps). Ambience & music start as somber procedural WebAudio soundscapes (wind, distant ruin creaks, *Hyper Light Drifter* / Disasterpeace-inspired sparse synth motifs, and proximity-scaled **60 bpm Deep-Pulse** heartbeat), wired through clean `AssetManifest` audio slots so curated CC0 or custom tracks can be dropped in anytime. |

---

## 2. Iterative Art Replacement Queue (All Current Sprites Treated as Placeholder)

> **Gate 0 (Must Ship & Get CEO Sign-Off First):**
> - [x] **ART-00 — Master Palette v2 (48–64 colors harmonized with `map.png`) + Style Board v2** (Weaver, Sparky, Soot-Walker, and Blight creep sample composited over `map.png` at ×2 camera zoom). *(CEO `[APPROVED]` `2026-12-12`: make the Weaver's scarf more "flowy" in `ART-01+`.)*

> **Slow-Drip Asset Sets (~25–30% of weekly budget after ART-00 approval):**
> - [ ] **ART-01 — The Weaver (4-dir S/N/E + mirrored W)**: idle, walk, dodge roll (with smear), hurt, stumble, death/unravel + **longer, more flowy crimson scarf silhouette & motion** (CEO `2026-12-12` note) + crisp 8-angle `bow_overlay` + game-feel juice tuning spec for `lead-engineer`.
> - [ ] **ART-02 — Sparky & Companion FX (4-dir)**: idle, scuttle, zap, loot, perched-on-back, `panic_ring` shockwave (clean zero-fringe glass dome).
> - [ ] **ART-03 — Core Overworld Enemies (4-dir)**: `sootwalker`, `alpha` (distinct crown/horns silhouette, not just a flat tint), `alert_icons` (`!`, `?`, `zZ`), plus `arrows`, `impacts`, `tag_marker`, `particles`, `shadow`.
> - [ ] **ART-04 — Overworld Territory & Props (Phase 4)**: `blight_creep` (40×40 16-tile NESW autotile + interior variants), `fog` (40×40 dithered soft edges), `beacon`, `tunnel_mouth`, `resource_nodes`, `traps` (`trap_vine`, `trap_glass`, `trap_noise`), `pickups`, `scarf_fragment`.
> - [ ] **ART-05 — Hollow Haven Base & Blight Night (Phase 5)**: `heart_stone` (healthy/damaged/critical/shattered + additive glow), `fortifications` (wall, spike pit, pit, turret base), `turret_head` (8-angle), `horde`, `signal_alpha`.
> - [ ] **ART-06 — Blight Artery Dungeon & Strain Heart Boss (Phase 6)**: `dungeon_tiles` (32×32 organic concrete/flesh-stone autotile + corrupted-estate variant + props), `strain_heart` (192×192 handcrafted pulsing organ), `vessel` (64×64), `boss_projectiles`, `slam_telegraph`, `blight_fog`.
> - [ ] **ART-07 — Phase 7 UI Pack & Key Art**: local `Pixelify Sans` font (`public/fonts/`), `watch_frame`, `panel_9slice`, `buttons`, `icons` (8×3 sheet), `reticle` (4-stage charge), `joystick` (brass translucent rings), `title_bg` (1280×720), `logo`, `ending_bg` (1280×720), `favicon`.
> - [ ] **AUD-01 — Phase 8 Audio Pack**: offline Node DSP / filtered-`jsfxr` SFX generator (`tools/audio/make_sfx.mjs`), somber WebAudio ambient/synth motifs + 60 bpm Deep-Pulse spec, `assets/audio/CREDITS.md`.

---

## 3. Visual Proof & CEO Feedback Queue

> Every generated or revised asset MUST add a row here with links to its 4× contact sheet, animated GIF, and in-game `map.png` composite screenshot before autopilot moves on.
> **Statuses**: `[AWAITING FEEDBACK]` | `[REVISION REQUESTED]` | `[APPROVED]`

| Asset ID | Date | Branch / Commit | Contact Sheet / GIF / In-Game Preview | `qa_sheet.py` | Status | CEO Feedback & Tuning Notes |
| :--- | :--- | :--- | :--- | :---: | :--- | :--- |
| **ART-00** (Master Palette v2 + Style Board v2) | 2026-12-11 | `main` | Board: [`style_board_v2.png`](../../assets/style/style_board_v2.png) · Palette (64c): [`blightmind_v2.png`](../../assets/palette/blightmind_v2.png) · Contact 4×: [`art00_contact_4x.png`](../../assets/style/proofs/art00_contact_4x.png) · Preview GIF: [`art00_preview.gif`](../../assets/style/proofs/art00_preview.gif) · `map.png` ×2 Composite: [`art00_map_composite_2x.png`](../../assets/style/proofs/art00_map_composite_2x.png) | PASS (6/6 frames, 0 errors, 64c palette) | `[APPROVED]` | Master Palette v2 (64 colors harmonized with `map.png`) + HLD/*Eastward*/*Death's Door* style targets (Weaver, Sparky, Soot-Walker, Blight Creep 40×40). Awaiting CEO sign-off before replacing placeholder `assets/sprites/**` sheets (`ART-01+`). **CEO (2026-12-12, APPROVED):** I want the scarf to be more “flowy” |
| **ART-01** (The Weaver 4-dir v2 + `bow_overlay` + Game-Feel Spec) | 2026-12-21 | `main` | Contact 4×: [`art01_contact_4x.png`](../../assets/style/proofs/art01/art01_contact_4x.png) · Preview GIF: [`art01_preview.gif`](../../assets/style/proofs/art01/art01_preview.gif) · `map.png` ×2 Composite: [`art01_map_composite_2x.png`](../../assets/style/proofs/art01/art01_map_composite_2x.png) · Sheets: [`weaver_walk.png`](../../assets/sprites/weaver/weaver_walk.png), [`weaver_idle.png`](../../assets/sprites/weaver/weaver_idle.png), [`bow_overlay.png`](../../assets/sprites/weaver/bow_overlay.png) | PASS (all 7 sheets: 0 errors, 64c Palette v2) | `[AWAITING FEEDBACK]` | Rebuilt all 6 Weaver sheets (`64×64`, 8-row compatible via `D4-rev` 4-dir S/N/E + mirrored W; `SE/NE→E`, `SW/NW→W`) with longer flowy crimson scarf + crisp 3×3 `bow_overlay` (`32×32`) quantized to `blightmind_v2.png`. Builder: `tools/art/build_weaver_v2.py`. |

---

## 4. Game-Feel Juice & Flowy-Scarf Spec (`ART-01` Handoff to `lead-engineer`)

> Targets `D4-rev` tactile feel without breaking frozen `GameConfig` combat math. All durations/impulses below are ready for `GameConfig` + `Player.ts` / `CombatSystem.ts` / `ProjectileSystem.ts` integration.

| Feedback Layer | Trigger | Exact Tuning Spec | Visual / Technical Notes |
| :--- | :--- | :--- | :--- |
| **Hit-Stop (`hitStopMs`)** | Full-draw White-Root hit (`35 ms`), Heavy/Alpha stagger (`45 ms`), Player hurt (`45 ms`), Vessel break (`50 ms`) | Pause physics + entity animations (`timeScale = 0` or `hitStopTimerMs`) for `30–50 ms`; keep camera shake & HUD responsive | Never stack hit-stops; clamp max single freeze to `50 ms` so movement feels crisp, not laggy. |
| **White Hit-Flash** | Any entity taking damage | `setTintFill(0xffffff)` for `60 ms`, then `clearTint()` (restore `#9ef0e6` charge tint if Weaver `isDrawing`) | Already on `Player` & `Stalker`; standardize across `Alpha`, `Horde`, `SignalAlpha`, `Vessel`, `StrainHeart`. |
| **Directional Knockback** | Arrow hit / Enemy melee hit | Arrow hit: `150 px/s` (`220 px/s` on full-draw White-Root) along arrow vector (`120 ms` linear decay); Weaver hurt: `200 px/s` away from attacker (`110 ms`) | Respect walls/collision bounds; do not displace rooted/stunned enemies off walkable tiles. |
| **Squash & Stretch** | Dodge launch, Dodge land/Stumble, Full-draw release | Dodge launch: `setScale(1.10, 0.90)` → tween `(1, 1)` over `110 ms` (`Sine.easeOut`); Bow full-draw release: `setScale(0.95, 1.06)` → `(1, 1)` over `80 ms` | Always tween back to `(1, 1)` and anchor origin `(0.5, 0.85)` so feet stay glued to `shadow`. |
| **Flowy Procedural Scarf (`Player.healthScarf`)** | Always while Weaver alive | Upgrade 6-seg line to **8-node spring/Verlet ribbon**: `maxLength = 44 * healthRatio`, segment stroke tapering `4 px → 3 px → 2 px → 1 px`, palette `#7a1f24 → #c4343a → #ff5a4f` (low health `<0.35`: `#444048 → #66626a → #969196`), idle breeze sway `amp = 3.2 px @ 2.2 Hz`, dodge whip boost `1.8×` | Anchor at `(x, y - 14)`; `depth = player.depth - 1` (S/E/W) or `player.depth + 1` (N) so it flows naturally with the baked sprite scarf. |
| **Micro-Particles & Shake** | Full-draw release, Hit, Dodge | Release/impact: 4–6 `particle_ash` / `particle_thread` flecks; Dodge start/stop: 3 `particle_dust` puffs at feet (`y = player.y`); subtle `cameras.main.shake(70, 0.004)` on full-draw hit | Keep particles ≤ 8 per burst to preserve 60 fps on mobile (`390×844`). |
| **4-Direction Mapping (`D4-rev`)** | `weaver_*` 8-row sheets | Row order stays `south, south-east, east, north-east, north, north-west, west, south-west`. Drawn facings: `S`, `N`, `E` + mirrored `W`. Diagonals map: `SE/NE → east`, `SW/NW → west` (matches `BowOverlay` front-render rule). | Zero changes required to `AssetManifest.ts` or `PlayerSpriteConfig.ts`; `BowOverlay` continues 8-angle snapping via `GameConfig.bow.handOffsets`. |
