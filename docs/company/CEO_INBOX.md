# Blightmind CEO Inbox (In-App Decision Queue)

> **Protocol**: All overarching strategic questions, scope tradeoffs, art sign-offs, and blockers requiring founder (CEO) input are tracked here and surfaced in-app during daily executive reports. **No email or external webhooks.**
>
> **Statuses**: `[OPEN]` (awaiting CEO decision) | `[DECIDED]` (locked — move summary to `CHARTER.md` / `ROADMAP.md` / `VERTICAL_SLICE_PLAN.md` Decision Log).

---

## Open Decisions (`[OPEN]`)

### INBOX-007 [OPEN] — `V3-M1C` Fun Gate Re-Test (Wind-Flowing Scarf, Slingshot Drag-Bow, Click-to-Use & Auto-Sparky) & `V3-ART-01..06` Sign-Off
- **Opened**: `2026-12-26` | **Owner**: `game-director` (`V3-M1` Hard Exit Gate)
- **Context**: Built **`V3-M1C`** per your follow-up direction and verified live via V3 Blind Real-Input Chrome QA (**`PASS` `5/5/5/4/4/5`**, `6/6` Automatic Blocker rules PASS, `51/51` files / `361/361` tests, `qa_sheet.py` `66/66` PASS on `V3-ART-06`, **`0` P0/P1/P2 bugs**, `0` console/page/HTTP errors), live at **https://jdrubin91.github.io/Blightmind/**:
  - **Deep Animation & Living Wind Scarf (`V3-ART-06`, `[AWAITING FEEDBACK]`)**: Dedicated 6-frame blinking/breathing Weaver Idle + collar-clean Run/Bow/Dash (zero frozen double-tail!) paired with a **14-node pixel-shaded Verlet cloth scarf (`ScarfCloth.ts`)** with forked swallowtail tips billowing in rolling courtyard **`WindField`** gusts alongside swaying grass, drifting leaves, and flickering lanterns. Proof card: `assets/style/proofs/v3_m1c/{v3_m1c_weaver_idle_collar_3x.png,v3_m1c_idle_preview.gif}`.
  - **Drag-the-Screen Slingshot Bow (Main Controller)**: Click/touch & drag back anywhere on screen (desktop or right side of phone) to pull the bowstring with a live glowing dotted sightline + pull cord + full-body bow draw frames; release to shoot, or slide back inside the `16px` center deadzone to cancel cleanly!
  - **Click/Tap-to-Use & Automatic Companion**: Simply **click/tap directly** on any world object (Lore Terminal, Heart-Stone Shrine, Relic Chest, Shortcut Lever — auto-walks over & uses!) or HUD Arrow Pill (`W-Root` / `Shock` / `Vine`) / Mending Spool. **Sparky automatically darts in to stun enemy telegraphs** (`5s` CD), **auto-loots** dropped Threads/health motes, and **Auto-Mend** saves you on a lethal hit if a Spool remains!
- **Decision Needed** *(Hard Gate: `V3-M2` stays locked until you approve)*:
  - **Option A (Approve `V3-M1C` + `V3-ART-01..06` & Unlock `V3-M2`)**: Flowing wind scarf, drag-to-shoot bow, click-to-use, and automatic Sparky hit the high-quality indie bar — unlock `V3-M2` (Hollow Haven Hub, 2-min Playable Cold Open, NPCs, Workbench, Relic Altar, Quest Journal, Bestiary, 3-Slot Save Select) for Monday autopilot.
  - **Option B (Tune Further Before `V3-M2`)**: Share any further animation or control notes and we'll refine first.

---

## Decided Archive (`[DECIDED]`)

- **2026-12-26 — INBOX-006 (`V3-M1` Fun Gate — Option B: High-Craft Animations, Walking Feel & Bow-First Combat)**: CEO selected **Option B** on `V3-M1` (`hollow_courtyard`) before unlocking `V3-M2`:
  1. **Bow-First Combat (`LMB` Draw & Shoot)**: Primary right-hand action is drawing back the bow to shoot (`LMB` hold/release; mobile right stick); secondary control (`RMB` / `Q` / `1-3` / Wheel) switches **Arrow Type** (`White-Root`, `Shock-Bolt`, `Vine-Barb`). Retire melee-primary swing.
  2. **Buttery Walking Feel**: Smooth accel/decel curves, corner-slide collision, footstep dust & audio synced to foot-plant frames, reactive swaying/rustling grass, breathing lamp halos, drifting twilight motes, and fluid spring-damped scarf.
  3. **High-Quality Indie Pixel Animations**: Upgrade Weaver (8-frame fluid run, 6-frame breathing idle, dedicated full-body 4-stage bow draw + 2f release recoil, 6-frame smear dash + ghost afterimages) and enemies (multi-frame stalk, physical crouch/wind-up telegraph, lunge/slam strike, stagger, and ash dissolve) to true high-craft indie quality (*Hyper Light Drifter* / *Eastward* / *Celeste* bar).

- **2026-12-26 — INBOX-005 (Blightmind V3.0 "Real Game" Reboot Plan — Option A APPROVED)**: CEO approved **Option A**: locked `docs/company/V3_REBOOT_PLAN.md`, hardened `docs/company/QA_RUBRIC.md` (6 Automatic Blocker rules + blind real-input QA), unpaused autopilot (`status: active`), and authorized immediate execution of **`V3-M1` ("The 2-Minute Fun Gate")** — one handcrafted `32×32` ruin courtyard with tight 3-hit melee + Thread Energy + Bow + i-frame Dash + Mending Spool + 3 telegraphed enemy archetypes, gated on CEO hands-on playtest before `V3-M2..M6`.

- **2026-12-26 — INBOX-004 (Public Web Vertical Slice `V2.0` Release Sign-Off — Option A APPROVED)**: CEO approved **Option A**: signed off on `ART-07` (completing `8/8` art sets `[APPROVED]`), authorized enabling GitHub Pages (`GitHub Actions` source -> `https://jdrubin91.github.io/Blightmind/`), and authorized packaging `release/blightmind-vertical-slice-web.zip` for public itch.io HTML5 demo publishing using `docs/marketing/ITCH_STORE_PAGE.md`. (`launch-gate` verdict: `GO`, `336/336` tests, independent prod `dist/` Chrome `PASS` `5/5/5/5/4`, `60.1 FPS` siege / `60.5 FPS` mobile.)

- **2026-12-08 — INBOX-003 (Arm Weekday Autopilot Schedule & Flip `status: active`)**: CEO armed the dedicated Blightmind Daily Autopilot & Executive Briefing channel with a recurring weekday daemon schedule (Mon–Fri 9:00 AM local time), flipped `docs/company/AUTOPILOT.md` to `status: active` at `weekly_budget_pct: 10` (`10 units/week`), and authorized today's first budgeted checkpoint.

- **2026-12-08 — Full Autonomous Repo Access on `main` (D25)**: Removed the `auto/week-YYYY-Www` staging branch requirement and the no-commit/no-push `main` guardrail. The studio team has full autonomy to commit verified checkpoints directly to `main` and push to `origin/main` so the CEO never needs to review code or merge branches and can simply playtest live demos. Quality rails remain intact: every commit must pass `npm run check` (and `npm run build` / `qa_sheet.py` when applicable), `qa-playtest-lead` stays strictly read-only, no force-pushing, and external storefront launches (itch.io/Steam) still require CEO sign-off.
- **2026-12-08 — INBOX-001 (Art, UX, Touch & Audio Direction + Autopilot Policy — D4-rev, D18–D24)**:
  - **D18 (Autopilot Art Policy)**: Autopilot **may** generate/process art & audio directly onto `main` (per `D25`), gated by `qa_sheet.py` + mandatory **Visual Proof Cards** (4× contact sheet + animated GIF + in-game `map.png` composite) logged as `[AWAITING FEEDBACK]` in `docs/company/UX_ART_LOG.md` and daily reports so the CEO can inspect and request iterative tweaks.
  - **D19 (Visual North Star & Existing Art = Placeholder)**: Keep `map.png` as world anchor; treat **all existing sprites/tiles/boss art as placeholder**. Produce **Style Board v2** (*Hyper Light Drifter* / *Eastward* / *Death's Door* crisp moody pixel art) for CEO sign-off before replacing sheets one-by-one.
  - **D20 (48–64 Color Master Palette)**: Expand from 32 colors to a curated **48–64 color master palette** harmonized with `map.png` while preserving readability locks (Weaver red scarf = only saturated red; Blight = violet/magenta/ember; Old Engineer = warm brass + teal glass).
  - **D4 (Revised — 4 Crisp Directions + 8-Angle Bow + Game-Feel Juice)**: Use **4 crisp cardinal/¾ directions (S, N, E + mirrored W)** for character/enemy animations so frame budgets buy genuine anticipation, smear, and follow-through poses, keeping 8-angle bow aiming + Phaser juice (hit-stop, knockback, squash/stretch, particles, fluid scarf).
  - **D21 (Proportional Slow-Drip Pacing)**: Once Style Board v2 is approved, allocate **~25–30% of `weekly_budget_pct`** to slow iterative art/audio craft alongside engineering/QA—scaling automatically when `weekly_budget_pct` increases.
  - **D22 (HUD & Typography)**: Diegetic weathered-brass & dark-glass tactical HUD (including `D15` Echo-Mind resistance chip) + local OFL **`Pixelify Sans`**.
  - **D23 (Mobile Touch Ergonomics)**: Twin-stick draw-and-release (`pointer.id`) with center-deadzone cancel, right-arc thumb buttons (Dodge, Interact, Trap, Arrow Toggle), and toggleable gentle aim-snap assist.
  - **D24 (Audio Direction)**: Offline Node DSP / filtered-`jsfxr` SFX (moody/tactile, never harsh 8-bit bleeps) + somber procedural WebAudio ambience, sparse synth motifs, and proximity-scaled 60 bpm Deep-Pulse, with clean swap slots for future CC0/custom tracks.

- **2026-12-08 — INBOX-002 (Target Release Channel & Audience — D7/D8)**: Built for founder & family; Milestone 1 targets a **free public Web Vertical Slice on GitHub Pages + itch.io** first (zero-install desktop + phone access), with **full mobile touch controls (Phase 7.8)** kept inside Milestone 1.
- **2026-12-08 — Milestone Sequencing (D9)**: Run a `qa-playtest-lead` live-browser baseline audit on `main` **FIRST** (before building `TerritorySystem`) to surface any hidden Phase 1–6 bugs, then proceed M1 (Phase 4 completion) → M2 (Phase 7 UI/Touch) → M3 (Phase 8 Audio) → M4 (Phase 9 Balance/QA/Deploy).
- **2026-12-08 — Gameplay Cohesion & Fun Tuning (D10–D15)**:
  - **D10 (Predator Burst Combat)**: Wild Soot-Walkers roam slow (~90) and stalk cautiously, then sprint faster than the Weaver (~175–185 vs 160) in short hunt bursts or when Alpha-led; killing the Alpha or crippling feet with Glass-Spikes breaks their speed advantage.
  - **D11 (Forward Outpost Loop)**: Heart-Beacons double as forward field outposts (trap restock + free Tracking Arrow recharge). Tracking Arrows recharge free at Heart-Stone & Beacons (3 charges/trip) and pulse tagged enemies through fog/on-screen via Sparky + minimap/Map Table heat blur.
  - **D12 (Session-Friendly Timers & Capped Offline Drift)**: Sparky Panic Stun moves from 4 real-world hours to **~10–15 min active play** (upgradable down to ~5 min). Zero offline Heart-Stone destruction; offline Unravelling drift capped to a gentle atmospheric nudge (**max 6–10 unprotected frontier cells**). Blight Night is purely gameplay-driven (no Friday UTC clock).
  - **D13 (Blight Night Cadence)**: Purifying a Blight Artery triggers Dusk Threat and starts a **generous 3–5 min prep countdown only once the Weaver returns near Hollow Haven**.
  - **D14 (Death Stakes Without Permanent Bricking)**: Death drops Scarf-Fragment (`-20` max Scarf, min `30`) + Blight Surge (3 cells), but lost max Scarf can always be mended at the Heart-Stone using Threads/Pure Scarf-Thread if a fragment is lost on double-death. Neural Skills earned from Arteries are **permanent unlocks**.
  - **D15 (Telegraphed Adaptive Resistance)**: Keep 35% cap, add clear visual sheen + HUD/Watch indicator (*"Echo-Mind adapting to Pierce"*), cleanly countered by Tracking Arrows (`+25%`), full-draw White-Root (`HOLY`), Sparky, or traps.
- **2026-12-08 — Base Sanctuary Rename & Privacy Scrub (D16)**: Renamed the home sanctuary around the Heart-Stone to **Hollow Haven** across all code, tests, lore, and docs.
- **2026-12-08 — Phase 10 Horizon (D17)**: Keep **Family Co-op (2–4 players)** as a real post-slice Phase 10 goal—keep network stubs compiling and keep `WorldState` mutations clean without building multiplayer during Milestone 1.
- **2026-12-08 — Studio Org Roster (`5 agents`)**: Approved `game-director`, `lead-engineer`, `art-ux-director`, `qa-playtest-lead` (strictly read-only on production code), and `marketing-storefront` under `.agents/plugins/blightmind-studio/`.
- **2026-12-08 — Clean Baseline Committed on `main`**: Phases 0–6 work committed (`40b7a0b`) and pushed cleanly before studio setup.
