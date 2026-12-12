# Blightmind Autonomous Studio — Budget & Daily Autopilot Ledger

> **How to Adjust Autonomous Usage**: Change **one single knob** below (`weekly_budget_pct`) whenever you want the studio to work slower or faster (e.g., `10` during normal workweeks, `35`–`60` while on vacation, `0` or `status: paused` to halt).

---

## Control Panel (Single Source of Truth)

```yaml
status: active             # active | paused
weekly_budget_pct: 10      # 0..100 (% of weekly Antigravity usage allocated to Blightmind autopilot)
schedule_cadence: weekdays # Mon-Fri 9:30 PM MST in dedicated daily-briefing conversation
target_branch: main        # Full repo autonomy (D25): verified commits & pushes directly on main
current_iso_week: 2026-W50
weekly_cap_units: 10       # Derived: weekly_budget_pct (100% = 100 studio units/week)
spent_units: 10            # Reset automatically when ISO week rolls over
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

## Current Week Ledger (`2026-W50`)

| Date | Branch | Checkpoint Summary | Agents | Est / Actual Units | Verification (`npm run check`) | Commit SHA | Stop Reason |
| :--- | :--- | :--- | :--- | :---: | :--- | :---: | :--- |
| 2026-12-08 | `main` | M0 Live Browser Baseline Audit (`D9`) across Phases 1–3, 5, 6; logged 4 P0s, 6 P1s, 6 P2s + Polish in `VERTICAL_SLICE_PLAN.md` §11 & reprioritized `ROADMAP.md` (`FAIL (BLOCKER)`) | `qa-playtest-lead` + `game-director` | 3 / 3 | PASS (`32` files, `201` tests) + `npm run build` | `f99397f` | Daily soft slice reached (`3/3` units; `7` remaining for Wed–Fri) |
| 2026-12-09 | `main` | M0 P0 Stabilization Batch A (`P0-1` Combat hit-reg for Alphas/Horde/Turrets/Fortifications/Boss + `P0-3` Dungeon pack-room door unsealing & zero-alloc darkness light mask) + 14 Vitest regression tests | `lead-engineer` | 3 / 3 | PASS (`33` files, `215` tests) + `npm run build` | `828ab4b` | Daily soft slice reached (`3/3` units; `4` remaining for Thu–Fri) |
| 2026-12-10 | `main` | M0 P0 Stabilization Batch B (`P0-2` live TrapSystem + unified `WorldState` trap inventory + `Z/X/C/V` build hotkeys + `P0-4` fresh-boot save guard, clean 0-thread `New Voyage` reset & full `Continue` Player/Sparky hydration) + 11 Vitest regression tests | `lead-engineer` | 2 / 2 | PASS (`34` files, `226` tests) + `npm run build` | `ce15dc1` | Daily soft slice reached (`2/2` units; `2` remaining for Fri) |
| 2026-12-11 | `main` | ART-00 Master Palette v2 (64 colors harmonized with `map.png`) + Style Board v2 (`style_board_v2.png` + 4× contact/GIF/`map.png` ×2 proofs in `UX_ART_LOG.md` `[AWAITING FEEDBACK]`) + `qa_sheet.py --allow-fx` + `public/favicon.ico` (`P2-5`) | `art-ux-director` | 2 / 2 | PASS (`34` files, `226` tests) + `npm run build` + `qa_sheet.py` (`6/6`) | *(this commit)* | Weekly budget reached (`10/10` units for `2026-W50`; ART-00 awaiting CEO sign-off) |

---

## Rolling Weekly History

| ISO Week | Budget Knob (`%`) | Cap Units | Spent Units | Commits on `main` | Pushed to `origin/main`? | Executive Notes |
| :--- | :---: | :---: | :---: | :---: | :---: | :--- |
| `2026-W50` | 10% | 10 | 10 | 5 | Yes | Armed weekday daemon (`active`), ran M0 baseline audit (`f99397f`), cleared all 4 `P0 Blocker`s (`828ab4b` + `ce15dc1`), and delivered `ART-00` Master Palette v2 (64c) + Style Board v2 (`[AWAITING FEEDBACK]`; `226/226` tests passing). |
