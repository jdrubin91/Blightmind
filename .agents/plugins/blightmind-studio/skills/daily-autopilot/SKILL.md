---
name: daily-autopilot
description: >-
  Scheduled weekday autonomous studio execution loop for Blightmind. Works
  autonomously on main with verified-only commits (D25), reads the single-knob
  weekly budget in docs/company/AUTOPILOT.md, runs clean checkpointed work with
  graceful soft-stops, updates studio memory, and delivers an in-app executive report.
---

# Daily Autopilot Skill — Blightmind Studio

Use this skill for scheduled weekday runs (or manual dry-runs) in the dedicated daily-briefing conversation. Every step prioritizes **playable demo quality**, **budget discipline**, and **clean stopping points** over raw output volume.

## Step 1: Control Check (`docs/company/AUTOPILOT.md`)

1. Read `docs/company/AUTOPILOT.md`, `docs/company/CHARTER.md`, `docs/company/ROADMAP.md`, and `docs/company/CEO_INBOX.md`.
2. Check `status`:
   - If `status: paused`: do **NOT** modify code or git history. Emit a brief in-app status note showing current `weekly_budget_pct`, any `[OPEN]` `CEO_INBOX.md` items, and how to resume (`status: active`), then stop.
3. Determine the current ISO week (`YYYY-Www`, e.g., `2026-W50`) and compute the weekly unit cap from the single knob:
   - `weekly_cap_units = weekly_budget_pct` (calibrated so `100% = 100 studio units/week`; e.g., `weekly_budget_pct: 10` -> `10 units/week`, `50` -> `50 units/week`).
   - Target per-weekday slice = `ceil(weekly_cap_units / remaining_weekdays_in_week)` (soft target so work spreads evenly Mon–Fri while allowing natural checkpoint sizes).
4. If the ISO week rolled over since the last ledger entry, archive the prior week's totals into the Rolling Weekly History table and start a fresh week ledger (`spent_units: 0`).
5. If `spent_units >= weekly_cap_units`: stop cleanly, note that the weekly budget is exhausted, and emit the in-app executive summary.

## Step 2: Git Preflight (`D25` — Direct `main` Autonomy)

Run:
```bash
git branch --show-current && git status --porcelain
```

1. **Ensure `main` is active & synced**:
   - Work directly on `main` (switch with `git checkout main` if currently on a clean non-`main` branch).
   - If uncommitted edits exist in `docs/company/AUTOPILOT.md` or `docs/company/CEO_INBOX.md`, preserve and incorporate those CEO edits cleanly rather than overwriting or reverting them.
   - If `origin/main` has newer commits, sync cleanly (`git pull --rebase origin main`).
2. **History Safety**: Never run `git push --force` or rewrite pushed `main` history.

## Step 3: Select Clean Checkpoint(s) Within Budget

1. Pick the highest-priority **Safe Lane** task from `docs/company/ROADMAP.md` / `VERTICAL_SLICE_PLAN.md` (or a P0/P1 QA bug) that:
   - Is NOT blocked by an `[OPEN]` CEO Escalation Gate in `docs/company/CEO_INBOX.md`.
   - Has an estimated unit cost (`est_units`) that fits inside BOTH today's target slice (or at most 1 clean atomic checkpoint) AND the remaining weekly budget: `spent_units + est_units <= weekly_cap_units`.
2. **Soft-Stop Rule**: If the next available task's `est_units` exceeds `weekly_cap_units - spent_units`, do NOT start a half-finished task. Instead, pick a smaller 1-unit housekeeping/QA/marketing checkpoint if one adds clear value, or **stop gracefully** and bank the unused margin.

## Step 4: Execute, Verify, Commit & Push Checkpoint

1. Execute the task by delegating to the owning specialist (`lead-engineer`, `art-ux-director` within approved policy, `marketing-storefront`) and verifying via `qa-playtest-lead` (for gameplay/UI/balance work).
2. Run mandatory verification before committing:
   ```bash
   export PATH="/opt/homebrew/bin:$PATH" && npm run check
   ```
   (Plus `npm run build` for scene/config/asset changes, and `.venv/bin/python tools/art/qa_sheet.py` for art sheets.)
3. If verification fails: fix within the current checkpoint or cleanly revert the unfinished code changes (`git checkout -- src/ assets/`) and log a concise blocker in `docs/company/CEO_INBOX.md` so `main` stays green and playable.
4. Commit the verified checkpoint directly on `main` with a clear conventional commit message (`feat(auto): ...`, `fix(auto): ...`, `docs(auto): ...`, `test(auto): ...`).
5. Update `docs/company/AUTOPILOT.md` (increment `spent_units`, append run log row), `docs/company/ROADMAP.md`, and `docs/company/CEO_INBOX.md` (if any new CEO decisions surfaced). Render the latest roadmap card to `docs/company/latest-roadmap.png` and refresh `docs/company/status.json` so the persistent Agent Teams Dashboard updates automatically:
   ```bash
   ROADMAP_OUT=$(.venv/bin/python tools/studio/render_roadmap_card.py --out docs/company/latest-roadmap.png)
   ROADMAP_PCT=$(printf '%s' "$ROADMAP_OUT" | sed -n 's/.*(\([0-9]*\)% overall).*/\1/p')
   /Users/jrubin/Repositories/business-util/AgentDashboard/.venv/bin/python \
     /Users/jrubin/Repositories/business-util/AgentDashboard/scripts/sync_status.py \
     --repo "$(pwd)" ${ROADMAP_PCT:+--progress "$ROADMAP_PCT"}
   ```
   Include those doc/status updates in the checkpoint commit (or a clean `docs(auto): update autopilot ledger & dashboard status` commit).
6. Push verified commits to `origin/main` (`git push origin main`) so the latest demo build is always synced and ready for CEO playtesting.
7. Re-check remaining daily/weekly budget. Only start a second checkpoint if `spent_units + next_est_units <= daily_slice_cap` and `<= weekly_cap_units`; otherwise **stop gracefully**.

## Step 5: In-App Daily Executive Report & Roadmap Progress Card (No Email / Webhooks)

1. Generate the live visual **Roadmap Milestones & Progress Bar** PNG into the conversation artifact directory:
   ```bash
   .venv/bin/python tools/studio/render_roadmap_card.py --out <artifact_dir>/roadmap_progress_<YYYY-MM-DD>.png
   ```
   Inspect it briefly with `read_file` to verify clean typography and embed it directly in the daily executive report (`![Blightmind Roadmap Progress](/absolute/path/to/roadmap_progress_<YYYY-MM-DD>.png)`).
2. Always conclude with a concise in-app executive report formatted as:
- **Autopilot Status & Branch**: `active` / `paused` | `main` (pushed to `origin/main`: yes/no)
- **Weekly Budget**: `<spent> / <cap> units (<pct>% of weekly_budget_pct=<N>%)` | Soft-stop reason
- **Completed Checkpoints Today**: Bullet list with commit SHA(s), owner agent(s), and `npm run check` pass count
- **QA & Build Health**: Latest `qa-playtest-lead` verdict & any new bugs logged
- **Demo Playtest Notes**: Anything newly playable or any `[AWAITING FEEDBACK]` Visual Proof Cards in `docs/company/UX_ART_LOG.md`
- **CEO Inbox (`[OPEN]` items)**: High-priority questions/approvals needing your decision (linked to `docs/company/CEO_INBOX.md`)
- **Next Planned Checkpoint**: What tomorrow's run will pick up (and estimated units)
