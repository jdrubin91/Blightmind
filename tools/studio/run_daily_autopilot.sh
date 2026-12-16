#!/usr/bin/env bash
set -euo pipefail

# Reliable macOS launchd fallback/primary trigger for Blightmind Daily Autopilot.
# Runs Mon-Fri at 9:33 PM local time (America/Denver). If Antigravity.app's built-in
# schedule sidecar already fired at 9:30 PM, or AUTOPILOT.md already logged today's
# checkpoint, or the dedicated conversation is currently running, exits cleanly so
# budget is never double-spent.

REPO_DIR="/Users/jrubin/Repositories/Blightmind"
AGY_BIN="/Users/jrubin/.gemini/bin/agy"
PROJECT_ID="7aaf65fc-6091-4254-a12a-86ca4d3bc272"
CONVERSATION_ID="f4a9a39d-022c-4646-82f7-53cce74732e5"
SIDECAR_JSON="/Users/jrubin/.gemini/config/sidecars/blightmind-daily-autopilot/sidecar.json"
SIDECAR_EVENTS_DIR="/Users/jrubin/.gemini/antigravity/sidecar_data/blightmind-daily-autopilot/events"
AUTOPILOT_MD="${REPO_DIR}/docs/company/AUTOPILOT.md"

DRY_RUN=0
FORCE=0
for arg in "$@"; do
  case "$arg" in
    --dry-run) DRY_RUN=1 ;;
    --force)   FORCE=1 ;;
    *)
      echo "Unknown argument: $arg (supported: --dry-run, --force)" >&2
      exit 2
      ;;
  esac
done

TS="$(date '+%Y-%m-%d %H:%M:%S %Z')"
TODAY_ISO="$(date '+%Y-%m-%d')"
TODAY_COMPACT="$(date '+%Y%m%d')"

log() {
  echo "[$TS] [blightmind-launchd] $*"
}

if [[ ! -x "$AGY_BIN" ]]; then
  log "ERROR: agy binary not found or not executable at $AGY_BIN"
  exit 1
fi

# 1. Respect paused status before spawning an agent turn
if [[ "$FORCE" -eq 0 && -f "$AUTOPILOT_MD" ]]; then
  if grep -Eq '^status:[[:space:]]*paused([[:space:]]|#|$)' "$AUTOPILOT_MD"; then
    log "AUTOPILOT.md status is paused; skipping run."
    exit 0
  fi
fi

# 2. Skip if Antigravity.app's schedule sidecar already fired today
if [[ "$FORCE" -eq 0 && -d "$SIDECAR_EVENTS_DIR" ]]; then
  shopt -s nullglob
  today_events=("${SIDECAR_EVENTS_DIR}/${TODAY_COMPACT}_"*.json)
  shopt -u nullglob
  if (( ${#today_events[@]} > 0 )); then
    log "Sidecar already triggered today (${today_events[0]##*/}); skipping launchd trigger."
    exit 0
  fi
fi

# 3. Same-day guard: skip if AUTOPILOT.md already logged a checkpoint for today
if [[ "$FORCE" -eq 0 && -f "$AUTOPILOT_MD" ]]; then
  if grep -Fq "| ${TODAY_ISO} |" "$AUTOPILOT_MD"; then
    log "AUTOPILOT.md already contains a completed checkpoint for ${TODAY_ISO}; skipping."
    exit 0
  fi
fi

# 4. Guard against overlapping turns if the conversation is already running
CONV_LINE="$("$AGY_BIN" --app_data_dir=antigravity conversations list --limit 0 2>/dev/null | grep -F "$CONVERSATION_ID" || true)"
if [[ "$FORCE" -eq 0 && -n "$CONV_LINE" ]]; then
  CONV_STATUS="$(printf '%s\n' "$CONV_LINE" | awk '{print $6}')"
  if [[ "$CONV_STATUS" == "running" || "$CONV_STATUS" == "cancelling" ]]; then
    log "Conversation ${CONVERSATION_ID} is currently '${CONV_STATUS}'; skipping overlapping launchd trigger."
    exit 0
  fi
fi

# 5. Load the canonical prompt from sidecar.json so there is a single source of truth
PROMPT=""
if [[ -f "$SIDECAR_JSON" ]]; then
  PROMPT="$(/usr/bin/python3 -c '
import json, sys
data = json.load(open(sys.argv[1], encoding="utf-8"))
args = data.get("args", [])
if "--" in args:
    idx = args.index("--")
    if idx + 1 < len(args):
        print(args[idx + 1], end="")
' "$SIDECAR_JSON" 2>/dev/null || true)"
fi

if [[ -z "$PROMPT" ]]; then
  PROMPT="Run the Blightmind daily-autopilot weekday workflow in /Users/jrubin/Repositories/Blightmind. First read and follow /Users/jrubin/Repositories/Blightmind/.agents/plugins/blightmind-studio/skills/daily-autopilot/SKILL.md."
fi

CMD=(
  "$AGY_BIN"
  --app_data_dir=antigravity
  --project "$PROJECT_ID"
  --conversation "$CONVERSATION_ID"
  --mode auto
  --print-timeout 45m
  --print "$PROMPT"
)

if [[ "$DRY_RUN" -eq 1 ]]; then
  log "DRY-RUN passed all guards (date=${TODAY_ISO}, conv_status=${CONV_STATUS:-unknown}, prompt_chars=${#PROMPT})."
  log "Would execute: ${AGY_BIN} --app_data_dir=antigravity --project ${PROJECT_ID} --conversation ${CONVERSATION_ID} --mode auto --print-timeout 45m --print <prompt>"
  exit 0
fi

log "Triggering Blightmind Daily Autopilot via agy CLI (conversation=${CONVERSATION_ID}, project=${PROJECT_ID})..."
cd "$REPO_DIR"
exec "${CMD[@]}"
