# Blightmind Autonomous Studio — Budget & Daily Autopilot Ledger

> **How to Adjust Autonomous Usage**: Change **one single knob** below (`weekly_budget_pct`) whenever you want the studio to work slower or faster (e.g., `10` during normal workweeks, `35`–`60` while on vacation, `0` or `status: paused` to halt).

---

## Control Panel (Single Source of Truth)

```yaml
status: active             # active | paused
weekly_budget_pct: 40      # 0..100 (% of weekly Antigravity usage allocated to Blightmind autopilot)
schedule_cadence: weekdays # Mon-Fri 9:30 PM MST in dedicated daily-briefing conversation
target_branch: main        # Full repo autonomy (D25): verified commits & pushes directly on main
current_iso_week: 2026-W52
weekly_cap_units: 40       # Derived: weekly_budget_pct (100% = 100 studio units/week)
spent_units: 17            # Reset automatically when ISO week rolls over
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
| 2026-12-22 | `main` | **`ART-02` Sparky + `ART-03` Enemies/FX + Game-Feel Juice + M1 15m Chrome Playtest (`PASS`)**: rebuilt brass/teal `sparky`, `sparky_perched`, zero-fringe `panic_ring` (`ART-02`) and ash-violet `sootwalker`, horned `alpha`, & Combat FX (`ART-03`) (`[AWAITING FEEDBACK]` in `UX_ART_LOG.md`), shipped M1 Game-Feel Juice (`30–50ms` hit-stop, `60ms` white flash, directional knockback, dodge/bow squash & stretch, 8-node Verlet scarf) + `P2-9` Watch fixes + `P2-1` event hygiene + QA-caught `P1-8` (`DungeonScene` bounds/camera), `P1-9` (`Stalker` `1.25×` tag dmg), & `F1` focus fix (`+12` tests), and passed M1 15m Chrome playtest + targeted re-verify (`5/5/5/4/4`, `60 FPS`, `0` errors) | `art-ux-director` (`4u`) + `lead-engineer` (`3u`) + `qa-playtest-lead` (`2u`) | 9 / 8 | PASS (`38` files, `275` tests) + `npm run build` + `qa_sheet.py` (`10/10`) + Chrome `PASS` | *(this commit)* | Daily slice + `1u` QA `P1` remediation (`17/40` weekly spent; `23` remaining for Wed–Fri) |

---

## Rolling Weekly History

| ISO Week | Budget Knob (`%`) | Cap Units | Spent Units | Commits on `main` | Pushed to `origin/main`? | Executive Notes |
| :--- | :---: | :---: | :---: | :---: | :---: | :--- |
| `2026-W52` | 40% | 40 | 17 | 2 | Yes | Shipped `ART-01..03` (`[AWAITING FEEDBACK]`), Phase 4.5/`D10–D15` + Game-Feel Juice + `P1-8`/`P1-9`/`P2-9` fixes (`275/275` tests), `MARKETING.md`, & M1 15m Chrome Playtest `PASS` (`5/5/5/4/4`). |
| `2026-W51` | 10% | 10 | 10 | 8 | Yes | Cleared `D9` M0 gate (`PASS` `5/4/5/4/4`), shipped M1 `TerritorySystem.ts` (`D11` outpost, `D12` `<= 8` offline cap, `90s` Unravelling) + `P2-8` dedupe, reconciled Phase 4.1–4.4 (`246/246` tests, live Chrome `PASS` `5/4/5/5/4`). |
| `2026-W50` | 10% | 10 | 10 | 5 | Yes | Armed weekday daemon (`active`), ran M0 baseline audit (`f99397f`), cleared all 4 `P0 Blocker`s (`828ab4b` + `ce15dc1`), and delivered `ART-00` Master Palette v2 (64c) + Style Board v2 (`28065d4`, CEO `[APPROVED]` `2026-12-12`; `226/226` tests passing). |
