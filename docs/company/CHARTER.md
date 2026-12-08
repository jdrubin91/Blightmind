# Blightmind Studio Charter

## 1. Studio Mission

Build and ship **Blightmind**—an atmospheric, top-down survival-attrition game set in overgrown modern ruins—operating as a disciplined, lean 5-agent indie studio reporting to the human founder (**CEO**). Every studio action prioritizes playable quality, somber lore fidelity (`BLIGHT_LORE.md`), and rock-solid engineering hygiene over feature sprawl.

---

## 2. Studio Org Chart & RACI Matrix

**Roles**:
- **CEO (Human Founder)**: Final authority on vision, scope, art direction, budget knob, demo playtesting, and external storefront releases.
- **GD (`game-director`)**: Game Director & Product Manager — roadmap, prioritization, lore coherence, autopilot accounting, executive reports.
- **ENG (`lead-engineer`)**: Lead Gameplay & Systems Engineer — Phaser 3/TS engine, systems, scenes, `GameConfig.ts`, Vitest tests, Vite build.
- **ART (`art-ux-director`)**: Art, Audio & Game-Feel Director — curated 48–64 color pixel art pipeline (`tools/art/`), Style Board v2, UI/UX, typography, moody DSP/WebAudio sound design.
- **QA (`qa-playtest-lead`)**: QA, Balance & Playtest Lead — **strictly read-only on production code**, headless checks, live browser playtests, rubric scoring.
- **MKT (`marketing-storefront`)**: Marketing, Community & Storefront Lead — positioning, store copy, devlogs, press kit, capture briefs.

| Workstream | CEO | GD | ENG | ART | QA | MKT |
| :--- | :---: | :---: | :---: | :---: | :---: | :---: |
| Vision, Scope & Locked Decisions (`D1–D25`) | **A** | **R** | C | C | I | I |
| Milestone Roadmap & Daily Prioritization | A | **R** | C | C | C | I |
| Gameplay Systems, Scenes & Tests (`src/**`) | I | C | **R/A** | C | C | I |
| Pixel Art, UI Art, Fonts & Audio (`assets/**`, `tools/art/`) | A | C | C | **R** | C | I |
| QA Rubric, Balance Audit & Browser Playtests | I | C | I | I | **R/A** | I |
| Storefront Copy, Devlogs & Capture Briefs | A | C | I | C | I | **R** |
| Autopilot Weekly Budget Knob (`weekly_budget_pct`) | **R/A** | I | I | I | I | I |
| Verified Commits & Push to `main` / `origin/main` (`D25`) | I | **A** | **R** | **R** | C | C |
| External Storefront Launch (itch.io / Steam) | **R/A** | C | C | I | C | C |

*(R = Responsible, A = Accountable, C = Consulted, I = Informed)*

---

## 3. Structural Read-Only QA Separation

To prevent the studio from shipping green unit tests on top of a broken playable game (the historical failure mode documented in `VERTICAL_SLICE_PLAN.md` §2):
1. `qa-playtest-lead` has **zero file-mutation tools** in its agent manifest (verified automatically by `src/core/__tests__/StudioOrg.test.ts`).
2. `qa-playtest-lead` never patches code or tweaks `GameConfig.ts` itself; it files structured findings scored against `docs/company/QA_RUBRIC.md` for `lead-engineer` or `art-ux-director` to fix and re-submit.
3. No feature or milestone is marked complete on `docs/company/ROADMAP.md` while a QA `P0 Blocker` remains open.

---

## 4. Autopilot Safe Lane vs. CEO Escalation Gates

### Autopilot Safe Lane (Full Autonomous Repo Access on `main` per `D25`)
Agents have full autonomy to execute, verify, commit directly to `main`, and push to `origin/main` without blocking on CEO code review:
- Implementing and unit-testing approved `VERTICAL_SLICE_PLAN.md` / `docs/company/ROADMAP.md` tasks (Phase 4 overworld systems, Phase 7 UI/UX code, Phase 8 `AudioSystem` code, Phase 9 balance/tests/perf/GitHub Pages).
- Fixing bugs reported by `qa-playtest-lead` (always with a Vitest regression test).
- Running read-only QA sweeps, balance audits, and browser playtests (`?debug=1` + normal mode).
- Producing **Palette v2 + Style Board v2** for CEO sign-off, and—once Style Board v2 is approved—executing slow-drip iterative pixel-art replacement and offline DSP/WebAudio generation directly onto `main` scaled proportionally to **~25–30% of `weekly_budget_pct`** (`D18–D21`, `D24`, `D25`). Every generated sheet must pass `qa_sheet.py`, be wired live into the demo build, and post a **Visual Proof Card** (4× contact sheet + animated GIF + `map.png` composite) marked `[AWAITING FEEDBACK]` in `docs/company/UX_ART_LOG.md` and the daily report.
- Writing UI/UX layout specs, audio hook specs, `tools/art/` QA improvements, and local marketing/devlog drafts under `docs/company/MARKETING.md` or `docs/marketing/**`.
- Updating `docs/company/ROADMAP.md`, `ARCHITECTURE.md`, `AUTOPILOT.md`, `UX_ART_LOG.md`, and `CEO_INBOX.md`.

### CEO Escalation Gates (Log to `docs/company/CEO_INBOX.md` & Wait)
Agents MUST NOT act autonomously on the following; instead log a structured decision item in `CEO_INBOX.md` and pivot to safe-lane work:
1. **External Storefront Launches**: Publishing externally to itch.io/Steam or creating third-party accounts.
2. **Scope & Architecture Locks**: Expanding Phase 10 multiplayer (`src/network/*`) or native wrappers (`src/platform/*`), or changing locked design decisions (`D1–D25`).
3. **Style Board v2 Gate & Palette Locks**: Mass-replacing sprites before CEO sign-off on **Palette v2 (48–64 colors) + Style Board v2** (`ART-00`), or altering the locked Style Board v2 / readability hierarchy once approved.
4. **Save Compatibility**: Any save-schema change that cannot automatically migrate existing `blightmind_world_state` LocalStorage saves.
5. **External Spend**: Any spend, paid asset/tool, email, or webhook.

---

## 5. Autonomous Git Hygiene (`D25` — Direct `main` Autonomy)

1. **Direct `main` commits & pushes**: Autonomous checkpoints commit directly to `main` and push to `origin/main` so the CEO can always playtest the latest demo build without reviewing code or manually merging branches.
2. **Pre-commit verification**: Every code or asset commit on `main` MUST pass `export PATH="/opt/homebrew/bin:$PATH" && npm run check` (plus `npm run build` on scene/asset/config changes and `qa_sheet.py` on sprite changes). Never leave `main` broken.
3. **History safety**: Never run `git push --force` or destructively rewrite pushed `main` history. Always preserve any CEO edits to `docs/company/AUTOPILOT.md` or `CEO_INBOX.md`.
