# Blightmind Autonomous Studio — Budget & Daily Autopilot Ledger

> **How to Adjust Autonomous Usage**: Change **one single knob** below (`weekly_budget_pct`) whenever you want the studio to work slower or faster (e.g., `10` during normal workweeks, `35`–`60` while on vacation, `0` or `status: paused` to halt).

---

## Control Panel (Single Source of Truth)

```yaml
status: active             # active | paused
weekly_budget_pct: 10      # 0..100 (% of weekly Antigravity usage allocated to Blightmind autopilot)
schedule_cadence: weekdays # Mon-Fri 9:30 PM MST in dedicated daily-briefing conversation
target_branch: main        # Full repo autonomy (D25): verified commits & pushes directly on main
current_iso_week: 2026-W51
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

## Current Week Ledger (`2026-W51`)

| Date | Branch | Checkpoint Summary | Agents | Est / Actual Units | Verification (`npm run check`) | Commit SHA | Stop Reason |
| :--- | :--- | :--- | :--- | :---: | :--- | :---: | :--- |
| 2026-12-14 | `main` | M0 P1 Runtime & UX Polish (`P1-1` HudScene Minimap at zoom `1.0`, `P1-2` split timed toast vs `[E]` prompt, `P1-3` `DebugFlags.install()` + `F1` `?debug=1` gate + `[50:50]` `POS`, `P1-4` bounded `generatePacks()`, `P2-3` Sparky looting shadow, `Polish-1` lore copy) + 9 Vitest tests; rolled ISO week to `2026-W51` & processed `ART-00` CEO `[APPROVED]` | `lead-engineer` | 2 / 2 | PASS (`36` files, `235` tests) + `npm run build` | `08ea4a2` | Daily soft slice reached (`2/2` units; `8` remaining for Tue–Fri) |
| 2026-12-16 | `main` | M0 Live-Browser Re-Verification Audit (`614afbc`) in Chrome: verified **11/12 fixes FIXED** (rubric jumped `3/3/1/2/2` -> `4/4/2/4/3`), caught 1 remaining `P0-1b` (Strain Heart vessel arrow arg-swap crash in `CombatSystem.ts`) + `P1-7` (`DungeonScene` darkness/HUD z-order) + `P2-7` (`InputManager` latches); logged findings in `VERTICAL_SLICE_PLAN.md` §11 & reprioritized `ROADMAP.md` (`FAIL (BLOCKER)`) | `qa-playtest-lead` | 2 / 2 | PASS (`36` files, `235` tests) + `npm run build` + `qa_sheet.py` (`6/6`) | `56e9202` | Graceful soft-stop (`2/3` daily slice; next `2u` hotfix would exceed `3u` slice; `6` remaining for Thu–Fri) |
| 2026-12-17 | `main` | **M0 Final Blocker Hotfix & Live Chrome `PASS` (`D9` Gate Cleared)**: fixed `P0-1b` (`CombatSystem` Phaser `(boss, arrow)` arg swap), `P1-7` (`DungeonScene` full-viewport darkness & `HudScene` z-order), `P2-7` (`InputManager` `E/SPACE/Q/TAB/M` latches + `destroy()`) + 4 Vitest tests, then passed live Chrome spot re-verify (`PASS` `5/4/5/4/4`, `0` console errors, full 3-vessel boss defeat & purification; logged `P2-8` piercing double-tick) | `lead-engineer` + `qa-playtest-lead` | 3 / 3 | PASS (`36` files, `239` tests) + `npm run build` + Chrome `PASS` | `721130b` | Daily soft slice reached (`3/3` units; `3` remaining for Fri) |
| 2026-12-18 | `main` | **M1 `TerritorySystem` (`Phase 4.3` + `D11` Outpost + `D12` Offline Drift Cap) & `P2-8` Piercing Dedupe**: extracted `TerritorySystem.ts` (`PACK_CLEARED` radius-4 reclaim, `90s` Unravelling + `1s` pulse, max `8` Heart-Beacons + `D11` free Tracking Arrow recharge & `15T` trap restock, `D12` `<= 8` cell offline drift w/ zero Heart-Stone damage), fixed `P2-8` per-target `hitTargets` dedupe, added 7 Vitest tests, reconciled Phase 4.1–4.4 checkboxes, & passed live Chrome QA (`5/4/5/5/4`, `60 FPS`, `0` errors) | `lead-engineer` + `qa-playtest-lead` | 3 / 3 | PASS (`37` files, `246` tests) + `npm run build` + Chrome `PASS` | *(this commit)* | Weekly budget reached (`10/10` units for `2026-W51`; resets Mon `2026-W52`) |

---

## Rolling Weekly History

| ISO Week | Budget Knob (`%`) | Cap Units | Spent Units | Commits on `main` | Pushed to `origin/main`? | Executive Notes |
| :--- | :---: | :---: | :---: | :---: | :---: | :--- |
| `2026-W51` | 10% | 10 | 10 | 8 | Yes | Cleared `D9` M0 gate (`PASS` `5/4/5/4/4`), shipped M1 `TerritorySystem.ts` (`D11` outpost, `D12` `<= 8` offline cap, `90s` Unravelling) + `P2-8` dedupe, reconciled Phase 4.1–4.4 (`246/246` tests, live Chrome `PASS` `5/4/5/5/4`). |
| `2026-W50` | 10% | 10 | 10 | 5 | Yes | Armed weekday daemon (`active`), ran M0 baseline audit (`f99397f`), cleared all 4 `P0 Blocker`s (`828ab4b` + `ce15dc1`), and delivered `ART-00` Master Palette v2 (64c) + Style Board v2 (`28065d4`, CEO `[APPROVED]` `2026-12-12`; `226/226` tests passing). |
