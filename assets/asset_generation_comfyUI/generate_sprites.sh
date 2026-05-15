#!/usr/bin/env bash
# ─────────────────────────────────────────────────────────────────────────────
# generate_sprites.sh — Submit ComfyUI walking animation workflows via API
#
# Usage:
#   export COMFYUI_HOST="192.168.1.XXX:8188"   # your RTX 4070 desktop
#   ./generate_sprites.sh south                  # single direction
#   ./generate_sprites.sh all                    # all 5 drawable directions
#
# Options:
#   COMFYUI_HOST         Host:port of ComfyUI server (default: 127.0.0.1:8188)
#   SKIP_CONTROLNET      Set to "true" to remove ControlNet nodes 24/25/26
#   DENOISE              Override denoise strength (default: 0.38)
#   SEED                 Override seed (default: random)
#   WORKFLOW             Path to workflow JSON (default: BlightMindPixelArt_v2.json)
# ─────────────────────────────────────────────────────────────────────────────
set -euo pipefail

COMFYUI_HOST="192.168.68.62:8000"

SCRIPT_DIR="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)"
REPO_ROOT="$(cd "$SCRIPT_DIR/../.." && pwd)"
ASSET_DIR="$REPO_ROOT/assets"
WORKFLOW="${WORKFLOW:-$SCRIPT_DIR/BlightMindPixelArt_v2.json}"
REF_IMAGE="$ASSET_DIR/sprites/childv2_resized_512.png"
OUTPUT_DIR="$ASSET_DIR/sprites"

HOST="${COMFYUI_HOST:-127.0.0.1:8188}"
BASE_URL="http://${HOST}"
SKIP_CN="${SKIP_CONTROLNET:-false}"
DENOISE="${DENOISE:-0.38}"

# ── Direction prompt map (Bash 3.2 compatible) ──────────────────────────────
get_dir_prompt() {
    case "$1" in
        south)     echo "walking animation cycle facing forward toward viewer" ;;
        north)     echo "walking animation cycle facing away from viewer, back view, showing back of head" ;;
        east)      echo "walking animation cycle facing right, side view profile" ;;
        southeast) echo "walking animation cycle facing forward-right, three-quarter view" ;;
        northeast) echo "walking animation cycle facing away-right, three-quarter back view" ;;
        *)         echo "" ;;
    esac
}

DIRECTIONS=(south north east southeast northeast)

# ── Helpers ─────────────────────────────────────────────────────────────────

log()  { printf "\033[1;34m[sprites]\033[0m %s\n" "$*" >&2; }
err()  { printf "\033[1;31m[sprites]\033[0m %s\n" "$*" >&2; }
ok()   { printf "\033[1;32m[sprites]\033[0m %s\n" "$*" >&2; }

check_deps() {
    for cmd in curl jq; do
        if ! command -v "$cmd" &>/dev/null; then
            err "Missing dependency: $cmd"
            exit 1
        fi
    done
}

check_server() {
    log "Checking ComfyUI at $BASE_URL ..."
    if ! curl -sf "$BASE_URL/system_stats" >/dev/null 2>&1; then
        err "Cannot reach ComfyUI at $BASE_URL"
        err "Make sure ComfyUI is running and COMFYUI_HOST is set correctly."
        err "  export COMFYUI_HOST=\"<your-desktop-ip>:8188\""
        exit 1
    fi
    ok "ComfyUI server is reachable."
}

# ── Upload reference image ──────────────────────────────────────────────────

upload_image() {
    local filename
    filename="$(basename "$REF_IMAGE")"

    log "Uploading reference image: $filename ..."
    local resp
    resp=$(curl -sS -X POST "$BASE_URL/upload/image" \
        -F "image=@${REF_IMAGE}" \
        -F "type=input" \
        -F "overwrite=true") || {
        err "Failed to upload image. Response: $resp"
        exit 1
    }

    local uploaded_name
    uploaded_name=$(echo "$resp" | jq -r '.name // empty')
    if [[ -z "$uploaded_name" ]]; then
        err "Upload succeeded but couldn't parse filename from: $resp"
        exit 1
    fi

    ok "Uploaded as: $uploaded_name"
    echo "$uploaded_name"
}

# ── Build workflow JSON for a given direction ───────────────────────────────

build_workflow() {
    local direction="$1"
    local uploaded_name="$2"
    local seed="${SEED:-$RANDOM$RANDOM$RANDOM}"

    local dir_prompt
    dir_prompt=$(get_dir_prompt "$direction")
    local full_positive="(pixel art:1.2), pixel perfect, clean lineart, sharp edges, top-down RPG character sprite, exactly like reference image, ${dir_prompt}, single character, grey background"

    log "Building workflow for direction: $direction (seed: $seed, denoise: $DENOISE)"

    local jq_cmd=(jq
        --arg img "$uploaded_name"
        --arg prompt "$full_positive"
        --argjson seed "$seed"
        --argjson dn "$DENOISE"
        --arg prefix "BlightMind_${direction}"
    )

    local jq_filter='
        .["19"].inputs.image = $img |
        .["4"].inputs.text = $prompt |
        .["8"].inputs.seed = $seed |
        .["8"].inputs.denoise = $dn |
        .["18"].inputs.filename_prefix = $prefix
    '

    if [[ "$SKIP_CN" == "true" ]]; then
        log "Skipping ControlNet (SKIP_CONTROLNET=true)"
        jq_filter="$jq_filter | del(.[\"24\"], .[\"25\"], .[\"26\"]) | .[\"8\"].inputs.positive = [\"4\", 0] | .[\"8\"].inputs.negative = [\"5\", 0]"
    fi

    "${jq_cmd[@]}" "$jq_filter" "$WORKFLOW"
}

# ── Submit prompt and wait for completion ───────────────────────────────────

submit_and_wait() {
    local direction="$1"
    local workflow="$2"

    # Wrap in the API prompt format (use stdin for large JSON)
    local payload
    payload=$(echo "$workflow" | jq -n --argjson prompt "$(cat)" '{"prompt": $prompt}')

    log "Submitting prompt for: $direction ..."
    local resp
    resp=$(curl -sf -X POST "$BASE_URL/prompt" \
        -H "Content-Type: application/json" \
        -d "$payload" 2>&1) || {
        err "Failed to submit prompt. Response: $resp"
        return 1
    }

    local prompt_id
    prompt_id=$(echo "$resp" | jq -r '.prompt_id // empty')
    if [[ -z "$prompt_id" ]]; then
        err "No prompt_id in response: $resp"
        return 1
    fi

    ok "Queued: prompt_id=$prompt_id"

    # Poll for completion
    log "Waiting for generation to complete ..."
    local status=""
    local max_wait=300  # 5 minutes max
    local elapsed=0
    while [[ $elapsed -lt $max_wait ]]; do
        sleep 5
        elapsed=$((elapsed + 5))

        local history_file
        history_file=$(mktemp)
        curl -sf "$BASE_URL/history/$prompt_id" -o "$history_file" || { rm -f "$history_file"; continue; }

        status=$(jq -r --arg id "$prompt_id" '.[$id].status.status_str // empty' "$history_file")

        if [[ "$status" == "success" ]]; then
            ok "Generation complete! (${elapsed}s)"
            jq -c --arg id "$prompt_id" '.[$id]' "$history_file"
            rm -f "$history_file"
            return 0
        elif [[ "$status" == "error" ]]; then
            err "Generation failed!"
            jq --arg id "$prompt_id" '.[$id].status' "$history_file" >&2
            rm -f "$history_file"
            return 1
        fi
        rm -f "$history_file"

        printf "\r\033[1;34m[sprites]\033[0m Waiting... %ds / %ds" "$elapsed" "$max_wait" >&2
    done

    err "Timed out after ${max_wait}s"
    return 1
}

# ── Download result spritesheet ─────────────────────────────────────────────

download_result() {
    local direction="$1"
    local history_entry="$2"

    # Find the SaveImage output (node 18)
    local filename subfolder
    filename=$(echo "$history_entry" | jq -r \
        '.outputs["18"].images[0].filename // empty')
    subfolder=$(echo "$history_entry" | jq -r \
        '.outputs["18"].images[0].subfolder // ""')

    if [[ -z "$filename" ]]; then
        err "No output image found in history for node 18."
        err "Full outputs: $(echo "$history_entry" | jq '.outputs')"
        return 1
    fi

    local out_path="$OUTPUT_DIR/childv2_walking_${direction}.png"
    log "Downloading $filename → $out_path"

    curl -sf "$BASE_URL/view?filename=${filename}&subfolder=${subfolder}&type=output" \
        -o "$out_path" || {
        err "Failed to download result."
        return 1
    }

    ok "Saved: $out_path"
}

# ── Generate one direction ──────────────────────────────────────────────────

generate_direction() {
    local direction="$1"
    local uploaded_name="$2"

    log "━━━ Generating: $direction ━━━"

    local workflow
    workflow=$(build_workflow "$direction" "$uploaded_name")

    local history_entry
    history_entry=$(submit_and_wait "$direction" "$workflow") || return 1

    download_result "$direction" "$history_entry"
    echo ""
}

# ── Main ────────────────────────────────────────────────────────────────────

main() {
    local target="${1:-}"

    if [[ -z "$target" ]]; then
        echo "Usage: $0 <direction|all>"
        echo ""
        echo "Directions: south, north, east, southeast, northeast"
        echo "  'all' generates all 5 directions sequentially."
        echo ""
        echo "Environment:"
        echo "  COMFYUI_HOST=<ip:port>   ComfyUI server (default: 127.0.0.1:8188)"
        echo "  SKIP_CONTROLNET=true     Skip ControlNet nodes if model not installed"
        echo "  DENOISE=0.38             Override denoise strength"
        echo "  SEED=12345               Override random seed"
        exit 1
    fi

    check_deps
    check_server

    # Upload reference image once
    local uploaded_name
    uploaded_name=$(upload_image)

    if [[ "$target" == "all" ]]; then
        for dir in "${DIRECTIONS[@]}"; do
            generate_direction "$dir" "$uploaded_name" || {
                err "Failed on direction: $dir — continuing with next."
            }
        done
        ok "━━━ All directions complete! ━━━"
    else
        local dir_prompt
        dir_prompt=$(get_dir_prompt "$target")
        if [[ -z "$dir_prompt" ]]; then
            err "Unknown direction: $target"
            err "Valid: ${DIRECTIONS[*]}"
            exit 1
        fi
        generate_direction "$target" "$uploaded_name"
    fi
}

main "$@"
