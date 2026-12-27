# Blightmind Autonomous Studio — Budget & Daily Autopilot Ledger

> **How to Adjust Autonomous Usage**: Change **one single knob** below (`weekly_budget_pct`) whenever you want the studio to work slower or faster (e.g., `10` during normal workweeks, `35`–`60` while on vacation, `0` or `status: paused` to halt).

---

## Control Panel (Single Source of Truth)

```yaml
status: paused             # active | paused (PAUSED 2026-12-26 pending CEO approval of V3.0 Real Game Reboot Plan — INBOX-005)
weekly_budget_pct: 40      # 0..100 (% of weekly Antigravity usage allocated to Blightmind autopilot)
schedule_cadence: weekdays # Mon-Fri 9:30 PM MST in dedicated daily-briefing conversation
target_branch: main        # Full repo autonomy (D25): verified commits & pushes directly on main
current_iso_week: 2026-W52
weekly_cap_units: 75       # 40% standing knob + 35% CEO Saturday bonus (2026-12-26); resets to weekly_budget_pct on Monday
spent_units: 61            # Reset automatically when ISO week rolls over
```

---

## Calibration & Graceful Checkpoint Soft-Stop Model

To ensure autonomous runs **never cut off mid-task** or leave half-written code:

| Studio Unit Cost | Typical Clean Checkpoint Scope |
| :---: | :--- |
| **1 unit** | Lightweight housekeeping: QA static audit, doc/roadmap sync, marketing/devlog draft, small unit test addition |
| **2 units** | Focused code checkpoint: single system sub-feature or bug fix + Vitest regression test + `npm run check` commit |
| **3 units** | Medium vertical-slice feature: new system module (e.g., `TerritorySystem.ts`) + unit tests + `qa-playtest-lead` verification |
| **4 units** | Full cross-functional feature: UI/system implementation + live `browser` playtest + `QA_RUBRIC.md` scoring |

### Budget Pacing & Soft-Stop Rules
1. **Weekly Cap**: `weekly_cap_units = weekly_budget_pct` (so `10%` = **10 units/week** ≈ 2 units/weekday; bumping to `40%` on vacation = **40 units/week** ≈ 8 units/weekday).
2. **Pre-Task Gate**: Before starting any checkpoint, compute `remaining = weekly_cap_units - spent_units`. Only start a task if `estimated_units <= remaining`.
3. **Graceful Soft-Stop**: When the next queued task would exceed today's soft daily slice (`ceil(remaining / remaining_weekdays)`) OR `remaining`, **stop cleanly after the last verified commit**, update this ledger, and emit the in-app daily executive report. Unused daily margin rolls forward within the same ISO week (and resets cleanly every Monday).
4. **Demo-Safe Git Autonomy (`D25`)**: Agents work directly on `main` and push verified checkpoints (`npm run check` + `npm run build` / `qa_sheet.py`) to `origin/main` so demos are always ready to playtest. Never force-push or commit broken builds.

---

## Current Week Ledger (`2026-W52`)

| Date | Branch | Checkpoint Summary | Agents | Est / Actual Units | Verification (`npm run check`) | Commit SHA | Stop Reason |
| :--- | :--- | :--- | :--- | :---: | :--- | :---: | :--- |
| 2026-12-21 | `main` | **ISO Rollover (`2026-W52` @ `40%` = `40u`) — `ART-01` Weaver 4-dir + `Phase 4.5 / D10–D15` + `MARKETING.md` + Live Chrome `PASS`**: rebuilt all 6 flowy-scarf Weaver sheets + `bow_overlay` + Game-Feel Spec (`[AWAITING FEEDBACK]` in `UX_ART_LOG.md`), implemented Phase 4.5 Map Table / Sparky `300px` pulse, `D10` Predator Burst, `D12/D13` 12m→5m Panic Stun & post-Artery `4m` Blight Night countdown, `D14` scarf mending + permanent Neural Skills, `D15` Echo-Mind chip/sheen, Watch auto-loot filter (+17 tests), & `docs/company/MARKETING.md`, verified live in Chrome (`4/5/5/5/4`, `60 FPS`, `0` errors) | `art-ux-director` (`2u`) + `lead-engineer` (`3u`) + `marketing-storefront` (`2u`) + `qa-playtest-lead` (`1u`) | 8 / 8 | PASS (`37` files, `263` tests) + `npm run build` + `qa_sheet.py` (`7/7`) + Chrome `PASS` | `0c267ee` | Daily soft slice reached (`8/8` units; `32` remaining for Tue–Fri) |
| 2026-12-22 | `main` | **`ART-02` Sparky + `ART-03` Enemies/FX + Game-Feel Juice + M1 15m Chrome Playtest (`PASS`)**: rebuilt brass/teal `sparky`, `sparky_perched`, zero-fringe `panic_ring` (`ART-02`) and ash-violet `sootwalker`, horned `alpha`, & Combat FX (`ART-03`) (`[APPROVED]` by CEO `2026-12-22`), shipped M1 Game-Feel Juice (`30–50ms` hit-stop, `60ms` white flash, directional knockback, dodge/bow squash & stretch, 8-node Verlet scarf) + `P2-9` Watch fixes + `P2-1` event hygiene + QA-caught `P1-8` (`DungeonScene` bounds/camera), `P1-9` (`Stalker` `1.25×` tag dmg), & `F1` focus fix (`+12` tests), and passed M1 15m Chrome playtest + targeted re-verify (`5/5/5/4/4`, `60 FPS`, `0` errors) | `art-ux-director` (`4u`) + `lead-engineer` (`3u`) + `qa-playtest-lead` (`2u`) | 9 / 8 | PASS (`38` files, `275` tests) + `npm run build` + `qa_sheet.py` (`10/10`) + Chrome `PASS` | `380ea0e` | Daily slice + `1u` QA `P1` remediation (`17/40` weekly spent; `23` remaining for Wed–Fri) |
| 2026-12-23 | `main` | **`ART-04` Overworld Territory/Props + M2 Brass HUD/Watch/Fonts + `TouchInput` + Chrome `PASS` (`5/5/5/5/4`)**: generated & wired 40×40 autotiled `blight_creep`/`fog`, `beacon`, `tunnel_mouth`, `resource_nodes`, & traps/pickups (`ART-04`, `[AWAITING FEEDBACK]`), wired `ART-03` `alert_icons.png`, shipped `Pixelify Sans` OFL fonts, weathered-brass `HudScene` + Pause/Settings modal, 5-tab `WeaversWatch`, multi-pointer twin-stick `TouchInput`, `P2-1`/`P2-4`/`P2-10`/`P2-11` fixes, & live-caught `P0-5`/`P1-10`/`P1-11` touch/spacing fixes (`294/294` tests), completing **M1 `100%`** with Chrome `PASS` (`5/5/5/5/4`, `60–61 FPS`, `0` errors) | `art-ux-director` (`2u`) + `lead-engineer` (`5u`) + `qa-playtest-lead` (`2u`) | 9 / 8 | PASS (`39` files, `294` tests) + `npm run build` + `qa_sheet.py` (`9/9`) + Chrome `PASS` | `4f24fc4` | Daily slice + `1u` mobile QA `P0/P1` remediation (`26/40` weekly spent; `14` remaining for Thu–Fri) |
| 2026-12-24 | `main` | **`ART-05` Base & Blight Night Threats + M2 Functional Completion + Chrome `PASS` (`5/5/5/5/5`)**: rebuilt `heart_stone`, `heart_stone_glow`, `fortifications`, `turret_head` (8-dir), `turret_bolt`, & new 4-dir `horde` + `signal_alpha` (`ART-05`, `[AWAITING FEEDBACK]` in `UX_ART_LOG.md`), wired `horde`/`signal_alpha` + `120px` magenta aura in Blight Night, shipped `TutorialSystem` (8 steps + Settings toggle), `ChargeReticle`, `TitleScene` Overwrite Confirm, Pause `[ SAVE & QUIT TO TITLE ]`, `EndingScene` `Cells Reclaimed`, & `P1-6`/`P2-12` `390×844` portrait mobile scaling (`309/309` tests), and fixed live QA `BUG-01..05` (`BlightNightSystem`/`SpawnSystem` shutdown crash, modal reopen, `MainScene` re-entry `tileImages` pool reset, portrait centering), passing Chrome **`5/5/5/5/5`** (`60–61 FPS`, `0` errors) | `art-ux-director` (`2u`) + `lead-engineer` (`4u`) + `qa-playtest-lead` (`2u`) | 8 / 7 | PASS (`41` files, `309` tests) + `npm run build` + `qa_sheet.py` (`7/7`) + Chrome `PASS` | `ae48634` | Daily slice + `1u` shutdown/re-entry QA `P0/P1` remediation (`34/40` weekly spent; `6` remaining for Fri) |
| 2026-12-25 | `main` | **Weekly Wrap (`ART-06` Dungeon/Boss + `M3` Audio + Chrome `PASS WITH WARNINGS` `5/4/3/5/4`)**: built Palette v2 `strain_heart`, `vessel`, `boss_spore`, `slam_telegraph`, `dungeon_tiles` (`0..27`), & seamless `blight_fog` (`ART-06`, `[APPROVED]` by CEO `2026-12-25`), built `tools/audio/make_sfx.mjs` (`33` moody DSP WAVs) + `AudioSystem.ts` (Settings buses, autoplay unlock, filtered wind/drone + 60 bpm Deep-Pulse, full gameplay/UI hooks, `318/318` tests), and ran live Chrome Dungeon/Boss/Audio sweep (`0` errors, `60.3–60.9 FPS`), logging `P1-13/14` & `P2-13..16` | `art-ux-director` (`2u`) + `lead-engineer` (`2u`) + `qa-playtest-lead` (`2u`) | 6 / 6 | PASS (`42` files, `318` tests) + `npm run build` + `qa_sheet.py` (`62/62`) + Chrome `PASS W/ WARNINGS` | `eca551d` | Weekly budget cap reached (`40/40` units; clean Friday wrap) |
| 2026-12-26 | `main` | **CEO Playtest Verdict -> Studio War Room Tear-Down & V3.0 "Real Game" Reboot Plan**: CEO tested live V2.0 and rightly rejected it as a flat debug-grid prototype with mindless enemies rather than a real playable game. Convened all 4 leads (`game-director`, `art-ux-director`, `lead-engineer`, `qa-playtest-lead`), authored `docs/company/V3_REBOOT_PLAN.md`, reset `ROADMAP.md` cleanly to **V3.0 (`0%`, `V3-M1..M6`)**, overhauled `QA_RUBRIC.md` with 6 Automatic `FAIL` rules + zero-cheat real-input playtest protocol, paused autopilot (`status: paused`), and opened `INBOX-005 [OPEN]` for CEO sign-off before building `V3-M1` ("The 2-Minute Fun Gate") | `game-director` + `art-ux-director` + `lead-engineer` + `qa-playtest-lead` | 0 / 0 | Docs & studio alignment only (zero production code modified) | *(this commit)* | **Autopilot PAUSED** pending CEO approval of `INBOX-005` (V3.0 Reboot Plan) |

---

## Rolling Weekly History

| ISO Week | Budget Knob (`%`) | Cap Units | Spent Units | Commits on `main` | Pushed to `origin/main`? | Executive Notes |
| :--- | :---: | :---: | :---: | :---: | :---: | :--- |
| `2026-W52` | 40% (+35% Sat) | 75 | 61 | 15 | Yes | **100% Vertical Slice (`M0–M4`) COMPLETE & `INBOX-004` Option A APPROVED!** Completed **M1 (`100%`)**, **M2 (`100%`, `ART-07 [APPROVED]`)**, **M3 Audio (`100%`)**, & **M4 (`100%`)**; all `8/8` art sets `[APPROVED]`; `336/336` tests, independent prod `dist/` Chrome **`5/5/5/5/4` `PASS`** (`60.1 avg FPS` siege, `60.5 FPS` mobile, `0` errors), `Polish-3..5` fixed, and `9.36 MB` itch.io HTML5 zip built. |
| `2026-W51` | 10% | 10 | 10 | 8 | Yes | Cleared `D9` M0 gate (`PASS` `5/4/5/4/4`), shipped M1 `TerritorySystem.ts` (`D11` outpost, `D12` `<= 8` offline cap, `90s` Unravelling) + `P2-8` dedupe, reconciled Phase 4.1–4.4 (`246/246` tests, live Chrome `PASS` `5/4/5/5/4`). |
| `2026-W50` | 10% | 10 | 10 | 5 | Yes | Armed weekday daemon (`active`), ran M0 baseline audit (`f99397f`), cleared all 4 `P0 Blocker`s (`828ab4b` + `ce15dc1`), and delivered `ART-00` Master Palette v2 (64c) + Style Board v2 (`28065d4`, CEO `[APPROVED]` `2026-12-12`; `226/226` tests passing). |
