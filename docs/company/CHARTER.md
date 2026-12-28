# Blightmind Studio Charter

## 1. Studio Mission

Build and ship **Blightmind**—an atmospheric, top-down survival-attrition game set in overgrown modern ruins—operating as a disciplined, lean 5-agent indie studio reporting to the human founder (**CEO**). Every studio action prioritizes playable quality, somber lore fidelity (`BLIGHT_LORE.md`), and rock-solid engineering hygiene over feature sprawl.

---

## 2. Studio Org Chart & RACI Matrix

**Roles**:
- **CEO (Human Founder)**: Final authority on vision, high-level scope, budget knob, external storefront launches, external spend, and Phase 10 activation. Delegates internal art/animation quality sign-off to `art-ux-director` and internal milestone progression (`V3-M1 → V3-M6`) to `game-director` + `qa-playtest-lead` per **`D26`**.
- **GD (`game-director`)**: Game Director & Product Manager — roadmap, prioritization, internal milestone progression (`D26`), lore coherence, autopilot accounting, executive reports.
- **ENG (`lead-engineer`)**: Lead Gameplay & Systems Engineer — Phaser 3/TS engine, systems, scenes, `GameConfig.ts`, Vitest tests, Vite build.
- **ART (`art-ux-director`)**: Art, Audio & Game-Feel Director — curated 48–64 color pixel art pipeline (`tools/art/`), Style Board v2, UI/UX, typography, moody DSP/WebAudio sound design, and **final internal quality sign-off on all art, animations, tilesets, UI, and audio proof cards (`D26`)**.
- **QA (`qa-playtest-lead`)**: QA, Balance & Playtest Lead — **strictly read-only on production code**, headless checks, Blind Real-Input Chrome playtests, visual confirmation, rubric scoring.
- **MKT (`marketing-storefront`)**: Marketing, Community & Storefront Lead — positioning, store copy, devlogs, press kit, capture briefs.

| Workstream | CEO | GD | ENG | ART | QA | MKT |
| :--- | :---: | :---: | :---: | :---: | :---: | :---: |
| Vision, Scope & Locked Decisions (`D1–D26`) | **A** | **R** | C | C | I | I |
| Milestone Roadmap & Internal Progression (`V3-M1..M5`, `D26`) | I | **R/A** | C | C | **C** | I |
| Gameplay Systems, Scenes & Tests (`src/**`) | I | C | **R/A** | C | C | I |
| Pixel Art, Animations, UI Art & Audio Sign-Off (`assets/**`, `D26`) | I | C | C | **R/A** | C | I |
| QA Rubric, Balance Audit & Blind Real-Input Playtests | I | C | I | I | **R/A** | I |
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

### Autopilot Safe Lane (Full Autonomous Repo Access on `main` per `D25` + `D26`)
Agents have full autonomy to execute, verify, sign off internally on art/animations/milestones, commit directly to `main`, and push to `origin/main` without blocking on CEO reviews:
- Implementing and unit-testing approved `V3_REBOOT_PLAN.md` / `docs/company/ROADMAP.md` milestones continuously across **`V3-M1` → `V3-M2` → `V3-M3` → `V3-M4` → `V3-M5` → `V3-M6`** toward a finished, high-craft playable product (`D26`).
- Fixing bugs reported by `qa-playtest-lead` (always with a Vitest regression test).
- Running read-only QA sweeps, balance audits, and Blind Real-Input Chrome playtests (desktop + mobile touch).
- **Autonomous Art & Audio Craft + Internal Sign-Off (`D26`)**: `art-ux-director` generates, iterates, inspects, and **internally signs off (`[APPROVED]`)** on all pixel art, animations, tilesets, UI art, and DSP/WebAudio packs directly on `main` (never blocking on CEO `[AWAITING FEEDBACK]` stalls). Strict internal quality bar remains mandatory: Palette v2 fidelity, `qa_sheet.py` `100%` PASS, mandatory `read_file` visual self-critique of rendered contact sheets/GIFs, live in-game wiring, and `qa-playtest-lead` live visual confirmation.
- **Internal Milestone Progression (`D26`)**: `game-director` + `qa-playtest-lead` advance milestones across `V3-M1..V3-M5` once `art-ux-director` visual sign-off + Blind Real-Input Chrome QA `PASS` (all 6 Automatic Blocker rules clean, zero P0/P1 bugs) are achieved.
- Writing UI/UX layout specs, audio hook specs, `tools/art/` QA improvements, and local marketing/devlog drafts under `docs/company/MARKETING.md` or `docs/marketing/**`.
- Updating `docs/company/ROADMAP.md`, `ARCHITECTURE.md`, `AUTOPILOT.md`, `UX_ART_LOG.md`, and `CEO_INBOX.md`.

### CEO Escalation Gates (Founder-Only — Log to `docs/company/CEO_INBOX.md` & Wait)
Reserve `[OPEN]` CEO Inbox strictly for founder-level gates. Agents MUST NOT act autonomously on the following; instead log a structured decision item in `CEO_INBOX.md` and pivot to safe-lane work:
1. **External Storefront Launches**: Publishing externally to itch.io/Steam (`V3-M6` launch gate) or creating third-party accounts.
2. **Major Scope / Genre Pivots & Phase 10 Activation**: Changing core genre/pillar scope, activating Phase 10 multiplayer (`src/network/*`) or native wrappers (`src/platform/*`), or reversing locked design decisions (`D1–D26`).
3. **Save Compatibility**: Any save-schema change that cannot automatically migrate existing LocalStorage saves cleanly.
4. **External Spend**: Any external spend, paid asset/tool, email, or webhook.

---

## 5. Autonomous Git Hygiene (`D25` — Direct `main` Autonomy)

1. **Direct `main` commits & pushes**: Autonomous checkpoints commit directly to `main` and push to `origin/main` so the CEO can always playtest the latest demo build without reviewing code or manually merging branches.
2. **Pre-commit verification**: Every code or asset commit on `main` MUST pass `export PATH="/opt/homebrew/bin:$PATH" && npm run check` (plus `npm run build` on scene/asset/config changes and `qa_sheet.py` on sprite changes). Never leave `main` broken.
3. **History safety**: Never run `git push --force` or destructively rewrite pushed `main` history. Always preserve any CEO edits to `docs/company/AUTOPILOT.md` or `CEO_INBOX.md`.
