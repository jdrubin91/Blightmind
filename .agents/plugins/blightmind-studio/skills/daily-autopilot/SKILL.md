---
name: daily-autopilot
description: >-
  Scheduled weekday autonomous studio execution loop for Blightmind. Enforces
  safe-lane git hygiene (auto/week-YYYY-Www), reads the single-knob weekly
  budget in docs/company/AUTOPILOT.md, runs clean checkpointed work with
  graceful soft-stops, updates studio memory, and delivers an in-app executive report.
---

# Daily Autopilot Skill — Blightmind Studio

Use this skill for scheduled weekday runs (or manual dry-runs) in the dedicated daily-briefing conversation. Every step prioritizes **repo safety**, **budget discipline**, and **clean stopping points** over raw output volume.

## Step 1: Control Check (`docs/company/AUTOPILOT.md`)

1. Read `docs/company/AUTOPILOT.md`, `docs/company/CHARTER.md`, `docs/company/ROADMAP.md`, and `docs/company/CEO_INBOX.md`.
2. Check `status`:
   - If `status: paused`: do **NOT** modify code or git branches. Emit a brief in-app status note showing current `weekly_budget_pct`, any `[OPEN]` `CEO_INBOX.md` items, and how to resume (`status: active`), then stop.
3. Determine the current ISO week (`YYYY-Www`, e.g., `2026-W50`) and compute the weekly unit cap from the single knob:
   - `weekly_cap_units = weekly_budget_pct` (calibrated so `100% = 100 studio units/week`; e.g., `weekly_budget_pct: 10` -> `10 units/week`, `50` -> `50 units/week`).
   - Target per-weekday slice = `ceil(weekly_cap_units / remaining_weekdays_in_week)` (soft target so work spreads evenly Mon–Fri while allowing natural checkpoint sizes).
4. If the ISO week rolled over since the last ledger entry, archive the prior week's totals into the Rolling Weekly History table and start a fresh week ledger (`spent_units: 0`).
5. If `spent_units >= weekly_cap_units`: stop cleanly, note that the weekly budget is exhausted, and emit the in-app executive summary.

## Step 2: Safe-Lane Git Preflight (HARD STOP GUARD)

Run:
```bash
git branch --show-current && git status --porcelain
```

1. **Dirty Non-Auto Branch Halt**: If the current branch is `main` (or ANY branch not matching `auto/week-*`) AND `git status --porcelain` is non-empty:
   - **STOP IMMEDIATELY.** Do NOT stash, checkout, reset, commit, or edit files.
   - Report in-app that autopilot halted safely to protect uncommitted human work on `<branch>`, and remind the CEO to commit/stash before the next weekday run.
2. **Staging Branch Setup**:
   - Target branch: `auto/week-YYYY-Www`.
   - If already on `auto/week-YYYY-Www`: verify clean working tree (or resume only if the last run left an explicitly logged note; otherwise halt and escalate to `CEO_INBOX.md`).
   - If on `main` (clean): checkout existing `auto/week-YYYY-Www` or create it from `main` (`git checkout -b auto/week-YYYY-Www`).
3. **Never** commit to `main`, **never** merge to `main`, and **never** run `git push`.

## Step 3: Select Clean Checkpoint(s) Within Budget

1. Pick the highest-priority **Safe Lane** task from `docs/company/ROADMAP.md` / `VERTICAL_SLICE_PLAN.md` (or a P0/P1 QA bug) that:
   - Is NOT blocked by an `[OPEN]` CEO Escalation Gate in `docs/company/CEO_INBOX.md`.
   - Has an estimated unit cost (`est_units`) that fits inside BOTH today's target slice (or at most 1 clean atomic checkpoint) AND the remaining weekly budget: `spent_units + est_units <= weekly_cap_units`.
2. **Soft-Stop Rule**: If the next available task's `est_units` exceeds `weekly_cap_units - spent_units`, do NOT start a half-finished task. Instead, pick a smaller 1-unit housekeeping/QA/marketing checkpoint if one adds clear value, or **stop gracefully** and bank the unused margin.

## Step 4: Execute, Verify & Commit Checkpoint

1. Execute the task by delegating to the owning specialist (`lead-engineer`, `art-ux-director` within approved policy, `marketing-storefront`) and verifying via `qa-playtest-lead` (for gameplay/UI/balance work).
2. Run mandatory verification before committing:
   ```bash
   export PATH="/opt/homebrew/bin:$PATH" && npm run check
   ```
   (Plus `npm run build` for scene/config/asset changes, and `.venv/bin/python tools/art/qa_sheet.py` for art sheets.)
3. If verification fails: fix within the current checkpoint or cleanly revert the unfinished working changes (`git checkout -- .`) and log a concise blocker in `docs/company/CEO_INBOX.md` rather than leaving a broken tree.
4. Commit the verified checkpoint on `auto/week-YYYY-Www` with a clear conventional commit message (`feat(auto): ...`, `fix(auto): ...`, `docs(auto): ...`, `test(auto): ...`).
5. Update `docs/company/AUTOPILOT.md` (increment `spent_units`, append run log row), `docs/company/ROADMAP.md`, and `docs/company/CEO_INBOX.md` (if any new CEO decisions surfaced), then include those doc updates in the checkpoint commit (or a clean `docs(auto): update autopilot ledger` commit).
6. Re-check remaining daily/weekly budget. Only start a second checkpoint if `spent_units + next_est_units <= daily_slice_cap` and `<= weekly_cap_units`; otherwise **stop gracefully**.

## Step 5: In-App Daily Executive Report (No Email / Webhooks)

Always conclude with a concise in-app executive report formatted as:
- **Autopilot Status & Branch**: `active` / `paused` | `auto/week-YYYY-Www`
- **Weekly Budget**: `<spent> / <cap> units (<pct>% of weekly_budget_pct=<N>%)` | Soft-stop reason
- **Completed Checkpoints Today**: Bullet list with commit SHA(s), owner agent(s), and `npm run check` pass count
- **QA & Build Health**: Latest `qa-playtest-lead` verdict & any new bugs logged
- **CEO Inbox (`[OPEN]` items)**: High-priority questions/approvals needing your decision (linked to `docs/company/CEO_INBOX.md`)
- **Next Planned Checkpoint**: What tomorrow's run will pick up (and estimated units)
