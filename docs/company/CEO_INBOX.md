# Blightmind CEO Inbox (In-App Decision Queue)

> **Protocol**: All overarching strategic questions, scope tradeoffs, art sign-offs, and blockers requiring founder (CEO) input are tracked here and surfaced in-app during daily executive reports. **No email or external webhooks.**
>
> **Statuses**: `[OPEN]` (awaiting CEO decision) | `[DECIDED]` (locked — move summary to `CHARTER.md` / `ROADMAP.md` / `VERTICAL_SLICE_PLAN.md` Decision Log).

---

## Open Decisions (`[OPEN]`)

### INBOX-004 [OPEN] — Public Web Vertical Slice (`V2.0`) Release Sign-Off (GitHub Pages + itch.io)
- **Opened**: `2026-12-26` | **Owner**: `game-director` (`launch-gate` Gate 5)
- **Context**: All 5 vertical slice milestones (**M0, M1, M2, M3, M4**) have reached **100% completion** on `main` (`f29d5ab`) and passed the studio's **`launch-gate`** pre-release audit with an independent **`GO`** recommendation:
  - **Gate 1 (Engineering & Build)**: `npm run check` (`44/44` test files, `336/336` tests, `0` TS errors), `npm run build` (`vite` clean w/ `vendor-phaser` split + `dist/assets/` copy plugin, `base: './'`), V1.2 legacy save migration fixture verified, Phase 10 stubs green & unexposed.
  - **Gate 2 (Visual, UI & Audio)**: `ART-00` through `ART-06` `[APPROVED]`; **`ART-07`** (Phase 7 Brass UI & Key Art Pack: `title_bg`, `ending_bg`, `logo`, `watch_frame`, `panel_9slice`, `buttons`, `icons`, `reticle`, `joystick_base/knob`) wired live (`qa_sheet.py` `30/30` frames PASS, proof card `[AWAITING FEEDBACK]` in `docs/company/UX_ART_LOG.md`); `assets/audio/CREDITS.md` documents all 33 DSP WAVs, procedural WebAudio ambience, and OFL `Pixelify Sans` fonts.
  - **Gate 3 (Independent Read-Only QA & Stress Test)**: `qa-playtest-lead` verified the exact production `dist/` bundle in live Chrome with **`PASS` (`5/5/5/5/4`, `GO`)** across desktop (`1280×720`) & mobile (`390×844` / `844×390 ?touch=1`): **`802` HTTP requests / `0` HTTP `>=400`**, `0` console/page errors, **`60.1 avg FPS` / `59.5 min FPS`** sustained over `4,011 ms` under **`30 Horde + 2 Signal-Alphas + 6 Sentry Turrets`**, **`60.5 FPS`** mobile touch, all **7/7 Friday QA fixes** (`P1-13/14`, `P2-13..16`, `Polish-2`) & **10/10 `ART-07` UI textures** verified live, **`0` open `P0`/`P1`/`P2` bugs** (3 minor non-blocking `Polish` notes logged).
  - **Gate 4 (Storefront & Packaging)**: `.github/workflows/pages.yml` ready for GitHub Pages (`https://jdrubin91.github.io/Blightmind/`), `npm run package:itch` builds verified `release/blightmind-vertical-slice-web.zip` (`13.04 MB`, root `index.html`), plus `docs/marketing/{ITCH_STORE_PAGE,PRESS_KIT,DEVLOG_01_VERTICAL_SLICE}.md`, `cover_630x500.png`, & `banner_1280x720.png`.
- **Decision Needed**: How would you like to proceed with releasing the V2.0 Web Vertical Slice?
  - **Option A (Recommended — Public Web Demo Launch)**: Sign off on `ART-07`, enable GitHub Pages (`Settings -> Pages -> Source: GitHub Actions`) for `https://jdrubin91.github.io/Blightmind/`, and publish the itch.io HTML5 demo using `npm run package:itch` + `docs/marketing/ITCH_STORE_PAGE.md`.
  - **Option B (Friends & Family Soft Launch First)**: Enable GitHub Pages (or playtest locally via `npm run preview`) for founder & family feedback first, holding the public itch.io listing until after a week of family playtests.
  - **Option C (Hold for Tweaks)**: Request visual/balance tweaks (e.g., on `ART-07` or gameplay tuning) before flipping any external launch switches.

---

## Decided Archive (`[DECIDED]`)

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
