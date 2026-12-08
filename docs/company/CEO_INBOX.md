# Blightmind CEO Inbox (In-App Decision Queue)

> **Protocol**: All overarching strategic questions, scope tradeoffs, art sign-offs, and blockers requiring founder (CEO) input are tracked here and surfaced in-app during daily executive reports. **No email or external webhooks.**
>
> **Statuses**: `[OPEN]` (awaiting CEO decision) | `[DECIDED]` (locked — move summary to `CHARTER.md` / `ROADMAP.md` / `VERTICAL_SLICE_PLAN.md` Decision Log).

---

## Open Decisions (`[OPEN]`)

### INBOX-001 — Autopilot Policy for Art & Audio Asset Generation
- **Status**: `[OPEN]`
- **Raised By**: Studio Setup (`art-ux-director` + `game-director`)
- **Date**: 2026-12-08
- **Context**: Phases 4, 7, and 8 still need P2 overworld tiles, the entire Phase 7 UI pack (`assets/ui/`), local pixel fonts, and Phase 8 `jsfxr`/WebAudio assets.
- **Question**: Should weekday `daily-autopilot` runs be allowed to generate and process pixel-art sheets (`image-generator` + `tools/art/`) and `jsfxr` SFX (`tools/audio/`) directly onto `auto/week-YYYY-Www` (gated by `qa_sheet.py` + your visual review before merging to `main`), or should image/audio generation remain human-in-the-loop while autopilot focuses strictly on code, tests, UI/audio specs, QA, and marketing drafts?
- **Current Safe Default**: Art/audio generation is **gated (manual/interactive only)** until you align directly with `art-ux-director`.
- **Next Step**: Planned interactive chat between CEO and `art-ux-director`.

### INBOX-002 — Milestone 1 Target Storefront & Release Strategy
- **Status**: `[OPEN]`
- **Raised By**: Studio Setup (`game-director` + `marketing-storefront`)
- **Date**: 2026-12-08
- **Context**: `VERTICAL_SLICE_PLAN.md` Phase 9.5 specifies a free GitHub Pages web deploy for the single-player vertical slice, while Phase 10 defers Steam/Capacitor wrappers. `MARKETING.md` and `launch-gate` need a locked Milestone 1 release target.
- **Question**: Is Milestone 1 targeting a **free public Web Vertical Slice on GitHub Pages + itch.io** first (collecting playtest feedback before deciding on Steam/mobile), or do you want a **Steam "Coming Soon" page + web demo** (or another channel) prepared in parallel?
- **Current Safe Default**: Single-player web vertical slice (`base: './'`) as primary build target; storefront copy kept platform-neutral until decided.
- **Next Step**: Planned `/grill-me` alignment interview between CEO and `game-director`.

### INBOX-003 — Arm Weekday Autopilot Schedule & Flip `status: active`
- **Status**: `[OPEN]`
- **Raised By**: Studio Setup (`game-director`)
- **Date**: 2026-12-08
- **Context**: `docs/company/AUTOPILOT.md` is initialized to `status: paused` and `weekly_budget_pct: 10` so nothing runs before your alignment interviews.
- **Next Step**: After finishing your chats with `art-ux-director` and `game-director`, flip `status: active` in `docs/company/AUTOPILOT.md` and arm the weekday schedule via `/schedule` in its own dedicated daily-briefing conversation.

---

## Decided Archive (`[DECIDED]`)

- **2026-12-08 — Studio Org Roster (`5 agents`)**: Approved `game-director`, `lead-engineer`, `art-ux-director`, `qa-playtest-lead` (strictly read-only on production code), and `marketing-storefront` under `.agents/plugins/blightmind-studio/`.
- **2026-12-08 — Clean Baseline Committed on `main`**: Phases 0–6 work committed (`40b7a0b`) and pushed cleanly before studio setup.
