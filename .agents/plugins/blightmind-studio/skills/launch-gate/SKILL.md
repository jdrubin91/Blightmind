---
name: launch-gate
description: >-
  Pre-release and milestone sign-off checklist for Blightmind. Runs a full
  cross-studio audit across lead-engineer, art-ux-director, qa-playtest-lead,
  marketing-storefront, and game-director before recommending a public
  storefront release (itch.io/Steam) or major demo milestone to the CEO.
---

# Launch Gate Skill — Blightmind Studio

Use this skill before recommending any public storefront release (itch.io/Steam), external playtest push, or major demo milestone to the CEO. While the studio has full autonomy to commit and push verified code to `main` (`D25`), **public external storefront publishing still requires CEO Go/No-Go sign-off.**

## Gate 1: Engineering & Build Integrity (`lead-engineer`)

1. Run full static checks and production bundle:
   ```bash
   export PATH="/opt/homebrew/bin:$PATH" && npm run check && npm run build
   ```
2. Verify `vite.config.ts` `base: './'` produces a working relative-path bundle in `dist/`.
3. Verify zero uncaught TODO/FIXME blockers in modified release paths and confirm `SaveSystem` migrates legacy V1.2 saves cleanly.
4. Confirm Phase 10 stubs (`src/network/*`, `src/platform/*`) remain green without leaking broken UI hooks into the single-player slice.

## Gate 2: Visual, UI & Audio Polish (`art-ux-director`)

1. Audit all active spritesheets in `AssetManifest.ts` with `.venv/bin/python tools/art/qa_sheet.py`.
2. Confirm zero placeholder `generateTexture` boxes remain in the playable loop.
3. Verify `assets/audio/CREDITS.md` lists source and license (CC0/OFL/original) for every bundled font and audio file.
4. Verify UI readability at `1280×720` desktop and `390×844` mobile viewport.

## Gate 3: Independent Playtest & Rubric Sign-Off (`qa-playtest-lead`, Read-Only)

1. Score the release candidate across all 5 categories of `docs/company/QA_RUBRIC.md`:
   - Automated Tests & Static Hygiene
   - Art Pipeline & Pixel Fidelity
   - Core Loop & Persistence (live browser walkthrough: Title -> Tutorial -> Overworld Combat -> Traps/Sparky -> Death/Fragment -> Blight Artery + Strain Heart -> Blight Night -> Reload Persistence)
   - Balance & 60 FPS Performance
   - Lore (`BLIGHT_LORE.md`), UX & Accessibility (Keyboard/Mouse + Gamepad/Mobile Touch)
2. Zero `P0 Blocker` issues allowed. Any `P1 Major` issue must either be fixed or explicitly waived by the CEO.

## Gate 4: Storefront & Release Assets (`marketing-storefront`)

1. Verify `docs/company/MARKETING.md` matches actual shipped features (zero over-promising deferred Phase 10 features).
2. Confirm release notes / changelog, storefront copy, tags, and screenshot/GIF shot list are ready for the target platform locked by the CEO.

## Gate 5: CEO Go/No-Go Packet (`game-director`)

1. Compile a concise **Release Readiness Report** containing:
   - Target branch & commit SHA
   - Test & build verification summary (`npm run check`, `npm run build`)
   - `QA_RUBRIC.md` scorecard & verdict (`GO` / `CONDITIONAL GO` / `NO-GO`)
   - Open P1/P2 caveats and known limitations
   - Exact steps for the CEO to playtest the latest `main` build and publish externally (itch.io/Steam)
2. Add an `[OPEN]` Release Approval item to `docs/company/CEO_INBOX.md` and present the packet in-app.
