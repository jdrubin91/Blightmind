#!/usr/bin/env python3
"""
ART-04: Build Overworld Territory & Props in Palette v2.

Generates (preserving 100% AssetManifest.ts frame dimensions & animations):
  Tiles (40x40 per tile, 4 cols x 5 rows = 160x200):
    - assets/sprites/tiles/blight_creep.png + .json (16 NESW autotiles + 4 interior variants)
    - assets/sprites/tiles/fog.png + .json          (16 NESW Bayer-dithered edges + solid/variants)

  New World Props:
    - assets/sprites/props/beacon.png + .json         (160x64,  32x64, 5x1: lit 0..3, unlit 4)
    - assets/sprites/props/tunnel_mouth.png + .json   (320x64,  64x64, 5x1: active 0..3, purified 4)
    - assets/sprites/props/resource_nodes.png + .json (96x96,   32x32, 3x3: scrap/wood/rubble x full/half/depleted)

  Updated Trap & Pickup Replacements (matching existing AssetManifest.ts layouts):
    - assets/sprites/props/trap_vine.png + .json      (128x64,  32x32, 4x2: armed 0..1, trigger 4..7)
    - assets/sprites/props/trap_glass.png + .json     (128x64,  32x32, 4x2: armed 0..1, shatter 4..7)
    - assets/sprites/props/trap_noise.png + .json     (128x64,  32x32, 4x2: idle 0, ringing 4..7)
    - assets/sprites/props/scarf_fragment.png + .json (128x32,  32x32, 4x1: flutter 0..3)
    - assets/sprites/props/threads_pickup.png + .json (48x16,   16x16, 3x1: shimmer 0..2)
    - assets/sprites/props/pure_thread_pickup.png + .json (48x16, 16x16, 3x1: gold 0..2)

Outputs QA-checked frame directories under assets/_raw/art04/frames/
and Visual Proof Card artifacts under assets/style/proofs/art04/.
"""

import json
import os
import shutil
import sys
from collections import deque

import numpy as np
from PIL import Image, ImageDraw

sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from build_weaver_v2 import smart_downsample
from pack_sheet import pack_sheet
from palette_quantize import load_palette, quantize_image, rgb_to_lab
from process_sheet import get_alpha_bbox
from qa_sheet import qa_sheet

PALETTE_PATH = "assets/palette/blightmind_v2.png"
RAW_PROPS_PATH = "assets/_raw/art04/props_raw.png"
RAW_TRAPS_PATH = "assets/_raw/art04/traps_creep_raw.png"
FRAMES_ROOT = "assets/_raw/art04/frames"
OUT_PROPS_DIR = "assets/sprites/props"
OUT_TILES_DIR = "assets/sprites/tiles"
PROOF_DIR = "assets/style/proofs/art04"


def hex_to_rgb(hex_str):
    h = hex_str.lstrip("#")
    return tuple(int(h[i : i + 2], 16) for i in (0, 2, 4))


# Palette v2 constants
C_SHADOW_CORE = hex_to_rgb("0b0a10")
C_OUTLINE = hex_to_rgb("120c18")
C_ASH_DEEP = hex_to_rgb("1d1a24")
C_ASH_DARK = hex_to_rgb("2c2a32")
C_ASH_MID = hex_to_rgb("444048")
C_ASH_LIGHT = hex_to_rgb("66626a")
C_ASH_PALE = hex_to_rgb("969196")
C_WHITE_ASH = hex_to_rgb("dce6ec")

C_BLIGHT_0 = hex_to_rgb("1a0f24")
C_BLIGHT_1 = hex_to_rgb("2c153e")
C_BLIGHT_2 = hex_to_rgb("481e62")
C_BLIGHT_3 = hex_to_rgb("6e2a86")
C_BLIGHT_4 = hex_to_rgb("983bb0")
C_BLIGHT_5 = hex_to_rgb("c95ad6")
C_BLIGHT_GLOW = hex_to_rgb("ff6ef2")
C_BLIGHT_HOT = hex_to_rgb("ffd0fb")

C_MOSS_0 = hex_to_rgb("1c2418")
C_MOSS_1 = hex_to_rgb("2b341e")
C_MOSS_2 = hex_to_rgb("3e4624")
C_MOSS_3 = hex_to_rgb("545c2c")
C_MOSS_4 = hex_to_rgb("6d763a")
C_MOSS_5 = hex_to_rgb("8a944c")

C_WOOD_0 = hex_to_rgb("281e18")
C_WOOD_1 = hex_to_rgb("3c2c22")
C_WOOD_2 = hex_to_rgb("543c2c")
C_WOOD_3 = hex_to_rgb("6e4e34")
C_WOOD_4 = hex_to_rgb("8c663a")
C_SAND_0 = hex_to_rgb("a87e44")
C_SAND_1 = hex_to_rgb("c49854")
C_SAND_2 = hex_to_rgb("dec080")

C_BRASS_0 = hex_to_rgb("3d2414")
C_BRASS_1 = hex_to_rgb("5e381c")
C_BRASS_2 = hex_to_rgb("825628")
C_BRASS_3 = hex_to_rgb("a67a38")
C_BRASS_4 = hex_to_rgb("c99e4c")
C_BRASS_5 = hex_to_rgb("ebc86a")
C_STEEL_0 = hex_to_rgb("5b6c7a")
C_STEEL_1 = hex_to_rgb("8ba0ad")

C_TEAL_0 = hex_to_rgb("10383c")
C_TEAL_1 = hex_to_rgb("1b5e60")
C_TEAL_2 = hex_to_rgb("2c8c8a")
C_TEAL_3 = hex_to_rgb("3fb6b0")
C_CYAN_0 = hex_to_rgb("6ad6cc")
C_CYAN_1 = hex_to_rgb("9ef0e6")
C_CYAN_2 = hex_to_rgb("c8fbf8")
C_PURE_WHITE = hex_to_rgb("f4f8fa")

C_SCARF_DEEP = hex_to_rgb("7a1f24")
C_SCARF_MID = hex_to_rgb("c4343a")
C_SCARF_BRIGHT = hex_to_rgb("ff5a4f")

C_EMBER_DEEP = hex_to_rgb("8c3214")
C_EMBER_MID = hex_to_rgb("cc5a1c")
C_EMBER_BRIGHT = hex_to_rgb("ff9a3c")
C_EMBER_CORE = hex_to_rgb("ffd36b")
C_EMBER_WHITE = hex_to_rgb("fff0b8")


def make_palette_subset(colors):
    arr = np.array(colors, dtype=np.uint8)
    return arr, rgb_to_lab(arr)


def find_bands_1d(mask_1d, min_gap=1):
    """Find contiguous True spans and merge spans separated by < min_gap."""
    raw = []
    in_b = False
    start = 0
    for i, val in enumerate(mask_1d):
        if val and not in_b:
            in_b = True
            start = i
        elif not val and in_b:
            in_b = False
            raw.append([start, i])
    if in_b:
        raw.append([start, len(mask_1d)])

    if min_gap <= 1 or len(raw) <= 1:
        return [tuple(x) for x in raw]

    merged = [raw[0]]
    for s, e in raw[1:]:
        if s - merged[-1][1] < min_gap:
            merged[-1][1] = e
        else:
            merged.append([s, e])
    return [tuple(x) for x in merged]


def slice_row_items(rgb_arr, y0, y1, bg_mode, min_gap=12):
    """Slice a horizontal band into individual item crops with 4px margin."""
    h, w, _ = rgb_arr.shape
    sub = rgb_arr[y0:y1].astype(np.int32)
    if bg_mode == "magenta":
        fg = ~((sub[..., 0] > 180) & (sub[..., 2] > 180) & (sub[..., 1] < 90))
    else:
        max_rb = np.maximum(sub[..., 0], sub[..., 2])
        fg = ~((sub[..., 1] > 175) & (sub[..., 0] < 105) & (sub[..., 2] < 105) & (sub[..., 1] - max_rb > 90))

    col_fg = np.any(fg, axis=0)
    xbands = find_bands_1d(col_fg, min_gap=min_gap)

    items = []
    pad = 4
    cy0 = max(0, y0 - pad)
    cy1 = min(h, y1 + pad)
    for x0, x1 in xbands:
        cx0 = max(0, x0 - pad)
        cx1 = min(w, x1 + pad)
        items.append(Image.fromarray(rgb_arr[cy0:cy1, cx0:cx1]).convert("RGBA"))
    return items


def remove_magenta_cell(cell_img):
    """Flood-fill magenta removal + safe enclosed-hole cleanup (preserves tunnel_mouth glow)."""
    arr = np.array(cell_img.convert("RGBA"))
    h, w, _ = arr.shape
    rgb = arr[..., :3].astype(np.float32)
    dist_mag = np.sqrt(
        (rgb[..., 0] - 255.0) ** 2 + (rgb[..., 1] - 0.0) ** 2 + (rgb[..., 2] - 255.0) ** 2
    )
    is_bg_flood = dist_mag < 95.0

    visited = np.zeros((h, w), dtype=bool)
    q = deque()
    for x in range(w):
        for y in (0, h - 1):
            if is_bg_flood[y, x] and not visited[y, x]:
                visited[y, x] = True
                q.append((y, x))
    for y in range(h):
        for x in (0, w - 1):
            if is_bg_flood[y, x] and not visited[y, x]:
                visited[y, x] = True
                q.append((y, x))

    while q:
        cy, cx = q.popleft()
        for ny, nx in ((cy - 1, cx), (cy + 1, cx), (cy, cx - 1), (cy, cx + 1)):
            if 0 <= ny < h and 0 <= nx < w and not visited[ny, nx] and is_bg_flood[ny, nx]:
                visited[ny, nx] = True
                q.append((ny, nx))

    # Enclosed pure magenta holes (strict distance < 72 from #FF00FF)
    enclosed_mag = dist_mag < 72.0
    arr[visited | enclosed_mag] = [0, 0, 0, 0]

    # 3-pass magenta edge despill on border pixels touching transparency
    for _ in range(3):
        a = arr[..., 3] > 0
        r = arr[..., 0].astype(np.int16)
        g = arr[..., 1].astype(np.int16)
        b = arr[..., 2].astype(np.int16)
        pad_a = np.pad(a, 1, mode="constant", constant_values=False)
        touches_trans = a & (
            ~(pad_a[:-2, 1:-1] & pad_a[2:, 1:-1] & pad_a[1:-1, :-2] & pad_a[1:-1, 2:])
        )
        is_halo = touches_trans & (r > g + 28) & (b > g + 28) & (r > 105) & (b > 105)
        arr[is_halo] = [0, 0, 0, 0]

    return Image.fromarray(arr)


def remove_green_cell(cell_img, preserve_cyan_arcs=False):
    """Flood-fill lime-green removal + safe enclosed-hole cleanup + green despill."""
    arr = np.array(cell_img.convert("RGBA"))
    h, w, _ = arr.shape
    rgb = arr[..., :3].astype(np.int16)
    r, g, b = rgb[..., 0], rgb[..., 1], rgb[..., 2]
    max_rb = np.maximum(r, b)
    is_bg_flood = (g > 170) & (r < 115) & (b < 115) & ((g - max_rb) > 80)

    visited = np.zeros((h, w), dtype=bool)
    q = deque()
    for x in range(w):
        for y in (0, h - 1):
            if is_bg_flood[y, x] and not visited[y, x]:
                visited[y, x] = True
                q.append((y, x))
    for y in range(h):
        for x in (0, w - 1):
            if is_bg_flood[y, x] and not visited[y, x]:
                visited[y, x] = True
                q.append((y, x))

    while q:
        cy, cx = q.popleft()
        for ny, nx in ((cy - 1, cx), (cy + 1, cx), (cy, cx - 1), (cy, cx + 1)):
            if 0 <= ny < h and 0 <= nx < w and not visited[ny, nx] and is_bg_flood[ny, nx]:
                visited[ny, nx] = True
                q.append((ny, nx))

    # Enclosed pure lime-green holes
    enclosed_green = (g > 192) & (r < 85) & (b < 85) & ((g - max_rb) > 120)
    arr[visited | enclosed_green] = [0, 0, 0, 0]

    # Optionally neutralize lime-green tint on cyan sound-wave arcs (trap_noise)
    if preserve_cyan_arcs:
        a = arr[..., 3] > 0
        r2 = arr[..., 0].astype(np.int16)
        g2 = arr[..., 1].astype(np.int16)
        b2 = arr[..., 2].astype(np.int16)
        cyan_arc = a & (b2 >= 90) & (g2 > b2 + 25) & (r2 < 125)
        if np.any(cyan_arc):
            # Shift greenish cyan into true Palette v2 cyan/teal
            arr[cyan_arc, 1] = np.clip(b2[cyan_arc] + 15, 0, 255).astype(np.uint8)
            arr[cyan_arc, 2] = np.clip(b2[cyan_arc] + 25, 0, 255).astype(np.uint8)

    # 3-pass green edge despill (preserves cyan pixels where b >= 115)
    for _ in range(3):
        a = arr[..., 3] > 0
        r2 = arr[..., 0].astype(np.int16)
        g2 = arr[..., 1].astype(np.int16)
        b2 = arr[..., 2].astype(np.int16)
        pad_a = np.pad(a, 1, mode="constant", constant_values=False)
        touches_trans = a & (
            ~(pad_a[:-2, 1:-1] & pad_a[2:, 1:-1] & pad_a[1:-1, :-2] & pad_a[1:-1, 2:])
        )
        is_halo = touches_trans & (g2 > np.maximum(r2, b2) + 32) & (b2 < 115)
        arr[is_halo] = [0, 0, 0, 0]

    return Image.fromarray(arr)


def cleanup_outline(img, lum_thresh=52):
    """Normalize dark pixels touching transparency to crisp #120c18 outline."""
    arr = np.array(img.convert("RGBA"))
    a = arr[..., 3] > 0
    rgb = arr[..., :3]
    pad_a = np.pad(a, 1, mode="constant", constant_values=False)
    touches_trans = a & (
        ~(pad_a[:-2, 1:-1] & pad_a[2:, 1:-1] & pad_a[1:-1, :-2] & pad_a[1:-1, 2:])
    )
    lum = 0.299 * rgb[..., 0] + 0.587 * rgb[..., 1] + 0.114 * rgb[..., 2]
    arr[touches_trans & (lum < lum_thresh), :3] = C_OUTLINE
    return Image.fromarray(arr)


def place_in_frame(cropped, fw, fh, cx=None, baseline_y=None, center_y=None, pad=1):
    """Place cropped sprite into fw x fh frame with >= pad transparent margin."""
    w, h = cropped.size
    if cx is None:
        cx = fw / 2.0
    px = max(pad, min(fw - pad - w, int(round(cx - w / 2.0))))
    if baseline_y is not None:
        py = max(pad, min(fh - pad - h, baseline_y - h))
    elif center_y is not None:
        py = max(pad, min(fh - pad - h, int(round(center_y - h / 2.0))))
    else:
        py = max(pad, min(fh - pad - h, (fh - h) // 2))
    frame = Image.new("RGBA", (fw, fh), (0, 0, 0, 0))
    frame.paste(cropped, (px, py), cropped)
    return frame


def align_centroids(frames, target_cx=None, pad=1):
    """Align horizontal alpha centroids within <= 1.5px across frames in a row."""
    if not frames:
        return frames
    fw, fh = frames[0].size
    if target_cx is None:
        cxs = []
        for f in frames:
            xs = np.where(np.array(f)[..., 3] > 0)[1]
            if len(xs):
                cxs.append(float(np.mean(xs)))
        target_cx = float(np.mean(cxs)) if cxs else fw / 2.0

    out = []
    for f in frames:
        arr = np.array(f)
        ys, xs = np.where(arr[..., 3] > 0)
        if not len(xs):
            out.append(f)
            continue
        cx = float(np.mean(xs))
        shift = int(round(target_cx - cx))
        if shift == 0:
            out.append(f)
            continue
        min_x, max_x = int(xs.min()), int(xs.max())
        # Clamp shift so sprite keeps >= pad margin
        shift = max(pad - min_x, min(fw - 1 - pad - max_x, shift))
        nf = Image.new("RGBA", (fw, fh), (0, 0, 0, 0))
        nf.paste(f, (shift, 0), f)
        out.append(nf)
    return out


def save_frames_dir(frames_by_row, out_dir):
    if os.path.exists(out_dir):
        shutil.rmtree(out_dir)
    for row_name, frames in frames_by_row.items():
        rdir = os.path.join(out_dir, row_name)
        os.makedirs(rdir, exist_ok=True)
        for idx, f in enumerate(frames):
            f.save(os.path.join(rdir, f"frame_{idx:03d}.png"))


def verify_no_forbidden_colors(img_path, forbidden_list, label):
    arr = np.array(Image.open(img_path).convert("RGBA"))
    a = arr[..., 3] > 0
    for fc in forbidden_list:
        cnt = int(np.sum(a & np.all(arr[..., :3] == fc, axis=-1)))
        if cnt > 0:
            raise RuntimeError(f"{label} ({img_path}) contains {cnt} forbidden pixels {fc}")


# ─────────────────────────────────────────────────────────────────────────────
# 1. PROPS FROM props_raw.png
# ─────────────────────────────────────────────────────────────────────────────


def build_props_from_raw():
    raw_rgb = np.array(Image.open(RAW_PROPS_PATH).convert("RGB"))
    fg_all = ~((raw_rgb[..., 0] > 180) & (raw_rgb[..., 2] > 180) & (raw_rgb[..., 1] < 90))
    ybands = find_bands_1d(np.any(fg_all, axis=1), min_gap=15)
    assert len(ybands) == 4, f"Expected 4 rows in props_raw, got {ybands}"

    row0_items = slice_row_items(raw_rgb, ybands[0][0], ybands[0][1], "magenta", min_gap=20)
    row1_items = slice_row_items(raw_rgb, ybands[1][0], ybands[1][1], "magenta", min_gap=12)
    row2_items = slice_row_items(raw_rgb, ybands[2][0], ybands[2][1], "magenta", min_gap=12)
    row3_items = slice_row_items(raw_rgb, ybands[3][0], ybands[3][1], "magenta", min_gap=12)

    assert len(row0_items) == 5, f"beacon expected 5 items, got {len(row0_items)}"
    assert len(row1_items) == 5, f"tunnel_mouth expected 5 items, got {len(row1_items)}"
    assert len(row2_items) == 9, f"resource_nodes expected 9 items, got {len(row2_items)}"
    assert len(row3_items) == 10, f"pickups expected 10 items, got {len(row3_items)}"

    # ── A. beacon.png (160x64, 32x64, 5x1) ──
    beacon_rgb, beacon_lab = make_palette_subset([
        C_SHADOW_CORE, C_OUTLINE, C_ASH_DEEP, C_ASH_DARK, C_ASH_MID, C_ASH_LIGHT, C_ASH_PALE,
        C_BRASS_0, C_BRASS_1, C_BRASS_2, C_BRASS_3, C_BRASS_4, C_BRASS_5,
        C_STEEL_0, C_STEEL_1,
        C_TEAL_0, C_TEAL_1, C_TEAL_2, C_TEAL_3, C_CYAN_0, C_CYAN_1, C_CYAN_2, C_PURE_WHITE,
        C_MOSS_2, C_MOSS_3, C_MOSS_4, C_MOSS_5, C_SAND_2, C_EMBER_CORE, C_EMBER_WHITE,
    ])
    beacon_unlit_rgb, beacon_unlit_lab = make_palette_subset([
        C_SHADOW_CORE, C_OUTLINE, C_ASH_DEEP, C_ASH_DARK, C_ASH_MID, C_ASH_LIGHT, C_ASH_PALE,
        C_BRASS_0, C_BRASS_1, C_BRASS_2, C_BRASS_3, C_STEEL_0, C_STEEL_1,
        C_WOOD_0, C_WOOD_1, C_WOOD_2,
    ])

    cleaned_beacons = [remove_magenta_cell(it) for it in row0_items]
    b_heights = [get_alpha_bbox(c)[3] - get_alpha_bbox(c)[1] for c in cleaned_beacons]
    b_scale = 58.0 / max(b_heights)

    beacon_frames = []
    for idx, cb in enumerate(cleaned_beacons):
        bb = get_alpha_bbox(cb)
        crop = cb.crop(bb)
        tw = max(1, int(round((bb[2] - bb[0]) * b_scale)))
        th = max(1, int(round((bb[3] - bb[1]) * b_scale)))
        ds = smart_downsample(crop, tw, th, cov_thresh=0.38, dark_thresh=0.32)
        if idx < 4:
            q = quantize_image(ds, beacon_rgb, beacon_lab)
        else:
            q = quantize_image(ds, beacon_unlit_rgb, beacon_unlit_lab)
        q = cleanup_outline(q, lum_thresh=55)
        f = place_in_frame(q, 32, 64, cx=16, baseline_y=61, pad=2)
        # Smooth 4-frame flicker on lit lantern core glow (never dipping dark)
        if idx < 4:
            arr = np.array(f)
            if idx == 0:
                m = (arr[..., 3] > 0) & np.all(arr[..., :3] == C_CYAN_1, axis=-1)
                arr[m, :3] = C_CYAN_2
            elif idx == 1:
                m1 = (arr[..., 3] > 0) & np.all(arr[..., :3] == C_CYAN_0, axis=-1)
                m2 = (arr[..., 3] > 0) & np.all(arr[..., :3] == C_SAND_2, axis=-1)
                arr[m1, :3] = C_CYAN_1
                arr[m2, :3] = C_EMBER_WHITE
            elif idx == 2:
                m1 = (arr[..., 3] > 0) & np.all(arr[..., :3] == C_CYAN_1, axis=-1)
                m2 = (arr[..., 3] > 0) & np.all(arr[..., :3] == C_CYAN_2, axis=-1)
                arr[m1, :3] = C_CYAN_2
                arr[m2, :3] = C_PURE_WHITE
            elif idx == 3:
                # Boost dimmer frame 3 glass up one step so all 4 lit frames glow warmly
                for src, dst in [
                    (C_TEAL_1, C_TEAL_2),
                    (C_TEAL_2, C_TEAL_3),
                    (C_TEAL_3, C_CYAN_0),
                    (C_CYAN_0, C_CYAN_1),
                ]:
                    m = (arr[..., 3] > 0) & np.all(arr[..., :3] == src, axis=-1)
                    arr[m, :3] = dst
            f = Image.fromarray(arr)
        beacon_frames.append(f)

    beacon_frames = align_centroids(beacon_frames, target_cx=15.5, pad=2)
    b_dir = os.path.join(FRAMES_ROOT, "beacon")
    save_frames_dir({"beacon": beacon_frames}, b_dir)
    if not qa_sheet(b_dir, palette_path=PALETTE_PATH, allow_fx=False):
        raise RuntimeError("qa_sheet failed for beacon")

    # Pack custom 5x1 beacon.png + beacon.json (lit 0..3, unlit 4)
    beacon_sheet = Image.new("RGBA", (160, 64), (0, 0, 0, 0))
    for i, bf in enumerate(beacon_frames):
        beacon_sheet.paste(bf, (i * 32, 0), bf)
    beacon_sheet.save(os.path.join(OUT_PROPS_DIR, "beacon.png"))
    with open(os.path.join(OUT_PROPS_DIR, "beacon.json"), "w") as jf:
        json.dump(
            {
                "frameWidth": 32,
                "frameHeight": 64,
                "totalRows": 1,
                "totalCols": 5,
                "rows": ["beacon"],
                "anims": {
                    "lit": {"start": 0, "end": 3, "frameRate": 6, "repeat": -1},
                    "unlit": {"start": 4, "end": 4, "frameRate": 1, "repeat": 0},
                },
            },
            jf,
            indent=2,
        )
    verify_no_forbidden_colors(
        os.path.join(OUT_PROPS_DIR, "beacon.png"),
        [C_SCARF_DEEP, C_SCARF_MID, C_SCARF_BRIGHT],
        "beacon",
    )

    # ── B. tunnel_mouth.png (320x64, 64x64, 5x1) ──
    tm_active_rgb, tm_active_lab = make_palette_subset([
        C_SHADOW_CORE, C_OUTLINE, C_ASH_DEEP, C_ASH_DARK, C_ASH_MID, C_ASH_LIGHT, C_ASH_PALE,
        C_BLIGHT_0, C_BLIGHT_1, C_BLIGHT_2, C_BLIGHT_3, C_BLIGHT_4, C_BLIGHT_5,
        C_BLIGHT_GLOW, C_BLIGHT_HOT,
    ])
    tm_purified_rgb, tm_purified_lab = make_palette_subset([
        C_SHADOW_CORE, C_OUTLINE, C_ASH_DEEP, C_ASH_DARK, C_ASH_MID, C_ASH_LIGHT, C_ASH_PALE,
        C_MOSS_1, C_MOSS_2, C_MOSS_3, C_MOSS_4, C_MOSS_5,
        C_WOOD_2, C_WOOD_3, C_WOOD_4, C_SAND_0, C_SAND_1, C_SAND_2, C_EMBER_WHITE, C_PURE_WHITE,
    ])

    cleaned_tm = [remove_magenta_cell(it) for it in row1_items]
    tm_max_w = max(get_alpha_bbox(c)[2] - get_alpha_bbox(c)[0] for c in cleaned_tm)
    tm_max_h = max(get_alpha_bbox(c)[3] - get_alpha_bbox(c)[1] for c in cleaned_tm)
    tm_scale = min(58.0 / tm_max_w, 50.0 / tm_max_h)

    tm_frames = []
    for idx, ctm in enumerate(cleaned_tm):
        bb = get_alpha_bbox(ctm)
        crop = ctm.crop(bb)
        tw = max(1, int(round((bb[2] - bb[0]) * tm_scale)))
        th = max(1, int(round((bb[3] - bb[1]) * tm_scale)))
        ds = smart_downsample(crop, tw, th, cov_thresh=0.40, dark_thresh=0.33)
        if idx < 4:
            q = quantize_image(ds, tm_active_rgb, tm_active_lab)
        else:
            q = quantize_image(ds, tm_purified_rgb, tm_purified_lab)
        q = cleanup_outline(q, lum_thresh=50)
        f = place_in_frame(q, 64, 64, cx=32, center_y=33, pad=2)
        if idx < 4:
            # Make active fissure pulse visibly across frames 0->1->2->3
            arr = np.array(f)
            a = arr[..., 3] > 0
            if idx == 0:
                m = a & np.all(arr[..., :3] == C_BLIGHT_5, axis=-1)
                arr[m, :3] = C_BLIGHT_4
            elif idx == 2:
                m1 = a & np.all(arr[..., :3] == C_BLIGHT_4, axis=-1)
                m2 = a & np.all(arr[..., :3] == C_BLIGHT_5, axis=-1)
                arr[m1, :3] = C_BLIGHT_5
                arr[m2, :3] = C_BLIGHT_GLOW
            elif idx == 3:
                m = a & np.all(arr[..., :3] == C_BLIGHT_3, axis=-1)
                arr[m, :3] = C_BLIGHT_4
            f = Image.fromarray(arr)
        tm_frames.append(f)

    tm_frames = align_centroids(tm_frames, target_cx=32.0, pad=2)
    tm_dir = os.path.join(FRAMES_ROOT, "tunnel_mouth")
    save_frames_dir({"tunnel_mouth": tm_frames}, tm_dir)
    if not qa_sheet(tm_dir, palette_path=PALETTE_PATH, allow_fx=False):
        raise RuntimeError("qa_sheet failed for tunnel_mouth")

    tm_sheet = Image.new("RGBA", (320, 64), (0, 0, 0, 0))
    for i, tf in enumerate(tm_frames):
        tm_sheet.paste(tf, (i * 64, 0), tf)
    tm_sheet.save(os.path.join(OUT_PROPS_DIR, "tunnel_mouth.png"))
    with open(os.path.join(OUT_PROPS_DIR, "tunnel_mouth.json"), "w") as jf:
        json.dump(
            {
                "frameWidth": 64,
                "frameHeight": 64,
                "totalRows": 1,
                "totalCols": 5,
                "rows": ["tunnel_mouth"],
                "anims": {
                    "active": {"start": 0, "end": 3, "frameRate": 5, "repeat": -1},
                    "purified": {"start": 4, "end": 4, "frameRate": 1, "repeat": 0},
                },
            },
            jf,
            indent=2,
        )
    verify_no_forbidden_colors(
        os.path.join(OUT_PROPS_DIR, "tunnel_mouth.png"),
        [C_SCARF_DEEP, C_SCARF_MID, C_SCARF_BRIGHT],
        "tunnel_mouth",
    )

    # ── C. resource_nodes.png (96x96, 32x32, 3x3: scrap / wood / rubble) ──
    node_palettes = {
        "scrap": make_palette_subset([
            C_SHADOW_CORE, C_OUTLINE, C_ASH_DEEP, C_ASH_DARK, C_ASH_MID, C_ASH_LIGHT, C_ASH_PALE,
            C_BRASS_0, C_BRASS_1, C_BRASS_2, C_BRASS_3, C_BRASS_4, C_BRASS_5,
            C_STEEL_0, C_STEEL_1, C_EMBER_DEEP, C_EMBER_MID,
        ]),
        "wood": make_palette_subset([
            C_SHADOW_CORE, C_OUTLINE, C_WOOD_0, C_WOOD_1, C_WOOD_2, C_WOOD_3, C_WOOD_4,
            C_SAND_0, C_SAND_1, C_SAND_2, C_MOSS_1, C_MOSS_2, C_MOSS_3,
        ]),
        "rubble": make_palette_subset([
            C_SHADOW_CORE, C_OUTLINE, C_ASH_DEEP, C_ASH_DARK, C_ASH_MID, C_ASH_LIGHT, C_ASH_PALE,
            C_WHITE_ASH, C_STEEL_0, C_STEEL_1, C_WOOD_1, C_WOOD_2,
        ]),
    }

    cleaned_nodes = [remove_magenta_cell(it) for it in row2_items]
    # Scale each category so full node is ~27-28px within 32x32 (baseline_y=29, pad=2)
    node_rows = {}
    for cat_idx, cat_name in enumerate(["scrap", "wood", "rubble"]):
        group = cleaned_nodes[cat_idx * 3 : (cat_idx + 1) * 3]
        max_w = max(get_alpha_bbox(g)[2] - get_alpha_bbox(g)[0] for g in group)
        max_h = max(get_alpha_bbox(g)[3] - get_alpha_bbox(g)[1] for g in group)
        sc = min(27.0 / max_w, 26.0 / max_h)
        p_rgb, p_lab = node_palettes[cat_name]
        frames = []
        for g in group:
            bb = get_alpha_bbox(g)
            crop = g.crop(bb)
            tw = max(4, int(round((bb[2] - bb[0]) * sc)))
            th = max(4, int(round((bb[3] - bb[1]) * sc)))
            ds = smart_downsample(crop, tw, th, cov_thresh=0.38, dark_thresh=0.32)
            q = quantize_image(ds, p_rgb, p_lab)
            q = cleanup_outline(q, lum_thresh=52)
            f = place_in_frame(q, 32, 32, cx=16, baseline_y=29, pad=2)
            frames.append(f)
        node_rows[cat_name] = align_centroids(frames, target_cx=15.5, pad=2)

    rn_dir = os.path.join(FRAMES_ROOT, "resource_nodes")
    save_frames_dir(node_rows, rn_dir)
    if not qa_sheet(rn_dir, palette_path=PALETTE_PATH, allow_fx=True):
        raise RuntimeError("qa_sheet failed for resource_nodes")
    pack_sheet(
        rn_dir,
        os.path.join(OUT_PROPS_DIR, "resource_nodes.png"),
        out_json=os.path.join(OUT_PROPS_DIR, "resource_nodes.json"),
        row_order="scrap,wood,rubble",
        fps=1,
    )
    verify_no_forbidden_colors(
        os.path.join(OUT_PROPS_DIR, "resource_nodes.png"),
        [C_SCARF_DEEP, C_SCARF_MID, C_SCARF_BRIGHT],
        "resource_nodes",
    )

    # ── D. scarf_fragment.png (128x32, 32x32, 4x1) ──
    scarf_rgb, scarf_lab = make_palette_subset([
        C_OUTLINE, C_SCARF_DEEP, C_SCARF_MID, C_SCARF_BRIGHT, C_EMBER_CORE,
    ])
    cleaned_scarf = [remove_magenta_cell(it) for it in row3_items[0:4]]
    sf_max_w = max(get_alpha_bbox(c)[2] - get_alpha_bbox(c)[0] for c in cleaned_scarf)
    sf_max_h = max(get_alpha_bbox(c)[3] - get_alpha_bbox(c)[1] for c in cleaned_scarf)
    sf_sc = min(26.0 / sf_max_w, 22.0 / sf_max_h)

    scarf_frames = []
    for idx, cs in enumerate(cleaned_scarf):
        bb = get_alpha_bbox(cs)
        crop = cs.crop(bb)
        tw = max(4, int(round((bb[2] - bb[0]) * sf_sc)))
        th = max(4, int(round((bb[3] - bb[1]) * sf_sc)))
        ds = smart_downsample(crop, tw, th, cov_thresh=0.36, dark_thresh=0.32)
        q = quantize_image(ds, scarf_rgb, scarf_lab)
        q = cleanup_outline(q, lum_thresh=45)
        # Keep pure crimson scarf (remap accidental bright core back to scarf_bright unless sparkle)
        arr = np.array(q)
        m_gold = (arr[..., 3] > 0) & np.all(arr[..., :3] == C_EMBER_CORE, axis=-1)
        arr[m_gold, :3] = C_SCARF_BRIGHT
        q = Image.fromarray(arr)
        f = place_in_frame(q, 32, 32, cx=16, center_y=16 + (idx % 2), pad=2)
        scarf_frames.append(f)

    scarf_frames = align_centroids(scarf_frames, target_cx=15.5, pad=2)
    sf_dir = os.path.join(FRAMES_ROOT, "scarf_fragment")
    save_frames_dir({"flutter": scarf_frames}, sf_dir)
    if not qa_sheet(sf_dir, palette_path=PALETTE_PATH, allow_fx=True):
        raise RuntimeError("qa_sheet failed for scarf_fragment")
    pack_sheet(
        sf_dir,
        os.path.join(OUT_PROPS_DIR, "scarf_fragment.png"),
        out_json=os.path.join(OUT_PROPS_DIR, "scarf_fragment.json"),
        row_order="flutter",
        fps=6,
    )

    # ── E. threads_pickup.png (48x16, 16x16, 3x1) & pure_thread_pickup.png (48x16, 16x16, 3x1) ──
    thr_rgb, thr_lab = make_palette_subset([
        C_OUTLINE, C_BRASS_0, C_BRASS_1, C_BRASS_2, C_BRASS_3, C_BRASS_4,
        C_SCARF_DEEP, C_SCARF_MID, C_SCARF_BRIGHT, C_EMBER_WHITE,
    ])
    pure_rgb, pure_lab = make_palette_subset([
        C_OUTLINE, C_BRASS_0, C_BRASS_1, C_BRASS_2, C_BRASS_3, C_BRASS_4, C_BRASS_5,
        C_EMBER_CORE, C_EMBER_WHITE, C_PURE_WHITE,
    ])

    def build_spool_set(raw_items, p_rgb, p_lab, highlight_col, is_pure=False):
        cleaned = [remove_magenta_cell(it) for it in raw_items]
        mw = max(get_alpha_bbox(c)[2] - get_alpha_bbox(c)[0] for c in cleaned)
        mh = max(get_alpha_bbox(c)[3] - get_alpha_bbox(c)[1] for c in cleaned)
        sc = min(13.0 / mw, 13.5 / mh)
        out = []
        for idx, cs in enumerate(cleaned):
            bb = get_alpha_bbox(cs)
            crop = cs.crop(bb)
            tw = max(4, int(round((bb[2] - bb[0]) * sc)))
            th = max(4, int(round((bb[3] - bb[1]) * sc)))
            ds = smart_downsample(crop, tw, th, cov_thresh=0.35, dark_thresh=0.30)
            q = quantize_image(ds, p_rgb, p_lab)
            q = cleanup_outline(q, lum_thresh=48)
            f = place_in_frame(q, 16, 16, cx=8, center_y=8, pad=1)
            # Crisp 1-2px shimmer glint across frames 0->1->2 (preserving >=1px border)
            if idx == 1:
                d = ImageDraw.Draw(f)
                d.point((6, 6), fill=(*highlight_col, 255))
            elif idx == 2:
                d = ImageDraw.Draw(f)
                d.point((8, 7), fill=(*highlight_col, 255))
                if is_pure:
                    d.point((9, 6), fill=(*C_PURE_WHITE, 255))
            out.append(f)
        return align_centroids(out, target_cx=7.5, pad=1)

    thr_frames = build_spool_set(row3_items[4:7], thr_rgb, thr_lab, C_SCARF_BRIGHT, is_pure=False)
    thr_dir = os.path.join(FRAMES_ROOT, "threads_pickup")
    save_frames_dir({"shimmer": thr_frames}, thr_dir)
    if not qa_sheet(thr_dir, palette_path=PALETTE_PATH, allow_fx=True):
        raise RuntimeError("qa_sheet failed for threads_pickup")
    pack_sheet(
        thr_dir,
        os.path.join(OUT_PROPS_DIR, "threads_pickup.png"),
        out_json=os.path.join(OUT_PROPS_DIR, "threads_pickup.json"),
        row_order="shimmer",
        fps=6,
    )

    pure_frames = build_spool_set(row3_items[7:10], pure_rgb, pure_lab, C_EMBER_WHITE, is_pure=True)
    pure_dir = os.path.join(FRAMES_ROOT, "pure_thread_pickup")
    save_frames_dir({"gold": pure_frames}, pure_dir)
    if not qa_sheet(pure_dir, palette_path=PALETTE_PATH, allow_fx=True):
        raise RuntimeError("qa_sheet failed for pure_thread_pickup")
    pack_sheet(
        pure_dir,
        os.path.join(OUT_PROPS_DIR, "pure_thread_pickup.png"),
        out_json=os.path.join(OUT_PROPS_DIR, "pure_thread_pickup.json"),
        row_order="gold",
        fps=6,
    )
    verify_no_forbidden_colors(
        os.path.join(OUT_PROPS_DIR, "pure_thread_pickup.png"),
        [C_SCARF_DEEP, C_SCARF_MID, C_SCARF_BRIGHT],
        "pure_thread_pickup",
    )

    return {
        "beacon": beacon_frames,
        "tunnel_mouth": tm_frames,
        "resource_nodes": node_rows,
        "scarf_fragment": scarf_frames,
        "threads_pickup": thr_frames,
        "pure_thread_pickup": pure_frames,
    }


# ─────────────────────────────────────────────────────────────────────────────
# 2. TRAPS & BLIGHT CREEP FROM traps_creep_raw.png + PROCEDURAL FOG
# ─────────────────────────────────────────────────────────────────────────────


def build_traps_from_raw():
    raw_rgb = np.array(Image.open(RAW_TRAPS_PATH).convert("RGB"))
    max_rb = np.maximum(raw_rgb[..., 0].astype(np.int16), raw_rgb[..., 2].astype(np.int16))
    fg_all = ~((raw_rgb[..., 1].astype(np.int16) > 175) & (raw_rgb[..., 0] < 105) & (raw_rgb[..., 2] < 105) & (raw_rgb[..., 1].astype(np.int16) - max_rb > 90))
    ybands = find_bands_1d(np.any(fg_all, axis=1), min_gap=20)
    assert len(ybands) == 4, f"Expected 4 rows in traps_creep_raw, got {ybands}"

    # Merge tiny sub-gaps (1-2px) for flying glass shards & detached noise arcs
    vine_items = slice_row_items(raw_rgb, ybands[0][0], ybands[0][1], "green", min_gap=4)
    glass_items = slice_row_items(raw_rgb, ybands[1][0], ybands[1][1], "green", min_gap=4)
    noise_items = slice_row_items(raw_rgb, ybands[2][0], ybands[2][1], "green", min_gap=4)
    creep_items = slice_row_items(raw_rgb, ybands[3][0], ybands[3][1], "green", min_gap=10)

    assert len(vine_items) == 6, f"trap_vine expected 6, got {len(vine_items)}"
    assert len(glass_items) == 6, f"trap_glass expected 6, got {len(glass_items)}"
    assert len(noise_items) == 5, f"trap_noise expected 5, got {len(noise_items)}"
    assert len(creep_items) == 4, f"blight_creep expected 4, got {len(creep_items)}"

    # ── A. trap_vine.png (128x64, 32x32, 4x2) ──
    vine_rgb, vine_lab = make_palette_subset([
        C_OUTLINE, C_MOSS_0, C_MOSS_1, C_MOSS_2, C_MOSS_3, C_MOSS_4, C_MOSS_5,
        C_WOOD_1, C_WOOD_2, C_WOOD_3, C_WOOD_4, C_SAND_0, C_SAND_1, C_SAND_2, C_EMBER_WHITE,
    ])
    cleaned_vine = [remove_green_cell(it) for it in vine_items]
    vw = max(get_alpha_bbox(c)[2] - get_alpha_bbox(c)[0] for c in cleaned_vine)
    vh = max(get_alpha_bbox(c)[3] - get_alpha_bbox(c)[1] for c in cleaned_vine)
    v_sc = min(27.0 / vw, 26.0 / vh)

    vine_frames = []
    for cv in cleaned_vine:
        bb = get_alpha_bbox(cv)
        crop = cv.crop(bb)
        tw = max(4, int(round((bb[2] - bb[0]) * v_sc)))
        th = max(4, int(round((bb[3] - bb[1]) * v_sc)))
        ds = smart_downsample(crop, tw, th, cov_thresh=0.35, dark_thresh=0.30)
        q = quantize_image(ds, vine_rgb, vine_lab)
        q = cleanup_outline(q, lum_thresh=50)
        f = place_in_frame(q, 32, 32, cx=16, baseline_y=29, pad=2)
        vine_frames.append(f)

    vine_armed = align_centroids(vine_frames[0:2], target_cx=15.5, pad=2)
    vine_trigger = align_centroids(vine_frames[2:6], target_cx=15.5, pad=2)
    vine_dir = os.path.join(FRAMES_ROOT, "trap_vine")
    save_frames_dir({"armed": vine_armed, "trigger": vine_trigger}, vine_dir)
    if not qa_sheet(vine_dir, palette_path=PALETTE_PATH, allow_fx=True):
        raise RuntimeError("qa_sheet failed for trap_vine")
    pack_sheet(
        vine_dir,
        os.path.join(OUT_PROPS_DIR, "trap_vine.png"),
        out_json=os.path.join(OUT_PROPS_DIR, "trap_vine.json"),
        row_order="armed,trigger",
        fps=8,
    )
    # Match AssetManifest repeat=0 on trigger
    with open(os.path.join(OUT_PROPS_DIR, "trap_vine.json"), "r") as jf:
        vmeta = json.load(jf)
    vmeta["anims"]["armed"]["frameRate"] = 2
    vmeta["anims"]["trigger"]["frameRate"] = 10
    vmeta["anims"]["trigger"]["repeat"] = 0
    with open(os.path.join(OUT_PROPS_DIR, "trap_vine.json"), "w") as jf:
        json.dump(vmeta, jf, indent=2)

    # ── B. trap_glass.png (128x64, 32x32, 4x2) ──
    glass_rgb, glass_lab = make_palette_subset([
        C_OUTLINE, C_ASH_DEEP, C_ASH_DARK, C_ASH_MID, C_ASH_LIGHT, C_STEEL_0, C_STEEL_1,
        C_TEAL_0, C_TEAL_1, C_TEAL_2, C_TEAL_3, C_CYAN_0, C_CYAN_1, C_CYAN_2, C_PURE_WHITE,
    ])
    cleaned_glass = [remove_green_cell(it) for it in glass_items]
    gw = max(get_alpha_bbox(c)[2] - get_alpha_bbox(c)[0] for c in cleaned_glass)
    gh = max(get_alpha_bbox(c)[3] - get_alpha_bbox(c)[1] for c in cleaned_glass)
    g_sc = min(27.0 / gw, 26.0 / gh)

    glass_frames = []
    for idx, cg in enumerate(cleaned_glass):
        bb = get_alpha_bbox(cg)
        crop = cg.crop(bb)
        tw = max(4, int(round((bb[2] - bb[0]) * g_sc)))
        th = max(4, int(round((bb[3] - bb[1]) * g_sc)))
        ds = smart_downsample(crop, tw, th, cov_thresh=0.30, dark_thresh=0.30)
        q = quantize_image(ds, glass_rgb, glass_lab)
        q = cleanup_outline(q, lum_thresh=50)
        f = place_in_frame(q, 32, 32, cx=16, baseline_y=29, pad=2)
        if idx == 1:
            # Sharp glint sparkle on armed frame 1
            d = ImageDraw.Draw(f)
            d.point((19, 8), fill=(*C_PURE_WHITE, 255))
            d.point((18, 8), fill=(*C_CYAN_2, 255))
            d.point((20, 8), fill=(*C_CYAN_2, 255))
            d.point((19, 7), fill=(*C_CYAN_2, 255))
            d.point((19, 9), fill=(*C_CYAN_2, 255))
        glass_frames.append(f)

    glass_armed = align_centroids(glass_frames[0:2], target_cx=15.5, pad=2)
    glass_shatter = align_centroids(glass_frames[2:6], target_cx=15.5, pad=2)
    glass_dir = os.path.join(FRAMES_ROOT, "trap_glass")
    save_frames_dir({"armed": glass_armed, "trigger": glass_shatter}, glass_dir)
    if not qa_sheet(glass_dir, palette_path=PALETTE_PATH, allow_fx=True):
        raise RuntimeError("qa_sheet failed for trap_glass")
    pack_sheet(
        glass_dir,
        os.path.join(OUT_PROPS_DIR, "trap_glass.png"),
        out_json=os.path.join(OUT_PROPS_DIR, "trap_glass.json"),
        row_order="armed,trigger",
        fps=8,
    )
    with open(os.path.join(OUT_PROPS_DIR, "trap_glass.json"), "r") as jf:
        gmeta = json.load(jf)
    gmeta["anims"]["armed"]["frameRate"] = 2
    gmeta["anims"]["trigger"]["frameRate"] = 12
    gmeta["anims"]["trigger"]["repeat"] = 0
    with open(os.path.join(OUT_PROPS_DIR, "trap_glass.json"), "w") as jf:
        json.dump(gmeta, jf, indent=2)

    # ── C. trap_noise.png (128x64, 32x32, 4x2) ──
    noise_rgb, noise_lab = make_palette_subset([
        C_OUTLINE, C_BRASS_0, C_BRASS_1, C_BRASS_2, C_BRASS_3, C_BRASS_4, C_BRASS_5,
        C_STEEL_0, C_TEAL_1, C_TEAL_2, C_TEAL_3, C_CYAN_0, C_CYAN_1, C_CYAN_2, C_PURE_WHITE,
    ])
    cleaned_noise = [remove_green_cell(it, preserve_cyan_arcs=True) for it in noise_items]
    # Scale based on canister body (frame 0) so the brass bell stays consistent size across idle/ringing
    bb0 = get_alpha_bbox(cleaned_noise[0])
    n_sc = min(16.0 / (bb0[2] - bb0[0]), 23.0 / (bb0[3] - bb0[1]))

    noise_frames = []
    for idx, cn in enumerate(cleaned_noise):
        bb = get_alpha_bbox(cn)
        crop = cn.crop(bb)
        tw = max(4, min(28, int(round((bb[2] - bb[0]) * n_sc))))
        th = max(4, min(28, int(round((bb[3] - bb[1]) * n_sc))))
        ds = smart_downsample(crop, tw, th, cov_thresh=0.30, dark_thresh=0.30)
        q = quantize_image(ds, noise_rgb, noise_lab)
        q = cleanup_outline(q, lum_thresh=50)
        f = place_in_frame(q, 32, 32, cx=16, baseline_y=29, pad=2)
        if idx > 0:
            # Trim any stray cyan pixels directly above the brass cap (y < 6) before adding crisp side arcs
            arr_n = np.array(f)
            is_cyan_top = (arr_n[:7, :, 3] > 0) & (arr_n[:7, :, 2] > arr_n[:7, :, 0] + 25)
            arr_n[:7, :, :][is_cyan_top] = [0, 0, 0, 0]
            f = Image.fromarray(arr_n)
            # Add crisp cyan sonic arc accents alongside canister
            d = ImageDraw.Draw(f)
            c_arc = C_CYAN_1 if idx % 2 == 1 else C_CYAN_2
            c_outer = C_TEAL_3 if idx % 2 == 1 else C_CYAN_0
            for dy in (-3, -2, -1, 0, 1, 2, 3):
                ox = 1 if abs(dy) <= 1 else 0
                d.point((4 + ox, 16 + dy), fill=(*c_outer, 255))
                d.point((27 - ox, 16 + dy), fill=(*c_outer, 255))
            for dy in (-2, -1, 0, 1, 2):
                d.point((6, 16 + dy), fill=(*c_arc, 255))
                d.point((25, 16 + dy), fill=(*c_arc, 255))
        noise_frames.append(f)

    noise_idle = [noise_frames[0]]
    noise_ringing = align_centroids(noise_frames[1:5], target_cx=15.5, pad=2)
    noise_dir = os.path.join(FRAMES_ROOT, "trap_noise")
    save_frames_dir({"idle": noise_idle, "ringing": noise_ringing}, noise_dir)
    if not qa_sheet(noise_dir, palette_path=PALETTE_PATH, allow_fx=True):
        raise RuntimeError("qa_sheet failed for trap_noise")
    pack_sheet(
        noise_dir,
        os.path.join(OUT_PROPS_DIR, "trap_noise.png"),
        out_json=os.path.join(OUT_PROPS_DIR, "trap_noise.json"),
        row_order="idle,ringing",
        fps=10,
    )
    with open(os.path.join(OUT_PROPS_DIR, "trap_noise.json"), "r") as jf:
        nmeta = json.load(jf)
    nmeta["anims"]["idle"]["frameRate"] = 1
    with open(os.path.join(OUT_PROPS_DIR, "trap_noise.json"), "w") as jf:
        json.dump(nmeta, jf, indent=2)

    for tname in ("trap_vine.png", "trap_glass.png", "trap_noise.png"):
        verify_no_forbidden_colors(
            os.path.join(OUT_PROPS_DIR, tname),
            [C_SCARF_DEEP, C_SCARF_MID, C_SCARF_BRIGHT],
            tname,
        )

    return {
        "trap_vine": (vine_armed, vine_trigger),
        "trap_glass": (glass_armed, glass_shatter),
        "trap_noise": (noise_idle, noise_ringing),
        "creep_raw_items": creep_items,
    }


# ─────────────────────────────────────────────────────────────────────────────
# 3. BLIGHT CREEP & FOG TILES (40x40 x 20 = 160x200)
# ─────────────────────────────────────────────────────────────────────────────


def make_seamless_creep_tile(raw_tile_img, variant_idx, creep_rgb, creep_lab):
    """Downsample a 207x207 creep mat to 40x40 with seamless toroidal border blend & rich Blight violet."""
    clean = remove_green_cell(raw_tile_img)
    bb = get_alpha_bbox(clean)
    crop = clean.crop(bb)
    cw, ch = crop.size
    crop = crop.crop((2, 2, cw - 2, ch - 2))
    ds = smart_downsample(crop, 40, 40, cov_thresh=0.1, dark_thresh=0.35)
    arr = np.array(ds).astype(np.float32)
    # Shift neutral brownish-grey tones subtly toward atmospheric dark-plum violet before quantizing
    arr[..., 0] = np.clip(arr[..., 0] * 1.04 + 4.0, 0, 255)
    arr[..., 1] = np.clip(arr[..., 1] * 0.78, 0, 255)
    arr[..., 2] = np.clip(arr[..., 2] * 1.18 + 8.0, 0, 255)

    out = arr.copy()
    blend_w = 5
    for i in range(blend_w):
        w_self = (i + 1) / (blend_w + 1)
        w_opp = 1.0 - w_self
        opp_x = (40 - blend_w + i) % 40
        out[:, i, :3] = arr[:, i, :3] * w_self + arr[:, opp_x, :3] * w_opp
        out[:, 39 - i, :3] = arr[:, 39 - i, :3] * w_self + arr[:, (blend_w - 1 - i), :3] * w_opp
    arr2 = out.copy()
    for i in range(blend_w):
        w_self = (i + 1) / (blend_w + 1)
        w_opp = 1.0 - w_self
        opp_y = (40 - blend_w + i) % 40
        out[i, :, :3] = arr2[i, :, :3] * w_self + arr2[opp_y, :, :3] * w_opp
        out[39 - i, :, :3] = arr2[39 - i, :, :3] * w_self + arr2[(blend_w - 1 - i), :, :3] * w_opp
    out[..., 3] = 255.0
    q = quantize_image(Image.fromarray(np.clip(out, 0, 255).astype(np.uint8)), creep_rgb, creep_lab)
    q_arr = np.array(q)
    # Atmospheric semi-opaque violet so map.png ruins subtly breathe through (208..230)
    q_arr[..., 3] = 216
    lum = 0.299 * q_arr[..., 0] + 0.587 * q_arr[..., 1] + 0.114 * q_arr[..., 2]
    q_arr[lum < 30, 3] = 230
    q_arr[lum > 55, 3] = 212
    return q_arr


def build_blight_creep_tiles(creep_raw_items):
    # Pure dark-plum & Blight violet palette (zero flat grey, zero saturated red)
    creep_rgb, creep_lab = make_palette_subset([
        C_OUTLINE, C_BLIGHT_0, C_BLIGHT_1, C_BLIGHT_2, C_BLIGHT_3, C_BLIGHT_4,
    ])
    interiors = [make_seamless_creep_tile(it, idx, creep_rgb, creep_lab) for idx, it in enumerate(creep_raw_items)]

    # Deterministic organic tendril profile (periodic along 40px so adjacent exposed edges connect!)
    xs = np.arange(40, dtype=np.float32)
    t = 2.0 * np.pi * xs / 40.0

    def edge_inset(seed_phase):
        wave = (
            4.2
            + 1.7 * np.sin(t * 2.0 + seed_phase)
            + 1.2 * np.cos(t * 5.0 - seed_phase * 1.3)
            + 0.9 * np.sin(t * 9.0 + seed_phase * 0.7)
        )
        return wave

    inset_N = edge_inset(0.4)
    inset_E = edge_inset(1.7)
    inset_S = edge_inset(3.1)
    inset_W = edge_inset(4.5)

    tiles = []
    # Tiles 0..15: 4-bit NESW autotile mask = N*1 | E*2 | S*4 | W*8 of adjacent BLIGHT cells
    yy, xx = np.mgrid[0:40, 0:40].astype(np.float32)
    for mask in range(16):
        has_N = bool(mask & 1)
        has_E = bool(mask & 2)
        has_S = bool(mask & 4)
        has_W = bool(mask & 8)

        base = interiors[mask % 4].copy()
        # Mid-span organic variation (fades to 0 at x/y=0,39 so adjacent tiles always match!)
        mid_x_env = np.sin(np.pi * xs / 39.0)
        dist = np.full((40, 40), 99.0, dtype=np.float32)

        if not has_N:
            var = 1.4 * np.sin(t * 3.0 + mask * 1.1) * mid_x_env
            d = yy - (inset_N + var)[None, :]
            dist = np.minimum(dist, d)
        if not has_S:
            var = 1.4 * np.cos(t * 3.0 + mask * 0.9) * mid_x_env
            d = (39.0 - yy) - (inset_S + var)[None, :]
            dist = np.minimum(dist, d)
        if not has_W:
            var = 1.4 * np.sin(t * 3.0 - mask * 1.3) * mid_x_env
            d = xx - (inset_W + var)[:, None]
            dist = np.minimum(dist, d)
        if not has_E:
            var = 1.4 * np.cos(t * 3.0 - mask * 0.7) * mid_x_env
            d = (39.0 - xx) - (inset_E + var)[:, None]
            dist = np.minimum(dist, d)

        if (not has_N) and (not has_W):
            corner_d = np.sqrt(np.maximum(0.0, 9.0 - xx) ** 2 + np.maximum(0.0, 9.0 - yy) ** 2)
            dist = np.minimum(dist, 5.2 - corner_d)
        if (not has_N) and (not has_E):
            corner_d = np.sqrt(np.maximum(0.0, xx - 30.0) ** 2 + np.maximum(0.0, 9.0 - yy) ** 2)
            dist = np.minimum(dist, 5.2 - corner_d)
        if (not has_S) and (not has_W):
            corner_d = np.sqrt(np.maximum(0.0, 9.0 - xx) ** 2 + np.maximum(0.0, yy - 30.0) ** 2)
            dist = np.minimum(dist, 5.2 - corner_d)
        if (not has_S) and (not has_E):
            corner_d = np.sqrt(np.maximum(0.0, xx - 30.0) ** 2 + np.maximum(0.0, yy - 30.0) ** 2)
            dist = np.minimum(dist, 5.2 - corner_d)

        arr = base.copy()
        arr[dist < -1.4] = [0, 0, 0, 0]

        tip_mask = (dist >= -1.4) & (dist < -0.2)
        arr[tip_mask, :3] = C_BLIGHT_2
        arr[tip_mask, 3] = 140

        rim_mask = (dist >= -0.2) & (dist < 1.3)
        arr[rim_mask, :3] = C_BLIGHT_0
        arr[rim_mask, 3] = 202

        feather_mask = (dist >= 1.3) & (dist < 3.0)
        arr[feather_mask, 3] = np.minimum(arr[feather_mask, 3], 198)

        rng = np.random.default_rng(1000 + mask)
        dots = (dist >= -2.6) & (dist < -1.4) & (rng.random((40, 40)) < 0.16)
        arr[dots, :3] = C_BLIGHT_3
        arr[dots, 3] = 152

        tiles.append(Image.fromarray(arr))

    # Tiles 16..19: 4 full interior variants
    for v in interiors:
        tiles.append(Image.fromarray(v))

    # Pack 4 cols x 5 rows = 160x200
    sheet = Image.new("RGBA", (160, 200), (0, 0, 0, 0))
    mapping = {}
    for idx, tile in enumerate(tiles):
        col = idx % 4
        row = idx // 4
        sheet.paste(tile, (col * 40, row * 40), tile)
        if idx < 16:
            mapping[f"mask_{idx:02d}"] = idx
        else:
            mapping[f"interior_{idx - 16}"] = idx

    os.makedirs(OUT_TILES_DIR, exist_ok=True)
    out_png = os.path.join(OUT_TILES_DIR, "blight_creep.png")
    out_json = os.path.join(OUT_TILES_DIR, "blight_creep.json")
    sheet.save(out_png)
    with open(out_json, "w") as jf:
        json.dump(
            {
                "tileWidth": 40,
                "tileHeight": 40,
                "frameWidth": 40,
                "frameHeight": 40,
                "columns": 4,
                "rows": 5,
                "totalCols": 4,
                "totalRows": 5,
                "maskScheme": "N1_E2_S4_W8",
                "tileMapping": mapping,
            },
            jf,
            indent=2,
        )
    verify_no_forbidden_colors(out_png, [C_SCARF_DEEP, C_SCARF_MID, C_SCARF_BRIGHT], "blight_creep")
    return tiles


def build_fog_tiles():
    """Build 160x200 (40x40 x 20) Bayer 4x4 dithered fog-of-war tiles in #0b0a10 / #120c18 (0/255 alpha)."""
    bayer4 = (
        np.array(
            [
                [0, 8, 2, 10],
                [12, 4, 14, 6],
                [3, 11, 1, 9],
                [15, 7, 13, 5],
            ],
            dtype=np.float32,
        )
        + 0.5
    ) / 16.0

    yy, xx = np.mgrid[0:40, 0:40].astype(np.float32)
    bayer_tile = np.tile(bayer4, (10, 10))

    tiles = []
    # 0..15: 4-bit NESW mask = N*1 | E*2 | S*4 | W*8 of adjacent UNDISCOVERED cells
    for mask in range(16):
        has_N = bool(mask & 1)
        has_E = bool(mask & 2)
        has_S = bool(mask & 4)
        has_W = bool(mask & 8)

        # Density [0..1] from exposed (0 = discovered) edge inward across 12px
        density = np.ones((40, 40), dtype=np.float32)
        fade_w = 13.0
        if not has_N:
            density = np.minimum(density, np.clip((yy - 1.5) / fade_w, 0.0, 1.0))
        if not has_S:
            density = np.minimum(density, np.clip(((39.0 - yy) - 1.5) / fade_w, 0.0, 1.0))
        if not has_W:
            density = np.minimum(density, np.clip((xx - 1.5) / fade_w, 0.0, 1.0))
        if not has_E:
            density = np.minimum(density, np.clip(((39.0 - xx) - 1.5) / fade_w, 0.0, 1.0))

        # Diagonal corner falloff when two perpendicular neighbors are discovered
        if (not has_N) and (not has_W):
            d = np.sqrt((np.maximum(0.0, 13.5 - xx)) ** 2 + (np.maximum(0.0, 13.5 - yy)) ** 2)
            density = np.minimum(density, np.clip((13.5 - d) / fade_w, 0.0, 1.0))
        if (not has_N) and (not has_E):
            d = np.sqrt((np.maximum(0.0, xx - 25.5)) ** 2 + (np.maximum(0.0, 13.5 - yy)) ** 2)
            density = np.minimum(density, np.clip((13.5 - d) / fade_w, 0.0, 1.0))
        if (not has_S) and (not has_W):
            d = np.sqrt((np.maximum(0.0, 13.5 - xx)) ** 2 + (np.maximum(0.0, yy - 25.5)) ** 2)
            density = np.minimum(density, np.clip((13.5 - d) / fade_w, 0.0, 1.0))
        if (not has_S) and (not has_E):
            d = np.sqrt((np.maximum(0.0, xx - 25.5)) ** 2 + (np.maximum(0.0, yy - 25.5)) ** 2)
            density = np.minimum(density, np.clip((13.5 - d) / fade_w, 0.0, 1.0))

        arr = np.zeros((40, 40, 4), dtype=np.uint8)
        solid = density >= 0.999
        dither_on = (~solid) & (density > bayer_tile)

        arr[solid, :3] = C_SHADOW_CORE
        arr[solid, 3] = 255

        # Outer fringe pixels use deep purple-black #120c18, inner transition uses #0b0a10
        fringe = dither_on & (density < 0.55)
        inner_d = dither_on & (density >= 0.55)
        arr[fringe, :3] = C_OUTLINE
        arr[fringe, 3] = 255
        arr[inner_d, :3] = C_SHADOW_CORE
        arr[inner_d, 3] = 255

        tiles.append(Image.fromarray(arr))

    # Tile 16: solid #0b0a10 full fog tile; 17..19 subtle obsidian variants
    for v_idx in range(4):
        arr = np.zeros((40, 40, 4), dtype=np.uint8)
        arr[..., :3] = C_SHADOW_CORE
        arr[..., 3] = 255
        if v_idx > 0:
            rng = np.random.default_rng(2000 + v_idx)
            speck = rng.random((40, 40)) < 0.03
            arr[speck, :3] = C_OUTLINE
        tiles.append(Image.fromarray(arr))

    sheet = Image.new("RGBA", (160, 200), (0, 0, 0, 0))
    mapping = {}
    for idx, tile in enumerate(tiles):
        col = idx % 4
        row = idx // 4
        sheet.paste(tile, (col * 40, row * 40), tile)
        if idx < 16:
            mapping[f"mask_{idx:02d}"] = idx
        elif idx == 16:
            mapping["full"] = idx
        else:
            mapping[f"full_{idx - 16}"] = idx

    out_png = os.path.join(OUT_TILES_DIR, "fog.png")
    out_json = os.path.join(OUT_TILES_DIR, "fog.json")
    sheet.save(out_png)
    with open(out_json, "w") as jf:
        json.dump(
            {
                "tileWidth": 40,
                "tileHeight": 40,
                "frameWidth": 40,
                "frameHeight": 40,
                "columns": 4,
                "rows": 5,
                "totalCols": 4,
                "totalRows": 5,
                "maskScheme": "N1_E2_S4_W8",
                "tileMapping": mapping,
            },
            jf,
            indent=2,
        )
    return tiles


# ─────────────────────────────────────────────────────────────────────────────
# 4. VISUAL PROOF CARD ARTIFACTS
# ─────────────────────────────────────────────────────────────────────────────


def checker_bg(draw, x0, y0, w, h, cell=12):
    for cy in range(0, h, cell):
        for cx in range(0, w, cell):
            col = (26, 20, 34, 255) if ((cx // cell + cy // cell) % 2 == 0) else (36, 28, 46, 255)
            draw.rectangle([x0 + cx, y0 + cy, min(x0 + w - 1, x0 + cx + cell - 1), min(y0 + h - 1, y0 + cy + cell - 1)], fill=col)


def build_proof_artifacts(props, traps, creep_tiles, fog_tiles):
    os.makedirs(PROOF_DIR, exist_ok=True)

    # ── 1. art04_contact_4x.png ──
    W = 1480
    H = 1280
    contact = Image.new("RGBA", (W, H), (18, 12, 24, 255))
    d = ImageDraw.Draw(contact)
    d.text(
        (16, 12),
        "ART-04: OVERWORLD TERRITORY, PROPS, TRAPS & PICKUPS (Palette v2 · 4x Props/Traps/Pickups · 2x Tiles)",
        fill=(235, 200, 106, 255),
    )

    y = 44
    # Row A: Beacon (32x64 @ 4x = 128x256) + Scarf Fragment (32x32 @ 4x) + Spools (16x16 @ 4x)
    d.text((16, y), "HEART-BEACON (32x64 @ 4x: lit 0-3, unlit 4)", fill=(158, 240, 230, 255))
    d.text((700, y), "SCARF FRAGMENT (32x32 @ 4x) & SPOOLS (16x16 @ 4x)", fill=(255, 90, 79, 255))
    y += 20
    for i, bf in enumerate(props["beacon"]):
        x0 = 16 + i * 134
        checker_bg(d, x0, y, 128, 256, cell=16)
        contact.paste(bf.resize((128, 256), Image.Resampling.NEAREST), (x0, y), bf.resize((128, 256), Image.Resampling.NEAREST))
        d.rectangle([x0, y, x0 + 127, y + 255], outline=(72, 78, 92, 255))
        d.text((x0 + 4, y + 4), f"lit {i}" if i < 4 else "unlit", fill=(220, 230, 236, 255))

    # Scarf fragment & spools on right side
    for i, sf in enumerate(props["scarf_fragment"]):
        x0 = 700 + i * 134
        checker_bg(d, x0, y, 128, 128, cell=16)
        big = sf.resize((128, 128), Image.Resampling.NEAREST)
        contact.paste(big, (x0, y), big)
        d.rectangle([x0, y, x0 + 127, y + 127], outline=(72, 78, 92, 255))
        d.text((x0 + 4, y + 4), f"scarf {i}", fill=(255, 90, 79, 255))

    for i, tf in enumerate(props["threads_pickup"]):
        x0 = 700 + i * 74
        checker_bg(d, x0, y + 148, 64, 64, cell=8)
        big = tf.resize((64, 64), Image.Resampling.NEAREST)
        contact.paste(big, (x0, y + 148), big)
        d.rectangle([x0, y + 148, x0 + 63, y + 211], outline=(72, 78, 92, 255))
        d.text((x0 + 2, y + 216), f"thr {i}", fill=(255, 90, 79, 255))

    for i, pf in enumerate(props["pure_thread_pickup"]):
        x0 = 960 + i * 74
        checker_bg(d, x0, y + 148, 64, 64, cell=8)
        big = pf.resize((64, 64), Image.Resampling.NEAREST)
        contact.paste(big, (x0, y + 148), big)
        d.rectangle([x0, y + 148, x0 + 63, y + 211], outline=(72, 78, 92, 255))
        d.text((x0 + 2, y + 216), f"pure {i}", fill=(255, 211, 107, 255))

    # Row B: Tunnel Mouth (64x64 @ 4x = 256x256)
    y += 276
    d.text((16, y), "BLIGHT ARTERY TUNNEL MOUTH (64x64 @ 4x: active 0-3, purified 4)", fill=(201, 90, 214, 255))
    y += 20
    for i, tf in enumerate(props["tunnel_mouth"]):
        x0 = 16 + i * 264
        checker_bg(d, x0, y, 256, 256, cell=16)
        big = tf.resize((256, 256), Image.Resampling.NEAREST)
        contact.paste(big, (x0, y), big)
        d.rectangle([x0, y, x0 + 255, y + 255], outline=(72, 78, 92, 255))
        d.text((x0 + 6, y + 4), f"active {i}" if i < 4 else "purified", fill=(255, 110, 242, 255) if i < 4 else (222, 192, 128, 255))

    # Row C: Resource Nodes (3x3 @ 4x) + Traps (32x32 @ 4x)
    y += 274
    d.text((16, y), "RESOURCE NODES (32x32 @ 4x: scrap / wood / rubble)", fill=(235, 200, 106, 255))
    d.text((430, y), "TRAPS (32x32 @ 4x: trap_vine / trap_glass / trap_noise)", fill=(106, 214, 204, 255))
    y += 20
    for r_idx, r_name in enumerate(["scrap", "wood", "rubble"]):
        for c_idx, nf in enumerate(props["resource_nodes"][r_name]):
            x0 = 16 + c_idx * 132
            y0 = y + r_idx * 132
            checker_bg(d, x0, y0, 128, 128, cell=16)
            big = nf.resize((128, 128), Image.Resampling.NEAREST)
            contact.paste(big, (x0, y0), big)
            d.rectangle([x0, y0, x0 + 127, y0 + 127], outline=(72, 78, 92, 255))
            d.text((x0 + 4, y0 + 4), f"{r_name} {['full','half','depl'][c_idx]}", fill=(220, 230, 236, 255))

    trap_rows = [
        ("vine", traps["trap_vine"][0] + traps["trap_vine"][1]),
        ("glass", traps["trap_glass"][0] + traps["trap_glass"][1]),
        ("noise", traps["trap_noise"][0] + traps["trap_noise"][1]),
    ]
    for r_idx, (tname, seq) in enumerate(trap_rows):
        for c_idx, tf in enumerate(seq):
            x0 = 430 + c_idx * 132
            y0 = y + r_idx * 132
            checker_bg(d, x0, y0, 128, 128, cell=16)
            big = tf.resize((128, 128), Image.Resampling.NEAREST)
            contact.paste(big, (x0, y0), big)
            d.rectangle([x0, y0, x0 + 127, y0 + 127], outline=(72, 78, 92, 255))
            lbl = f"{tname} arm{c_idx}" if (c_idx < (1 if tname == 'noise' else 2)) else f"{tname} trig"
            d.text((x0 + 4, y0 + 4), lbl, fill=(158, 240, 230, 255))

    # Right bottom panel: Blight Creep & Fog 2x autotile sample grid (4x5 each at 2x = 320x400)
    d.text((1240, y - 20), "CREEP & FOG @ 2x", fill=(201, 90, 214, 255))
    creep_sheet = Image.open(os.path.join(OUT_TILES_DIR, "blight_creep.png")).convert("RGBA")
    fog_sheet = Image.open(os.path.join(OUT_TILES_DIR, "fog.png")).convert("RGBA")
    # Show 4x2 sample of creep (masks 0,1,2,3,15,16,17,18) & 4x2 fog
    sample_idx = [0, 3, 6, 15, 16, 17, 18, 19]
    for i, tid in enumerate(sample_idx):
        col = i % 2
        row = i // 2
        x0 = 1240 + col * 86
        y0 = y + row * 86
        checker_bg(d, x0, y0, 80, 80, cell=10)
        tile = creep_tiles[tid].resize((80, 80), Image.Resampling.NEAREST)
        contact.paste(tile, (x0, y0), tile)
        d.rectangle([x0, y0, x0 + 79, y0 + 79], outline=(110, 42, 134, 255))
        d.text((x0 + 3, y0 + 3), f"c{tid}", fill=(255, 208, 251, 255))

    for i, tid in enumerate([0, 3, 6, 16]):
        col = i % 2
        row = i // 2
        x0 = 1240 + col * 86
        y0 = y + 350 + row * 86
        checker_bg(d, x0, y0, 80, 80, cell=10)
        tile = fog_tiles[tid].resize((80, 80), Image.Resampling.NEAREST)
        contact.paste(tile, (x0, y0), tile)
        d.rectangle([x0, y0, x0 + 79, y0 + 79], outline=(72, 78, 92, 255))
        d.text((x0 + 3, y0 + 3), f"f{tid}", fill=(220, 230, 236, 255))

    # Resize down cleanly or keep crisp — let's trim unused bottom space
    contact = contact.crop((0, 0, W, y + 530))
    contact_path = os.path.join(PROOF_DIR, "art04_contact_4x.png")
    contact.save(contact_path)
    print(f"[proof] Saved {contact_path}")

    # ── 2. art04_preview.gif (cycling beacon, tunnel_mouth, traps, scarf/spools) ──
    pw, ph = 256, 256
    gif_w, gif_h = pw * 3, ph * 2
    panels = [
        ("HEART-BEACON (LIT)", props["beacon"][:4]),
        ("TUNNEL MOUTH (ACTIVE)", props["tunnel_mouth"][:4]),
        ("VINE SNARE (ARM -> TRIG)", traps["trap_vine"][0] + traps["trap_vine"][1]),
        ("GLASS SPIKES (SHATTER)", traps["trap_glass"][0] + traps["trap_glass"][1]),
        ("NOISEMAKER (RING)", traps["trap_noise"][0] + traps["trap_noise"][1]),
        ("SCARF FRAGMENT & SPOOLS", None),
    ]
    gif_frames = []
    for tick in range(12):
        frame = Image.new("RGBA", (gif_w, gif_h), (24, 18, 32, 255))
        gd = ImageDraw.Draw(frame)
        for pidx, (title, seq) in enumerate(panels):
            px = (pidx % 3) * pw
            py = (pidx // 3) * ph
            gd.rectangle([px + 2, py + 2, px + pw - 3, py + ph - 3], outline=(72, 78, 92, 255))
            gd.text((px + 10, py + 8), title, fill=(235, 200, 106, 255))
            if seq is not None:
                sp = seq[tick % len(seq)]
                scale = 3 if sp.height == 64 and sp.width == 32 else (3 if sp.width == 64 else 5)
                sw, sh = sp.width * scale, sp.height * scale
                big = sp.resize((sw, sh), Image.Resampling.NEAREST)
                frame.paste(big, (px + (pw - sw) // 2, py + 32 + (ph - 36 - sh) // 2), big)
            else:
                sf = props["scarf_fragment"][tick % 4].resize((128, 128), Image.Resampling.NEAREST)
                th = props["threads_pickup"][tick % 3].resize((64, 64), Image.Resampling.NEAREST)
                pu = props["pure_thread_pickup"][tick % 3].resize((64, 64), Image.Resampling.NEAREST)
                frame.paste(sf, (px + 64, py + 34), sf)
                frame.paste(th, (px + 48, py + 172), th)
                frame.paste(pu, (px + 144, py + 172), pu)
        gif_frames.append(frame.convert("P", palette=Image.Palette.ADAPTIVE))

    gif_path = os.path.join(PROOF_DIR, "art04_preview.gif")
    gif_frames[0].save(gif_path, save_all=True, append_images=gif_frames[1:], duration=150, loop=0, disposal=2)
    print(f"[proof] Saved {gif_path}")

    # ── 3. art04_map_composite_2x.png (map.png @ 2x with autotiled creep, fog, props, traps, Weaver + Sparky) ──
    map_img = Image.open("assets/tiles/map.png").convert("RGBA")
    mw, mh = map_img.size
    cx, cy = mw // 2 - 40, mh // 2 + 10
    crop_w, crop_h = 440, 280
    bg = map_img.crop((cx - crop_w // 2, cy - crop_h // 2, cx + crop_w // 2, cy + crop_h // 2))
    comp = bg.resize((crop_w * 2, crop_h * 2), Image.Resampling.NEAREST)

    # Tile grid aligned to 40px world units = 80px at 2x zoom (11 cols x 7 rows)
    cols_n, rows_n = 11, 7
    # Define a realistic Blight patch (1 = blight) and Fog border (1 = fog)
    blight_grid = np.zeros((rows_n, cols_n), dtype=int)
    blight_grid[1:6, 5:10] = 1
    blight_grid[1, 5] = 0
    blight_grid[5, 5] = 0
    blight_grid[2:5, 4] = 1

    fog_grid = np.zeros((rows_n, cols_n), dtype=int)
    fog_grid[1:7, 10] = 1
    fog_grid[5:7, 9] = 1
    fog_grid[6, 7:11] = 1

    def nesw_mask(grid, r, c):
        m = 0
        if r > 0 and grid[r - 1, c]:
            m |= 1
        if c < grid.shape[1] - 1 and grid[r, c + 1]:
            m |= 2
        if r < grid.shape[0] - 1 and grid[r + 1, c]:
            m |= 4
        if c > 0 and grid[r, c - 1]:
            m |= 8
        return m

    # Paste autotiled blight_creep
    for r in range(rows_n):
        for c in range(cols_n):
            if blight_grid[r, c]:
                m = nesw_mask(blight_grid, r, c)
                tid = (16 + ((r * 7 + c * 13) % 4)) if m == 15 else m
                tile_2x = creep_tiles[tid].resize((80, 80), Image.Resampling.NEAREST)
                comp.paste(tile_2x, (c * 80, r * 80), tile_2x)

    # Helper to paste 2x sprites with shadow
    shadow_img = Image.open("assets/sprites/fx/shadow.png").convert("RGBA")

    def paste_2x(sp, gx, gy, anchor_y=0.88, with_shadow=True):
        if with_shadow:
            sh2 = shadow_img.resize((shadow_img.width * 2, shadow_img.height * 2), Image.Resampling.NEAREST)
            comp.paste(sh2, (gx - sh2.width // 2, gy - sh2.height // 2), sh2)
        sp2 = sp.resize((sp.width * 2, sp.height * 2), Image.Resampling.NEAREST)
        comp.paste(sp2, (gx - sp2.width // 2, gy - int(sp2.height * anchor_y)), sp2)

    # Tunnel mouths (active on blight, purified near human zone)
    paste_2x(props["tunnel_mouth"][2], 620, 260, anchor_y=0.55, with_shadow=False)
    paste_2x(props["tunnel_mouth"][4], 270, 390, anchor_y=0.55, with_shadow=False)

    # Lit & unlit beacons
    paste_2x(props["beacon"][2], 210, 250, anchor_y=0.94)
    paste_2x(props["beacon"][4], 430, 440, anchor_y=0.94)

    # Resource nodes (scrap, wood, rubble full)
    paste_2x(props["resource_nodes"]["scrap"][0], 115, 220)
    paste_2x(props["resource_nodes"]["wood"][0], 150, 420)
    paste_2x(props["resource_nodes"]["rubble"][0], 350, 195)

    # Traps (vine, glass, noise)
    paste_2x(traps["trap_vine"][0][0], 370, 330, with_shadow=False)
    paste_2x(traps["trap_glass"][0][1], 450, 250, with_shadow=False)
    paste_2x(traps["trap_noise"][1][1], 485, 365, with_shadow=False)

    # Scarf fragment & spools
    paste_2x(props["scarf_fragment"][1], 530, 210, anchor_y=0.5)
    paste_2x(props["threads_pickup"][1], 320, 290, anchor_y=0.7)
    paste_2x(props["pure_thread_pickup"][2], 555, 315, anchor_y=0.7)

    # Weaver + Sparky for scale reference
    weaver_walk = Image.open("assets/sprites/weaver/weaver_walk.png").convert("RGBA")
    weaver_e = weaver_walk.crop((0, 128, 64, 192))
    sparky = Image.open("assets/sprites/sparky/sparky.png").convert("RGBA")
    sparky_e = sparky.crop((0, 32, 32, 64))
    paste_2x(weaver_e, 260, 295, anchor_y=0.90)
    paste_2x(sparky_e, 210, 315, anchor_y=0.88)

    # Paste autotiled fog over border edges
    for r in range(rows_n):
        for c in range(cols_n):
            if fog_grid[r, c]:
                m = nesw_mask(fog_grid, r, c)
                tid = 16 if m == 15 else m
                ftile_2x = fog_tiles[tid].resize((80, 80), Image.Resampling.NEAREST)
                comp.paste(ftile_2x, (c * 80, r * 80), ftile_2x)

    dc = ImageDraw.Draw(comp)
    dc.rectangle([16, 12, comp.width - 16, 44], fill=(18, 12, 24, 225), outline=(166, 122, 56, 255))
    dc.text(
        (26, 22),
        "ART-04 IN-GAME COMPOSITE · map.png @ 2x · Autotiled Blight Creep + Fog · Beacons, Tunnel Mouths, Nodes, Traps & Scarf/Spools",
        fill=(235, 200, 106, 255),
    )

    comp_path = os.path.join(PROOF_DIR, "art04_map_composite_2x.png")
    comp.save(comp_path)
    print(f"[proof] Saved {comp_path}")


def main():
    shutil.rmtree(FRAMES_ROOT, ignore_errors=True)
    os.makedirs(FRAMES_ROOT, exist_ok=True)
    os.makedirs(OUT_PROPS_DIR, exist_ok=True)
    os.makedirs(OUT_TILES_DIR, exist_ok=True)

    print("[ART-04] Building props, tunnel mouths, resource nodes, scarf fragment & spools...")
    props = build_props_from_raw()

    print("[ART-04] Building traps (vine, glass, noise) & extracting Blight creep mats...")
    traps = build_traps_from_raw()

    print("[ART-04] Building 40x40 autotiled blight_creep.png & fog.png...")
    creep_tiles = build_blight_creep_tiles(traps["creep_raw_items"])
    fog_tiles = build_fog_tiles()

    print("[ART-04] Building Visual Proof Card artifacts...")
    build_proof_artifacts(props, traps, creep_tiles, fog_tiles)
    print("[ART-04] Complete!")


if __name__ == "__main__":
    main()
