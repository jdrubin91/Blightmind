#!/usr/bin/env python3
"""
ART-05: Build Hollow Haven Base & Blight Night Threats in Palette v2.

Generates (preserving 100% HeartStone.ts & FortificationEntity.ts frame indexing):
  - assets/sprites/props/heart_stone.png + .json      (144x48,  48x48, 3x1: healthy, damaged, shattered)
  - assets/sprites/props/heart_stone_glow.png         (48x48,   concentric cream-teal additive halo, 0/255 alpha)
  - assets/sprites/props/fortifications.png + .json   (120x160, 40x40, 3x4: pit 0..1, sentry_base 2..4, spike_pit 5..7, wall 8..10, slot 11 dup wall crumbled)
  - assets/sprites/props/turret_head.png + .json      (256x32,  32x32, 8x1: 0=E, 1=NE, 2=N, 3=NW, 4=W, 5=SW, 6=S, 7=SE)
  - assets/sprites/fx/turret_bolt.png                 (8x8,     crisp glowing amber-gold bolt)
  - assets/sprites/enemies/horde.png + .json          (256x512, 64x64, 4x8: PLAYER_DIRECTIONS via D4-rev, ~48px)
  - assets/sprites/enemies/signal_alpha.png + .json   (256x512, 64x64, 4x8: PLAYER_DIRECTIONS via D4-rev, ~55px)

Outputs QA-checked frame directories under assets/_raw/art05/frames/
and Visual Proof Card artifacts under assets/style/proofs/art05/.
"""

import json
import os
import shutil
import sys
from collections import deque

import numpy as np
from PIL import Image, ImageDraw, ImageOps

sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from build_art04_world import (
    C_ASH_DARK,
    C_ASH_DEEP,
    C_ASH_LIGHT,
    C_ASH_MID,
    C_ASH_PALE,
    C_BLIGHT_0,
    C_BLIGHT_1,
    C_BLIGHT_2,
    C_BLIGHT_3,
    C_BLIGHT_4,
    C_BLIGHT_5,
    C_BLIGHT_GLOW,
    C_BLIGHT_HOT,
    C_BRASS_0,
    C_BRASS_1,
    C_BRASS_2,
    C_BRASS_3,
    C_BRASS_4,
    C_BRASS_5,
    C_CYAN_0,
    C_CYAN_1,
    C_CYAN_2,
    C_EMBER_BRIGHT,
    C_EMBER_CORE,
    C_EMBER_DEEP,
    C_EMBER_MID,
    C_EMBER_WHITE,
    C_OUTLINE,
    C_PURE_WHITE,
    C_SAND_0,
    C_SAND_1,
    C_SAND_2,
    C_SCARF_BRIGHT,
    C_SCARF_DEEP,
    C_SCARF_MID,
    C_SHADOW_CORE,
    C_STEEL_0,
    C_STEEL_1,
    C_TEAL_0,
    C_TEAL_1,
    C_TEAL_2,
    C_TEAL_3,
    C_WHITE_ASH,
    C_WOOD_0,
    C_WOOD_1,
    C_WOOD_2,
    C_WOOD_3,
    C_WOOD_4,
    checker_bg,
    cleanup_outline,
    find_bands_1d,
    make_palette_subset,
    remove_green_cell,
    remove_magenta_cell,
)
from build_enemies_v2 import (
    cleanup_enemy_outline,
    place_in_64,
    smart_downsample_alpha,
)
from build_weaver_v2 import (
    DIR_TO_CARDINAL,
    PLAYER_DIRECTIONS,
    align_row_centroids,
    smart_downsample,
)
from pack_sheet import pack_sheet
from palette_quantize import quantize_image
from process_sheet import get_alpha_bbox
from qa_sheet import qa_sheet

PALETTE_PATH = "assets/palette/blightmind_v2.png"
RAW_FORTS_PATH = "assets/_raw/art05/forts_raw.png"
RAW_HORDE_PATH = "assets/_raw/art05/horde_raw.png"
FRAMES_ROOT = "assets/_raw/art05/frames"
OUT_PROPS_DIR = "assets/sprites/props"
OUT_FX_DIR = "assets/sprites/fx"
OUT_ENEMIES_DIR = "assets/sprites/enemies"
PROOF_DIR = "assets/style/proofs/art05"

FORBIDDEN_SCARF_REDS = [C_SCARF_DEEP, C_SCARF_MID, C_SCARF_BRIGHT]


def slice_row_items_gap(rgb_arr, y0, y1, bg_mode, min_gap=4):
    """Slice a horizontal band into individual item crops with 4px margin."""
    h, w, _ = rgb_arr.shape
    sub = rgb_arr[y0:y1].astype(np.int32)
    if bg_mode == "magenta":
        fg = ~((sub[..., 0] > 180) & (sub[..., 2] > 180) & (sub[..., 1] < 90))
    else:
        max_rb = np.maximum(sub[..., 0], sub[..., 2])
        fg = ~(
            (sub[..., 1] > 175)
            & (sub[..., 0] < 105)
            & (sub[..., 2] < 105)
            & (sub[..., 1] - max_rb > 90)
        )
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


def place_in_frame(cropped, fw, fh, cx=None, baseline_y=None, pad=2):
    w, h = cropped.size
    if cx is None:
        cx = fw // 2
    if baseline_y is None:
        baseline_y = fh - pad
    px = max(pad, min(fw - pad - w, int(round(cx - w / 2.0))))
    py = max(pad, min(fh - pad - h, int(round(baseline_y - h))))
    frame = Image.new("RGBA", (fw, fh), (0, 0, 0, 0))
    frame.paste(cropped, (px, py), cropped)
    return frame


def align_centroids(frames, target_cx=None, pad=2):
    if not frames:
        return frames
    fw, fh = frames[0].size
    cxs = []
    for f in frames:
        arr = np.array(f)
        ys, xs = np.where(arr[..., 3] > 0)
        cxs.append(float(np.mean(xs)) if len(xs) else fw / 2.0)
    ref_cx = float(np.mean(cxs)) if target_cx is None else target_cx
    out = []
    for f, cx in zip(frames, cxs):
        shift = int(round(ref_cx - cx))
        if abs(shift) <= 0:
            out.append(f)
            continue
        arr = np.array(f)
        ys, xs = np.where(arr[..., 3] > 0)
        if len(xs):
            shift = max(pad - int(xs.min()), min((fw - 1 - pad) - int(xs.max()), shift))
        nf = Image.new("RGBA", (fw, fh), (0, 0, 0, 0))
        nf.paste(f, (shift, 0), f)
        out.append(nf)
    return out


def verify_no_forbidden_colors(path, forbidden_list, label):
    arr = np.array(Image.open(path).convert("RGBA"))
    a = arr[..., 3] > 0
    for fc in forbidden_list:
        cnt = int(np.sum(a & np.all(arr[..., :3] == fc, axis=-1)))
        if cnt > 0:
            raise RuntimeError(f"{label} ({path}) contains {cnt} forbidden scarf-red pixels {fc}")


def save_frames_dir(rows_dict, out_dir):
    shutil.rmtree(out_dir, ignore_errors=True)
    for rname, flist in rows_dict.items():
        rdir = os.path.join(out_dir, rname)
        os.makedirs(rdir, exist_ok=True)
        for idx, f in enumerate(flist):
            f.save(os.path.join(rdir, f"frame_{idx:03d}.png"))


def smart_downsample_crystal(crop_img, out_w, out_h):
    """Preserve crisp #120c18 outline, brass straps, and cream-teal crystal highlights."""
    arr = np.array(crop_img.convert("RGBA"))
    sh, sw, _ = arr.shape
    out = np.zeros((out_h, out_w, 4), dtype=np.uint8)
    for oy in range(out_h):
        y0 = int(np.floor(oy * sh / out_h))
        y1 = max(y0 + 1, int(np.ceil((oy + 1) * sh / out_h)))
        for ox in range(out_w):
            x0 = int(np.floor(ox * sw / out_w))
            x1 = max(x0 + 1, int(np.ceil((ox + 1) * sw / out_w)))
            patch = arr[y0:y1, x0:x1]
            alpha = patch[..., 3] > 0
            if np.mean(alpha) < 0.36:
                continue
            opaque_px = patch[alpha][:, :3]
            r = opaque_px[:, 0].astype(np.float32)
            g = opaque_px[:, 1].astype(np.float32)
            b = opaque_px[:, 2].astype(np.float32)
            lum = 0.299 * r + 0.587 * g + 0.114 * b
            is_glow = (lum > 185) | ((g > 155) & (b > 155) & (r < 210))
            if np.mean(is_glow) >= 0.28:
                gp = opaque_px[is_glow]
                out[oy, ox, :3] = gp[np.argmax(lum[is_glow])]
                out[oy, ox, 3] = 255
            elif np.mean(lum < 44) >= 0.32:
                out[oy, ox, :3] = opaque_px[np.argmin(lum)]
                out[oy, ox, 3] = 255
            else:
                non_dark = opaque_px[lum >= 44] if np.any(lum >= 44) else opaque_px
                med = np.median(non_dark, axis=0)
                dists = np.sum((non_dark.astype(np.float32) - med) ** 2, axis=1)
                out[oy, ox, :3] = non_dark[np.argmin(dists)]
                out[oy, ox, 3] = 255
    return Image.fromarray(out)


# ─────────────────────────────────────────────────────────────────────────────
# 1. HEART-STONE & ADDITIVE GLOW + FORTIFICATIONS + TURRET HEAD + TURRET BOLT
# ─────────────────────────────────────────────────────────────────────────────


def make_damaged_pit(pit_img):
    """Damaged pit: cracked planks, splintered top rail, wider dark breach."""
    arr = np.array(pit_img.convert("RGBA")).copy()
    h, w, _ = arr.shape
    a = arr[..., 3] > 0
    ys, xs = np.where(a)
    y0, y1 = int(ys.min()), int(ys.max())
    x0, x1 = int(xs.min()), int(xs.max())
    cx = (x0 + x1) // 2
    cy = (y0 + y1) // 2

    # Darken upper-right rim wood toward soot/charred timber
    for y in range(y0, y1 + 1):
        for x in range(cx, x1 + 1):
            if arr[y, x, 3] > 0 and tuple(arr[y, x, :3]) in (C_WOOD_4, C_SAND_0, C_WOOD_3):
                if (x + y) % 3 == 0:
                    arr[y, x, :3] = C_WOOD_1

    # Carve diagonal crack/snap on upper-right plank & bottom-left corner
    for dx, dy in [(-2, -7), (-1, -6), (0, -5), (1, -4), (6, -6), (7, -5), (8, -4)]:
        px, py = cx + dx, cy + dy
        if 2 <= px < w - 2 and 2 <= py < h - 2 and arr[py, px, 3] > 0:
            arr[py, px, :3] = C_SHADOW_CORE
    # Snap a gap out of the right-side plank edge
    for py in range(cy - 3, cy + 2):
        for px in range(x1 - 3, x1 + 1):
            if 2 <= px < w - 2 and 2 <= py < h - 2:
                if px >= x1 - 1:
                    arr[py, px] = [0, 0, 0, 0]
                elif arr[py, px, 3] > 0:
                    arr[py, px, :3] = C_OUTLINE
    # Add splinter pixel inside dark pit
    if 2 <= cx + 3 < w - 2 and 2 <= cy + 1 < h - 2:
        arr[cy + 1, cx + 2, :3] = C_WOOD_3
        arr[cy + 1, cx + 2, 3] = 255
        arr[cy + 1, cx + 3, :3] = C_WOOD_2
        arr[cy + 1, cx + 3, 3] = 255
    return cleanup_outline(Image.fromarray(arr), lum_thresh=42)


def make_damaged_sentry_base(sb_img, state):
    """State 1 = cracked plate + chipped brass; State 2 = sooted/crumbled pedestal."""
    arr = np.array(sb_img.convert("RGBA")).copy()
    h, w, _ = arr.shape
    a = arr[..., 3] > 0
    ys, xs = np.where(a)
    y0, y1 = int(ys.min()), int(ys.max())
    x0, x1 = int(xs.min()), int(xs.max())
    cx = (x0 + x1) // 2
    cy = (y0 + y1) // 2

    if state == 1:
        # Jagged diagonal crack across steel baseplate & right gear collar
        crack_pts = [
            (cx + 2, y0 + 4),
            (cx + 3, y0 + 5),
            (cx + 4, y0 + 6),
            (cx + 5, y0 + 8),
            (cx + 6, y0 + 10),
            (cx + 7, y0 + 12),
            (cx + 8, y0 + 14),
            (cx + 9, y0 + 16),
            (cx + 10, y0 + 18),
            (cx + 11, y0 + 20),
            (cx - 8, cy + 3),
            (cx - 7, cy + 4),
            (cx - 6, cy + 5),
            (cx - 5, cy + 6),
        ]
        for px, py in crack_pts:
            if 2 <= px < w - 2 and 2 <= py < h - 2 and arr[py, px, 3] > 0:
                arr[py, px, :3] = C_OUTLINE
        # Soot smudges on brass rim
        for dy in range(-5, 6):
            for dx in range(-6, 7):
                px, py = cx + dx, cy + dy
                if 2 <= px < w - 2 and 2 <= py < h - 2 and arr[py, px, 3] > 0:
                    if (dx * 3 + dy * 5) % 7 == 0 and tuple(arr[py, px, :3]) in (C_BRASS_4, C_BRASS_5):
                        arr[py, px, :3] = C_BRASS_2
    else:
        # Crumbled/sooted pedestal: darken brass, chip top-right gear housing, crack steel corners
        for y in range(y0, y1 + 1):
            for x in range(x0, x1 + 1):
                if arr[y, x, 3] == 0:
                    continue
                col = tuple(arr[y, x, :3])
                if col == C_BRASS_5:
                    arr[y, x, :3] = C_BRASS_2
                elif col == C_BRASS_4:
                    arr[y, x, :3] = C_BRASS_1
                elif col == C_BRASS_3:
                    arr[y, x, :3] = C_BRASS_0
                elif col == C_STEEL_1:
                    arr[y, x, :3] = C_ASH_MID
                elif col == C_STEEL_0:
                    arr[y, x, :3] = C_ASH_DARK
        # Chip away top-right corner of gear ring & baseplate notch
        for py in range(y0, y0 + 8):
            for px in range(cx + 3, x1 + 1):
                if 2 <= px < w - 2 and 2 <= py < h - 2 and arr[py, px, 3] > 0:
                    if px + (y0 + 7 - py) > cx + 10:
                        arr[py, px] = [0, 0, 0, 0]
        # Deep fracture cross across center
        for d in range(-7, 8):
            for ox, oy in [(d, d // 2), (d, -d // 2 + 2)]:
                px, py = cx + ox, cy + oy
                if 2 <= px < w - 2 and 2 <= py < h - 2 and arr[py, px, 3] > 0:
                    arr[py, px, :3] = C_SHADOW_CORE
    return cleanup_outline(Image.fromarray(arr), lum_thresh=45)


def make_damaged_spike_pit(sp_img, state):
    """State 1 = bent/chipped spikes + soot; State 2 = half spikes sheared off + broken frame."""
    arr = np.array(sp_img.convert("RGBA")).copy()
    h, w, _ = arr.shape
    a = arr[..., 3] > 0
    ys, xs = np.where(a)
    y0, y1 = int(ys.min()), int(ys.max())
    x0, x1 = int(xs.min()), int(xs.max())
    cx = (x0 + x1) // 2

    if state == 1:
        # Dull bright spike tips on right half & add soot/cracks
        for y in range(y0, y1 + 1):
            for x in range(cx - 1, x1 + 1):
                if arr[y, x, 3] == 0:
                    continue
                col = tuple(arr[y, x, :3])
                if col in (C_PURE_WHITE, C_WHITE_ASH) and y < y0 + 10:
                    arr[y, x] = [0, 0, 0, 0]  # snapped tips
                elif col in (C_STEEL_1, C_ASH_PALE) and (x + y) % 2 == 0:
                    arr[y, x, :3] = C_ASH_MID
        for d in range(4, 12):
            if 2 <= x0 + d < w - 2 and 2 <= y1 - d // 2 < h - 2:
                arr[y1 - d // 2, x0 + d, :3] = C_OUTLINE
    else:
        # Crumbled: shear upper spike tips across entire pit, darken wood & steel
        for y in range(y0, y0 + 11):
            for x in range(x0, x1 + 1):
                if arr[y, x, 3] == 0:
                    continue
                col = tuple(arr[y, x, :3])
                if col in (C_PURE_WHITE, C_WHITE_ASH, C_ASH_PALE, C_STEEL_1, C_STEEL_0) and y < y0 + 9:
                    arr[y, x] = [0, 0, 0, 0]
        for y in range(y0, y1 + 1):
            for x in range(x0, x1 + 1):
                if arr[y, x, 3] == 0:
                    continue
                col = tuple(arr[y, x, :3])
                if col in (C_PURE_WHITE, C_WHITE_ASH):
                    arr[y, x, :3] = C_ASH_LIGHT
                elif col == C_STEEL_1:
                    arr[y, x, :3] = C_ASH_MID
                elif col in (C_WOOD_4, C_WOOD_3):
                    arr[y, x, :3] = C_WOOD_1
        # Breach right frame rail
        for py in range(y0 + 10, y0 + 16):
            for px in range(x1 - 3, x1 + 1):
                if 2 <= px < w - 2 and 2 <= py < h - 2:
                    arr[py, px] = [0, 0, 0, 0]
    return cleanup_outline(Image.fromarray(arr), lum_thresh=45)


def make_damaged_wall(wall_img, state):
    """State 1 = breached sandbags + dented metal; State 2 = half-height collapsed rubble mound."""
    arr = np.array(wall_img.convert("RGBA")).copy()
    h, w, _ = arr.shape
    a = arr[..., 3] > 0
    ys, xs = np.where(a)
    y0, y1 = int(ys.min()), int(ys.max())
    x0, x1 = int(xs.min()), int(xs.max())
    cx = (x0 + x1) // 2

    if state == 1:
        # Breach notch in upper-right sandbag + metal face
        for py in range(y0, y0 + 10):
            for px in range(cx + 1, cx + 10):
                dist = abs(px - (cx + 5)) + (py - y0) * 0.65
                if dist < 5.5 and 2 <= px < w - 2 and 2 <= py < h - 2:
                    arr[py, px] = [0, 0, 0, 0]
        # Darken scorch & jagged fractures
        for dy in range(4, 18):
            px = cx + 4 + ((dy * 3) % 3 - 1)
            py = y0 + dy
            if 2 <= px < w - 2 and 2 <= py < h - 2 and arr[py, px, 3] > 0:
                arr[py, px, :3] = C_OUTLINE
        for y in range(y0, y1 + 1):
            for x in range(cx, x1 + 1):
                if arr[y, x, 3] > 0 and tuple(arr[y, x, :3]) in (C_SAND_2, C_SAND_1):
                    arr[y, x, :3] = C_WOOD_3
    else:
        # Crumbled: collapse top half into rugged rubble mound (~52% height, same bottom baseline)
        keep_top = y0 + int((y1 - y0) * 0.44)
        for y in range(y0, y1 + 1):
            for x in range(x0, x1 + 1):
                if arr[y, x, 3] == 0:
                    continue
                # Jagged rubble ridge profile
                ridge = keep_top + int(3 * np.sin((x - x0) * 0.45) + 2 * np.cos((x - x0) * 0.9))
                if y < ridge:
                    arr[y, x] = [0, 0, 0, 0]
                else:
                    col = tuple(arr[y, x, :3])
                    if col in (C_SAND_2, C_SAND_1):
                        arr[y, x, :3] = C_WOOD_2
                    elif col == C_STEEL_1:
                        arr[y, x, :3] = C_ASH_MID
                    if y <= ridge + 1:
                        arr[y, x, :3] = C_OUTLINE
    return cleanup_outline(Image.fromarray(arr), lum_thresh=45)


def build_heart_stone_glow():
    """Build 48x48 Palette v2 crisp concentric cream-teal additive halo (0/255 alpha, zero purple fringe)."""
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
    bayer = np.tile(bayer4, (12, 12))

    yy, xx = np.mgrid[0:48, 0:48].astype(np.float32)
    dist = np.sqrt((xx - 23.5) ** 2 + (yy - 22.5) ** 2)

    arr = np.zeros((48, 48, 4), dtype=np.uint8)
    # Concentric Palette v2 cream-teal rings with dithered outer fade (strictly 0/255 alpha)
    rings = [
        (3.6, C_PURE_WHITE),
        (6.4, C_CYAN_2),
        (9.6, C_CYAN_1),
        (12.8, C_CYAN_0),
        (15.6, C_TEAL_3),
        (17.8, C_TEAL_2),
    ]
    for y in range(48):
        for x in range(48):
            d = dist[y, x]
            if d > 20.5:
                continue
            assigned = None
            for rad, col in rings:
                if d <= rad:
                    assigned = col
                    break
            if assigned is not None:
                arr[y, x, :3] = assigned
                arr[y, x, 3] = 255
            else:
                # Outer soft dithered aura using C_TEAL_1 / C_TEAL_0
                t = (20.5 - d) / (20.5 - 17.8)
                if t > bayer[y, x]:
                    arr[y, x, :3] = C_TEAL_1 if t > 0.5 else C_TEAL_0
                    arr[y, x, 3] = 255

    im = Image.fromarray(arr)
    im.save(os.path.join(OUT_PROPS_DIR, "heart_stone_glow.png"))
    save_frames_dir({"glow": [im]}, os.path.join(FRAMES_ROOT, "heart_stone_glow"))
    return im


def extract_turret_head_crop(raw_cell, crop_bottom_ratio=0.69):
    """Remove magenta bg & clip splayed tripod legs below pivot yoke so head rotates cleanly on sentry_base."""
    clean = remove_magenta_cell(raw_cell)
    bb = get_alpha_bbox(clean)
    arr = np.array(clean)
    # Cut below pivot yoke (keep gun housing + barrel + upper yoke cradle)
    cut_y = bb[1] + int(round((bb[3] - bb[1]) * crop_bottom_ratio))
    arr[cut_y:, :, :] = [0, 0, 0, 0]
    # Add clean 1px dark rim along cut underside so silhouette closes cleanly
    for x in range(bb[0], bb[2]):
        if arr[cut_y - 1, x, 3] > 0:
            arr[cut_y - 1, x, :3] = C_OUTLINE
    res = Image.fromarray(arr)
    bb2 = get_alpha_bbox(res)
    return res.crop(bb2)


def build_turret_heads(turret_raw_items, turret_rgb, turret_lab):
    """Build 8-angle turret_head.png (256x32) matching FortificationEntity.ts:
    0: E, 1: NE, 2: N, 3: NW, 4: W, 5: SW, 6: S, 7: SE.
    """
    # Extract clean gun heads (trimmed above splayed tripod legs)
    # Raw heights vary by barrel angle (E is ~104px, NE ~122px, N ~132px); scale uniformly!
    crops = [
        extract_turret_head_crop(turret_raw_items[0], crop_bottom_ratio=0.70),  # E
        extract_turret_head_crop(turret_raw_items[1], crop_bottom_ratio=0.67),  # NE
        extract_turret_head_crop(turret_raw_items[2], crop_bottom_ratio=0.66),  # N
    ]
    # Uniform scale based on E width (~26px wide inside 32x32)
    scale = 25.0 / crops[0].width
    # Guard max height <= 28 inside 32x32
    max_h = max(c.height for c in crops)
    if max_h * scale > 27.0:
        scale = 27.0 / max_h

    def proc_head(cimg):
        tw = max(4, int(round(cimg.width * scale)))
        th = max(4, int(round(cimg.height * scale)))
        ds = smart_downsample_crystal(cimg, tw, th)
        q = quantize_image(ds, turret_rgb, turret_lab)
        return cleanup_outline(q, lum_thresh=50)

    q_E = proc_head(crops[0])
    q_NE = proc_head(crops[1])
    q_N = proc_head(crops[2])

    # Place each gun head so its pivot/receiver body centers near (15.5, 16.0)
    def place_head(qimg, dx=0, dy=0):
        f = Image.new("RGBA", (32, 32), (0, 0, 0, 0))
        px = max(2, min(30 - qimg.width, 16 - qimg.width // 2 + dx))
        py = max(2, min(30 - qimg.height, 16 - qimg.height // 2 + dy))
        f.paste(qimg, (px, py), qimg)
        return f

    # In E, barrel extends right -> shift body slightly left so pivot sits near x=13..15
    f_E = place_head(q_E, dx=1, dy=0)
    # In NE, barrel extends up-right -> shift slightly down-left
    f_NE = place_head(q_NE, dx=1, dy=-1)
    # In N, barrel extends straight up -> shift down slightly so receiver sits at y=17
    f_N = place_head(q_N, dx=0, dy=-1)

    f_NW = ImageOps.mirror(f_NE)
    f_W = ImageOps.mirror(f_E)

    # For South/SE/SW, keep the upright top-lit brass housing + single teal lens from N/E
    # (no inverted double-lens!), and draw crisp downward-pointing barrels in front of the receiver!
    def build_south_turret():
        # Start from f_N housing & yoke base (y >= 11), remove upward barrel (y < 11)
        arr_n = np.array(f_N).copy()
        arr_n[:11, :] = [0, 0, 0, 0]
        # Shift housing slightly up by 3px so downward barrel fits cleanly inside y <= 29
        arr = np.zeros((32, 32, 4), dtype=np.uint8)
        arr[2:25, :] = arr_n[5:28, :]
        # Fill top cap of receiver cleanly with brass + outline
        for x in range(13, 19):
            arr[8, x, :3] = C_OUTLINE
            arr[8, x, 3] = 255
            arr[9, x, :3] = C_BRASS_4 if x < 16 else C_BRASS_3
            arr[9, x, 3] = 255
        # Draw downward-pointing steel barrel + brass muzzle ring at x=14..17, y=17..28
        barrel_rows = [
            (17, [(13, C_OUTLINE), (14, C_STEEL_1), (15, C_STEEL_1), (16, C_STEEL_0), (17, C_ASH_DEEP), (18, C_OUTLINE)]),
            (18, [(13, C_OUTLINE), (14, C_STEEL_1), (15, C_STEEL_0), (16, C_STEEL_0), (17, C_ASH_DEEP), (18, C_OUTLINE)]),
            (19, [(13, C_OUTLINE), (14, C_STEEL_1), (15, C_STEEL_0), (16, C_ASH_MID), (17, C_ASH_DEEP), (18, C_OUTLINE)]),
            (20, [(13, C_OUTLINE), (14, C_STEEL_1), (15, C_STEEL_0), (16, C_ASH_MID), (17, C_ASH_DEEP), (18, C_OUTLINE)]),
            (21, [(13, C_OUTLINE), (14, C_STEEL_0), (15, C_ASH_MID), (16, C_ASH_DARK), (17, C_ASH_DEEP), (18, C_OUTLINE)]),
            (22, [(13, C_OUTLINE), (14, C_STEEL_0), (15, C_ASH_MID), (16, C_ASH_DARK), (17, C_ASH_DEEP), (18, C_OUTLINE)]),
            (23, [(13, C_OUTLINE), (14, C_BRASS_5), (15, C_BRASS_4), (16, C_BRASS_2), (17, C_BRASS_1), (18, C_OUTLINE)]),
            (24, [(13, C_OUTLINE), (14, C_BRASS_3), (15, C_BRASS_2), (16, C_BRASS_1), (17, C_BRASS_0), (18, C_OUTLINE)]),
            (25, [(13, C_OUTLINE), (14, C_OUTLINE), (15, C_SHADOW_CORE), (16, C_SHADOW_CORE), (17, C_OUTLINE), (18, C_OUTLINE)]),
            (26, [(14, C_OUTLINE), (15, C_OUTLINE), (16, C_OUTLINE), (17, C_OUTLINE)]),
        ]
        for py, cols in barrel_rows:
            for px, col in cols:
                arr[py, px, :3] = col
                arr[py, px, 3] = 255
        return cleanup_outline(Image.fromarray(arr), lum_thresh=50)

    def build_se_turret():
        # Start from f_E upright receiver body (left/center x <= 20), drop horizontal barrel, draw SE barrel
        arr_e = np.array(f_E).copy()
        # Clear right-side horizontal barrel (x >= 19, y <= 19)
        arr_e[:20, 19:] = [0, 0, 0, 0]
        arr = np.zeros((32, 32, 4), dtype=np.uint8)
        # Shift slightly up-left so SE barrel has room down-right
        arr[2:29, 2:29] = arr_e[4:31, 4:31]
        # Close upper-right side of receiver housing
        for py in range(10, 15):
            if arr[py, 17, 3] == 0:
                arr[py, 17, :3] = C_BRASS_2
                arr[py, 17, 3] = 255
            arr[py, 18, :3] = C_OUTLINE
            arr[py, 18, 3] = 255
        # Draw crisp SE diagonal barrel from (15, 16) toward (25, 25)
        diag_steps = [
            (15, 16), (16, 17), (17, 18), (18, 19), (19, 20), (20, 21), (21, 22), (22, 23),
        ]
        for idx_s, (bx, by) in enumerate(diag_steps):
            is_muzzle = idx_s >= 6
            c_top = C_BRASS_5 if is_muzzle else C_STEEL_1
            c_mid = C_BRASS_3 if is_muzzle else C_STEEL_0
            c_bot = C_BRASS_1 if is_muzzle else C_ASH_DEEP
            # 3px thick diagonal + outline
            pts = [
                (bx + 1, by - 2, C_OUTLINE),
                (bx + 2, by - 1, C_OUTLINE),
                (bx, by - 1, c_top),
                (bx + 1, by - 1, c_top),
                (bx, by, c_mid),
                (bx + 1, by, c_mid),
                (bx - 1, by + 1, c_bot),
                (bx, by + 1, c_bot),
                (bx - 2, by + 1, C_OUTLINE),
                (bx - 1, by + 2, C_OUTLINE),
            ]
            for px, py, col in pts:
                if 2 <= px < 30 and 2 <= py < 30:
                    arr[py, px, :3] = col
                    arr[py, px, 3] = 255
        # Muzzle tip dark bore + outline
        for px, py, col in [(23, 24, C_SHADOW_CORE), (24, 24, C_OUTLINE), (23, 25, C_OUTLINE), (24, 25, C_OUTLINE), (22, 25, C_OUTLINE), (24, 23, C_OUTLINE)]:
            arr[py, px, :3] = col
            arr[py, px, 3] = 255
        return cleanup_outline(Image.fromarray(arr), lum_thresh=50)

    f_S = build_south_turret()
    f_SE = build_se_turret()
    f_SW = ImageOps.mirror(f_SE)

    # Exact FortificationEntity.ts order: 0: E, 1: NE, 2: N, 3: NW, 4: W, 5: SW, 6: S, 7: SE
    frames_8 = [f_E, f_NE, f_N, f_NW, f_W, f_SW, f_S, f_SE]
    # Note: do NOT run horizontal centroid alignment across E/W vs N/S because E barrel shifts cx right
    # and W barrel shifts cx left; keep each frame cleanly within [2..29] padding!
    return frames_8


def build_forts_and_heart_stone():
    with Image.open(RAW_FORTS_PATH) as im:
        rgb_arr = np.array(im.convert("RGB"))

    sub = rgb_arr.astype(np.int32)
    fg = ~((sub[..., 0] > 180) & (sub[..., 2] > 180) & (sub[..., 1] < 90))
    ybands = find_bands_1d(np.any(fg, axis=1), min_gap=16)
    if len(ybands) < 3:
        raise RuntimeError(f"Expected 3 rows in forts_raw.png, found {ybands}")

    row0 = slice_row_items_gap(rgb_arr, ybands[0][0], ybands[0][1], "magenta", min_gap=16)  # 3 Heart-Stones
    row1 = slice_row_items_gap(rgb_arr, ybands[1][0], ybands[1][1], "magenta", min_gap=16)  # 4 Fortifications
    row2 = slice_row_items_gap(rgb_arr, ybands[2][0], ybands[2][1], "magenta", min_gap=16)  # 3 Turrets + 1 Bolt

    # ── A. Heart-Stone (144x48, 48x48, 3x1) ──
    hs_rgb, hs_lab = make_palette_subset([
        C_SHADOW_CORE, C_OUTLINE, C_ASH_DEEP, C_ASH_DARK, C_ASH_MID, C_ASH_LIGHT, C_ASH_PALE, C_WHITE_ASH,
        C_BRASS_0, C_BRASS_1, C_BRASS_2, C_BRASS_3, C_BRASS_4, C_BRASS_5, C_STEEL_0, C_STEEL_1,
        C_WOOD_0, C_WOOD_1, C_WOOD_2,
        C_TEAL_0, C_TEAL_1, C_TEAL_2, C_TEAL_3, C_CYAN_0, C_CYAN_1, C_CYAN_2, C_PURE_WHITE,
        C_EMBER_MID, C_EMBER_BRIGHT, C_EMBER_CORE,
    ])
    hs_cleaned = [remove_magenta_cell(it) for it in row0]
    hs_bb0 = get_alpha_bbox(hs_cleaned[0])
    hs_scale = 42.0 / (hs_bb0[3] - hs_bb0[1])

    hs_frames = []
    for cl in hs_cleaned:
        bb = get_alpha_bbox(cl)
        crop = cl.crop(bb)
        tw = max(4, min(44, int(round(crop.width * hs_scale))))
        th = max(4, min(44, int(round(crop.height * hs_scale))))
        ds = smart_downsample_crystal(crop, tw, th)
        q = quantize_image(ds, hs_rgb, hs_lab)
        q = cleanup_outline(q, lum_thresh=50)
        hs_frames.append(place_in_frame(q, 48, 48, cx=24, baseline_y=45, pad=2))

    hs_frames = align_centroids(hs_frames, target_cx=23.5, pad=2)
    hs_dir = os.path.join(FRAMES_ROOT, "heart_stone")
    save_frames_dir({"states": hs_frames}, hs_dir)
    if not qa_sheet(hs_dir, palette_path=PALETTE_PATH, allow_fx=True):
        raise RuntimeError("qa_sheet failed for heart_stone")
    pack_sheet(
        hs_dir,
        os.path.join(OUT_PROPS_DIR, "heart_stone.png"),
        out_json=os.path.join(OUT_PROPS_DIR, "heart_stone.json"),
        row_order="states",
        fps=8,
    )
    verify_no_forbidden_colors(os.path.join(OUT_PROPS_DIR, "heart_stone.png"), FORBIDDEN_SCARF_REDS, "heart_stone")

    glow_im = build_heart_stone_glow()
    if not qa_sheet(os.path.join(FRAMES_ROOT, "heart_stone_glow"), palette_path=PALETTE_PATH, allow_fx=True):
        raise RuntimeError("qa_sheet failed for heart_stone_glow")

    # ── B. Fortifications (120x160, 40x40, 3x4 = 12 slots matching FortificationEntity.ts) ──
    fort_rgb, fort_lab = make_palette_subset([
        C_SHADOW_CORE, C_OUTLINE, C_ASH_DEEP, C_ASH_DARK, C_ASH_MID, C_ASH_LIGHT, C_ASH_PALE, C_WHITE_ASH,
        C_WOOD_0, C_WOOD_1, C_WOOD_2, C_WOOD_3, C_WOOD_4, C_SAND_0, C_SAND_1, C_SAND_2,
        C_BRASS_0, C_BRASS_1, C_BRASS_2, C_BRASS_3, C_BRASS_4, C_BRASS_5,
        C_STEEL_0, C_STEEL_1, C_PURE_WHITE,
        C_EMBER_DEEP, C_EMBER_MID,
    ])
    fort_cleaned = [remove_magenta_cell(it) for it in row1]  # [pit, sentry_base, spike_pit, wall]

    def proc_fort_base(cl, target_max=34):
        bb = get_alpha_bbox(cl)
        crop = cl.crop(bb)
        sc = min(target_max / crop.width, target_max / crop.height)
        tw = max(4, int(round(crop.width * sc)))
        th = max(4, int(round(crop.height * sc)))
        ds = smart_downsample(crop, tw, th, cov_thresh=0.38, dark_thresh=0.34)
        q = quantize_image(ds, fort_rgb, fort_lab)
        q = cleanup_outline(q, lum_thresh=48)
        return place_in_frame(q, 40, 40, cx=20, baseline_y=36, pad=2)

    pit_0 = proc_fort_base(fort_cleaned[0], target_max=34)
    pit_1 = make_damaged_pit(pit_0)

    sb_0 = proc_fort_base(fort_cleaned[1], target_max=34)
    sb_1 = make_damaged_sentry_base(sb_0, state=1)
    sb_2 = make_damaged_sentry_base(sb_0, state=2)

    sp_0 = proc_fort_base(fort_cleaned[2], target_max=35)
    sp_1 = make_damaged_spike_pit(sp_0, state=1)
    sp_2 = make_damaged_spike_pit(sp_0, state=2)

    wall_0 = proc_fort_base(fort_cleaned[3], target_max=34)
    wall_1 = make_damaged_wall(wall_0, state=1)
    wall_2 = make_damaged_wall(wall_0, state=2)

    pit_seq = align_centroids([pit_0, pit_1], target_cx=19.5, pad=2)
    sb_seq = align_centroids([sb_0, sb_1, sb_2], target_cx=19.5, pad=2)
    sp_seq = align_centroids([sp_0, sp_1, sp_2], target_cx=19.5, pad=2)
    wall_seq = align_centroids([wall_0, wall_1, wall_2], target_cx=19.5, pad=2)

    fort_dir = os.path.join(FRAMES_ROOT, "fortifications")
    save_frames_dir(
        {
            "pit": pit_seq,
            "sentry_base": sb_seq,
            "spike_pit": sp_seq,
            "wall": wall_seq,
        },
        fort_dir,
    )
    if not qa_sheet(fort_dir, palette_path=PALETTE_PATH, allow_fx=True):
        raise RuntimeError("qa_sheet failed for fortifications")

    # Pack linearly into 120x160 (3 cols x 4 rows) matching FortificationEntity.ts exact indices!
    slots_12 = [
        pit_seq[0],      # 0: pit intact
        pit_seq[1],      # 1: pit damaged
        sb_seq[0],       # 2: sentry_base intact
        sb_seq[1],       # 3: sentry_base damaged
        sb_seq[2],       # 4: sentry_base crumbled
        sp_seq[0],       # 5: spike_pit intact
        sp_seq[1],       # 6: spike_pit damaged
        sp_seq[2],       # 7: spike_pit crumbled
        wall_seq[0],     # 8: wall intact
        wall_seq[1],     # 9: wall damaged
        wall_seq[2],     # 10: wall crumbled
        wall_seq[2],     # 11: duplicate wall crumbled cleanly
    ]
    fort_sheet = Image.new("RGBA", (120, 160), (0, 0, 0, 0))
    for idx, f in enumerate(slots_12):
        col = idx % 3
        row = idx // 3
        fort_sheet.paste(f, (col * 40, row * 40), f)
    fort_png = os.path.join(OUT_PROPS_DIR, "fortifications.png")
    fort_json = os.path.join(OUT_PROPS_DIR, "fortifications.json")
    fort_sheet.save(fort_png)
    with open(fort_json, "w") as jf:
        json.dump(
            {
                "frameWidth": 40,
                "frameHeight": 40,
                "totalRows": 4,
                "totalCols": 3,
                "rows": ["pit", "sentry_base", "spike_pit", "wall"],
                "anims": {
                    "pit": {"start": 0, "end": 1, "frameRate": 8, "repeat": -1},
                    "sentry_base": {"start": 2, "end": 4, "frameRate": 8, "repeat": -1},
                    "spike_pit": {"start": 5, "end": 7, "frameRate": 8, "repeat": -1},
                    "wall": {"start": 8, "end": 10, "frameRate": 8, "repeat": -1},
                },
            },
            jf,
            indent=2,
        )
    verify_no_forbidden_colors(fort_png, FORBIDDEN_SCARF_REDS, "fortifications")

    # ── C. Turret Head (256x32, 32x32, 8x1) ──
    turret_rgb, turret_lab = make_palette_subset([
        C_SHADOW_CORE, C_OUTLINE, C_ASH_DEEP, C_ASH_DARK, C_ASH_MID, C_ASH_LIGHT,
        C_BRASS_0, C_BRASS_1, C_BRASS_2, C_BRASS_3, C_BRASS_4, C_BRASS_5,
        C_STEEL_0, C_STEEL_1,
        C_TEAL_0, C_TEAL_1, C_TEAL_2, C_TEAL_3, C_CYAN_0, C_CYAN_1, C_CYAN_2, C_PURE_WHITE,
    ])
    turret_heads = build_turret_heads(row2[:3], turret_rgb, turret_lab)
    th_dir = os.path.join(FRAMES_ROOT, "turret_head")
    save_frames_dir({"aim": turret_heads}, th_dir)
    # Note: turret_head frames have directional barrel extensions (E vs W), so check per-frame QA without cross-direction centroid jitter
    for idx, f in enumerate(turret_heads):
        single_dir = os.path.join(FRAMES_ROOT, "turret_head_single", f"dir_{idx}")
        os.makedirs(single_dir, exist_ok=True)
        f.save(os.path.join(single_dir, "frame_000.png"))
    if not qa_sheet(os.path.join(FRAMES_ROOT, "turret_head_single"), palette_path=PALETTE_PATH, allow_fx=True):
        raise RuntimeError("qa_sheet failed for turret_head")
    pack_sheet(
        th_dir,
        os.path.join(OUT_PROPS_DIR, "turret_head.png"),
        out_json=os.path.join(OUT_PROPS_DIR, "turret_head.json"),
        row_order="aim",
        fps=8,
    )
    verify_no_forbidden_colors(os.path.join(OUT_PROPS_DIR, "turret_head.png"), FORBIDDEN_SCARF_REDS, "turret_head")

    # ── D. Turret Bolt (8x8) ──
    bolt_rgb, bolt_lab = make_palette_subset([
        C_EMBER_DEEP, C_EMBER_MID, C_EMBER_BRIGHT, C_EMBER_CORE, C_EMBER_WHITE, C_PURE_WHITE,
    ])
    bolt_clean = remove_magenta_cell(row2[3])
    bolt_bb = get_alpha_bbox(bolt_clean)
    bolt_crop = bolt_clean.crop(bolt_bb)
    bolt_ds = smart_downsample_crystal(bolt_crop, 6, 6)
    bolt_q = quantize_image(bolt_ds, bolt_rgb, bolt_lab)
    # Crisp 6x6 glowing amber-gold orb centered in 8x8 (1px border keeps edges clear for qa_sheet)
    bolt_8 = Image.new("RGBA", (8, 8), (0, 0, 0, 0))
    bolt_8.paste(bolt_q, (1, 1), bolt_q)
    # Ensure corners of 6x6 are rounded amber orb and center 2x2 glows bright
    ba = np.array(bolt_8)
    for cy, cx in [(1, 1), (1, 6), (6, 1), (6, 6)]:
        ba[cy, cx] = [0, 0, 0, 0]
    ba[3, 3, :3] = C_EMBER_WHITE
    ba[3, 4, :3] = C_EMBER_WHITE
    ba[4, 3, :3] = C_EMBER_CORE
    ba[4, 4, :3] = C_EMBER_CORE
    bolt_8 = Image.fromarray(ba)
    bolt_8.save(os.path.join(OUT_FX_DIR, "turret_bolt.png"))
    bolt_dir = os.path.join(FRAMES_ROOT, "turret_bolt")
    save_frames_dir({"bolt": [bolt_8]}, bolt_dir)
    if not qa_sheet(bolt_dir, palette_path=PALETTE_PATH, allow_fx=True):
        raise RuntimeError("qa_sheet failed for turret_bolt")
    verify_no_forbidden_colors(os.path.join(OUT_FX_DIR, "turret_bolt.png"), FORBIDDEN_SCARF_REDS, "turret_bolt")

    return {
        "heart_stone": hs_frames,
        "heart_stone_glow": glow_im,
        "fortifications": {
            "pit": pit_seq,
            "sentry_base": sb_seq,
            "spike_pit": sp_seq,
            "wall": wall_seq,
        },
        "turret_head": turret_heads,
        "turret_bolt": bolt_8,
    }


# ─────────────────────────────────────────────────────────────────────────────
# 2. BLIGHT NIGHT HORDE & SIGNAL-ALPHA (256x512, 64x64, 4x8 via D4-rev)
# ─────────────────────────────────────────────────────────────────────────────


def clean_green_enemy_cell(cell_img):
    """Remove lime-green bg globally + edge despill so enclosed gaps between legs/arms are clean."""
    cl = remove_green_cell(cell_img, preserve_cyan_arcs=False)
    arr = np.array(cl)
    # Also remove any enclosed bright green remnants inside legs/arms
    r = arr[..., 0].astype(np.int16)
    g = arr[..., 1].astype(np.int16)
    b = arr[..., 2].astype(np.int16)
    a = arr[..., 3] > 0
    pure_green = a & (g > 140) & (g > np.maximum(r, b) + 38)
    arr[pure_green] = [0, 0, 0, 0]
    # 2 extra despill passes
    for _ in range(2):
        a = arr[..., 3] > 0
        r = arr[..., 0].astype(np.int16)
        g = arr[..., 1].astype(np.int16)
        b = arr[..., 2].astype(np.int16)
        pad_a = np.pad(a, 1, mode="constant", constant_values=False)
        touches_trans = a & (
            ~(pad_a[:-2, 1:-1] & pad_a[2:, 1:-1] & pad_a[1:-1, :-2] & pad_a[1:-1, 2:])
        )
        halo = touches_trans & (g > np.maximum(r, b) + 22)
        arr[halo] = [0, 0, 0, 0]
    return Image.fromarray(arr)


def make_shamble_cycle_from_single(base_frame, split_y_ratio=0.66, is_commander=False):
    """Build a 4-frame shambling/marching cycle from a single South or North frame."""
    arr0 = np.array(base_frame.convert("RGBA"))
    a0 = arr0[..., 3] > 0
    ys, xs = np.where(a0)
    y0, y1 = int(ys.min()), int(ys.max())
    cx = int(round(np.mean(xs)))
    split_y = y0 + int(round((y1 - y0) * split_y_ratio))

    def shift_region(src, y_start, y_end, x_start, x_end, dx, dy):
        out = src.copy()
        patch = src[y_start:y_end, x_start:x_end].copy()
        out[y_start:y_end, x_start:x_end] = [0, 0, 0, 0]
        ny0 = max(2, min(62 - (y_end - y_start), y_start + dy))
        nx0 = max(2, min(62 - (x_end - x_start), x_start + dx))
        for ry in range(y_end - y_start):
            for rx in range(x_end - x_start):
                if patch[ry, rx, 3] > 0:
                    out[ny0 + ry, nx0 + rx] = patch[ry, rx]
        return out

    # Frame 0: Neutral stride contact
    f0 = Image.fromarray(arr0)

    # Frame 1: Left foot step lift (-1px up) + torso heavy squash (+1px down)
    arr1 = arr0.copy()
    # Lift left leg region up by 1px
    leg_l = arr0[split_y:62, 2:cx].copy()
    arr1[split_y:62, 2:cx] = [0, 0, 0, 0]
    for ry in range(leg_l.shape[0]):
        for rx in range(leg_l.shape[1]):
            if leg_l[ry, rx, 3] > 0 and split_y + ry - 1 >= 2:
                arr1[split_y + ry - 1, 2 + rx] = leg_l[ry, rx]
    # Shift upper body down 1px
    upper = arr0[2:split_y, 2:62].copy()
    arr1[2:split_y, 2:62] = [0, 0, 0, 0]
    for ry in range(upper.shape[0]):
        for rx in range(upper.shape[1]):
            if upper[ry, rx, 3] > 0 and 2 + ry + 1 < 62:
                arr1[2 + ry + 1, 2 + rx] = upper[ry, rx]
    f1 = cleanup_enemy_outline(Image.fromarray(arr1))

    # Frame 2: Neutral passing with subtle 1px lean right (or pustule/core shimmer)
    arr2 = arr0.copy()
    upper2 = arr0[2:split_y, 2:62].copy()
    arr2[2:split_y, 2:62] = [0, 0, 0, 0]
    shift_x = 0 if is_commander else 1
    for ry in range(upper2.shape[0]):
        for rx in range(upper2.shape[1]):
            if upper2[ry, rx, 3] > 0 and 2 <= 2 + rx + shift_x < 62:
                arr2[2 + ry, 2 + rx + shift_x] = upper2[ry, rx]
    f2 = cleanup_enemy_outline(Image.fromarray(arr2))

    # Frame 3: Right foot step lift (-1px up) + torso heavy squash (+1px down)
    arr3 = arr0.copy()
    leg_r = arr0[split_y:62, cx:62].copy()
    arr3[split_y:62, cx:62] = [0, 0, 0, 0]
    for ry in range(leg_r.shape[0]):
        for rx in range(leg_r.shape[1]):
            if leg_r[ry, rx, 3] > 0 and split_y + ry - 1 >= 2:
                arr3[split_y + ry - 1, cx + rx] = leg_r[ry, rx]
    arr3[2:split_y, 2:62] = [0, 0, 0, 0]
    for ry in range(upper.shape[0]):
        for rx in range(upper.shape[1]):
            if upper[ry, rx, 3] > 0 and 2 + ry + 1 < 62:
                arr3[2 + ry + 1, 2 + rx] = upper[ry, rx]
    f3 = cleanup_enemy_outline(Image.fromarray(arr3))

    return [f0, f1, f2, f3]


def make_east_walk_cycle(walk1, walk2):
    """Build smooth 4-frame East walk cycle from 2 distinct raw stride poses."""
    def squash_drop(im):
        arr = np.array(im.convert("RGBA"))
        ys, _ = np.where(arr[..., 3] > 0)
        y0, y1 = int(ys.min()), int(ys.max())
        split_y = y0 + int(round((y1 - y0) * 0.72))
        out = arr.copy()
        upper = arr[2:split_y, 2:62].copy()
        out[2:split_y, 2:62] = [0, 0, 0, 0]
        for ry in range(upper.shape[0]):
            for rx in range(upper.shape[1]):
                if upper[ry, rx, 3] > 0 and 2 + ry + 1 < 62:
                    out[2 + ry + 1, 2 + rx] = upper[ry, rx]
        return cleanup_enemy_outline(Image.fromarray(out))

    return [walk1, squash_drop(walk1), walk2, squash_drop(walk2)]


def add_horde_pustule_pulse(frames):
    """Subtle bioluminescent pustule shimmer on frames 1 & 2."""
    out = []
    for idx, f in enumerate(frames):
        if idx not in (1, 2):
            out.append(f)
            continue
        arr = np.array(f).copy()
        m4 = np.all(arr[..., :3] == C_BLIGHT_4, axis=-1) & (arr[..., 3] > 0)
        m5 = np.all(arr[..., :3] == C_BLIGHT_5, axis=-1) & (arr[..., 3] > 0)
        if idx == 2:
            arr[m5, :3] = C_BLIGHT_GLOW
        else:
            arr[m4, :3] = C_BLIGHT_5
        out.append(Image.fromarray(arr))
    return out


def add_signal_alpha_crown_arcs(frames, facing):
    """Add crisp pulsing magenta signal arcs around Signal-Alpha's twin antenna horns (pad >= 2)."""
    out = []
    for idx, f in enumerate(frames):
        arr = np.array(f).copy()
        a = arr[..., 3] > 0
        # Locate brightest magenta horn tips in upper 18px of sprite
        ys, xs = np.where(a)
        if len(ys) == 0:
            out.append(f)
            continue
        y_top = int(ys.min())
        # Find bright magenta pixels near top crown (y_top .. y_top + 10)
        crown_mask = a.copy()
        crown_mask[y_top + 12 :, :] = False
        r = arr[..., 0].astype(np.int16)
        g = arr[..., 1].astype(np.int16)
        b = arr[..., 2].astype(np.int16)
        bright_mag = crown_mask & (r > 160) & (b > 170) & (g < 180)
        by, bx = np.where(bright_mag)
        if len(bx) == 0:
            out.append(f)
            continue

        cx_crown = int(round(np.mean(bx)))
        cy_crown = int(round(np.min(by))) + 3

        # Pulse horn brightness on frames 1 & 2
        if idx in (1, 2):
            m_glow = crown_mask & np.all(arr[..., :3] == C_BLIGHT_5, axis=-1)
            arr[m_glow, :3] = C_BLIGHT_GLOW
            if idx == 2:
                m_hot = crown_mask & np.all(arr[..., :3] == C_BLIGHT_GLOW, axis=-1)
                arr[m_hot, :3] = C_BLIGHT_HOT

        # Draw crisp animated 1px signal arc sparks around horns (strictly within [2..61] to preserve pad=2!)
        if facing in ("south", "north"):
            arc_sets = [
                [(cx_crown - 6, cy_crown + 1, C_BLIGHT_GLOW), (cx_crown - 5, cy_crown - 1, C_BLIGHT_HOT),
                 (cx_crown + 6, cy_crown + 2, C_BLIGHT_GLOW), (cx_crown, cy_crown + 1, C_BLIGHT_HOT)],
                [(cx_crown - 7, cy_crown - 1, C_BLIGHT_5), (cx_crown - 1, cy_crown, C_BLIGHT_HOT),
                 (cx_crown + 1, cy_crown - 1, C_BLIGHT_GLOW), (cx_crown + 6, cy_crown, C_BLIGHT_HOT)],
                [(cx_crown - 6, cy_crown + 2, C_BLIGHT_HOT), (cx_crown - 1, cy_crown + 1, C_BLIGHT_HOT),
                 (cx_crown + 1, cy_crown + 1, C_BLIGHT_HOT), (cx_crown + 7, cy_crown - 1, C_BLIGHT_GLOW),
                 (cx_crown + 5, cy_crown + 3, C_BLIGHT_5)],
                [(cx_crown - 5, cy_crown, C_BLIGHT_GLOW), (cx_crown, cy_crown + 2, C_BLIGHT_5),
                 (cx_crown + 6, cy_crown + 1, C_BLIGHT_HOT), (cx_crown + 7, cy_crown + 3, C_BLIGHT_5)],
            ]
        else:  # east
            arc_sets = [
                [(cx_crown - 4, cy_crown + 1, C_BLIGHT_GLOW), (cx_crown + 4, cy_crown, C_BLIGHT_HOT)],
                [(cx_crown - 5, cy_crown, C_BLIGHT_5), (cx_crown + 2, cy_crown - 1, C_BLIGHT_HOT), (cx_crown + 5, cy_crown + 2, C_BLIGHT_GLOW)],
                [(cx_crown - 4, cy_crown + 2, C_BLIGHT_HOT), (cx_crown + 4, cy_crown + 1, C_BLIGHT_HOT), (cx_crown + 5, cy_crown - 1, C_BLIGHT_5)],
                [(cx_crown - 3, cy_crown - 1, C_BLIGHT_GLOW), (cx_crown + 5, cy_crown + 1, C_BLIGHT_5)],
            ]

        for px, py, col in arc_sets[idx % 4]:
            if 2 <= px < 62 and max(2, y_top) <= py < 62:
                if arr[py, px, 3] == 0:
                    arr[py, px, :3] = col
                    arr[py, px, 3] = 255

        out.append(Image.fromarray(arr))
    return out


def build_horde_and_signal_alpha():
    with Image.open(RAW_HORDE_PATH) as im:
        rgb_arr = np.array(im.convert("RGB"))

    sub = rgb_arr.astype(np.int32)
    max_rb = np.maximum(sub[..., 0], sub[..., 2])
    fg = ~(
        (sub[..., 1] > 175)
        & (sub[..., 0] < 105)
        & (sub[..., 2] < 105)
        & (sub[..., 1] - max_rb > 90)
    )
    ybands = find_bands_1d(np.any(fg, axis=1), min_gap=16)
    if len(ybands) < 2:
        raise RuntimeError(f"Expected 2 rows in horde_raw.png, found {ybands}")

    horde_raw = slice_row_items_gap(rgb_arr, ybands[0][0], ybands[0][1], "green", min_gap=4)  # S, E1, E2, N
    alpha_raw = slice_row_items_gap(rgb_arr, ybands[1][0], ybands[1][1], "green", min_gap=4)  # S, E1, E2, N

    # ── A. Blight Night Horde (~48px tall) ──
    horde_rgb, horde_lab = make_palette_subset([
        C_SHADOW_CORE, C_OUTLINE, C_ASH_DEEP, C_ASH_DARK, C_ASH_MID, C_ASH_LIGHT,
        C_BLIGHT_0, C_BLIGHT_1, C_BLIGHT_2, C_BLIGHT_3, C_BLIGHT_4, C_BLIGHT_5, C_BLIGHT_GLOW,
        C_WOOD_0, C_WOOD_1, C_WOOD_2, C_WOOD_3,
        C_EMBER_DEEP, C_EMBER_MID, C_EMBER_BRIGHT, C_EMBER_CORE, C_EMBER_WHITE,
    ])
    h_cleaned = [clean_green_enemy_cell(it) for it in horde_raw]
    h_bb_s = get_alpha_bbox(h_cleaned[0])
    h_scale = 48.0 / (h_bb_s[3] - h_bb_s[1])
    h_max_raw = max(get_alpha_bbox(c)[3] - get_alpha_bbox(c)[1] for c in h_cleaned)
    if h_max_raw * h_scale > 54.0:
        h_scale = 54.0 / h_max_raw

    def proc_horde_pose(cl, cx=32):
        bb = get_alpha_bbox(cl)
        crop = cl.crop(bb)
        tw = max(4, int(round(crop.width * h_scale)))
        th = max(4, int(round(crop.height * h_scale)))
        ds = smart_downsample(crop, tw, th, cov_thresh=0.40, dark_thresh=0.34)
        q = quantize_image(ds, horde_rgb, horde_lab)
        q = cleanup_enemy_outline(q)
        return place_in_64(q, target_cx=cx, baseline_y=58, pad=2)

    h_south_0 = proc_horde_pose(h_cleaned[0], cx=32)
    h_east_1 = proc_horde_pose(h_cleaned[1], cx=33)
    h_east_2 = proc_horde_pose(h_cleaned[2], cx=33)
    h_north_0 = proc_horde_pose(h_cleaned[3], cx=32)

    h_cardinals = {
        "south": align_row_centroids(add_horde_pustule_pulse(make_shamble_cycle_from_single(h_south_0, 0.66, False)), max_offset=2.0),
        "east": align_row_centroids(add_horde_pustule_pulse(make_east_walk_cycle(h_east_1, h_east_2)), max_offset=2.0),
        "north": align_row_centroids(add_horde_pustule_pulse(make_shamble_cycle_from_single(h_north_0, 0.66, False)), max_offset=2.0),
    }
    h_rows = {dname: [ImageOps.mirror(f) if flip else f for f in h_cardinals[cdir]]
              for dname, (cdir, flip) in DIR_TO_CARDINAL.items()}

    horde_dir = os.path.join(FRAMES_ROOT, "horde")
    save_frames_dir(h_rows, horde_dir)
    if not qa_sheet(horde_dir, palette_path=PALETTE_PATH, max_height_variance=0.15, allow_fx=False):
        raise RuntimeError("qa_sheet failed for horde")
    pack_sheet(
        horde_dir,
        os.path.join(OUT_ENEMIES_DIR, "horde.png"),
        out_json=os.path.join(OUT_ENEMIES_DIR, "horde.json"),
        row_order=",".join(PLAYER_DIRECTIONS),
        fps=6,
    )
    verify_no_forbidden_colors(os.path.join(OUT_ENEMIES_DIR, "horde.png"), FORBIDDEN_SCARF_REDS, "horde")

    # ── B. Signal-Alpha Pack Commander (~55px tall) ──
    sa_rgb, sa_lab = make_palette_subset([
        C_SHADOW_CORE, C_OUTLINE, C_ASH_DEEP, C_ASH_DARK, C_ASH_MID, C_ASH_LIGHT, C_ASH_PALE,
        C_BLIGHT_0, C_BLIGHT_1, C_BLIGHT_2, C_BLIGHT_3, C_BLIGHT_4, C_BLIGHT_5, C_BLIGHT_GLOW, C_BLIGHT_HOT,
    ])
    sa_cleaned = [clean_green_enemy_cell(it) for it in alpha_raw]
    # Remove stray thin grey/white lightning arch fragments above/between twin horns in South raw before downsampling
    sa_s_arr = np.array(sa_cleaned[0]).copy()
    # Keep solid twin horns; strip thin pale-grey pixels in upper 22% where saturation is low
    h_sa = sa_s_arr.shape[0]
    top_zone = int(h_sa * 0.22)
    r_s = sa_s_arr[:top_zone, :, 0].astype(np.int16)
    g_s = sa_s_arr[:top_zone, :, 1].astype(np.int16)
    b_s = sa_s_arr[:top_zone, :, 2].astype(np.int16)
    # Lightning arcs in raw are pale grey-lavender (g_s high relative to r_s/b_s diff), whereas horns are rich magenta
    is_thin_arc = (sa_s_arr[:top_zone, :, 3] > 0) & ((np.maximum(r_s, b_s) - g_s) < 35) & (g_s > 90)
    sa_s_arr[:top_zone, :][is_thin_arc] = [0, 0, 0, 0]
    sa_cleaned[0] = Image.fromarray(sa_s_arr)
    sa_bb_s = get_alpha_bbox(sa_cleaned[0])
    sa_scale = 55.0 / (sa_bb_s[3] - sa_bb_s[1])
    sa_max_raw = max(get_alpha_bbox(c)[3] - get_alpha_bbox(c)[1] for c in sa_cleaned)
    if sa_max_raw * sa_scale > 57.0:
        sa_scale = 57.0 / sa_max_raw

    def proc_sa_pose(cl, cx=32):
        bb = get_alpha_bbox(cl)
        crop = cl.crop(bb)
        tw = max(4, int(round(crop.width * sa_scale)))
        th = max(4, int(round(crop.height * sa_scale)))
        ds = smart_downsample_alpha(crop, tw, th)
        q = quantize_image(ds, sa_rgb, sa_lab)
        q = cleanup_enemy_outline(q)
        return place_in_64(q, target_cx=cx, baseline_y=60, pad=2)

    sa_south_0 = proc_sa_pose(sa_cleaned[0], cx=32)
    sa_east_1 = proc_sa_pose(sa_cleaned[1], cx=32)
    sa_east_2 = proc_sa_pose(sa_cleaned[2], cx=32)
    sa_north_0 = proc_sa_pose(sa_cleaned[3], cx=32)

    sa_cardinals = {
        "south": align_row_centroids(
            add_signal_alpha_crown_arcs(make_shamble_cycle_from_single(sa_south_0, 0.68, True), "south"),
            max_offset=2.0,
        ),
        "east": align_row_centroids(
            add_signal_alpha_crown_arcs(make_east_walk_cycle(sa_east_1, sa_east_2), "east"),
            max_offset=2.0,
        ),
        "north": align_row_centroids(
            add_signal_alpha_crown_arcs(make_shamble_cycle_from_single(sa_north_0, 0.68, True), "north"),
            max_offset=2.0,
        ),
    }
    sa_rows = {dname: [ImageOps.mirror(f) if flip else f for f in sa_cardinals[cdir]]
               for dname, (cdir, flip) in DIR_TO_CARDINAL.items()}

    sa_dir = os.path.join(FRAMES_ROOT, "signal_alpha")
    save_frames_dir(sa_rows, sa_dir)
    if not qa_sheet(sa_dir, palette_path=PALETTE_PATH, max_height_variance=0.15, allow_fx=False):
        raise RuntimeError("qa_sheet failed for signal_alpha")
    pack_sheet(
        sa_dir,
        os.path.join(OUT_ENEMIES_DIR, "signal_alpha.png"),
        out_json=os.path.join(OUT_ENEMIES_DIR, "signal_alpha.json"),
        row_order=",".join(PLAYER_DIRECTIONS),
        fps=6,
    )
    verify_no_forbidden_colors(os.path.join(OUT_ENEMIES_DIR, "signal_alpha.png"), FORBIDDEN_SCARF_REDS, "signal_alpha")

    return h_cardinals, sa_cardinals


# ─────────────────────────────────────────────────────────────────────────────
# 3. VISUAL PROOF CARD ARTIFACTS (art05_contact_4x, art05_preview.gif, art05_map_composite_2x)
# ─────────────────────────────────────────────────────────────────────────────


def build_proof_artifacts(forts, horde_cards, sa_cards):
    os.makedirs(PROOF_DIR, exist_ok=True)

    horde_cards["west"] = [ImageOps.mirror(f) for f in horde_cards["east"]]
    sa_cards["west"] = [ImageOps.mirror(f) for f in sa_cards["east"]]

    # ── 1. art05_contact_4x.png ──
    W = 1520
    H = 2660
    contact = Image.new("RGBA", (W, H), (18, 12, 24, 255))
    d = ImageDraw.Draw(contact)
    d.text(
        (16, 12),
        "ART-05: HOLLOW HAVEN BASE & BLIGHT NIGHT THREATS (Palette v2 · 4x Contact Sheet)",
        fill=(235, 200, 106, 255),
    )

    y = 42
    # Row 1: Heart-Stone (48x48 @ 4x = 192x192) + Glow + Turret Bolt (8x8 @ 8x = 64x64)
    d.text((16, y), "HEART-STONE (48x48 @ 4x: healthy, damaged, shattered) + GLOW + TURRET BOLT (8x8 @ 8x)", fill=(158, 240, 230, 255))
    y += 20
    for i, hf in enumerate(forts["heart_stone"]):
        x0 = 16 + i * 204
        checker_bg(d, x0, y, 192, 192, cell=16)
        big = hf.resize((192, 192), Image.Resampling.NEAREST)
        contact.paste(big, (x0, y), big)
        d.rectangle([x0, y, x0 + 191, y + 191], outline=(72, 78, 92, 255))
        d.text((x0 + 6, y + 4), ["0: healthy", "1: damaged", "2: shattered"][i], fill=(220, 230, 236, 255))

    gx0 = 16 + 3 * 204 + 12
    checker_bg(d, gx0, y, 192, 192, cell=16)
    glow_4x = forts["heart_stone_glow"].resize((192, 192), Image.Resampling.NEAREST)
    contact.paste(glow_4x, (gx0, y), glow_4x)
    d.rectangle([gx0, y, gx0 + 191, y + 191], outline=(72, 78, 92, 255))
    d.text((gx0 + 6, y + 4), "heart_stone_glow", fill=(158, 240, 230, 255))

    bx0 = gx0 + 216
    checker_bg(d, bx0, y + 64, 64, 64, cell=8)
    bolt_8x = forts["turret_bolt"].resize((64, 64), Image.Resampling.NEAREST)
    contact.paste(bolt_8x, (bx0, y + 64), bolt_8x)
    d.rectangle([bx0, y + 64, bx0 + 63, y + 127], outline=(72, 78, 92, 255))
    d.text((bx0, y + 44), "turret_bolt 8x8 @8x", fill=(255, 211, 107, 255))

    # Row 2: Fortifications (40x40 @ 4x = 160x160) with exact slot indices!
    y += 210
    d.text((16, y), "FORTIFICATIONS (40x40 @ 4x · Exact FortificationEntity.ts Slots 0..11)", fill=(235, 200, 106, 255))
    y += 20
    fort_labels = [
        (0, "0: pit intact", forts["fortifications"]["pit"][0]),
        (1, "1: pit damaged", forts["fortifications"]["pit"][1]),
        (2, "2: sentry intact", forts["fortifications"]["sentry_base"][0]),
        (3, "3: sentry dmg", forts["fortifications"]["sentry_base"][1]),
        (4, "4: sentry crumb", forts["fortifications"]["sentry_base"][2]),
        (5, "5: spike intact", forts["fortifications"]["spike_pit"][0]),
        (6, "6: spike dmg", forts["fortifications"]["spike_pit"][1]),
        (7, "7: spike crumb", forts["fortifications"]["spike_pit"][2]),
        (8, "8: wall intact", forts["fortifications"]["wall"][0]),
        (9, "9: wall dmg", forts["fortifications"]["wall"][1]),
        (10, "10: wall crumb", forts["fortifications"]["wall"][2]),
    ]
    for i, (slot, lbl, sp) in enumerate(fort_labels):
        col = i % 6
        row = i // 6
        x0 = 16 + col * 172
        y0 = y + row * 172
        checker_bg(d, x0, y0, 160, 160, cell=16)
        big = sp.resize((160, 160), Image.Resampling.NEAREST)
        contact.paste(big, (x0, y0), big)
        d.rectangle([x0, y0, x0 + 159, y0 + 159], outline=(72, 78, 92, 255))
        d.text((x0 + 4, y0 + 4), lbl, fill=(220, 230, 236, 255))

    # Row 3: Turret Head (32x32 @ 4x = 128x128) + Overlaid on Sentry Base!
    y += 360
    d.text((16, y), "TURRET HEAD (32x32 @ 4x · 0:E, 1:NE, 2:N, 3:NW, 4:W, 5:SW, 6:S, 7:SE) + OVERLAID ON SENTRY_BASE", fill=(106, 214, 204, 255))
    y += 20
    th_names = ["0:E", "1:NE", "2:N", "3:NW", "4:W", "5:SW", "6:S", "7:SE"]
    for i, (tname, tf) in enumerate(zip(th_names, forts["turret_head"])):
        x0 = 16 + i * 140
        checker_bg(d, x0, y, 128, 128, cell=16)
        big = tf.resize((128, 128), Image.Resampling.NEAREST)
        contact.paste(big, (x0, y), big)
        d.rectangle([x0, y, x0 + 127, y + 127], outline=(72, 78, 92, 255))
        d.text((x0 + 4, y + 4), tname, fill=(235, 200, 106, 255))

        # Assembled sentry turret (40x40 base + 32x32 head centered)
        y_asm = y + 136
        checker_bg(d, x0, y_asm, 160, 160, cell=16)
        comp_t = forts["fortifications"]["sentry_base"][0].copy()
        comp_t.paste(tf, (4, 4), tf)
        big_asm = comp_t.resize((160, 160), Image.Resampling.NEAREST)
        contact.paste(big_asm, (x0, y_asm), big_asm)
        d.rectangle([x0, y_asm, x0 + 159, y_asm + 159], outline=(166, 122, 56, 255))
        d.text((x0 + 4, y_asm + 4), f"asm {tname}", fill=(158, 240, 230, 255))

    # Row 4: Blight Night Horde & Signal-Alpha (64x64 @ 3x = 192x192)
    y += 314
    cell = 192
    left_w = 240
    dirs = ["south", "east", "north", "west"]
    for prefix, cards in [("HORDE (48px)", horde_cards), ("SIGNAL-ALPHA (55px)", sa_cards)]:
        for dname in dirs:
            d.text((16, y + cell // 2 - 6), f"{prefix}\n{dname.upper()}", fill=(201, 90, 214, 255) if "HORDE" in prefix else (255, 110, 242, 255))
            for c_idx, f in enumerate(cards[dname]):
                x0 = left_w + c_idx * (cell + 6)
                checker_bg(d, x0, y, cell, cell, cell=16)
                big = f.resize((cell, cell), Image.Resampling.NEAREST)
                contact.paste(big, (x0, y), big)
                d.rectangle([x0, y, x0 + cell - 1, y + cell - 1], outline=(50, 54, 66, 255))
                d.text((x0 + 4, y + 4), str(c_idx), fill=(150, 145, 150, 220))
            y += cell + 8

    contact = contact.crop((0, 0, W, y + 16))
    contact_path = os.path.join(PROOF_DIR, "art05_contact_4x.png")
    contact.save(contact_path)
    print(f"[proof] Saved {contact_path}")

    # ── 2. art05_preview.gif ──
    shadow_img = Image.open("assets/sprites/fx/shadow.png").convert("RGBA")
    pw, ph = 256, 256
    gif_w, gif_h = pw * 3, ph * 2
    panels = [
        ("HEART-STONE + GLOW", None),
        ("SENTRY TURRET (8-DIR)", None),
        ("FORTIFICATIONS (STATES)", None),
        ("HORDE SOUTH SHAMBLE", horde_cards["south"]),
        ("HORDE EAST WALK", horde_cards["east"]),
        ("SIGNAL-ALPHA COMMANDER", sa_cards["south"]),
    ]
    gif_frames = []
    for tick in range(16):
        frame = Image.new("RGBA", (gif_w, gif_h), (24, 18, 32, 255))
        gd = ImageDraw.Draw(frame)
        for pidx, (title, seq) in enumerate(panels):
            px = (pidx % 3) * pw
            py = (pidx // 3) * ph
            gd.rectangle([px + 2, py + 2, px + pw - 3, py + ph - 3], outline=(72, 78, 92, 255))
            gd.text((px + 10, py + 8), title, fill=(235, 200, 106, 255))
            if pidx == 0:
                hs_idx = (tick // 5) % 3
                gl = forts["heart_stone_glow"].resize((144, 144), Image.Resampling.NEAREST)
                if hs_idx < 2:
                    frame.paste(gl, (px + (pw - 144) // 2, py + 48), gl)
                hs_sp = forts["heart_stone"][hs_idx].resize((144, 144), Image.Resampling.NEAREST)
                frame.paste(hs_sp, (px + (pw - 144) // 2, py + 52), hs_sp)
            elif pidx == 1:
                comp_t = forts["fortifications"]["sentry_base"][0].copy()
                comp_t.paste(forts["turret_head"][(tick // 2) % 8], (4, 4), forts["turret_head"][(tick // 2) % 8])
                big = comp_t.resize((160, 160), Image.Resampling.NEAREST)
                frame.paste(big, (px + (pw - 160) // 2, py + 56), big)
            elif pidx == 2:
                cycle = [
                    forts["fortifications"]["wall"][tick % 3],
                    forts["fortifications"]["spike_pit"][tick % 3],
                    forts["fortifications"]["pit"][tick % 2],
                ]
                for si, sp in enumerate(cycle):
                    big = sp.resize((80, 80), Image.Resampling.NEAREST)
                    frame.paste(big, (px + 8 + si * 82, py + 96), big)
            else:
                sp = seq[tick % len(seq)]
                comp = Image.new("RGBA", (64, 64), (0, 0, 0, 0))
                sh_w, sh_h = shadow_img.size
                comp.paste(shadow_img, (32 - sh_w // 2, 58 - sh_h // 2), shadow_img)
                comp.paste(sp, (0, 0), sp)
                big = comp.resize((192, 192), Image.Resampling.NEAREST)
                frame.paste(big, (px + (pw - 192) // 2, py + 44), big)
        gif_frames.append(frame.convert("P", palette=Image.Palette.ADAPTIVE))

    gif_path = os.path.join(PROOF_DIR, "art05_preview.gif")
    gif_frames[0].save(gif_path, save_all=True, append_images=gif_frames[1:], duration=150, loop=0, disposal=2)
    print(f"[proof] Saved {gif_path}")

    # ── 3. art05_map_composite_2x.png (Hollow Haven Siege Vignette on map.png @ 2x) ──
    map_img = Image.open("assets/tiles/map.png").convert("RGBA")
    mw, mh = map_img.size
    cx, cy = mw // 2 - 40, mh // 2 + 10
    crop_w, crop_h = 440, 280
    bg = map_img.crop((cx - crop_w // 2, cy - crop_h // 2, cx + crop_w // 2, cy + crop_h // 2))
    comp = bg.resize((crop_w * 2, crop_h * 2), Image.Resampling.NEAREST)

    # Apply subtle twilight Blight Night blue-violet tint to map background
    comp_arr = np.array(comp).astype(np.float32)
    comp_arr[..., 0] *= 0.68
    comp_arr[..., 1] *= 0.66
    comp_arr[..., 2] *= 0.86
    comp = Image.fromarray(np.clip(comp_arr, 0, 255).astype(np.uint8))

    # Add a strip of ART-04 blight_creep along east flank
    creep_sheet = Image.open("assets/sprites/tiles/blight_creep.png").convert("RGBA")
    creep_tiles = [creep_sheet.crop(((i % 4) * 40, (i // 4) * 40, (i % 4) * 40 + 40, (i // 4) * 40 + 40)) for i in range(20)]
    for r in range(1, 6):
        for c in range(7, 11):
            tid = 17 if c > 7 else (2 if r == 1 else (6 if r == 5 else 14))
            ct2 = creep_tiles[tid].resize((80, 80), Image.Resampling.NEAREST)
            comp.paste(ct2, (c * 80, r * 80), ct2)

    def paste_2x(sp, gx, gy, anchor_y=0.88, with_shadow=True):
        if with_shadow:
            sh2 = shadow_img.resize((shadow_img.width * 2, shadow_img.height * 2), Image.Resampling.NEAREST)
            comp.paste(sh2, (gx - sh2.width // 2, gy - sh2.height // 2), sh2)
        sp2 = sp.resize((sp.width * 2, sp.height * 2), Image.Resampling.NEAREST)
        comp.paste(sp2, (gx - sp2.width // 2, gy - int(sp2.height * anchor_y)), sp2)

    # Heart-Stone at Hollow Haven center (165, 290) with additive-style glow halo
    hs_x, hs_y = 165, 290
    glow_2x = forts["heart_stone_glow"].resize((96, 96), Image.Resampling.NEAREST)
    # Screen-like additive blend for glow_2x onto comp
    base_patch = np.array(comp.crop((hs_x - 48, hs_y - 68, hs_x + 48, hs_y + 28))).astype(np.int32)
    gl_arr = np.array(glow_2x).astype(np.int32)
    ga = (gl_arr[..., 3:4] > 0).astype(np.int32)
    blended = np.clip(base_patch[..., :3] + (gl_arr[..., :3] * 6 // 10) * ga, 0, 255).astype(np.uint8)
    base_patch[..., :3] = blended
    comp.paste(Image.fromarray(base_patch.astype(np.uint8)), (hs_x - 48, hs_y - 68))
    paste_2x(forts["heart_stone"][0], hs_x, hs_y, anchor_y=0.85, with_shadow=True)

    # Sentry turrets behind fortification perimeter (aiming E & SE) + fired amber bolts
    comp_turret = forts["fortifications"]["sentry_base"][0].copy()
    comp_turret.paste(forts["turret_head"][0], (4, 4), forts["turret_head"][0])
    paste_2x(comp_turret, 295, 200, anchor_y=0.5, with_shadow=False)

    comp_turret_se = forts["fortifications"]["sentry_base"][0].copy()
    comp_turret_se.paste(forts["turret_head"][7], (4, 4), forts["turret_head"][7])
    paste_2x(comp_turret_se, 295, 360, anchor_y=0.5, with_shadow=False)

    # Fortification perimeter arc (walls, spike pits, pit)
    paste_2x(forts["fortifications"]["wall"][0], 375, 200, anchor_y=0.5, with_shadow=False)
    paste_2x(forts["fortifications"]["wall"][1], 375, 280, anchor_y=0.5, with_shadow=False)
    paste_2x(forts["fortifications"]["wall"][0], 375, 360, anchor_y=0.5, with_shadow=False)

    bolt_2x = forts["turret_bolt"].resize((16, 16), Image.Resampling.NEAREST)
    comp.paste(bolt_2x, (425, 192), bolt_2x)
    comp.paste(bolt_2x, (485, 196), bolt_2x)

    # Spike pits & pit trap in front of wall
    paste_2x(forts["fortifications"]["spike_pit"][0], 455, 200, anchor_y=0.5, with_shadow=False)
    paste_2x(forts["fortifications"]["spike_pit"][1], 455, 360, anchor_y=0.5, with_shadow=False)
    paste_2x(forts["fortifications"]["pit"][0], 455, 280, anchor_y=0.5, with_shadow=False)

    # Weaver + Sparky defending inside Hollow Haven
    weaver_walk = Image.open("assets/sprites/weaver/weaver_walk.png").convert("RGBA")
    weaver_e = weaver_walk.crop((0, 128, 64, 192))
    bow_sheet = Image.open("assets/sprites/weaver/bow_overlay.png").convert("RGBA")
    bow_e_full = bow_sheet.crop((64, 0, 96, 32))
    sparky = Image.open("assets/sprites/sparky/sparky.png").convert("RGBA")
    sparky_e = sparky.crop((0, 32, 32, 64))

    paste_2x(weaver_e, 235, 300, anchor_y=0.90)
    b2 = bow_e_full.resize((64, 64), Image.Resampling.NEAREST)
    comp.paste(b2, (235 + 18 - 32, 300 - 28 - 32), b2)
    paste_2x(sparky_e, 105, 325, anchor_y=0.88)

    # Advancing Blight Night Horde (West-facing) + Signal-Alpha Pack Commander!
    paste_2x(horde_cards["west"][0], 555, 230, anchor_y=0.90)
    paste_2x(horde_cards["west"][2], 595, 355, anchor_y=0.90)
    paste_2x(horde_cards["south"][1], 695, 215, anchor_y=0.90)
    paste_2x(sa_cards["west"][2], 665, 315, anchor_y=0.90)
    paste_2x(sa_cards["south"][0], 780, 290, anchor_y=0.90)

    dc = ImageDraw.Draw(comp)
    dc.rectangle([16, 12, comp.width - 16, 44], fill=(18, 12, 24, 225), outline=(166, 122, 56, 255))
    dc.text(
        (26, 22),
        "ART-05 IN-GAME COMPOSITE · map.png @ 2x · Hollow Haven Heart-Stone, Fortifications & Turrets vs Blight Night Horde & Signal-Alpha",
        fill=(235, 200, 106, 255),
    )

    comp_path = os.path.join(PROOF_DIR, "art05_map_composite_2x.png")
    comp.save(comp_path)
    print(f"[proof] Saved {comp_path}")


def main():
    shutil.rmtree(FRAMES_ROOT, ignore_errors=True)
    os.makedirs(FRAMES_ROOT, exist_ok=True)
    os.makedirs(OUT_PROPS_DIR, exist_ok=True)
    os.makedirs(OUT_FX_DIR, exist_ok=True)
    os.makedirs(OUT_ENEMIES_DIR, exist_ok=True)

    print("[ART-05] Building Heart-Stone, Fortifications, Turret Head & Turret Bolt...")
    forts = build_forts_and_heart_stone()

    print("[ART-05] Building Blight Night Horde & Signal-Alpha (D4-rev 4-dir)...")
    horde_cards, sa_cards = build_horde_and_signal_alpha()

    print("[ART-05] Building Visual Proof Card artifacts...")
    build_proof_artifacts(forts, horde_cards, sa_cards)
    print("[ART-05] Complete!")


if __name__ == "__main__":
    main()
