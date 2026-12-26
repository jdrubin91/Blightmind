# 🎨 BLIGHTMIND — ART & ANIMATION PLAN (V2.0)

> **V2.0 CEO Alignment Overrides (Locked 2026-12-08 — see `docs/company/UX_ART_LOG.md`, `D4-rev`, `D18–D24`)**:
> 1. **All current sprites, tiles, props, and boss sheets are treated as placeholder** pending slow, iterative rebuild and fine-tuning (`D19`).
> 2. **Visual North Star (`D19`)**: Keep `assets/tiles/map.png` as the world anchor. Produce **Master Palette v2 (48–64 colors harmonized with `map.png`, `D20`) + Style Board v2** (*Hyper Light Drifter* / *Eastward* / *Death's Door* crisp moody pixel art — bold silhouettes, expressive proportions, cohesive shading) and get CEO sign-off **before** mass sprite replacement.
> 3. **4 Crisp Directions + 8-Angle Bow + Game-Feel Juice (`D4-rev`)**: Character and enemy sheets use **4 crisp cardinal/¾ directions (`south`, `north`, `east` + mirrored `west` — only 3 drawn facings per sheet)** so frame budgets buy real anticipation, smear, and follow-through poses. Keep **8-angle snapped bow aiming** (`BowOverlay`) + Phaser juice (hit-stop, knockback, squash/stretch, particles, fluid procedural scarf).
> 4. **Staging + Visual Proof Cards (`D18`/`D21`)**: Autopilot allocates **~25–30% of `weekly_budget_pct`** (scaling proportionally) to slow-drip art/audio craft on `auto/week-YYYY-Www`. Every generated sheet must pass `qa_sheet.py`, be wired live on staging, and post a **Visual Proof Card** (4× contact sheet + animated GIF + `map.png` ×2 composite) marked `[AWAITING FEEDBACK]` in `docs/company/UX_ART_LOG.md`.
> 5. **UI/Touch & Audio (`D22–D24`)**: Weathered-brass & dark-glass tactical HUD + local OFL **`Pixelify Sans`**; mobile twin-stick draw-and-release (`pointer.id`) + optional gentle aim-snap assist; moody offline Node DSP / filtered-`jsfxr` SFX + somber WebAudio ambience/motifs/60 bpm Deep-Pulse with clean swap slots for CC0/custom tracks.
>
> **Audience:** `art-ux-director` and Gemini executor agents producing art with `image-generator` + `tools/art/`.
> **Read with:** `VERTICAL_SLICE_PLAN.md` and `docs/company/UX_ART_LOG.md`.

---

## 1. ART DIRECTION

**Setting (locked):** a modern world (ruined cities, rail yards, dams, coasts, helipads) swallowed by the **Blight**: violet-black vines, ash, and glowing veins of the **Echo-Mind**. Survivors' tech is **Old Engineer** work: brass, glass, copper wire, little lamps, with a hand-made robot feel (Sparky, sentry turrets, Heart-Beacons).

**Camera:** *high top-down ¾ view*, the same as the Weaver (you see the top of the head and the front of the body). Every character and prop must use this angle. **Never** use pure side view or isometric.

**Pixel rules:**
- Native resolution: characters use **64×64 frames** (the visible figure is about 28–40 px tall). Small props and projectiles use 16/32 px. Bosses use 192×192.
- **1 art pixel = 1 world unit.** Only the camera zoom scales things (overworld ×2). Never scale a single sprite by a non-integer.
- 1 px dark outline (`#120c18`) on characters and props. Light comes from the top-left. Shadows are a shared ellipse sprite, never baked into the art.
- No anti-aliasing, no soft gradients, no glow halos baked into sprites (glows are separate additive sprites).
- Stay within **Master Palette v2** (`assets/palette/blightmind_v2.png`, 64 colors harmonized with `map.png`, §1.1). Blight = violets/magentas. Human/Old Engineer = warm brass, teal glass, cream light. Danger = ember orange. **Weaver's red scarf = only saturated red on screen.**

**Readability rules:**
- Weaver = red scarf (the only saturated red on screen besides damage feedback).
- Enemies = violet/black silhouettes with ember or magenta eyes.
- Interactables (nodes, plates, beacons, fragment) get a 1-frame-per-second rim highlight pulse.

**Animation feasibility rule (important):** image models are weak at making many frames that stay consistent with each other. So designs favour **few drawn frames plus procedural motion** (tween bob, squash/stretch, particles, tints):
- **Soot-Walkers are floating, hunched ash wraiths with trailing smoke instead of legs.** A 3–4 frame flicker plus a tween bob plus smoke particles reads as fluid motion.
- Sparky's legs scuttle in 4 frames. The body bob is procedural.
- The horde is bloated masses: 4-frame squash-walk.
- The boss is a pulsing organ: a scale tween plus 6 frames of vein glow.

### 1.1 Master Palette v2 (`assets/palette/blightmind_v2.png`, 64 swatches, 8×8 grid, 8 px squares)

Harmonized directly with `assets/tiles/map.png` (`D20`) while preserving strict readability locks:

| Row | Colours (hex) | Use |
|---|---|---|
| 1 Outlines, Ash, Stone & Snow | `#0b0a10` `#120c18` `#1d1a24` `#2c2a32` `#444048` `#66626a` `#969196` `#dce6ec` | `#120c18` outline, deep shadow, ruined concrete, UI text, snow highlights |
| 2 Blight Vines & Bioluminescence | `#1a0f24` `#2c153e` `#481e62` `#6e2a86` `#983bb0` `#c95ad6` `#ff6ef2` `#ffd0fb` | creep, Soot-Walkers, Echo-Mind veins, Strain Heart |
| 3 Moss, Foliage & Deep Water | `#1c2418` `#2b341e` `#3e4624` `#545c2c` `#6d763a` `#8a944c` `#0e2c44` `#1d4862` | overgrown forest moss, weeds, coastal/river water (`map.png`) |
| 4 Dirt, Timber & Ruined Sand | `#281e18` `#3c2c22` `#543c2c` `#6e4e34` `#8c663a` `#a87e44` `#c49854` `#dec080` | earth, mud, timber, arid southwest ruins (`map.png`) |
| 5 Cloak Slate-Indigo & Skin | `#23262e` `#323642` `#484e5c` `#3c2822` `#5a3d34` `#8f5c4c` `#be8972` `#e3b59c` | Weaver slate-indigo cloak, asphalt, shaded-to-lit skin ramp |
| 6 Old Engineer Brass & Steel | `#3d2414` `#5e381c` `#825628` `#a67a38` `#c99e4c` `#ebc86a` `#5b6c7a` `#8ba0ad` | leather boots, weathered brass housings/frames, cool steel |
| 7 Teal Glass & Ancient Light | `#10383c` `#1b5e60` `#2c8c8a` `#3fb6b0` `#6ad6cc` `#9ef0e6` `#c8fbf8` `#f4f8fa` | Sparky dome, Heart-Stone crystal, beacons, Ancient Light |
| 8 Weaver Scarf & Ember Danger | `#7a1f24` `#c4343a` `#ff5a4f` `#8c3214` `#cc5a1c` `#ff9a3c` `#ffd36b` `#fff0b8` | Weaver scarf (ONLY saturated red) + Soot-Walker ember eyes / sparks |

`palette_quantize.py --palette assets/palette/blightmind_v2.png` maps every finished sprite onto this palette (nearest colour in CIELab space).

#### Legacy Placeholder Palette v1 (`assets/palette/blightmind.png`, 32 swatches, 8×4 grid — pre-Style-Board-v2 placeholders only)

| Row | Colours (hex) | Use |
|---|---|---|
| 1 Darks & neutrals | `#0b0a10` `#120c18` `#1f1a26` `#2e2836` `#463f4f` `#6b6372` `#9a93a0` `#d8d2cf` | legacy outlines, ash, stone, UI text |
| 2 Blight | `#1a0f24` `#2d1640` `#4a1f63` `#6e2a86` `#9a3bb0` `#c95ad6` `#ff6ef2` `#ffd0fb` | legacy creep, Soot-Walkers, veins, boss |
| 3 Old World & nature | `#2b2a1c` `#4a4a2a` `#6b6a35` `#3a4a2c` `#56693a` `#7f8c4a` `#5a4632` `#8a6a45` | legacy ruins, grass, wood, dirt |
| 4 Life & tech | `#7a1f24` `#c4343a` `#ff5a4f` `#ff9a3c` `#ffd36b` `#b08a4a` `#3fb6b0` `#bff7ff` | legacy scarf, embers, brass, teal glass |

`palette_quantize.py` on legacy placeholder sheets mapped onto v1 (up to 20 of 32 colors per character). All new Style Board v2 assets target `blightmind_v2.png`.

---

## 2. GENERATION PIPELINE (generate_image → game)

```
generate_image  →  assets/_raw/<asset>/<name>_vN.png       (git-ignored, keep all versions)
      │  (magenta #FF00FF background, N×M grid of frames)
      ▼
tools/art/process_sheet.py   → background removal → slice grid → trim → uniform scale → baseline align
      ▼
tools/art/palette_quantize.py → snap to palette
      ▼
tools/art/qa_sheet.py        → automated checks (fails loudly)
      ▼
tools/art/pack_sheet.py      → assets/sprites/<group>/<name>.png + <name>.json (frame size, rows, anims)
      ▼
tools/art/make_preview.py    → assets/_raw/<asset>/preview.gif + contact.png  (view these with view_file)
      ▼
AssetManifest.ts entry + animation defs  →  in-game screenshot check
```

### 2.1 `generate_image` call recipe

**Always pass reference images** in `ImagePaths` (max 3):
1. `assets/style/style_board.png` (created in Phase 2.2). Until it exists, use the Weaver `rotations/south.png`.
2. The closest existing sprite of the same entity, if any (e.g. the approved idle sheet when making the walk sheet).
3. A concept image, if one exists (e.g. `weeping_mass.png` for the Strain Heart).

**Use AspectRatio `1:1`** for square grids and `16:9` for wide strips. Ask for **at most 4 columns × 4 rows (16 frames) per image.** More frames than that badly hurts consistency.

**Prompt template** (fill in the `{}` slots, and keep the boilerplate word-for-word):
```
Pixel art sprite sheet for a 2D top-down game. {SUBJECT DESCRIPTION}.
Camera: high top-down three-quarter view, exactly matching the reference character's camera angle and pixel density.
Layout: a grid of {COLS} columns by {ROWS} rows of equally sized cells, one frame per cell, {ROW MEANING}, {COLUMN MEANING}.
Each frame shows the same character at the same size, centered horizontally, feet/base on the same baseline near the bottom of the cell.
Style: crisp pixel art, 1-pixel dark purple-black outline, limited palette of dark violets, ash greys, brass and teal accents, lighting from top-left, no anti-aliasing, no blur, no gradients, no drop shadow, no glow halo.
Background: perfectly flat solid pure magenta #FF00FF in every cell, no texture, no grid lines, no borders, no text, no labels, no numbers.
```
Add specifics per asset from §5 (the "Prompt notes" column).

**Single keyframe recipe** (used when the grid approach fails, see §2.4): ask for **one** character on magenta at `1:1`, "large, filling 70% of the canvas", then derive frames procedurally or with targeted edit calls ("same character, same pose, left leg forward"), passing the keyframe as the reference.

### 2.2 Tool specs (`tools/art/`, Python 3.10+, Pillow + numpy, all with `--help`)

| Script | Responsibility |
|---|---|
| `remove_background.py` | Moved from `assets/` (leave a shim behind). Use `-c ff00ff -t 60 --global-replace` for magenta sheets. Add a **despill** pass: any pixel with `r>150 && b>150 && g<110` that touches transparency becomes transparent. |
| `process_sheet.py` | `--in raw.png --cols C --rows R --frame 64 --baseline 58 --out-dir DIR [--bg ff00ff] [--pad 2] [--names south,south-east,...]`. Steps: (1) remove background, (2) split into C×R cells using **gutter detection** (columns/rows that are fully transparent) with an even-split fallback, (3) alpha-trim each frame, (4) compute **one** scale factor for the whole sheet from the largest trimmed bbox so it fits `frame - 2*pad` (nearest-neighbour; prefer integer divisors of the source size), (5) paste each frame horizontally centred with its bottom at `--baseline`, (6) write `DIR/<row>/frame_000.png…`. Print the per-frame bbox and scale. |
| `palette_quantize.py` | `--in DIR --palette assets/palette/blightmind.png [--max-colors 20]`. Nearest-colour mapping in CIELab. Alpha is thresholded at 128 (no semi-transparency). |
| `qa_sheet.py` | Fails (exit 1) when: any pixel has 0<alpha<255; magenta residue (`r>200,g<80,b>200`) > 0 px; a frame is empty or touches the cell edge; frame heights within an animation differ by >15%; horizontal centroid jitter >3 px within an animation; colours outside the palette. Prints a table. |
| `pack_sheet.py` | Packs `DIR/<row>/frame_*.png` into a grid PNG (rows = directions/anim rows, cols = frames) plus JSON `{ frameWidth, frameHeight, rows: [...], anims: {...} }`. `--atlas` mode packs many small sprites into one atlas + Phaser JSON-hash. |
| `make_preview.py` | Contact sheet at ×4 zoom with frame indices, plus an animated GIF per row at the declared fps. **Always `view_file` the contact sheet before integrating.** |
| `repack_pixellab.py` | Converts the existing `A_child_…/animations/<Anim>/<dir>/frame_NNN.png` tree into `pack_sheet` input (row order = `PLAYER_DIRECTIONS`). |
| `mirror_rows.py` | Generates the missing directions by horizontal flip: `west=flip(east)`, `south-west=flip(south-east)`, `north-west=flip(north-east)`. Used for every 5-direction asset. |
| `recolor.py` | Palette-swap variants by a mapping table (e.g. Soot-Walker → Alpha, Horde → Signal-Alpha). |

### 2.3 Directions convention
- Sheet row order is **always** `south, south-east, east, north-east, north, north-west, west, south-west` (the existing `PLAYER_DIRECTIONS`).
- Generate **5 drawn directions** (S, SE, E, NE, N) and mirror the other 3 with `mirror_rows.py`, **except** the Weaver body (already 8 real directions; the scarf is asymmetric).
- In-game direction snapping uses `src/core/DirectionSnap.ts`. Do not add a second snapping implementation.

### 2.4 When generation fails (expected; budget for it)
Try at most **3 generations** per sheet. Then fall back in this order:
1. **Split the request:** one direction per call (a 1×N strip, `16:9`), passing the approved direction as the reference.
2. **Keyframe + edits:** one approved keyframe, then 1–2 edit calls for contact/passing poses. Fill the in-betweens with procedural motion.
3. **Procedural-only animation:** a single frame per direction animated in Phaser (bob ±1 px at 6 Hz, 1-px squash on steps, tilt via snapped frame swap, particles). Note this in the plan's Decision Log.

Never ship an inconsistent sheet. A clean 2-frame animation beats a flickering 6-frame one.

### 2.5 Acceptance checklist (per asset, done by the agent)
- [ ] `qa_sheet.py` passes.
- [ ] The contact sheet has been viewed. Silhouette, size and palette match the style board.
- [ ] In-game screenshot next to the Weaver at zoom ×2: pixel density matches, the feet sit on the shadow, no halo.
- [ ] The asset is in `AssetManifest.ts` (key, path, frame size, anims), and `AssetManifest.test.ts` passes.
- [ ] Row marked ✅ in §5 with the final path.

---

## 3. FILE LAYOUT

```
assets/
  _raw/                     (git-ignored) raw generations, versions, previews
  palette/blightmind.png
  style/style_board.png
  sprites/
    weaver/   weaver_idle.png weaver_walk.png weaver_dodge.png weaver_hurt.png weaver_death.png weaver_stumble.png bow_overlay.png (+ .json each)
    sparky/   sparky.png sparky_perched.png
    enemies/  sootwalker.png alpha.png horde.png signal_alpha.png
    boss/     strain_heart.png vessel.png boss_projectiles.png
    fx/       arrows.png impacts.png tag_marker.png panic_ring.png particles.png alert_icons.png shadow.png telegraph.png
    props/    traps.png pickups.png resource_nodes.png heart_stone.png beacon.png tunnel_mouth.png fortifications.png turret_head.png
  tiles/
    (existing decor tiles kept)
    blight_creep.png        overworld creep overlay tiles (40×40)
    fog.png                 soft fog-of-war tile set
    dungeon_tiles.png       32×32 dungeon tileset
  ui/       watch_frame.png panel_9slice.png buttons.png icons.png reticle.png joystick.png logo.png title_bg.png ending_bg.png favicon.png
  legacy/   (old stalker.png, child*.png, spider_bot*.png, weeping_mass.png, tileset.png)
public/fonts/ PixelifySans-*.woff2 (OFL) + OFL.txt
assets/audio/ sfx/*.ogg music/*.ogg CREDITS.md
```

---

## 4. INTEGRATION NOTES FOR CODE

- Load with `this.load.spritesheet(key, path, { frameWidth, frameHeight })`. Create animations in `PreloadScene` from the JSON `anims` (frame index = `row * cols + col`).
- Every character gets a shared `shadow` image at depth `entity.depth - 1`, origin (0.5, 0.5), positioned at the feet.
- Depth sorting: `setDepth(y)` for all world entities, every frame or on movement (top-down y-sort).
- Hit flash: `setTintFill(0xffffff)` for 60 ms, then `clearTint()`. Stunned: tint `0x3fb6b0` plus a small `fx/particles` spark. Lured: a `?` alert icon.
- Additive glows (Heart-Stone, beacons, tracking arrow, vessel cores) are separate sprites with `setBlendMode(Phaser.BlendModes.ADD)`.
- **Bow overlay** (`bow_overlay.png`, 32×32 frames): 3 drawn angles × 3 draw states (rest / half / full), arranged as **rows = angle (E, NE, N), cols = draw state**. Mapping from the snapped aim direction:

  | Aim dir | Row | flipX | flipY | Hand offset from body origin (px, tune in GameConfig) |
  |---|---|---|---|---|
  | east | E | – | – | (+9, −14) |
  | north-east | NE | – | – | (+7, −18) |
  | north | N | – | – | (+3, −20) (render **behind** body) |
  | north-west | NE | ✔ | – | (−7, −18) |
  | west | E | ✔ | – | (−9, −14) |
  | south-west | NE | ✔ | ✔ | (−7, −10) |
  | south | N | – | ✔ | (−3, −8) |
  | south-east | NE | – | ✔ | (+7, −10) |

  The draw-state column comes from `charge01`: `<0.33 → 0`, `<1 → 1`, `==1 → 2`.

---

## 5. ASSET MANIFEST

Priority: **P1** = Phase 3 (moment-to-moment combat), **P2** = Phases 4–6 (world, base, dungeon, boss), **P3** = Phase 7 (UI/polish).
Frame counts are targets. Use the §2.4 fallbacks if needed and record what shipped.

### 5.1 The Weaver (player) — Style Board v2 (`ART-01` built via `tools/art/build_weaver_v2.py`, `[APPROVED]`)
4-direction mapping (`D4-rev`): crisp drawn facings `south`, `north`, `east`, mirrored `west = mirror(east)`. Diagonals in the 8-row sheet map horizontal-primary (`south-east / north-east → east`, `south-west / north-west → west`) to align with `BowOverlay` front-facing hand offsets while keeping `north` as the sole behind-body bow facing.

| ✓ | Key / file | Frame | Rows × Frames | FPS | Pri | Prompt notes / strategy |
|---|---|---|---|---|---|---|
| ✅ | `weaver_idle` | 64 | 8 × 4 | 4 | P1 | `assets/sprites/weaver/weaver_idle.png` (Style Board v2, Palette v2 64c, breathing + flowy scarf wave). `qa_sheet.py` PASS. |
| ✅ | `weaver_walk` | 64 | 8 × 6 | 4–12 (velocity) | P1 | `assets/sprites/weaver/weaver_walk.png` (Style Board v2, 6-frame smooth cycle derived from 4 drawn S/N/E walk/billow poses + mirrored W). `qa_sheet.py` PASS. |
| ✅ | `weaver_dodge` | 64 | 8 × 6 | 18 | P1 | `assets/sprites/weaver/weaver_dodge.png` (Style Board v2, directional dash-lunge with cyan/ash speed smear & whipping flowy scarf). `qa_sheet.py` PASS. |
| ✅ | `weaver_hurt` | 64 | 8 × 2 | 10 | P1 | `assets/sprites/weaver/weaver_hurt.png` (Style Board v2, knockback recoil + warm impact spark + scarf snap). `qa_sheet.py` PASS. |
| ✅ | `weaver_stumble` | 64 | 8 × 4 | 8 | P1 | `assets/sprites/weaver/weaver_stumble.png` (Style Board v2, off-balance stagger + swaying scarf). `qa_sheet.py` PASS. |
| ✅ | `weaver_death` | 64 | 8 × 6 | 8 | P1 | `assets/sprites/weaver/weaver_death.png` (Style Board v2, collapse into ash dissolution leaving fallen flowy crimson scarf). `qa_sheet.py --allow-fx` PASS. |
| ✅ | `bow_overlay` | 32 | 3 × 3 | – | P1 | `assets/sprites/weaver/bow_overlay.png` (Style Board v2, Row 0=E, Row 1=NE, Row 2=N; Rest/Half/Full with glowing teal arrow). `qa_sheet.py --allow-fx` PASS. |
| ✅ | Scarf (procedural) | – | – | – | P1 | Implemented via `this.healthScarf` graphics strip, palette `#7a1f24/#c4343a/#ff5a4f`, low-health blend to slate; 8-node spring-ribbon upgrade spec logged in `UX_ART_LOG.md` §4. |

### 5.2 Sparky (Weaver-Bot) — Style Board v2 (`ART-02` built via `tools/art/build_sparky_v2.py`, `[APPROVED]`)
| ✓ | Key / file | Frame | Layout | FPS | Pri | Prompt notes / strategy |
|---|---|---|---|---|---|---|
| ✅ | `sparky` | 32 | `128×320` (4×10): `idle` (S,E,N,W rows 0–3, cols 0–1 used), `scuttle` (S,E,N,W rows 4–7, 4f), `zap` (row 8, 3f), `loot` (row 9, 4f) | 3–10 | P1 | `assets/sprites/sparky/sparky.png` (Style Board v2, Palette v2 64c, pure brass + teal glass, zero red/orange). `qa_sheet.py` PASS. |
| ✅ | `sparky_perched` | 24 | `48×24` (2×1): folded-leg perched pose + teal core blink | 2 | P1 | `assets/sprites/sparky/sparky_perched.png` (Style Board v2, derived from south Sparky scaled for Weaver shoulder/back). `qa_sheet.py` PASS. |
| ✅ | `panic_ring` | 128 | `768×128` (6×1): expanding zero-fringe Ancient Light shockwave | 20 | P1 | `assets/sprites/fx/panic_ring.png` (Palette v2 teal-white glass dome shockwave, 0/255 alpha, zero purple fringe). `qa_sheet.py --allow-fx` PASS. |
| ✅ | `sparky_tag_pulse` | – | – | – | P2 | Procedural: red tint pulse plus chirp SFX. |

### 5.3 Enemies — Style Board v2 (`ART-03` built via `tools/art/build_enemies_v2.py`, `[APPROVED]`)
| ✓ | Key / file | Frame | Layout | FPS | Pri | Prompt notes / strategy |
|---|---|---|---|---|---|---|
| ✅ | `sootwalker` | 64 | `256×512` (`PLAYER_DIRECTIONS` 8×4 via `D4-rev`: S, N, E + mirrored W; SE/NE→E, SW/NW→W) | 6 | P1 | `assets/sprites/enemies/sootwalker.png` (Style Board v2, ~47px ash/violet wraith with ember eyes, zero saturated red). `qa_sheet.py` PASS. |
| ✅ | `alpha` | 64 | `256×512` (`PLAYER_DIRECTIONS` 8×4 via `D4-rev`: S, N, E + mirrored W) | 6 | P1 | `assets/sprites/enemies/alpha.png` (Style Board v2, ~52px horned/antlered armored pack leader with glowing magenta Echo-Mind nodes, zero saturated red). `qa_sheet.py` PASS. |
| ✅ | `horde` | 64 | `256×512` (`PLAYER_DIRECTIONS` 8×4 via `D4-rev`: S, N, E + mirrored W) | 6 | P2 | `assets/sprites/enemies/horde.png` + `.json` (Style Board v2, ~48px bloated violet/ash Blight mass with glowing pustules & ember eyes, zero saturated red, `ART-05`, `[APPROVED]`). `qa_sheet.py` PASS. |
| ✅ | `signal_alpha` | 64 | `256×512` (`PLAYER_DIRECTIONS` 8×4 via `D4-rev`: S, N, E + mirrored W) | 6 | P2 | `assets/sprites/enemies/signal_alpha.png` + `.json` (Style Board v2, ~55px armored pack commander w/ pulsing magenta antenna crown, zero saturated red, `ART-05`, `[APPROVED]`). `qa_sheet.py` PASS. |
| ✅ | `alert_icons` | 16 | `48×16` (3×1: `!`, `?`, `zZ` in Palette v2) | – | P2 | `assets/sprites/fx/alert_icons.png` + `.json` ready in `assets/sprites/fx/` for `lead-engineer` to wire in `AssetManifest.ts` + `Stalker.ts`. `qa_sheet.py --allow-fx` PASS. |

### 5.4 Boss — the Strain Heart (`ART-06` built via `tools/art/build_art06_dungeon_boss.py`, `[APPROVED]`)
| ✓ | Key / file | Frame | Layout | FPS | Pri | Prompt notes / strategy |
|---|---|---|---|---|---|---|
| ✅ | `strain_heart` | 192 | `1536×960` (`8×5`): `idle` 6f (`0..5`), `telegraph` 4f (`8..11`), `hurt` 2f (`16..17`), `mutate` 4f (`24..27`), `death` 8f (`32..39`) | 6–8 | P2 | `assets/sprites/boss/strain_heart.png` + `.json` (Palette v2 64c, pulsing violet/magenta/amber biomorphic organ rooted by dark tendrils; ZERO scarf red, `ART-06`, `[APPROVED]`). `qa_sheet.py --allow-fx` PASS. |
| ✅ | `vessel` | 64 | `256×64` (`4×1`: `dormant` 0, `active` 1, `cracked` 2, `broken` 3) | – | P2 | `assets/sprites/boss/vessel.png` + `.json` (Palette v2 64c, fleshy node sac states; ZERO scarf red, `ART-06`, `[APPROVED]`). `qa_sheet.py --allow-fx` PASS. |
| ✅ | `boss_projectiles` (`boss_spore` / `slam_telegraph`) | 16 / 32 | `boss_spore.png` (`64×16`, `4×1`) + `slam_telegraph.png` (`32×32`, 1f) | 10 | P2 | `assets/sprites/boss/boss_spore.png` (pulsing violet-magenta orb) & `assets/sprites/boss/slam_telegraph.png` (ember-amber/magenta cracked ring decal, ZERO scarf red, `ART-06`, `[APPROVED]`). `qa_sheet.py --allow-fx` PASS. |
| ✅ | `blight_fog` | 256 | `256×256` seamless tileable (`0/255` alpha) | – | P2 | `assets/sprites/fx/blight_fog.png` (Periodic cellular Bayer 4×4 dithered dark-violet mist, `ART-06`, `[APPROVED]`). `qa_sheet.py --allow-fx` PASS. |

### 5.5 Projectiles, FX, pickups — Combat FX v2 (`ART-03` built via `tools/art/build_enemies_v2.py`, `[APPROVED]`)
| ✓ | Key / file | Frame | Layout | Pri | Notes |
|---|---|---|---|---|---|
| ✅ | `arrows` / `damage_arrow` / `white_root_arrow` / `tracking_arrow` | 16×16 | `arrows.png` (`48×16`, 3×1) + individual `16×16` East-pointing PNGs | P1 | `assets/sprites/fx/arrows.png` (+ `damage_arrow.png`, `white_root_arrow.png`, `tracking_arrow.png`) quantized to Palette v2 with `#120c18` outline. `qa_sheet.py --allow-fx` PASS. |
| ☐ | `impacts` | 16 | spark 4f, ash puff 4f | P1 | Hit feedback. |
| ✅ | `tag_marker` | 16 | `64×16` (4×1 pulse) | P1 | `assets/sprites/fx/tag_marker.png` (red-thread diamond/eye reticle, Palette v2). `qa_sheet.py --allow-fx` PASS. |
| ✅ | `particles` (`particle_blight`, `particle_ash`, `particle_ember`, `particle_thread`, `particle_dust`) | 4×4 | 5 single-frame PNGs (2×2 core + 1px padding) | P1 | `assets/sprites/fx/particle_*.png` quantized to Palette v2 (`0/255` alpha). `qa_sheet.py --allow-fx` PASS. |
| ✅ | `shadow` | 24×12 | 1 | P1 | `assets/sprites/fx/shadow.png` (Palette v2 `#0b0a10` + `#120c18` grounded ellipse, `0/255` alpha). `qa_sheet.py --allow-fx` PASS. |
| ✅ | `pickups` (`threads_pickup`, `pure_thread_pickup`) | 16 | `48×16` (3×1 shimmer) each | P1 | `assets/sprites/props/threads_pickup.png` (crimson spool 3f) & `pure_thread_pickup.png` (antique gold spool 3f) in Palette v2 (`ART-04`, `[APPROVED]`). `qa_sheet.py --allow-fx` PASS. |
| ✅ | `scarf_fragment` | 32 | `128×32` (4×1 flutter) | P1 | `assets/sprites/props/scarf_fragment.png` (torn crimson scarf piece 4f flutter in Palette v2, `ART-04`, `[APPROVED]`). `qa_sheet.py --allow-fx` PASS. |

### 5.6 Traps — Style Board v2 (`ART-04` built via `tools/art/build_art04_world.py`, `[APPROVED]`)
| ✓ | Key / file | Frame | Layout | Pri | Notes |
|---|---|---|---|---|---|
| ✅ | `trap_vine` | 32 | `128×64` (4×2): armed 2f (`0..1`), trigger 4f (`4..7`) | P1 | `assets/sprites/props/trap_vine.png` (Coiled White-Root snare + whipping bind trigger in Palette v2). `qa_sheet.py --allow-fx` PASS. |
| ✅ | `trap_glass` | 32 | `128×64` (4×2): armed 2f (`0..1`), shatter 4f (`4..7`) | P1 | `assets/sprites/props/trap_glass.png` (Teal glass shard cluster + glint + shatter in Palette v2). `qa_sheet.py --allow-fx` PASS. |
| ✅ | `trap_noise` | 32 | `128×64` (4×2): idle 1f (`0`), ringing 4f (`4..7`) | P1 | `assets/sprites/props/trap_noise.png` (Brass clockwork bell + cyan sonic arcs in Palette v2). `qa_sheet.py --allow-fx` PASS. |

### 5.7 World props & base
| ✓ | Key / file | Frame | Layout | Pri | Notes |
|---|---|---|---|---|---|
| ✅ | `heart_stone` / `heart_stone_glow` | 48×48 | `144×48` (3×1: healthy 0, damaged 1, shattered 2) + `48×48` additive glow | P2 | `assets/sprites/props/heart_stone.png` + `.json` & `heart_stone_glow.png` (Cream-teal crystal monolith w/ brass collars + zero-fringe `0/255` alpha concentric halo, `ART-05`, `[APPROVED]`). `qa_sheet.py --allow-fx` PASS. |
| ✅ | `beacon` | 32×64 | `160×64` (5×1: lit 4f flicker (`0..3`), unlit 1f (`4`) | P2 | `assets/sprites/props/beacon.png` + `.json` (Old Engineer brass lamp post with White-Root sapling in teal glass, `ART-04`, `[APPROVED]`). `qa_sheet.py` PASS. |
| ✅ | `tunnel_mouth` | 64 | `320×64` (5×1: active 4f pulse (`0..3`), purified 1f (`4`) | P2 | `assets/sprites/props/tunnel_mouth.png` + `.json` (Cracked ruin fissure + pulsing magenta Blight vs White-Root purified crater, `ART-04`, `[APPROVED]`). `qa_sheet.py` PASS. |
| ✅ | `fortifications` | 40 | `120×160` (3×4): `pit` (`0..1`), `sentry_base` (`2..4`), `spike_pit` (`5..7`), `wall` (`8..10`, slot 11 dup) | P2 | `assets/sprites/props/fortifications.png` + `.json` (Preserves exact `FortificationEntity.ts` frame indexing with intact/damaged/crumbled states in Palette v2, `ART-05`, `[APPROVED]`). `qa_sheet.py --allow-fx` PASS. |
| ✅ | `turret_head` / `turret_bolt` | 32 / 8 | `256×32` (8×1: `0=E, 1=NE, 2=N, 3=NW, 4=W, 5=SW, 6=S, 7=SE`) + `8×8` bolt | P2 | `assets/sprites/props/turret_head.png` + `.json` & `assets/sprites/fx/turret_bolt.png` (Brass housing + teal lens + amber plasma bolt matching `FortificationEntity.ts`, `ART-05`, `[APPROVED]`). `qa_sheet.py --allow-fx` PASS. |
| ✅ | `resource_nodes` | 32 | `96×96` (3×3): `scrap`, `wood`, `rubble` × full/half/depleted | P2 | `assets/sprites/props/resource_nodes.png` + `.json` (Palette v2, `ART-04`, `[APPROVED]`). `qa_sheet.py --allow-fx` PASS. |
| ✅ | `blight_creep` | 40 | `160×200` (4×5): 16-tile NESW mask (`0..15`) + 4 interior (`16..19`) | P2 | `assets/sprites/tiles/blight_creep.png` + `.json` (Semi-opaque dark-plum/violet mats, `N1\|E2\|S4\|W8` autotile, `ART-04`, `[APPROVED]`). |
| ✅ | `fog` | 40 | `160×200` (4×5): 16-tile NESW mask (`0..15`) + full (`16..19`) | P2 | `assets/sprites/tiles/fog.png` + `.json` (Palette v2 `#0b0a10` / `#120c18` Bayer 4×4 dithered soft edges, `ART-04`, `[APPROVED]`). |

### 5.8 Dungeon tileset (`dungeon_tiles.png`, `256×128`, `32×32`, `8×4` cols×rows, `ART-06` `[APPROVED]`)
| ✓ | Tiles | Pri | Notes |
|---|---|---|---|
| ✅ | Floor ×4 variants (`floor_plain` `0`, `floor_crack1` `1`, `floor_crack2` `2`, `floor_vein` `3`), `floor_puddle` (`4`), `void` (`6`), `floor_altar` (`7`), `arena_rune` (`26`), `rubble` (`27`) | P2 | `assets/sprites/tiles/dungeon_tiles.png` + `.json` (Seamless Palette v2 organic concrete/flesh-stone tiles preserving `DungeonScene.ts` exact indices). `qa_sheet.py --allow-fx` PASS. |
| ✅ | Walls & Architecture (`wall_top` `8`, `wall_front` `9`, `wall_conduit` `10`, `wall_pillar` `12`, `wall_eye` `13`, `archway` `14`, `pipe` `15`) | P2 | Ribbed tissue walls, cable-root conduit, brass-banded pillar, watching Echo-Mind wall eye, archway, and Old Engineer industrial pipe (`ART-06`, `[APPROVED]`). |
| ✅ | Interactive Props (`pressure_plate_up/down` `16..17`, `membrane_door_closed/opening/open` `18..20`, `vent_closed/open` `21..22`, `pustule_light` `23`, `rest_shrine_dormant/lit` `24..25`) | P2 | Brass/teal pressure plates, fleshy membrane doors, brass crawlspace vents, bioluminescent pustule light, and White-Root rest shrines (`ART-06`, `[APPROVED]`). |
| ✅ | Corrupted-estate variant (`floor_estate` `5`, `wall_estate` `11`) | P2 | Ruined Hollow Haven brick/stone floor and masonry wall for `isBaseReclaim` mode (`ART-06`, `[APPROVED]`). |

### 5.9 UI (P3 — `ART-07` built via `tools/art/build_art07_ui.py`, `[AWAITING FEEDBACK]`)
| ✓ | Key / file | Size | Notes |
|---|---|---|---|
| ✅ | `title_bg` | 1280×720 | `assets/ui/title_bg.png` (Twilight ruined city key art harmonized with Palette v2 + top-center vignette for title/menu legibility, `ART-07`, `[AWAITING FEEDBACK]`). |
| ✅ | `logo` | 640×160 | `assets/ui/logo.png` (`Pixelify Sans` weathered antique gold/brass wordmark w/ 2px `#120c18` outline, White-Root & Blight vine accents, transparent RGBA, `ART-07`, `[AWAITING FEEDBACK]`). |
| ✅ | `watch_frame` / `panel_9slice` | 800×600 / 48×48 | `assets/ui/watch_frame.png` (opened weathered-brass pocket-watch casing + top crown dial + dark-glass bezel aligned to `WeaversWatch.ts`) & `assets/ui/panel_9slice.png` (`48×48`, 16px corners, Palette v2; `qa_sheet.py --allow-fx` PASS, `ART-07`, `[AWAITING FEEDBACK]`). |
| ✅ | `buttons` | 48×64 (48×16 × 4) | `assets/ui/buttons.png` + `.json` (`0=normal`, `1=hover`, `2=pressed`, `3=disabled`, Palette v2; `qa_sheet.py --allow-fx` PASS, `ART-07`, `[AWAITING FEEDBACK]`). |
| ✅ | `icons` | 128×48 (16×16 × 8×3) | `assets/ui/icons.png` + `.json` (`0..18` active icons: traps, arrows, spools, Sparky, upgrades, cream-teal `heart_stone`, beacon, wall, `turret`, `spike_pit`, `pit`; ZERO red except `threads` spool; `qa_sheet.py --allow-fx` PASS, `ART-07`, `[AWAITING FEEDBACK]`). |
| ✅ | `reticle` | 128×32 (32×32 × 4×1) | `assets/ui/reticle.png` + `.json` (4 charge stages idle→White-Root diamond flare, Palette v2, `0/255` alpha; `qa_sheet.py --allow-fx` PASS, `ART-07`, `[AWAITING FEEDBACK]`). |
| ✅ | `joystick` | 96×96 + 48×48 (144×96) | `assets/ui/joystick_base.png` (`96×96` hollow brass ring w/ compass ticks), `assets/ui/joystick_knob.png` (`48×48` domed brass+teal), `assets/ui/joystick.png` (`144×96`), Palette v2; `qa_sheet.py --allow-fx` PASS (`ART-07`, `[AWAITING FEEDBACK]`). |
| ✅ | `ending_bg` | 1280×720 | `assets/ui/ending_bg.png` (Golden-teal dawn over purified ruined city w/ White-Root blooms + soft center vignette for Victory stats box, `ART-07`, `[AWAITING FEEDBACK]`). |
| ✅ | `favicon` | 32 / 180 | `public/favicon.ico` (Red scarf knot icon, bundled). |
| ✅ | Font | – | `public/fonts/pixelify-sans-latin-{400,600,700}-normal.woff2` + `OFL.txt` (`Pixelify Sans`, bundled locally). |
| ✅ | Storefront Cover & Banner | 630×500 / 1280×720 | `docs/marketing/cover_630x500.png` (itch.io hero crop + logo) & `docs/marketing/banner_1280x720.png` (press/itch banner + logo + `"THE LOOM IS BROKEN. THE BLIGHT REMEMBERS."`, `ART-07`, `[AWAITING FEEDBACK]`). |

---

## 6. PRODUCTION ORDER (for Phase 2→7 executors)
1. Palette and style board (Phase 2.2), then **get owner sign-off** on the style board screenshot before mass production (add a note to the Decision Log).
2. P1 in this order: `shadow`, `arrows`, `sootwalker`, `sparky`, `bow_overlay`, `impacts`, `tag_marker`, traps, pickups, `scarf_fragment`, `weaver_dodge`/`hurt`/`stumble`/`death`, `alpha`, `panic_ring`, particles.
3. P2: `blight_creep`, `fog`, `tunnel_mouth`, `heart_stone`, `beacon`, `resource_nodes`, fortifications and turret, `horde`, `signal_alpha`, alert icons, dungeon tileset, `vessel`, `strain_heart`, boss projectiles and fog.
4. P3: UI set, title and ending art, logo, favicon.

---

## 7. AUDIO LIST (Phase 8; not generated with generate_image)
Generate the SFX with jsfxr presets (`tools/audio/make_sfx.mjs`). Get music and ambience from CC0 sources, or use the WebAudio procedural fallback. Record each source in `assets/audio/CREDITS.md`.

| Key | Type | Description |
|---|---|---|
| `sfx_draw` | jsfxr | Rising creak while charging (loop or 3 stages) |
| `sfx_release` / `sfx_release_full` | jsfxr | Twang / brighter twang plus shimmer |
| `sfx_hit` / `sfx_hit_tagged` | jsfxr | Soft thud / thud plus chime |
| `sfx_tag` | jsfxr | Thread "stitch" zip |
| `sfx_dodge` / `sfx_stumble` | jsfxr | Whoosh / scuff |
| `sfx_hurt` / `sfx_death` | jsfxr | Muffled hit / descending unravel tone |
| `sfx_sparky_chirp` / `sfx_sparky_zap` / `sfx_panic_stun` | jsfxr | Robot chirp / zap / big bright burst |
| `sfx_enemy_alert` / `sfx_enemy_die` | jsfxr | Hiss / ash crumble |
| `sfx_trap_vine` / `sfx_trap_glass` / `sfx_trap_noise` | jsfxr | Rustle-snap / shatter / clockwork bell |
| `sfx_pickup` / `sfx_pickup_pure` | jsfxr | Soft blip / sparkle |
| `sfx_build` / `sfx_repair` / `sfx_turret` | jsfxr | Clank / ratchet / pew |
| `sfx_heartstone_hit` / `sfx_heartstone_shatter` | jsfxr | Crystal crack / big shatter |
| `sfx_door_membrane` / `sfx_plate` | jsfxr | Wet squelch / stone click |
| `sfx_boss_roar` / `sfx_boss_slam` / `sfx_vessel_break` | jsfxr (layered) | Low growl / boom / burst |
| `sfx_ui_move` / `sfx_ui_select` / `sfx_ui_back` | jsfxr | Menu ticks |
| `amb_overworld` | CC0 / procedural | Wind, distant hum, occasional creak |
| `amb_deep_pulse` | procedural | 60 bpm heartbeat, low drone (proximity-scaled) |
| `mus_title`, `mus_blight_night`, `mus_dungeon`, `mus_boss`, `mus_ending` | CC0 | Somber, sparse. Tension rises for night and boss. |
