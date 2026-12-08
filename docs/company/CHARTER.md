# Blightmind Studio Charter

## 1. Studio Mission

Build and ship **Blightmind**—an atmospheric, top-down survival-attrition game set in overgrown modern ruins—operating as a disciplined, lean 5-agent indie studio reporting to the human founder (**CEO**). Every studio action prioritizes playable quality, somber lore fidelity (`BLIGHT_LORE.md`), and rock-solid engineering hygiene over feature sprawl.

---

## 2. Studio Org Chart & RACI Matrix

**Roles**:
- **CEO (Human Founder)**: Final authority on vision, scope, art direction, budget knob, merges to `main`, and external releases.
- **GD (`game-director`)**: Game Director & Product Manager — roadmap, prioritization, lore coherence, autopilot accounting, executive reports.
- **ENG (`lead-engineer`)**: Lead Gameplay & Systems Engineer — Phaser 3/TS engine, systems, scenes, `GameConfig.ts`, Vitest tests, Vite build.
- **ART (`art-ux-director`)**: Art, Audio & Game-Feel Director — 32-color pixel art pipeline (`tools/art/`), UI/UX, typography, `jsfxr`/WebAudio sound design.
- **QA (`qa-playtest-lead`)**: QA, Balance & Playtest Lead — **strictly read-only on production code**, headless checks, live browser playtests, rubric scoring.
- **MKT (`marketing-storefront`)**: Marketing, Community & Storefront Lead — positioning, store copy, devlogs, press kit, capture briefs.

| Workstream | CEO | GD | ENG | ART | QA | MKT |
| :--- | :---: | :---: | :---: | :---: | :---: | :---: |
| Vision, Scope & Locked Decisions (`D1–D6`) | **A** | **R** | C | C | I | I |
| Milestone Roadmap & Daily Prioritization | A | **R** | C | C | C | I |
| Gameplay Systems, Scenes & Tests (`src/**`) | I | C | **R/A** | C | C | I |
| Pixel Art, UI Art, Fonts & Audio (`assets/**`, `tools/art/`) | A | C | C | **R** | C | I |
| QA Rubric, Balance Audit & Browser Playtests | I | C | I | I | **R/A** | I |
| Storefront Copy, Devlogs & Capture Briefs | A | C | I | C | I | **R** |
| Autopilot Weekly Budget Knob (`weekly_budget_pct`) | **R/A** | I | I | I | I | I |
| Merge to `main`, `git push`, Public Deploy/Publish | **R/A** | C | C | I | C | C |

*(R = Responsible, A = Accountable, C = Consulted, I = Informed)*

---

## 3. Structural Read-Only QA Separation

To prevent the studio from shipping green unit tests on top of a broken playable game (the historical failure mode documented in `VERTICAL_SLICE_PLAN.md` §2):
1. `qa-playtest-lead` has **zero file-mutation tools** in its agent manifest (verified automatically by `src/core/__tests__/StudioOrg.test.ts`).
2. `qa-playtest-lead` never patches code or tweaks `GameConfig.ts` itself; it files structured findings scored against `docs/company/QA_RUBRIC.md` for `lead-engineer` or `art-ux-director` to fix and re-submit.
3. No feature or milestone is marked complete on `docs/company/ROADMAP.md` while a QA `P0 Blocker` remains open.

---

## 4. Autopilot Safe Lane vs. CEO Escalation Gates

### Autopilot Safe Lane (Autonomous on `auto/week-YYYY-Www`)
Agents may execute, verify, and commit the following without blocking on CEO input:
- Implementing and unit-testing approved `VERTICAL_SLICE_PLAN.md` / `docs/company/ROADMAP.md` tasks (Phase 4 overworld systems, Phase 7 UI/UX code, Phase 8 `AudioSystem` code, Phase 9 balance/tests/perf).
- Fixing bugs reported by `qa-playtest-lead` (always with a Vitest regression test).
- Running read-only QA sweeps, balance audits, and browser playtests (`?debug=1` + normal mode).
- Writing UI/UX layout specs, audio hook specs, `tools/art/` QA improvements, and local marketing/devlog drafts under `docs/company/MARKETING.md` or `docs/marketing/**`.
- Updating `docs/company/ROADMAP.md`, `ARCHITECTURE.md`, `AUTOPILOT.md`, and `CEO_INBOX.md`.

### CEO Escalation Gates (Log to `docs/company/CEO_INBOX.md` & Wait)
Agents MUST NOT act autonomously on the following; instead log a structured decision item in `CEO_INBOX.md` and pivot to safe-lane work:
1. **Git / Release Boundary**: Merging into `main`, running `git push`, deploying to GitHub Pages, or publishing to itch.io/Steam.
2. **Scope & Architecture Locks**: Expanding Phase 10 multiplayer (`src/network/*`) or native wrappers (`src/platform/*`), or changing locked design decisions (`D1–D6`).
3. **Art Direction & Asset Generation Policy**: Altering `assets/palette/blightmind.png` or `assets/style/style_board.png`. *(Note: Autonomous `generate_image` / `jsfxr` asset creation is currently **gated** pending CEO + `art-ux-director` policy sign-off in `CEO_INBOX.md` item `INBOX-001`.)*
4. **Save Compatibility**: Any save-schema change that cannot automatically migrate existing `blightmind_world_state` LocalStorage saves.
5. **External Footprint**: Any spend, paid asset/tool, external account creation, email, or webhook.

---

## 5. Safe-Lane Git Hygiene

1. **Weekly staging branch**: All autonomous commits land strictly on `auto/week-YYYY-Www` (branched from `main`).
2. **Dirty human tree halt**: If uncommitted changes exist on `main` or any branch other than `auto/week-*`, autopilot halts immediately without modifying, stashing, or overwriting anything.
3. **Pre-commit verification**: Every code commit must pass `export PATH="/opt/homebrew/bin:$PATH" && npm run check` (plus `npm run build` on scene/asset/config changes and `qa_sheet.py` on sprite changes).
4. **No remote mutations**: Autonomous agents never run `git push` or mutate `main`.
