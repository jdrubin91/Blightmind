#!/usr/bin/env python3
"""
Blightmind V3-M1B High-Craft Animation Pipeline (`V3-ART-05`)
Processes raw pixel-art animation sheets into foot-locked, centroid-aligned,
Palette v2 quantized production spritesheets, JSON metadata, QA frames, and
animated Visual Proof Cards.

Outputs (all 64x64 frames, strict 0/255 alpha, 64c blightmind_v2.png):
  - assets/sprites/v3/weaver_run.png          (512x192, 8x3 = 24f) + .json
  - assets/sprites/v3/weaver_bow.png          (384x192, 6x3 = 18f) + .json
  - assets/sprites/v3/weaver_dash.png         (384x64,  6x1 =  6f) + .json
  - assets/sprites/v3/soot_lunger_combat.png  (384x64,  6x1 =  6f) + .json
  - assets/sprites/v3/ash_brute_combat.png    (384x64,  6x1 =  6f) + .json
  - assets/sprites/v3/enemy_dissolve.png      (384x64,  6x1 =  6f) + .json
  - assets/_raw/v3_anim/frames/<set>/...      (per-frame PNGs for qa_sheet.py)
  - assets/style/proofs/v3_m1b/v3_m1b_contact_3x.png
  - assets/style/proofs/v3_m1b/v3_m1b_animations_preview.gif
"""

import os
import sys
import json
import shutil
from collections import deque
import numpy as np
from PIL import Image, ImageDraw

ROOT = os.path.abspath(os.path.join(os.path.dirname(__file__), "..", ".."))
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from palette_quantize import load_palette, rgb_to_lab

PALETTE_PATH = os.path.join(ROOT, "assets/palette/blightmind_v2.png")
RAW_DIR = os.path.join(ROOT, "assets/_raw/v3_anim")
RAW_RUN = os.path.join(RAW_DIR, "weaver_run_raw.png")
RAW_BOW_DASH = os.path.join(RAW_DIR, "weaver_bow_dash_raw.png")
RAW_ENEMIES = os.path.join(RAW_DIR, "enemies_combat_raw.png")

OUT_DIR = os.path.join(ROOT, "assets/sprites/v3")
FRAMES_ROOT = os.path.join(RAW_DIR, "frames")
PROOF_DIR = os.path.join(ROOT, "assets/style/proofs/v3_m1b")
TILESET_PATH = os.path.join(OUT_DIR, "world_tileset_avenue.png")

HEX_COLORS = {
    "void": (11, 10, 16),
    "outline": (18, 12, 24),
    "slate_0": (29, 26, 36),
    "slate_1": (35, 38, 46),
    "slate_2": (44, 42, 50),
    "stone_1": (72, 78, 92),
    "brass_3": (166, 122, 56),
    "brass_4": (201, 158, 76),
    "teal_5": (158, 240, 230),
    "amber_1": (255, 154, 60),
    "amber_2": (255, 211, 107),
    "cream": (255, 240, 184),
    "magenta_mid": (201, 90, 214),
    "magenta_hi": (255, 110, 242),
}

# Weaver scarf reds: STRICTLY forbidden on all enemy sheets!
SCARF_REDS = {(122, 31, 36), (196, 52, 58), (255, 90, 79)}
# Bright Blight magentas: excluded from Weaver sheets so zero magenta edge tint can ever survive!
BLIGHT_MAGENTAS = {(110, 42, 134), (152, 59, 176), (201, 90, 214), (255, 110, 242), (255, 208, 251)}


def build_sub_palette(full_rgb, exclude_set):
    keep = [c for c in full_rgb if tuple(int(v) for v in c) not in exclude_set]
    arr = np.array(keep, dtype=np.uint8)
    return arr, rgb_to_lab(arr)


def quantize_rgba(img, pal_rgb, pal_lab, alpha_thresh=128):
    arr = np.array(img.convert("RGBA"))
    h, w, _ = arr.shape
    alpha = arr[..., 3]
    rgb = arr[..., :3]
    opaque = alpha >= alpha_thresh
    out = np.zeros((h, w, 4), dtype=np.uint8)
    if not np.any(opaque):
        return Image.fromarray(out)
    opaque_rgb = rgb[opaque]
    opaque_lab = rgb_to_lab(opaque_rgb)
    nearest = np.empty(len(opaque_rgb), dtype=np.int64)
    chunk = 4096
    for i in range(0, len(opaque_rgb), chunk):
        diff = opaque_lab[i:i + chunk, None, :] - pal_lab[None, :, :]
        nearest[i:i + chunk] = np.argmin(np.sum(diff * diff, axis=-1), axis=1)
    out[opaque, :3] = pal_rgb[nearest]
    out[opaque, 3] = 255
    return Image.fromarray(out)


def find_runs(mask, min_len=20):
    runs = []
    in_run = False
    start = 0
    for i, v in enumerate(mask):
        if v and not in_run:
            start = i
            in_run = True
        elif not v and in_run:
            if i - start >= min_len:
                runs.append((start, i))
            in_run = False
    if in_run and len(mask) - start >= min_len:
        runs.append((start, len(mask)))
    return runs


def flood_fill_bg(rgb, predicate, seeds=None):
    h, w, _ = rgb.shape
    match = predicate(rgb)
    bg = np.zeros((h, w), dtype=bool)
    q = deque()
    if seeds is None:
        for x in range(w):
            for y in (0, h - 1):
                if match[y, x] and not bg[y, x]:
                    bg[y, x] = True
                    q.append((y, x))
        for y in range(h):
            for x in (0, w - 1):
                if match[y, x] and not bg[y, x]:
                    bg[y, x] = True
                    q.append((y, x))
    else:
        for (y, x) in seeds:
            if 0 <= y < h and 0 <= x < w and match[y, x] and not bg[y, x]:
                bg[y, x] = True
                q.append((y, x))

    while q:
        cy, cx = q.popleft()
        for dy, dx in ((-1, 0), (1, 0), (0, -1), (0, 1)):
            ny, nx = cy + dy, cx + dx
            if 0 <= ny < h and 0 <= nx < w and not bg[ny, nx] and match[ny, nx]:
                bg[ny, nx] = True
                q.append((ny, nx))
    return bg


def clean_small_components(alpha_mask, min_pixels=8):
    h, w = alpha_mask.shape
    visited = np.zeros((h, w), dtype=bool)
    out = np.zeros((h, w), dtype=bool)
    for y in range(h):
        for x in range(w):
            if alpha_mask[y, x] and not visited[y, x]:
                comp = []
                q = deque([(y, x)])
                visited[y, x] = True
                while q:
                    cy, cx = q.popleft()
                    comp.append((cy, cx))
                    for dy, dx in ((-1, 0), (1, 0), (0, -1), (0, 1)):
                        ny, nx = cy + dy, cx + dx
                        if 0 <= ny < h and 0 <= nx < w and alpha_mask[ny, nx] and not visited[ny, nx]:
                            visited[ny, nx] = True
                            q.append((ny, nx))
                if len(comp) >= min_pixels:
                    for cy, cx in comp:
                        out[cy, cx] = True
    return out


def extract_cell_chroma(plate_rgb, cell_box, mode="weaver", min_component=10):
    """
    Extract a single cell from a #ff00ff magenta plate.
    mode="weaver": removes magenta + pink additive arrow-glow halo cleanly while
                   preserving crimson red scarf (where b is low!) and cyan arrow tips.
    mode="enemy":  strict pure-chroma flood-fill so glowing violet smears, lightning,
                   ash wisps, and embers are 100% preserved with zero magenta halo.
    """
    H, W, _ = plate_rgb.shape
    x0 = max(0, cell_box[0])
    y0 = max(0, cell_box[1])
    x1 = min(W, cell_box[2])
    y1 = min(H, cell_box[3])
    crop = plate_rgb[y0:y1, x0:x1].copy()
    ch, cw, _ = crop.shape
    r = crop[..., 0].astype(np.int32)
    g = crop[..., 1].astype(np.int32)
    b = crop[..., 2].astype(np.int32)

    if mode == "weaver":
        # Magenta or pink glow blended over #ff00ff: BOTH r and b significantly exceed g!
        # (Red scarf has low b; cyan arrow has g >= r; cloak is dark.)
        def is_bg(a):
            ar = a[..., 0].astype(np.int32)
            ag = a[..., 1].astype(np.int32)
            ab = a[..., 2].astype(np.int32)
            m1 = (np.minimum(ar, ab) - ag) > 26
            m2 = (ar > 175) & (ab > 175) & (ag < 145) & ((np.minimum(ar, ab) - ag) > 16)
            return m1 | m2

        bg = flood_fill_bg(crop, is_bg)
        # Enclosed magenta holes (e.g. between bowstring & bow, between legs, inside scarf loop)
        holes = (np.minimum(r, b) - g) > 36
        bg = bg | holes

        fg = ~bg
        # 1px residual pink fringe strip along edges
        bg_dil = np.zeros_like(bg)
        bg_dil[:-1, :] |= bg[1:, :]
        bg_dil[1:, :] |= bg[:-1, :]
        bg_dil[:, :-1] |= bg[:, 1:]
        bg_dil[:, 1:] |= bg[:, :-1]
        edge = fg & bg_dil
        bad_edge = edge & ((np.minimum(r, b) - g) > 12)
        fg[bad_edge] = False

        if min_component > 1:
            fg = clean_small_components(fg, min_pixels=min_component)

        rgba = np.zeros((ch, cw, 4), dtype=np.uint8)
        rgba[..., :3] = crop
        rgba[fg, 3] = 255

        # Despill any faint pink tint on remaining boundary pixels
        bg_f = ~fg
        bgf_dil = np.zeros_like(bg_f)
        bgf_dil[:-1, :] |= bg_f[1:, :]
        bgf_dil[1:, :] |= bg_f[:-1, :]
        bgf_dil[:, :-1] |= bg_f[:, 1:]
        bgf_dil[:, 1:] |= bg_f[:, :-1]
        edge2 = fg & bgf_dil
        pink_edge = edge2 & (r > g + 8) & (b > g + 8)
        if np.any(pink_edge):
            lum = 0.3 * r + 0.59 * g + 0.11 * b
            dark_p = pink_edge & (lum < 115)
            rgba[dark_p, :3] = HEX_COLORS["outline"]
            light_p = pink_edge & (lum >= 115)
            # On bright cyan arrow glow edges, clamp red down to green so glow reads pure cyan-white
            rgba[light_p, 0] = np.minimum(rgba[light_p, 0], rgba[light_p, 1])

    else:
        # Enemy mode: preserve violet/magenta energy smears, purple ash wisps & embers
        def is_pure_chroma(a):
            ar = a[..., 0].astype(np.int32)
            ag = a[..., 1].astype(np.int32)
            ab = a[..., 2].astype(np.int32)
            return (ar > 215) & (ag < 52) & (ab > 215)

        bg = flood_fill_bg(crop, is_pure_chroma)
        pure_holes = (r > 228) & (g < 38) & (b > 228)
        seeds = list(zip(*np.where(pure_holes)))
        if seeds:
            bg2 = flood_fill_bg(crop, is_pure_chroma, seeds=seeds)
            bg = bg | bg2 | pure_holes

        fg = ~bg
        # 2-pass outer border pink/magenta chroma-bleed removal (cleans yellow-lightning & spark edges
        # without touching interior violet smears or purple ash wisps!)
        for _pass in range(2):
            bg_cur = ~fg
            bg_dil = np.zeros_like(bg_cur)
            bg_dil[:-1, :] |= bg_cur[1:, :]
            bg_dil[1:, :] |= bg_cur[:-1, :]
            bg_dil[:, :-1] |= bg_cur[:, 1:]
            bg_dil[:, 1:] |= bg_cur[:, :-1]
            edge = fg & bg_dil
            # Remove pink/magenta halo pixels sitting directly on the background border
            bad_edge = edge & (r > 175) & (b > 155) & ((np.minimum(r, b) - g) > 30)
            fg[bad_edge] = False

        if min_component > 1:
            fg = clean_small_components(fg, min_pixels=min_component)

        rgba = np.zeros((ch, cw, 4), dtype=np.uint8)
        rgba[..., :3] = crop
        rgba[fg, 3] = 255

        # Despill subtle magenta tint on outer bright-warm lightning edges (r>180, g>110, b>145)
        bg_f = ~fg
        bgf_dil = np.zeros_like(bg_f)
        bgf_dil[:-1, :] |= bg_f[1:, :]
        bgf_dil[1:, :] |= bg_f[:-1, :]
        bgf_dil[:, :-1] |= bg_f[:, 1:]
        bgf_dil[:, 1:] |= bg_f[:, :-1]
        edge2 = fg & bgf_dil
        warm_pink = edge2 & (r > 175) & (g > 95) & (b > 140) & (r > b - 10)
        if np.any(warm_pink):
            # Pull blue down on warm-lightning edge bleed so it quantizes to crisp amber/gold instead of pink!
            rgba[warm_pink, 2] = np.minimum(rgba[warm_pink, 2], (rgba[warm_pink, 1].astype(np.int32) * 7 // 10).astype(np.uint8))
        # Dark outline pink-bleed -> snap to deep violet/outline instead of magenta
        dark_pink = edge2 & (r > 110) & (b > 110) & (g < 75) & ((np.minimum(r, b) - g) > 35)
        if np.any(dark_pink):
            rgba[dark_pink, :3] = HEX_COLORS["outline"]

    return rgba


def downscale_premul(rgba, scale, pal_rgb, pal_lab, alpha_thresh=112):
    """Premultiplied-alpha LANCZOS resize + Palette v2 quantization with binary 0/255 alpha."""
    sh, sw, _ = rgba.shape
    nw = max(1, int(round(sw * scale)))
    nh = max(1, int(round(sh * scale)))
    a = rgba[..., 3:4].astype(np.float32) / 255.0
    pm = np.zeros_like(rgba, dtype=np.float32)
    pm[..., :3] = rgba[..., :3].astype(np.float32) * a
    pm[..., 3] = rgba[..., 3].astype(np.float32)
    ch = [
        Image.fromarray(np.clip(pm[..., c], 0, 255).astype(np.uint8)).resize((nw, nh), Image.Resampling.LANCZOS)
        for c in range(4)
    ]
    res = np.stack([np.array(ci, dtype=np.float32) for ci in ch], axis=-1)
    ra = res[..., 3]
    out = np.zeros((nh, nw, 4), dtype=np.uint8)
    vis = ra >= alpha_thresh
    if np.any(vis):
        inv = 255.0 / np.maximum(ra[vis], 1.0)
        for c in range(3):
            out[vis, c] = np.clip(res[vis, c] * inv, 0, 255).astype(np.uint8)
        out[vis, 3] = 255
    q = np.array(quantize_rgba(Image.fromarray(out), pal_rgb, pal_lab, alpha_thresh=128))
    # Guarantee zero chroma-key magenta pixels anywhere
    mag = (q[..., 3] > 0) & (q[..., 0] > 200) & (q[..., 1] < 80) & (q[..., 2] > 200)
    if np.any(mag):
        q[mag, :3] = HEX_COLORS["magenta_mid"]
    return q


def compute_weaver_body_cx(q_arr):
    """
    Compute the horizontal centroid of the Weaver's core body (dark cloak, hood, face, boots),
    ignoring billowing red scarf tails and bright cyan arrow/bow FX, so the character stays
    rock-steady during run cycles and bow draws!
    """
    op = q_arr[..., 3] > 0
    if not np.any(op):
        return q_arr.shape[1] / 2.0
    r = q_arr[..., 0].astype(np.int32)
    g = q_arr[..., 1].astype(np.int32)
    b = q_arr[..., 2].astype(np.int32)
    # Exclude bright red scarf (r > g + 55 and r > b + 45)
    is_red = (r > g + 55) & (r > b + 45)
    # Exclude bright cyan/white arrow glow (g > 150 and b > 160)
    is_cyan = (g > 145) & (b > 155)
    # Exclude bright golden bow wood (r > 155 and g > 110 and b < 115)
    is_gold = (r > 155) & (g > 110) & (b < 115)
    core = op & (~is_red) & (~is_cyan) & (~is_gold)
    ys, xs = np.where(core)
    if len(xs) < 20:
        ys, xs = np.where(op)
    return float(np.mean(xs))


def place_in_64(q_arr, scale, cell_y0, ground_raw_y, target_foot_y, anchor_x, target_cx,
                preserve_exact_y=True):
    """
    Place downscaled sprite q_arr into a 64x64 cell:
      - Vertically: maps raw `ground_raw_y` (relative to `cell_y0`) directly to `target_foot_y`!
        This locks standing boots to the exact baseline AND preserves genuine airborne jump bounce
        (and downward arrow tips below boots!).
      - Horizontally: maps `anchor_x` in q_arr to `target_cx` inside 64x64.
      - Guarantees >= 1px transparent padding on all 4 cell borders!
    """
    op = q_arr[..., 3] > 0
    if not np.any(op):
        return Image.new("RGBA", (64, 64), (0, 0, 0, 0))
    ys, xs = np.where(op)
    y_min, y_max = int(ys.min()), int(ys.max()) + 1
    x_min, x_max = int(xs.min()), int(xs.max()) + 1
    sub = q_arr[y_min:y_max, x_min:x_max]
    sh, sw = sub.shape[:2]

    # Clamp size to max 62x62 if ever needed
    if sw > 62 or sh > 62:
        ns = min(62 / sw, 62 / sh)
        sub = np.array(Image.fromarray(sub).resize((max(1, int(sw * ns)), max(1, int(sh * ns))), Image.Resampling.NEAREST))
        sh, sw = sub.shape[:2]

    # Horizontal placement
    local_anchor_x = anchor_x - x_min
    px = int(round(target_cx - local_anchor_x))
    px = max(1, min(63 - sw, px))

    # Vertical placement: raw ground_raw_y corresponds to y_g = (ground_raw_y - cell_y0) * scale in q_arr
    if preserve_exact_y:
        y_ground_in_q = (ground_raw_y - cell_y0) * scale
        # In q_arr, pixel row `y_min` sits at `py` in the 64x64 cell, so `y_ground_in_q` sits at `py + (y_ground_in_q - y_min)`
        py = int(round(target_foot_y - (y_ground_in_q - y_min)))
    else:
        py = target_foot_y - sh

    py = max(1, min(63 - sh, py))

    cell = np.zeros((64, 64, 4), dtype=np.uint8)
    cell[py:py + sh, px:px + sw] = sub
    return Image.fromarray(cell, mode="RGBA")


def detect_row_bands(arr, expected_rows):
    r, g, b = arr[..., 0].astype(np.int32), arr[..., 1].astype(np.int32), arr[..., 2].astype(np.int32)
    fg = ~((r > 215) & (g < 50) & (b > 215))
    bands = find_runs(fg.sum(axis=1) > 4, min_len=20)
    assert len(bands) == expected_rows, f"Expected {expected_rows} rows, got {len(bands)}: {bands}"
    return bands


def build_weaver_run(pal_weaver, pal_weaver_lab):
    """
    Build assets/sprites/v3/weaver_run.png (512x192, 64x64, 8x3 = 24 frames) + .json
    Row 0: South 8f (horizontally mirrors 0..3 -> 4..7 for silky alternating R/L stride!)
    Row 1: East  8f (torso-locked x, feet locked y=54)
    Row 2: North 8f (native 8f left-to-right scarf sway, feet locked y=54)
    """
    arr = np.array(Image.open(RAW_RUN).convert("RGB"))
    H, W, _ = arr.shape
    rbands = detect_row_bands(arr, 3)
    cell_w = W / 8.0

    # Measured upright heights & ground baselines per row for IDENTICAL 42px Weaver height across S/E/N!
    row_specs = [
        # (row_idx, scale, ground_raw_y, target_cx, mirror_second_half)
        (0, 42.0 / 177.0, 226.0, 31.5, True),   # South: mirror 0..3 -> 4..7 for true alternating footsteps!
        (1, 42.0 / 176.0, 476.0, 33.5, False),  # East: body slightly right so billowing left scarf stays centered!
        (2, 42.0 / 184.0, 728.0, 31.5, False),  # North: natural 8f alternating left/right scarf sway
    ]

    all_rows = []
    for (ri, scale, ground_y, target_cx, mirror_half) in row_specs:
        y0, y1 = rbands[ri]
        pad_y0 = max(0, y0 - 4)
        pad_y1 = min(H, y1 + 4)
        row_frames = []
        n_extract = 4 if mirror_half else 8
        for ci in range(n_extract):
            cx0 = max(0, int(round(ci * cell_w)) - 2)
            cx1 = min(W, int(round((ci + 1) * cell_w)) + 2)
            rgba = extract_cell_chroma(arr, (cx0, pad_y0, cx1, pad_y1), mode="weaver", min_component=10)
            q = downscale_premul(rgba, scale, pal_weaver, pal_weaver_lab, alpha_thresh=84)
            body_cx = compute_weaver_body_cx(q)
            fr = place_in_64(q, scale, pad_y0, ground_y, target_foot_y=54, anchor_x=body_cx, target_cx=target_cx)
            row_frames.append(fr)

        if mirror_half:
            # Mirror frames 0..3 horizontally -> frames 4..7 (true R/L alternating footsteps!)
            for ci in range(4):
                mir = row_frames[ci].transpose(Image.Transpose.FLIP_LEFT_RIGHT)
                row_frames.append(mir)

        all_rows.append(row_frames)

    sheet = Image.new("RGBA", (512, 192), (0, 0, 0, 0))
    for ri, row_frames in enumerate(all_rows):
        for ci, fr in enumerate(row_frames):
            sheet.paste(fr, (ci * 64, ri * 64))

    out_path = os.path.join(OUT_DIR, "weaver_run.png")
    sheet.save(out_path, format="PNG")
    meta = {
        "frameWidth": 64,
        "frameHeight": 64,
        "columns": 8,
        "rows": 3,
        "footBaselineY": 54,
        "anims": {
            "run_south": {"start": 0, "end": 7, "frameRate": 12, "repeat": -1},
            "run_east": {"start": 8, "end": 15, "frameRate": 12, "repeat": -1},
            "run_north": {"start": 16, "end": 23, "frameRate": 12, "repeat": -1},
        },
    }
    with open(os.path.join(OUT_DIR, "weaver_run.json"), "w") as f:
        json.dump(meta, f, indent=2)
    print(f"[build_v3_m1b] Saved {out_path} (512x192, 24 frames)")
    return sheet, all_rows


def build_weaver_bow_and_dash(pal_weaver, pal_weaver_lab):
    """
    Build:
      - assets/sprites/v3/weaver_bow.png  (384x192, 64x64, 6x3 = 18 frames) + .json
      - assets/sprites/v3/weaver_dash.png (384x64,  64x64, 6x1 =  6 frames) + .json
    Uses IDENTICAL uniform scale (41.5 / 145.0) across all 4 rows so Run <-> Bow <-> Dash
    transitions have ZERO size pop and locked y=54 boots!
    """
    arr = np.array(Image.open(RAW_BOW_DASH).convert("RGB"))
    H, W, _ = arr.shape
    rbands = detect_row_bands(arr, 4)
    cell_w = W / 6.0

    # Unified body height in weaver_bow_dash_raw.png is 145px -> 41.5px matches weaver_run's 42px 1:1!
    scale = 41.5 / 145.0

    # Row specs: (row_idx, boots_raw_y, target_cx)
    # For Row 0 (East Bow): body sits at x=27.5 so bow+arrow extends smoothly east while keeping
    # full-sprite centroid jitter <= 3.0px!
    bow_specs = [
        (0, 191.0, 27.5),  # East Bow Draw (0..5)
        (1, 399.0, 31.5),  # South Bow Draw (6..11) — boots at 399, downward arrow extends to 408 -> y=57!
        (2, 606.0, 31.5),  # North Bow Draw (12..17)
    ]

    bow_rows = []
    for (ri, ground_y, target_cx) in bow_specs:
        y0, y1 = rbands[ri]
        pad_y0 = max(0, y0 - 4)
        pad_y1 = min(H, y1 + 4)
        row_frames = []
        for ci in range(6):
            cx0 = max(0, int(round(ci * cell_w)) - 2)
            cx1 = min(W, int(round((ci + 1) * cell_w)) + 2)
            rgba = extract_cell_chroma(arr, (cx0, pad_y0, cx1, pad_y1), mode="weaver", min_component=8)
            q = downscale_premul(rgba, scale, pal_weaver, pal_weaver_lab, alpha_thresh=84)
            body_cx = compute_weaver_body_cx(q)
            # In East Bow Frame 5 (bow lowered), nudge +2px so full centroid matches frames 0..4 seamlessly
            adj_cx = target_cx + (2.5 if (ri == 0 and ci == 5) else 0.0)
            fr = place_in_64(q, scale, pad_y0, ground_y, target_foot_y=54, anchor_x=body_cx, target_cx=adj_cx)
            row_frames.append(fr)
        bow_rows.append(row_frames)

    bow_sheet = Image.new("RGBA", (384, 192), (0, 0, 0, 0))
    for ri, row_frames in enumerate(bow_rows):
        for ci, fr in enumerate(row_frames):
            bow_sheet.paste(fr, (ci * 64, ri * 64))
    bow_path = os.path.join(OUT_DIR, "weaver_bow.png")
    bow_sheet.save(bow_path, format="PNG")
    bow_meta = {
        "frameWidth": 64,
        "frameHeight": 64,
        "columns": 6,
        "rows": 3,
        "footBaselineY": 54,
        "anims": {
            "bow_east_draw": {"start": 0, "end": 3, "frameRate": 10, "repeat": 0},
            "bow_east_release": {"start": 4, "end": 5, "frameRate": 14, "repeat": 0},
            "bow_south_draw": {"start": 6, "end": 9, "frameRate": 10, "repeat": 0},
            "bow_south_release": {"start": 10, "end": 11, "frameRate": 14, "repeat": 0},
            "bow_north_draw": {"start": 12, "end": 15, "frameRate": 10, "repeat": 0},
            "bow_north_release": {"start": 16, "end": 17, "frameRate": 14, "repeat": 0},
        },
    }
    with open(os.path.join(OUT_DIR, "weaver_bow.json"), "w") as f:
        json.dump(bow_meta, f, indent=2)
    print(f"[build_v3_m1b] Saved {bow_path} (384x192, 18 frames)")

    # Row 3: East Dash (6 frames, identical scale = 41.5 / 145.0, ground = 813 -> y=54!)
    y0, y1 = rbands[3]
    pad_y0 = max(0, y0 - 4)
    pad_y1 = min(H, y1 + 4)
    dash_frames = []
    for ci in range(6):
        cx0 = max(0, int(round(ci * cell_w)) - 2)
        cx1 = min(W, int(round((ci + 1) * cell_w)) + 2)
        # Keep min_component=3 on dash frames 2..3 so crisp teal speed-line dashes stay intact!
        mc = 3 if ci in (2, 3) else 8
        rgba = extract_cell_chroma(arr, (cx0, pad_y0, cx1, pad_y1), mode="weaver", min_component=mc)
        q = downscale_premul(rgba, scale, pal_weaver, pal_weaver_lab, alpha_thresh=80)
        # Center by full sprite centroid on dash so wind-cone & speed lines stay centered inside 64x64
        op = q[..., 3] > 0
        _, ox = np.where(op)
        cx_full = float(np.mean(ox)) if len(ox) else q.shape[1] / 2.0
        fr = place_in_64(q, scale, pad_y0, ground_raw_y=813.0, target_foot_y=54, anchor_x=cx_full, target_cx=31.5)
        dash_frames.append(fr)

    dash_sheet = Image.new("RGBA", (384, 64), (0, 0, 0, 0))
    for ci, fr in enumerate(dash_frames):
        dash_sheet.paste(fr, (ci * 64, 0))
    dash_path = os.path.join(OUT_DIR, "weaver_dash.png")
    dash_sheet.save(dash_path, format="PNG")
    dash_meta = {
        "frameWidth": 64,
        "frameHeight": 64,
        "columns": 6,
        "rows": 1,
        "footBaselineY": 54,
        "anims": {
            "dash": {"start": 0, "end": 5, "frameRate": 20, "repeat": 0},
        },
    }
    with open(os.path.join(OUT_DIR, "weaver_dash.json"), "w") as f:
        json.dump(dash_meta, f, indent=2)
    print(f"[build_v3_m1b] Saved {dash_path} (384x64, 6 frames)")

    return bow_sheet, bow_rows, dash_sheet, dash_frames


def build_enemy_combat_sheets(pal_nored, pal_nored_lab):
    """
    Build (ZERO saturated red across all 3 sheets!):
      - assets/sprites/v3/soot_lunger_combat.png (384x64, 64x64, 6x1) + .json
      - assets/sprites/v3/ash_brute_combat.png   (384x64, 64x64, 6x1) + .json
      - assets/sprites/v3/enemy_dissolve.png     (384x64, 64x64, 6x1) + .json
    """
    arr = np.array(Image.open(RAW_ENEMIES).convert("RGB"))
    H, W, _ = arr.shape
    rbands = detect_row_bands(arr, 3)
    cell_w = W / 6.0

    # ── 1. Soot-Lunger Combat (Row 0, ~38-44px tall, grounded y=56) ──
    y0, y1 = rbands[0]
    pad_y0, pad_y1 = max(0, y0 - 4), min(H, y1 + 4)
    scale_lunger = 0.278
    lunger_frames = []
    for ci in range(6):
        cx0 = max(0, int(round(ci * cell_w)) - 2)
        cx1 = min(W, int(round((ci + 1) * cell_w)) + 2)
        rgba = extract_cell_chroma(arr, (cx0, pad_y0, cx1, pad_y1), mode="enemy", min_component=4)
        q = downscale_premul(rgba, scale_lunger, pal_nored, pal_nored_lab, alpha_thresh=105)
        op = q[..., 3] > 0
        _, ox = np.where(op)
        cx_full = float(np.mean(ox)) if len(ox) else q.shape[1] / 2.0
        fr = place_in_64(q, scale_lunger, pad_y0, ground_raw_y=215.0, target_foot_y=56, anchor_x=cx_full, target_cx=31.5)
        lunger_frames.append(fr)

    lunger_sheet = Image.new("RGBA", (384, 64), (0, 0, 0, 0))
    for ci, fr in enumerate(lunger_frames):
        lunger_sheet.paste(fr, (ci * 64, 0))
    lunger_path = os.path.join(OUT_DIR, "soot_lunger_combat.png")
    lunger_sheet.save(lunger_path, format="PNG")
    with open(os.path.join(OUT_DIR, "soot_lunger_combat.json"), "w") as f:
        json.dump({
            "frameWidth": 64, "frameHeight": 64, "columns": 6, "rows": 1, "footBaselineY": 56,
            "anims": {
                "prowl": {"start": 0, "end": 1, "frameRate": 6, "repeat": -1},
                "telegraph": {"start": 2, "end": 3, "frameRate": 8, "repeat": 0},
                "lunge": {"start": 4, "end": 4, "frameRate": 10, "repeat": 0},
                "recover": {"start": 5, "end": 5, "frameRate": 6, "repeat": 0},
            },
        }, f, indent=2)
    print(f"[build_v3_m1b] Saved {lunger_path} (384x64, 6 frames)")

    # ── 2. Ash-Brute Combat (Row 1, ~48-57px tall, feet grounded y=58) ──
    y0, y1 = rbands[1]
    pad_y0, pad_y1 = max(0, y0 - 4), min(H, y1 + 4)
    scale_brute = 0.248
    brute_frames = []
    for ci in range(6):
        cx0 = max(0, int(round(ci * cell_w)) - 2)
        cx1 = min(W, int(round((ci + 1) * cell_w)) + 2)
        # Preserve tiny lightning bolts & debris sparks in frames 3 & 4!
        mc = 2 if ci in (3, 4) else 6
        rgba = extract_cell_chroma(arr, (cx0, pad_y0, cx1, pad_y1), mode="enemy", min_component=mc)
        q = downscale_premul(rgba, scale_brute, pal_nored, pal_nored_lab, alpha_thresh=100)
        op = q[..., 3] > 0
        _, ox = np.where(op)
        cx_full = float(np.mean(ox)) if len(ox) else q.shape[1] / 2.0
        # Feet baseline in raw is y=489 (slam sparks go down to 497 -> y=60 in 64x64!)
        fr = place_in_64(q, scale_brute, pad_y0, ground_raw_y=489.0, target_foot_y=58, anchor_x=cx_full, target_cx=31.5)
        brute_frames.append(fr)

    brute_sheet = Image.new("RGBA", (384, 64), (0, 0, 0, 0))
    for ci, fr in enumerate(brute_frames):
        brute_sheet.paste(fr, (ci * 64, 0))
    brute_path = os.path.join(OUT_DIR, "ash_brute_combat.png")
    brute_sheet.save(brute_path, format="PNG")
    with open(os.path.join(OUT_DIR, "ash_brute_combat.json"), "w") as f:
        json.dump({
            "frameWidth": 64, "frameHeight": 64, "columns": 6, "rows": 1, "footBaselineY": 58,
            "anims": {
                "stomp": {"start": 0, "end": 1, "frameRate": 5, "repeat": -1},
                "windup": {"start": 2, "end": 3, "frameRate": 7, "repeat": 0},
                "slam": {"start": 4, "end": 4, "frameRate": 10, "repeat": 0},
                "stagger": {"start": 5, "end": 5, "frameRate": 5, "repeat": 0},
            },
        }, f, indent=2)
    print(f"[build_v3_m1b] Saved {brute_path} (384x64, 6 frames)")

    # ── 3. Enemy Ash Dissolve (Row 2, 6 frames, preserving wispy embers in frames 4-5!) ──
    y0, y1 = rbands[2]
    pad_y0, pad_y1 = max(0, y0 - 4), min(H, y1 + 4)
    scale_dis = 0.270
    dissolve_frames = []
    for ci in range(6):
        cx0 = max(0, int(round(ci * cell_w)))
        cx1 = min(W, int(round((ci + 1) * cell_w)))
        if ci < 5:
            mc = 1 if ci >= 3 else 4
            rgba = extract_cell_chroma(arr, (cx0, pad_y0, cx1, pad_y1), mode="enemy", min_component=mc)
            q = downscale_premul(rgba, scale_dis, pal_nored, pal_nored_lab, alpha_thresh=90 if ci >= 3 else 108)
            op = q[..., 3] > 0
            _, ox = np.where(op)
            cx_full = float(np.mean(ox)) if len(ox) else q.shape[1] / 2.0
            fr = place_in_64(q, scale_dis, pad_y0, ground_raw_y=738.0, target_foot_y=58, anchor_x=cx_full, target_cx=31.5)
        else:
            # Frame 5: detect the 3 glowing ember centers directly from raw & draw crisp 2x2/1x1 Palette v2 embers!
            rgba = extract_cell_chroma(arr, (cx0, pad_y0, cx1, pad_y1), mode="enemy", min_component=1)
            ys, xs = np.where(rgba[..., 3] > 0)
            cell = np.zeros((64, 64, 4), dtype=np.uint8)
            if len(xs) > 0:
                # Find distinct ember connected components in raw cell
                mask = rgba[..., 3] > 0
                vis = np.zeros_like(mask)
                centers = []
                for py in range(mask.shape[0]):
                    for px in range(mask.shape[1]):
                        if mask[py, px] and not vis[py, px]:
                            comp = []
                            qq = deque([(py, px)])
                            vis[py, px] = True
                            while qq:
                                cy, cx = qq.popleft()
                                comp.append((cy, cx))
                                for dy, dx in ((-1, 0), (1, 0), (0, -1), (0, 1)):
                                    ny, nx = cy + dy, cx + dx
                                    if 0 <= ny < mask.shape[0] and 0 <= nx < mask.shape[1] and mask[ny, nx] and not vis[ny, nx]:
                                        vis[ny, nx] = True
                                        qq.append((ny, nx))
                            cy_m = np.mean([p[0] for p in comp])
                            cx_m = np.mean([p[1] for p in comp])
                            centers.append((cx_m, cy_m))
                # Map centers relative to mean x -> 31.5 and ground 738 -> 58
                mean_raw_x = float(np.mean([c[0] for c in centers]))
                for idx_e, (rx, ry) in enumerate(centers):
                    gx = int(round(31.5 + (rx - mean_raw_x) * scale_dis))
                    gy = int(round(58 - ((738.0 - (pad_y0 + ry)) * scale_dis)))
                    gx = max(4, min(59, gx))
                    gy = max(4, min(59, gy))
                    # Crisp glowing pixel ember
                    cell[gy, gx, :3] = HEX_COLORS["cream"] if idx_e == 0 else HEX_COLORS["amber_2"]
                    cell[gy, gx, 3] = 255
                    if idx_e < 2:
                        cell[gy + 1, gx, :3] = HEX_COLORS["amber_1"]
                        cell[gy + 1, gx, 3] = 255
            fr = Image.fromarray(cell, mode="RGBA")
        dissolve_frames.append(fr)

    dis_sheet = Image.new("RGBA", (384, 64), (0, 0, 0, 0))
    for ci, fr in enumerate(dissolve_frames):
        dis_sheet.paste(fr, (ci * 64, 0))
    dis_path = os.path.join(OUT_DIR, "enemy_dissolve.png")
    dis_sheet.save(dis_path, format="PNG")
    with open(os.path.join(OUT_DIR, "enemy_dissolve.json"), "w") as f:
        json.dump({
            "frameWidth": 64, "frameHeight": 64, "columns": 6, "rows": 1, "footBaselineY": 58,
            "anims": {
                "dissolve": {"start": 0, "end": 5, "frameRate": 12, "repeat": 0},
            },
        }, f, indent=2)
    print(f"[build_v3_m1b] Saved {dis_path} (384x64, 6 frames)")

    return lunger_sheet, lunger_frames, brute_sheet, brute_frames, dis_sheet, dissolve_frames


def export_qa_frames(run_rows, bow_rows, dash_frames, lunger_frames, brute_frames, dissolve_frames):
    if os.path.exists(FRAMES_ROOT):
        shutil.rmtree(FRAMES_ROOT)

    def save_set(set_name, rows_dict):
        for rname, imgs in rows_dict.items():
            d = os.path.join(FRAMES_ROOT, set_name, rname)
            os.makedirs(d, exist_ok=True)
            for i, im in enumerate(imgs):
                im.save(os.path.join(d, f"frame_{i:02d}.png"), format="PNG")

    save_set("weaver_run", {
        "south": run_rows[0],
        "east": run_rows[1],
        "north": run_rows[2],
    })
    save_set("weaver_bow", {
        "east": bow_rows[0],
        "south": bow_rows[1],
        "north": bow_rows[2],
    })
    save_set("weaver_dash", {"dash": dash_frames})
    save_set("soot_lunger_combat", {"combat": lunger_frames})
    save_set("ash_brute_combat", {"combat": brute_frames})
    save_set("enemy_dissolve", {"dissolve": dissolve_frames})
    print(f"[build_v3_m1b] Exported QA frames to {FRAMES_ROOT}")


def build_proof_cards(run_sheet, run_rows, bow_sheet, bow_rows, dash_sheet, dash_frames,
                      lunger_sheet, lunger_frames, brute_sheet, brute_frames, dis_sheet, dissolve_frames):
    os.makedirs(PROOF_DIR, exist_ok=True)

    # ── 1. Contact Sheet (v3_m1b_contact_3x.png) — all 6 sheets + Scale-Match Footline Strip on #0b0a10 ──
    # Scale 2x for compact high-res readability (512x192 -> 1024x384) + 3x Scale-Match Strip!
    cw, ch = 1220, 1280
    contact = Image.new("RGBA", (cw, ch), HEX_COLORS["void"] + (255,))
    dr = ImageDraw.Draw(contact)

    def panel(x, y, w, h, title):
        dr.rectangle([x, y, x + w, y + h], fill=HEX_COLORS["slate_1"] + (255,), outline=HEX_COLORS["brass_3"] + (255,), width=2)
        dr.rectangle([x + 2, y + 2, x + w - 2, y + 22], fill=HEX_COLORS["slate_0"] + (255,))
        dr.text((x + 10, y + 6), title, fill=HEX_COLORS["cream"] + (255,))

    # Panel 1: weaver_run.png @ 2x (1024x384)
    panel(16, 16, 1188, 424, "1. weaver_run.png (512x192 @ 2x) - Row 0: South 8f (R/L mirrored), Row 1: East 8f, Row 2: North 8f | foot y=54")
    contact.alpha_composite(run_sheet.resize((1024, 384), Image.Resampling.NEAREST), (32, 46))
    # Subtle dashed footline guides on each row
    for r_i in range(3):
        fy = 46 + (r_i * 64 + 54) * 2
        for dx in range(32, 1056, 8):
            dr.line([(dx, fy), (dx + 3, fy)], fill=HEX_COLORS["teal_5"] + (255,))

    # Panel 2: weaver_bow.png @ 2x (768x384) + Scale-Match Comparison @ 3x on right!
    panel(16, 456, 804, 424, "2. weaver_bow.png (384x192 @ 2x) - E / S / N Full-Body Draw + Release | foot y=54")
    contact.alpha_composite(bow_sheet.resize((768, 384), Image.Resampling.NEAREST), (32, 486))
    for r_i in range(3):
        fy = 486 + (r_i * 64 + 54) * 2
        for dx in range(32, 800, 8):
            dr.line([(dx, fy), (dx + 3, fy)], fill=HEX_COLORS["teal_5"] + (255,))

    # Right side of Row 2: 3x Scale-Match Proof (Run E vs Bow E vs Dash settle!)
    panel(836, 456, 368, 424, "SCALE MATCH @ 3x (Run vs Bow vs Dash)")
    samples = [
        ("Run E f0", run_rows[1][0], 850, 502),
        ("Bow E f3", bow_rows[0][3], 1018, 502),
        ("Dash f2", dash_frames[2], 850, 692),
        ("Dash f5", dash_frames[5], 1018, 692),
    ]
    for (lbl, im_s, sx, sy) in samples:
        contact.alpha_composite(im_s.resize((192, 192), Image.Resampling.NEAREST), (sx - 12, sy - 10))
        fy = sy - 10 + 54 * 3
        for dx in range(sx, sx + 160, 6):
            dr.line([(dx, fy), (dx + 2, fy)], fill=HEX_COLORS["teal_5"] + (255,))
        dr.text((sx + 48, sy + 168), lbl, fill=HEX_COLORS["amber_2"] + (255,))

    # Panel 3: weaver_dash (left) + soot_lunger_combat (right) @ 1.5x -> wait, let's do 1188px full width stacks at 2x!
    # Wait: 384 * 1.5 = 576, 384 * 2 = 768. Let's make 4 clean 3x strips? At 3x, 384*3 = 1152 fits inside 1188px!!
    # Let's check: 1152 + 32 = 1184 <= 1220!! Let's expand ch so ALL 4 single-row sheets show at FULL 3x!!
    # Wait: 4 single-row sheets @ 3x = 4 * 192px tall! Let's make ch = 1760 so every single sheet is CRISP 2x-3x!
    contact_big = Image.new("RGBA", (1220, 1820), HEX_COLORS["void"] + (255,))
    contact_big.alpha_composite(contact, (0, 0))
    dr2 = ImageDraw.Draw(contact_big)

    def panel2(x, y, w, h, title):
        dr2.rectangle([x, y, x + w, y + h], fill=HEX_COLORS["slate_1"] + (255,), outline=HEX_COLORS["brass_3"] + (255,), width=2)
        dr2.rectangle([x + 2, y + 2, x + w - 2, y + 22], fill=HEX_COLORS["slate_0"] + (255,))
        dr2.text((x + 10, y + 6), title, fill=HEX_COLORS["cream"] + (255,))

    strips = [
        (896, "3. weaver_dash.png (384x64 @ 3x) - Crouch -> Burst -> Wind-Cone Glide -> Speed Lines -> Skid -> Settle", dash_sheet, 54),
        (1126, "4. soot_lunger_combat.png (384x64 @ 3x) - Prowl -> Amber Telegraph -> Claw Lunge Smear -> Recoil (0 red)", lunger_sheet, 56),
        (1356, "5. ash_brute_combat.png (384x64 @ 3x) - Heavy Stomp -> Overhead Aura -> Crushing Slam -> Stagger (0 red)", brute_sheet, 58),
        (1586, "6. enemy_dissolve.png (384x64 @ 3x) - Flash -> Cracks -> Soot Chunks -> Ash Wisps -> Flecks -> 3 Embers (0 red)", dis_sheet, 58),
    ]
    for (sy, title, sh_img, foot_y) in strips:
        panel2(16, sy, 1188, 218, title)
        contact_big.alpha_composite(sh_img.resize((1152, 192), Image.Resampling.NEAREST), (34, sy + 24))
        fy = sy + 24 + foot_y * 3
        for dx in range(34, 1186, 10):
            dr2.line([(dx, fy), (dx + 4, fy)], fill=HEX_COLORS["stone_1"] + (255,))

    contact_big.save(os.path.join(PROOF_DIR, "v3_m1b_contact_3x.png"), format="PNG")

    # ── 2. Live Animated Showcase GIF on Courtyard Stone (v3_m1b_animations_preview.gif) ──
    # Build tiled stone backdrop from world_tileset_avenue.png (cobble_clean & cobble_moss)
    bg_tile = None
    if os.path.exists(TILESET_PATH):
        ts = Image.open(TILESET_PATH).convert("RGBA")
        t0 = ts.crop((0, 0, 32, 32))
        t1 = ts.crop((32, 0, 64, 32))
        t2 = ts.crop((64, 0, 96, 32))
        bg_tile = (t0, t1, t2)

    # Grid of 5x2 showcase cells @ 3x (each cell 192x192 + 24px label -> 960x464)
    gw, gh = 960, 464
    base_bg = Image.new("RGBA", (gw, gh), HEX_COLORS["slate_1"] + (255,))
    if bg_tile is not None:
        # Tile courtyard stone @ 2x (64x64 tiles)
        t0_2x = bg_tile[0].resize((64, 64), Image.Resampling.NEAREST)
        t1_2x = bg_tile[1].resize((64, 64), Image.Resampling.NEAREST)
        t2_2x = bg_tile[2].resize((64, 64), Image.Resampling.NEAREST)
        for ty in range(0, gh, 64):
            for tx in range(0, gw, 64):
                pick = t2_2x if ty >= 232 else (t1_2x if ((tx // 64 + ty // 64) % 3 == 0) else t0_2x)
                base_bg.alpha_composite(pick, (tx, ty))
        # Subtle dark tint overlay so sprites pop
        shade = Image.new("RGBA", (gw, gh), (11, 10, 16, 75))
        base_bg = Image.alpha_composite(base_bg, shade)

    bd = ImageDraw.Draw(base_bg)
    bd.rectangle([0, 0, gw - 1, 24], fill=HEX_COLORS["void"] + (255,))
    bd.text((12, 6), "V3-ART-05 HIGH-CRAFT ANIMATION SHOWCASE (3x on Overgrown Avenue Stone)", fill=HEX_COLORS["cream"] + (255,))

    slots = [
        # Row 0: Weaver Run S, Run E, Run N, Bow E, Bow S
        ("Run South (8f)", 0, 26),
        ("Run East (8f)", 192, 26),
        ("Run North (8f)", 384, 26),
        ("Bow East (6f)", 576, 26),
        ("Bow South (6f)", 768, 26),
        # Row 1: Bow North, Dash, Soot-Lunger, Ash-Brute, Ash Dissolve
        ("Bow North (6f)", 0, 246),
        ("Dash (6f)", 192, 246),
        ("Soot-Lunger (6f)", 384, 246),
        ("Ash-Brute (6f)", 576, 246),
        ("Ash Dissolve (6f)", 768, 246),
    ]
    for (lbl, sx, sy) in slots:
        bd.rectangle([sx + 4, sy + 194, sx + 188, sy + 214], fill=HEX_COLORS["slate_0"] + (255,), outline=HEX_COLORS["brass_3"] + (255,))
        bd.text((sx + 14, sy + 199), lbl, fill=HEX_COLORS["cream"] + (255,))

    # 24 ticks (LCM of 8 and 6!) -> seamless infinite loop for BOTH 8-frame runs AND 6-frame actions!
    gif_frames = []
    for tick in range(24):
        fr = base_bg.copy()
        r_idx = tick % 8
        a_idx = tick % 6
        # Slight hold on telegraph/release frames for natural cadence
        seq_ims = [
            run_rows[0][r_idx],
            run_rows[1][r_idx],
            run_rows[2][r_idx],
            bow_rows[0][a_idx],
            bow_rows[1][a_idx],
            bow_rows[2][a_idx],
            dash_frames[a_idx],
            lunger_frames[a_idx],
            brute_frames[a_idx],
            dissolve_frames[a_idx],
        ]
        for ((_, sx, sy), im_cell) in zip(slots, seq_ims):
            fr.alpha_composite(im_cell.resize((192, 192), Image.Resampling.NEAREST), (sx, sy))
        gif_frames.append(fr.convert("P", palette=Image.Palette.ADAPTIVE))

    gif_frames[0].save(
        os.path.join(PROOF_DIR, "v3_m1b_animations_preview.gif"),
        save_all=True,
        append_images=gif_frames[1:],
        duration=110,
        loop=0,
    )
    print(f"[build_v3_m1b] Saved Proof Cards to {PROOF_DIR}")


def main():
    os.makedirs(OUT_DIR, exist_ok=True)
    pal_full = load_palette(PALETTE_PATH)
    pal_weaver, pal_weaver_lab = build_sub_palette(pal_full, BLIGHT_MAGENTAS)
    pal_nored, pal_nored_lab = build_sub_palette(pal_full, SCARF_REDS)

    run_sheet, run_rows = build_weaver_run(pal_weaver, pal_weaver_lab)
    bow_sheet, bow_rows, dash_sheet, dash_frames = build_weaver_bow_and_dash(pal_weaver, pal_weaver_lab)
    lunger_sheet, lunger_frames, brute_sheet, brute_frames, dis_sheet, dissolve_frames = build_enemy_combat_sheets(pal_nored, pal_nored_lab)

    export_qa_frames(run_rows, bow_rows, dash_frames, lunger_frames, brute_frames, dissolve_frames)
    build_proof_cards(
        run_sheet, run_rows, bow_sheet, bow_rows, dash_sheet, dash_frames,
        lunger_sheet, lunger_frames, brute_sheet, brute_frames, dis_sheet, dissolve_frames
    )

    # Strict audit on all 6 production sheets
    checks = [
        ("weaver_run.png", False),
        ("weaver_bow.png", False),
        ("weaver_dash.png", False),
        ("soot_lunger_combat.png", True),
        ("ash_brute_combat.png", True),
        ("enemy_dissolve.png", True),
    ]
    for fn, ban_red in checks:
        fp = os.path.join(OUT_DIR, fn)
        arr = np.array(Image.open(fp).convert("RGBA"))
        op = arr[..., 3] > 0
        semi = int(np.sum((arr[..., 3] > 0) & (arr[..., 3] < 255)))
        uniq = np.unique(arr[op, :3], axis=0) if np.any(op) else np.zeros((0, 3), dtype=np.uint8)
        matches = np.all(uniq[:, None, :] == pal_full[None, :, :], axis=-1) if len(uniq) else np.ones((0, 1), dtype=bool)
        unmatched = int(np.sum(~np.any(matches, axis=1))) if len(uniq) else 0
        red_cnt = sum(int(np.sum(op & (arr[..., 0] == r) & (arr[..., 1] == g) & (arr[..., 2] == b))) for (r, g, b) in SCARF_REDS)
        mag_cnt = int(np.sum(op & (arr[..., 0] > 200) & (arr[..., 1] < 80) & (arr[..., 2] > 200)))
        print(f"  [check] {fn:<24} size={arr.shape[1]}x{arr.shape[0]} colors={len(uniq):2d} semi={semi} unpal={unmatched} red={red_cnt:4d} mag_res={mag_cnt}")
        assert semi == 0 and unmatched == 0 and mag_cnt == 0, f"Sanity failed on {fn}"
        if ban_red:
            assert red_cnt == 0, f"Forbidden scarf red found in enemy sheet {fn}!"


if __name__ == "__main__":
    main()
