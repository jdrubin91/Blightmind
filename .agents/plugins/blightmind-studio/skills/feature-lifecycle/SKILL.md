---
name: feature-lifecycle
description: >-
  End-to-end cross-functional workflow for delivering a Blightmind gameplay feature,
  UI screen, audio system, or art-integrated milestone across game-director,
  art-ux-director, lead-engineer, qa-playtest-lead, and marketing-storefront.
---

# Feature Lifecycle Skill — Blightmind Studio

Use this skill whenever building a new gameplay system, UI screen, audio system, or Phase 4–9 vertical-slice feature that touches multiple studio disciplines.

## Stage 1: Scope & Contract (`game-director`)

1. Read `docs/company/ROADMAP.md`, `docs/company/CHARTER.md`, `VERTICAL_SLICE_PLAN.md`, and `BLIGHT_LORE.md`.
2. Confirm the task is inside the **Autopilot Safe Lane** (no unresolved CEO Escalation Gate in `docs/company/CEO_INBOX.md`).
3. Define a compact **Feature Brief**:
   - Goal & player-facing outcome
   - Exact `VERTICAL_SLICE_PLAN.md` checklist items covered
   - Lore/lexicon copy requirements
   - Acceptance criteria (headless tests + browser playtest check)
   - Estimated studio budget units (if running under `daily-autopilot`)

## Stage 2: Visual, Audio & UX Spec (`art-ux-director`, when UI/art/audio is involved)

1. Check `ART_ASSET_PLAN.md`, `assets/palette/blightmind.png`, and `assets/style/style_board.png`.
2. Respect the CEO art/audio autopilot gate in `docs/company/CEO_INBOX.md` / `CHARTER.md`.
3. Produce either:
   - Ready-to-integrate processed assets (passing `.venv/bin/python tools/art/qa_sheet.py` + inspected contact sheet) plus `AssetManifest.ts` entries, OR
   - A concrete UI/HUD/audio technical specification (coordinates, palette hexes, animation/tween timings, jsfxr parameter recipes) for `lead-engineer`.

## Stage 3: Implementation & Unit Tests (`lead-engineer`)

1. Keep all tunables in `src/config/GameConfig.ts` and cross-scene events in `src/config/Events.ts`.
2. Maintain `MainScene` persistence, additive scene rules, integer pixel scaling, and backwards-compatible save migrations in `HostManager.ts`.
3. Write or update modular Vitest tests in `src/core/__tests__/` (including regression tests for any fixed bug and `AssetManifest.test.ts` for new assets).
4. Run mandatory verification:
   ```bash
   export PATH="/opt/homebrew/bin:$PATH" && npm run check
   export PATH="/opt/homebrew/bin:$PATH" && npm run build
   ```
   *(Never run `npm run test`.)*

## Stage 4: Independent Verification (`qa-playtest-lead`, Read-Only)

1. Delegate to `qa-playtest-lead` with the diff summary, `GameConfig.ts` changes, and acceptance criteria.
2. QA verifies:
   - `npm run check` (all suites green)
   - `qa_sheet.py` (for any sprite changes)
   - Live browser verification at `http://localhost:5173/?debug=1` (desktop + mobile viewport for UI/touch changes)
   - `BLIGHT_LORE.md` terminology and `docs/company/QA_RUBRIC.md` scoring
3. If QA returns `FAIL (BLOCKER)`: loop back to `lead-engineer` or `art-ux-director` for a targeted fix and re-verify before considering the checkpoint done.

## Stage 5: Closeout & Memory Sync (`game-director` + `marketing-storefront`)

1. Tick completed items in `VERTICAL_SLICE_PLAN.md` and update `docs/company/ROADMAP.md` (and `docs/company/ARCHITECTURE.md` if architecture changed).
2. If the feature adds a strong visual or gameplay hook (e.g., boss phase, brass Watch UI, Blight Night defense), notify `marketing-storefront` to log a GIF/screenshot candidate in `docs/company/MARKETING.md`.
3. Commit verified changes strictly on the active feature or `auto/week-YYYY-Www` staging branch (never directly to `main` during autopilot).
