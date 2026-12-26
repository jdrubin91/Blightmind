#!/usr/bin/env python3
"""
ART-06: Build Blight Artery Dungeon & Strain Heart Boss Art in Palette v2.

Generates (preserving 100% DungeonScene.ts, StrainHeartBoss.ts & AssetManifest.ts indices):
  - assets/sprites/boss/strain_heart.png   (1536x960, 192x192, 8x5: idle 6f, telegraph 4f, hurt 2f, mutate 4f, death 8f)
  - assets/sprites/boss/vessel.png         (256x64,   64x64,   4x1: dormant, active, cracked, broken)
  - assets/sprites/boss/boss_spore.png     (64x16,    16x16,   4x1: pulsing spore orb 0,1,2,1)
  - assets/sprites/boss/slam_telegraph.png (32x32,    single top-down cracked ring decal, ZERO scarf red)
  - assets/sprites/tiles/dungeon_tiles.png (256x128,  32x32,   8x4: exact dungeon_tiles.json indices 0..27)
  - assets/sprites/fx/blight_fog.png       (256x256,  seamless tileable Bayer-dithered mist, 0/255 alpha)

Outputs QA-checked frame directories under assets/_raw/art06/frames/
and Visual Proof Card artifacts under assets/style/proofs/art06/.
"""

import json
import math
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
    C_MOSS_2,
    C_MOSS_3,
    C_MOSS_4,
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
    save_frames_dir,
    verify_no_forbidden_colors,
)
from build_weaver_v2 import smart_downsample
from pack_sheet import pack_sheet
from palette_quantize import quantize_image
from process_sheet import get_alpha_bbox
from qa_sheet import qa_sheet

PALETTE_PATH = "assets/palette/blightmind_v2.png"
RAW_BOSS_PATH = "assets/_raw/art06/boss_raw.png"
RAW_DUNGEON_PATH = "assets/_raw/art06/dungeon_raw.png"
FRAMES_ROOT = "assets/_raw/art06/frames"
OUT_BOSS_DIR = "assets/sprites/boss"
OUT_TILES_DIR = "assets/sprites/tiles"
OUT_FX_DIR = "assets/sprites/fx"
PROOF_DIR = "assets/style/proofs/art06"

FORBIDDEN_SCARF_REDS = [C_SCARF_DEEP, C_SCARF_MID, C_SCARF_BRIGHT]


def slice_row_items_custom(rgb_arr, y0, y1, bg_mode, min_gap=8):
    h, w, _ = rgb_arr.shape
    sub = rgb_arr[y0:y1].astype(np.int32)
    if bg_mode == "magenta":
        fg = ~((sub[..., 0] > 180) & (sub[..., 2] > 180) & (sub[..., 1] < 90))
    else:
        max_rb = np.maximum(sub[..., 0], sub[..., 2])
        fg = ~(
            (sub[..., 1] > 170)
            & (sub[..., 0] < 115)
            & (sub[..., 2] < 115)
            & (sub[..., 1] - max_rb > 80)
        )
    xbands = find_bands_1d(np.any(fg, axis=0), min_gap=min_gap)
    items = []
    pad = 4
    cy0 = max(0, y0 - pad)
    cy1 = min(h, y1 + pad)
    for x0, x1 in xbands:
        cx0 = max(0, x0 - pad)
        cx1 = min(w, x1 + pad)
        items.append(Image.fromarray(rgb_arr[cy0:cy1, cx0:cx1]).convert("RGBA"))
    return items


def place_in_frame(cropped, fw, fh, cx=None, baseline_y=None, center_y=None, pad=2):
    w, h = cropped.size
    if cx is None:
        cx = fw / 2.0
    px = max(pad, min(fw - pad - w, int(round(cx - w / 2.0))))
    if baseline_y is not None:
        py = max(pad, min(fh - pad - h, int(round(baseline_y - h))))
    elif center_y is not None:
        py = max(pad, min(fh - pad - h, int(round(center_y - h / 2.0))))
    else:
        py = max(pad, min(fh - pad - h, (fh - h) // 2))
    frame = Image.new("RGBA", (fw, fh), (0, 0, 0, 0))
    frame.paste(cropped, (px, py), cropped)
    return frame


def align_centroids(frames, target_cx=None, pad=2):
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
        shift = max(pad - min_x, min(fw - 1 - pad - max_x, shift))
        nf = Image.new("RGBA", (fw, fh), (0, 0, 0, 0))
        nf.paste(f, (shift, 0), f)
        out.append(nf)
    return out


def pad_frame_1px(img):
    """Pad a full-bleed tile/texture with a 1px transparent margin for qa_sheet verification."""
    w, h = img.size
    out = Image.new("RGBA", (w + 2, h + 2), (0, 0, 0, 0))
    out.paste(img, (1, 1), img)
    return out


def scale_sprite_anchored(rgba_img, sx, sy, fw=192, fh=192, cx=96, baseline_y=186, pad=4):
    """Scale an already-framed sprite anchored to its bottom center."""
    bb = get_alpha_bbox(rgba_img)
    if bb is None:
        return rgba_img
    crop = rgba_img.crop(bb)
    nw = max(4, min(fw - 2 * pad, int(round((bb[2] - bb[0]) * sx))))
    nh = max(4, min(fh - 2 * pad, int(round((bb[3] - bb[1]) * sy))))
    scaled = crop.resize((nw, nh), Image.Resampling.NEAREST)
    return place_in_frame(scaled, fw, fh, cx=cx, baseline_y=baseline_y, pad=pad)


def blend_vein_highlights(base_img, tele_img, strength):
    """Blend bright glowing veins/core highlights from telegraph sprite onto base sprite."""
    b_arr = np.array(base_img).astype(np.int32)
    t_arr = np.array(tele_img).astype(np.int32)
    # Identify bright magenta/amber/white vein pixels on telegraph
    t_a = t_arr[..., 3] > 0
    lum = 0.299 * t_arr[..., 0] + 0.587 * t_arr[..., 1] + 0.114 * t_arr[..., 2]
    is_glow = t_a & ((lum > 115) | ((t_arr[..., 0] > 170) & (t_arr[..., 2] > 160)))
    mask = (b_arr[..., 3] > 0) & is_glow
    out = b_arr.copy()
    out[mask, :3] = np.clip(
        b_arr[mask, :3] * (1.0 - strength) + t_arr[mask, :3] * strength, 0, 255
    ).astype(np.int32)
    return Image.fromarray(out.astype(np.uint8))


def add_heart_fissures(img, color, count=2):
    """Draw organic jagged pixel-art rupture cracks masked inside the heart silhouette."""
    arr = np.array(img.convert("RGBA"))
    opaque = arr[..., 3] > 0
    out = img.copy()
    d = ImageDraw.Draw(out)
    # Organic multi-segment crack paths strictly inside the heart core
    paths = [
        [(94, 68), (91, 76), (95, 84), (90, 93), (96, 102), (92, 112), (97, 122), (94, 130)],
        [(78, 82), (83, 88), (86, 94), (92, 99), (87, 107), (83, 115)],
        [(112, 80), (107, 87), (104, 95), (99, 101), (104, 109), (109, 117)],
    ]
    for pts in paths[:count]:
        for a, b in zip(pts[:-1], pts[1:]):
            d.line([a, b], fill=(*C_OUTLINE, 255), width=2)
        for a, b in zip(pts[:-1], pts[1:]):
            d.line([a, b], fill=(*color, 255), width=1)
    # Mask strictly to original heart silhouette so cracks never float in air
    new_arr = np.array(out)
    new_arr[~opaque] = [0, 0, 0, 0]
    return Image.fromarray(new_arr)


def add_mutate_tendrils(img, phase=0, bright=False):
    """Add organic curved thorny tendrils & glowing spores erupting from flanks."""
    out = img.copy()
    d = ImageDraw.Draw(out)
    tip_col = C_BLIGHT_GLOW if bright else C_BLIGHT_5
    mid_col = C_BLIGHT_3 if bright else C_BLIGHT_2
    dy = -3 if phase % 2 == 0 else 3
    curves = [
        [(50, 114), (42, 108 + dy // 2), (34, 100 + dy), (29, 92 + dy)],
        [(142, 114), (150, 108 - dy // 2), (158, 100 - dy), (163, 92 - dy)],
        [(46, 136), (36, 139 - dy // 2), (28, 144 - dy), (24, 150 - dy)],
        [(146, 136), (156, 139 + dy // 2), (164, 144 + dy), (168, 150 + dy)],
    ]
    for pts in curves:
        # Tapered dark outline
        for idx in range(len(pts) - 1):
            w = 4 if idx == 0 else (3 if idx == 1 else 2)
            d.line([pts[idx], pts[idx + 1]], fill=(*C_OUTLINE, 255), width=w)
        # Inner violet flesh + bright bioluminescent node tip
        for idx in range(len(pts) - 1):
            w = 2 if idx < 2 else 1
            d.line([pts[idx], pts[idx + 1]], fill=(*mid_col, 255), width=w)
        tx, ty = pts[-1]
        d.rectangle([tx - 1, ty - 1, tx + 1, ty + 1], fill=(*tip_col, 255))
    return out


# ─────────────────────────────────────────────────────────────────────────────
# 1. BOSS ASSETS FROM boss_raw.png
# ─────────────────────────────────────────────────────────────────────────────


def build_boss_assets():
    raw_rgb = np.array(Image.open(RAW_BOSS_PATH).convert("RGB"))
    max_rb = np.maximum(raw_rgb[..., 0].astype(np.int32), raw_rgb[..., 2].astype(np.int32))
    fg_all = ~(
        (raw_rgb[..., 1].astype(np.int32) > 170)
        & (raw_rgb[..., 0] < 115)
        & (raw_rgb[..., 2] < 115)
        & (raw_rgb[..., 1].astype(np.int32) - max_rb > 80)
    )
    ybands = find_bands_1d(np.any(fg_all, axis=1), min_gap=20)
    assert len(ybands) == 3, f"Expected 3 rows in boss_raw, got {ybands}"

    row0 = slice_row_items_custom(raw_rgb, ybands[0][0], ybands[0][1], "green", min_gap=16)
    row1 = slice_row_items_custom(raw_rgb, ybands[1][0], ybands[1][1], "green", min_gap=16)
    row2 = slice_row_items_custom(raw_rgb, ybands[2][0], ybands[2][1], "green", min_gap=12)

    assert len(row0) == 3, f"Strain Heart expected 3 poses, got {len(row0)}"
    assert len(row1) == 4, f"Vessels expected 4 states, got {len(row1)}"
    assert len(row2) == 5, f"Boss FX expected 5 items, got {len(row2)}"

    # ── A. STRAIN HEART (1536x960, 192x192, 8x5) ──
    heart_rgb, heart_lab = make_palette_subset([
        C_SHADOW_CORE, C_OUTLINE, C_ASH_DEEP, C_ASH_DARK, C_ASH_MID, C_ASH_LIGHT, C_ASH_PALE, C_WHITE_ASH,
        C_BLIGHT_0, C_BLIGHT_1, C_BLIGHT_2, C_BLIGHT_3, C_BLIGHT_4, C_BLIGHT_5, C_BLIGHT_GLOW, C_BLIGHT_HOT,
        C_EMBER_DEEP, C_EMBER_MID, C_EMBER_BRIGHT, C_EMBER_CORE, C_EMBER_WHITE,
        C_PURE_WHITE,
    ])

    cleaned_hearts = [remove_green_cell(it) for it in row0]
    h_heights = [get_alpha_bbox(c)[3] - get_alpha_bbox(c)[1] for c in cleaned_hearts]
    # Scale idle/telegraph to ~164px tall inside 192x192 (generous headroom for expand/mutate)
    base_scale = 164.0 / max(h_heights[0], h_heights[1])

    fitted_hearts = []
    for c in cleaned_hearts:
        bb = get_alpha_bbox(c)
        crop = c.crop(bb)
        tw = max(8, int(round((bb[2] - bb[0]) * base_scale)))
        th = max(8, int(round((bb[3] - bb[1]) * base_scale)))
        ds = smart_downsample(crop, tw, th, cov_thresh=0.38, dark_thresh=0.30)
        fitted_hearts.append(place_in_frame(ds, 192, 192, cx=96, baseline_y=184, pad=4))

    h_idle_raw, h_tele_raw, h_dying_raw = fitted_hearts

    def finalize_heart(img):
        q = quantize_image(img, heart_rgb, heart_lab)
        return cleanup_outline(q, lum_thresh=50)

    # Row 0: idle (6f) - rhythmic lub-dub heartbeat + subtle vein glow
    idle_scales = [(1.00, 1.00), (1.03, 1.02), (0.99, 1.01), (1.05, 0.98), (0.98, 1.02), (1.00, 1.00)]
    idle_glows = [0.00, 0.25, 0.12, 0.45, 0.18, 0.00]
    idle_frames = []
    for (sx, sy), gl in zip(idle_scales, idle_glows):
        blended = blend_vein_highlights(h_idle_raw, h_tele_raw, gl) if gl > 0 else h_idle_raw
        fr = scale_sprite_anchored(blended, sx, sy, 192, 192, cx=96, baseline_y=184, pad=4)
        idle_frames.append(finalize_heart(fr))
    idle_frames = align_centroids(idle_frames, target_cx=96.0, pad=4)

    # Row 1: telegraph (4f) - wind-up compression -> blazing magenta-amber surge
    tele_specs = [
        (0.98, 0.96, 0.35),
        (1.02, 1.02, 0.65),
        (1.05, 1.04, 0.90),
        (1.07, 1.02, 1.00),
    ]
    tele_frames = []
    for idx, (sx, sy, mix) in enumerate(tele_specs):
        blended = blend_vein_highlights(h_idle_raw if idx == 0 else h_tele_raw, h_tele_raw, mix)
        fr = scale_sprite_anchored(blended, sx, sy, 192, 192, cx=96, baseline_y=184, pad=4)
        if idx >= 2:
            d = ImageDraw.Draw(fr)
            for ox, oy in [(-32, -88), (34, -92), (0, -124), (-18, -56), (22, -60)]:
                px = 96 + ox
                py = 184 + oy
                if 6 <= px < 186 and 6 <= py < 186:
                    d.point((px, py), fill=(*C_EMBER_CORE, 255))
                    if idx == 3:
                        d.point((px + 1, py), fill=(*C_BLIGHT_HOT, 255))
        tele_frames.append(finalize_heart(fr))
    tele_frames = align_centroids(tele_frames, target_cx=96.0, pad=4)

    # Row 2: hurt (2f) - crisp recoil compression & bright shock fissure
    hurt_0 = scale_sprite_anchored(h_idle_raw, 0.94, 1.04, 192, 192, cx=96, baseline_y=184, pad=4)
    hurt_0 = add_heart_fissures(hurt_0, C_BLIGHT_HOT, count=2)
    hurt_1 = scale_sprite_anchored(blend_vein_highlights(h_idle_raw, h_tele_raw, 0.35), 1.03, 0.96, 192, 192, cx=96, baseline_y=184, pad=4)
    hurt_frames = align_centroids([finalize_heart(hurt_0), finalize_heart(hurt_1)], target_cx=96.0, pad=4)

    # Row 3: mutate (4f) - violent pulse + erupting outer tendrils
    mut_0 = add_mutate_tendrils(scale_sprite_anchored(h_idle_raw, 0.95, 1.04, 192, 192, cx=94, baseline_y=184, pad=4), phase=0, bright=False)
    mut_1 = add_mutate_tendrils(scale_sprite_anchored(h_tele_raw, 1.05, 0.97, 192, 192, cx=98, baseline_y=184, pad=4), phase=1, bright=True)
    mut_2 = add_mutate_tendrils(scale_sprite_anchored(h_tele_raw, 1.03, 1.05, 192, 192, cx=95, baseline_y=184, pad=4), phase=2, bright=True)
    mut_3 = add_mutate_tendrils(scale_sprite_anchored(blend_vein_highlights(h_idle_raw, h_tele_raw, 0.6), 1.01, 1.00, 192, 192, cx=96, baseline_y=184, pad=4), phase=3, bright=False)
    mutate_frames = align_centroids([finalize_heart(m) for m in (mut_0, mut_1, mut_2, mut_3)], target_cx=96.0, pad=4)

    # Row 4: death (8f) - telegraph swell -> cracked/dying rupture -> ash-stained collapsed cavity
    death_frames = []
    # f0: over-pressurized swell with glowing fissures
    d0 = scale_sprite_anchored(h_tele_raw, 1.06, 1.03, 192, 192, cx=96, baseline_y=184, pad=4)
    d0 = add_heart_fissures(d0, C_EMBER_WHITE, count=3)
    death_frames.append(finalize_heart(d0))

    # f1: initial rupture into cracked/dying pose with bright burst
    d1 = scale_sprite_anchored(h_dying_raw, 1.02, 1.02, 192, 192, cx=96, baseline_y=184, pad=4)
    d1 = add_heart_fissures(d1, C_BLIGHT_HOT, count=2)
    death_frames.append(finalize_heart(d1))

    # f2..f7: progressive collapse & ash-desaturation
    collapse_specs = [
        (1.00, 0.94, 0.0),
        (0.98, 0.82, 0.20),
        (0.96, 0.68, 0.42),
        (0.94, 0.54, 0.62),
        (0.92, 0.40, 0.78),
        (0.90, 0.28, 0.90),
    ]
    for step_idx, (sx, sy, ash_mix) in enumerate(collapse_specs):
        fr = scale_sprite_anchored(h_dying_raw, sx, sy, 192, 192, cx=96, baseline_y=184, pad=4)
        arr = np.array(fr).astype(np.float32)
        a = arr[..., 3] > 0
        # Shift hues toward muted ash/dark violet as organ dies
        ash_target = np.array(C_ASH_DARK, dtype=np.float32)
        arr[a, :3] = arr[a, :3] * (1.0 - ash_mix) + ash_target * ash_mix
        fr = Image.fromarray(np.clip(arr, 0, 255).astype(np.uint8))
        if step_idx < 3:
            dd = ImageDraw.Draw(fr)
            rng = np.random.default_rng(600 + step_idx)
            for _ in range(14 - step_idx * 3):
                px = int(rng.integers(56, 136))
                py = int(rng.integers(60, 178))
                col = C_ASH_PALE if step_idx > 0 else C_BLIGHT_5
                dd.rectangle([px, py, px + 1, py + 1], fill=(*col, 255))
        death_frames.append(finalize_heart(fr))
    death_frames = align_centroids(death_frames, target_cx=96.0, pad=4)

    heart_rows = {
        "idle": idle_frames,
        "telegraph": tele_frames,
        "hurt": hurt_frames,
        "mutate": mutate_frames,
        "death": death_frames,
    }
    sh_dir = os.path.join(FRAMES_ROOT, "strain_heart")
    save_frames_dir(heart_rows, sh_dir)
    if not qa_sheet(sh_dir, palette_path=PALETTE_PATH, allow_fx=True):
        raise RuntimeError("qa_sheet failed for strain_heart")

    # Pack exact 8x5 (1536x960) grid preserving strain_heart.json
    sh_sheet = Image.new("RGBA", (192 * 8, 192 * 5), (0, 0, 0, 0))
    for r_idx, r_name in enumerate(["idle", "telegraph", "hurt", "mutate", "death"]):
        for c_idx, f in enumerate(heart_rows[r_name]):
            sh_sheet.paste(f, (c_idx * 192, r_idx * 192), f)
    sh_out = os.path.join(OUT_BOSS_DIR, "strain_heart.png")
    sh_sheet.save(sh_out)
    verify_no_forbidden_colors(sh_out, FORBIDDEN_SCARF_REDS, "strain_heart")

    # ── B. SHIELD VESSELS (256x64, 64x64, 4x1) ──
    vessel_rgb, vessel_lab = make_palette_subset([
        C_SHADOW_CORE, C_OUTLINE, C_ASH_DEEP, C_ASH_DARK, C_ASH_MID, C_ASH_LIGHT, C_ASH_PALE, C_WHITE_ASH,
        C_BLIGHT_0, C_BLIGHT_1, C_BLIGHT_2, C_BLIGHT_3, C_BLIGHT_4, C_BLIGHT_5, C_BLIGHT_GLOW, C_BLIGHT_HOT,
        C_EMBER_CORE, C_EMBER_WHITE, C_PURE_WHITE,
    ])
    cleaned_vessels = [remove_green_cell(it) for it in row1]
    v_max_w = max(get_alpha_bbox(v)[2] - get_alpha_bbox(v)[0] for v in cleaned_vessels)
    v_max_h = max(get_alpha_bbox(v)[3] - get_alpha_bbox(v)[1] for v in cleaned_vessels)
    v_scale = min(56.0 / v_max_w, 54.0 / v_max_h)

    vessel_frames = []
    for idx, cv in enumerate(cleaned_vessels):
        bb = get_alpha_bbox(cv)
        crop = cv.crop(bb)
        tw = max(8, int(round((bb[2] - bb[0]) * v_scale)))
        th = max(8, int(round((bb[3] - bb[1]) * v_scale)))
        ds = smart_downsample(crop, tw, th, cov_thresh=0.36, dark_thresh=0.30)
        q = quantize_image(ds, vessel_rgb, vessel_lab)
        q = cleanup_outline(q, lum_thresh=50)
        f = place_in_frame(q, 64, 64, cx=32, baseline_y=59, pad=3)
        vessel_frames.append(f)
    vessel_frames = align_centroids(vessel_frames, target_cx=31.5, pad=3)

    v_dir = os.path.join(FRAMES_ROOT, "vessel")
    save_frames_dir({"states": vessel_frames}, v_dir)
    if not qa_sheet(v_dir, palette_path=PALETTE_PATH, allow_fx=True):
        raise RuntimeError("qa_sheet failed for vessel")

    v_sheet = Image.new("RGBA", (256, 64), (0, 0, 0, 0))
    for i, vf in enumerate(vessel_frames):
        v_sheet.paste(vf, (i * 64, 0), vf)
    v_out = os.path.join(OUT_BOSS_DIR, "vessel.png")
    v_sheet.save(v_out)
    verify_no_forbidden_colors(v_out, FORBIDDEN_SCARF_REDS, "vessel")

    # ── C. BOSS SPORE (64x16, 16x16, 4x1: frames 0, 1, 2, 1) ──
    spore_rgb, spore_lab = make_palette_subset([
        C_OUTLINE, C_BLIGHT_1, C_BLIGHT_2, C_BLIGHT_3, C_BLIGHT_4, C_BLIGHT_5, C_BLIGHT_GLOW, C_BLIGHT_HOT, C_PURE_WHITE,
    ])
    cleaned_spores = [remove_green_cell(it) for it in row2[0:3]]
    sp_max = max(
        max(get_alpha_bbox(c)[2] - get_alpha_bbox(c)[0], get_alpha_bbox(c)[3] - get_alpha_bbox(c)[1])
        for c in cleaned_spores
    )
    sp_scale = 13.0 / sp_max
    spore_3 = []
    for cs in cleaned_spores:
        bb = get_alpha_bbox(cs)
        crop = cs.crop(bb)
        tw = max(6, int(round((bb[2] - bb[0]) * sp_scale)))
        th = max(6, int(round((bb[3] - bb[1]) * sp_scale)))
        ds = smart_downsample(crop, tw, th, cov_thresh=0.38, dark_thresh=0.28)
        q = quantize_image(ds, spore_rgb, spore_lab)
        q = cleanup_outline(q, lum_thresh=48)
        spore_3.append(place_in_frame(q, 16, 16, cx=8, center_y=8, pad=1))
    spore_4 = align_centroids([spore_3[0], spore_3[1], spore_3[2], spore_3[1]], target_cx=7.5, pad=1)

    sp_dir = os.path.join(FRAMES_ROOT, "boss_spore")
    save_frames_dir({"pulse": spore_4}, sp_dir)
    if not qa_sheet(sp_dir, palette_path=PALETTE_PATH, allow_fx=True):
        raise RuntimeError("qa_sheet failed for boss_spore")
    sp_sheet = Image.new("RGBA", (64, 16), (0, 0, 0, 0))
    for i, sf in enumerate(spore_4):
        sp_sheet.paste(sf, (i * 16, 0), sf)
    sp_out = os.path.join(OUT_BOSS_DIR, "boss_spore.png")
    sp_sheet.save(sp_out)
    verify_no_forbidden_colors(sp_out, FORBIDDEN_SCARF_REDS, "boss_spore")

    # ── D. SLAM TELEGRAPH (32x32 single frame, crisp top-down cracked ring decal, NO scarf red) ──
    # Craft crisp top-down concentric rune ring inspired by boss_raw Row 2 Item 3 (100% clean transparent gaps)
    slam_rgb, slam_lab = make_palette_subset([
        C_OUTLINE, C_BLIGHT_2, C_BLIGHT_3, C_BLIGHT_4, C_BLIGHT_5, C_BLIGHT_GLOW,
        C_EMBER_DEEP, C_EMBER_MID, C_EMBER_BRIGHT, C_EMBER_CORE, C_EMBER_WHITE,
    ])
    slam_32 = Image.new("RGBA", (32, 32), (0, 0, 0, 0))
    sd = ImageDraw.Draw(slam_32)
    # 8 radial danger spikes (staying strictly inside 1..30)
    for k in range(8):
        ang = k * (math.pi / 4.0)
        x_in = int(round(15.5 + math.cos(ang) * 11.0))
        y_in = int(round(15.5 + math.sin(ang) * 11.0))
        x_tip = int(round(15.5 + math.cos(ang) * 14.2))
        y_tip = int(round(15.5 + math.sin(ang) * 14.2))
        sd.line([(x_in, y_in), (x_tip, y_tip)], fill=(*C_OUTLINE, 255), width=3)
        sd.line([(x_in, y_in), (x_tip, y_tip)], fill=(*C_EMBER_CORE, 255), width=1)
    # Outer ember danger ring
    sd.ellipse([2, 2, 29, 29], outline=(*C_OUTLINE, 255), width=3)
    sd.ellipse([3, 3, 28, 28], outline=(*C_EMBER_BRIGHT, 255), width=2)
    # Alternating glyph pips on outer ring
    for k in range(8):
        ang = k * (math.pi / 4.0) + math.pi / 8.0
        px = int(round(15.5 + math.cos(ang) * 12.2))
        py = int(round(15.5 + math.sin(ang) * 12.2))
        sd.point((px, py), fill=(*C_EMBER_WHITE, 255))
    # Inner Blight-magenta ring & crisp center crosshair fissures
    sd.ellipse([7, 7, 24, 24], outline=(*C_OUTLINE, 255), width=2)
    sd.ellipse([8, 8, 23, 23], outline=(*C_BLIGHT_GLOW, 255), width=1)
    sd.ellipse([12, 12, 19, 19], outline=(*C_EMBER_CORE, 255), width=1)
    for ang in [0.35, 1.92, 3.49, 5.06]:
        x1 = int(round(15.5 + math.cos(ang) * 4.5))
        y1 = int(round(15.5 + math.sin(ang) * 4.5))
        x2 = int(round(15.5 + math.cos(ang) * 10.5))
        y2 = int(round(15.5 + math.sin(ang) * 10.5))
        sd.line([(x1, y1), (x2, y2)], fill=(*C_EMBER_MID, 255), width=1)

    slam_32 = quantize_image(slam_32, slam_rgb, slam_lab)
    st_dir = os.path.join(FRAMES_ROOT, "slam_telegraph")
    save_frames_dir({"decal": [slam_32]}, st_dir)
    if not qa_sheet(st_dir, palette_path=PALETTE_PATH, allow_fx=True):
        raise RuntimeError("qa_sheet failed for slam_telegraph")
    st_out = os.path.join(OUT_BOSS_DIR, "slam_telegraph.png")
    slam_32.save(st_out)
    verify_no_forbidden_colors(st_out, FORBIDDEN_SCARF_REDS, "slam_telegraph")

    # ── E. RUBBLE PROP (from boss_raw Row 2 Item 4 -> 32x32 tile 27) ──
    rubble_clean = remove_green_cell(row2[4])
    r_bb = get_alpha_bbox(rubble_clean)
    r_crop = rubble_clean.crop(r_bb)
    r_scale = min(28.0 / (r_bb[2] - r_bb[0]), 26.0 / (r_bb[3] - r_bb[1]))
    r_ds = smart_downsample(
        r_crop,
        max(8, int(round((r_bb[2] - r_bb[0]) * r_scale))),
        max(8, int(round((r_bb[3] - r_bb[1]) * r_scale))),
        cov_thresh=0.38,
        dark_thresh=0.30,
    )
    rubble_rgb, rubble_lab = make_palette_subset([
        C_SHADOW_CORE, C_OUTLINE, C_ASH_DEEP, C_ASH_DARK, C_ASH_MID, C_ASH_LIGHT, C_ASH_PALE,
        C_BLIGHT_0, C_BLIGHT_1, C_BLIGHT_2, C_MOSS_2, C_MOSS_3,
    ])
    r_q = cleanup_outline(quantize_image(r_ds, rubble_rgb, rubble_lab), lum_thresh=50)
    rubble_32 = place_in_frame(r_q, 32, 32, cx=16, center_y=16, pad=2)

    return {
        "heart_rows": heart_rows,
        "vessels": vessel_frames,
        "spores": spore_4,
        "slam_telegraph": slam_32,
        "rubble_32": rubble_32,
    }


# ─────────────────────────────────────────────────────────────────────────────
# 2. DUNGEON TILESET FROM dungeon_raw.png (256x128, 32x32, 8x4, indices 0..27)
# ─────────────────────────────────────────────────────────────────────────────


def make_seamless_floor(tile_img, p_rgb, p_lab, edge_blend=5, inset=12):
    """Crop inner stone surface (dropping raw card edge bevels) -> 32x32 -> periodic wrap -> quantize."""
    w, h = tile_img.size
    sq = min(w, h)
    # Trim outer raw card bevel margins so adjacent dungeon tiles connect with zero grid seams
    inner = tile_img.crop((inset, inset, w - inset, sq - inset))
    ds = inner.resize((32, 32), Image.Resampling.BILINEAR)
    arr = np.array(ds.convert("RGBA")).astype(np.float32)
    out = arr.copy()
    for i in range(edge_blend):
        ws = (i + 1) / (edge_blend + 1)
        wo = 1.0 - ws
        opp = (32 - edge_blend + i) % 32
        out[:, i, :3] = arr[:, i, :3] * ws + arr[:, opp, :3] * wo
        out[:, 31 - i, :3] = arr[:, 31 - i, :3] * ws + arr[:, (edge_blend - 1 - i), :3] * wo
    arr2 = out.copy()
    for i in range(edge_blend):
        ws = (i + 1) / (edge_blend + 1)
        wo = 1.0 - ws
        opp = (32 - edge_blend + i) % 32
        out[i, :, :3] = arr2[i, :, :3] * ws + arr2[opp, :, :3] * wo
        out[31 - i, :, :3] = arr2[31 - i, :, :3] * ws + arr2[(edge_blend - 1 - i), :, :3] * wo
    out[..., 3] = 255.0
    return quantize_image(Image.fromarray(np.clip(out, 0, 255).astype(np.uint8)), p_rgb, p_lab)


def neutralize_scarf_reds_to_blight(img):
    """Ensure raw reddish flesh tones map into Blight violet/plum instead of Weaver scarf red."""
    arr = np.array(img.convert("RGBA"))
    r, g, b = arr[..., 0].astype(np.int16), arr[..., 1].astype(np.int16), arr[..., 2].astype(np.int16)
    red_mask = (arr[..., 3] > 0) & (r > g + 35) & (r > b + 20)
    # Shift red flesh hue slightly toward plum-violet so it never hits scarf red
    arr[red_mask, 0] = np.clip((r[red_mask] * 0.78).astype(np.int16), 0, 255).astype(np.uint8)
    arr[red_mask, 2] = np.clip((b[red_mask] + (r[red_mask] - b[red_mask]) * 0.55).astype(np.int16), 0, 255).astype(np.uint8)
    return Image.fromarray(arr)


def build_dungeon_tiles(rubble_32):
    raw_rgb = np.array(Image.open(RAW_DUNGEON_PATH).convert("RGB"))
    fg_all = ~((raw_rgb[..., 0] > 180) & (raw_rgb[..., 2] > 180) & (raw_rgb[..., 1] < 90))
    ybands = find_bands_1d(np.any(fg_all, axis=1), min_gap=15)
    assert len(ybands) == 4, f"Expected 4 rows in dungeon_raw, got {ybands}"

    r0 = slice_row_items_custom(raw_rgb, ybands[0][0], ybands[0][1], "magenta", min_gap=10)
    r1 = slice_row_items_custom(raw_rgb, ybands[1][0], ybands[1][1], "magenta", min_gap=10)
    r2 = slice_row_items_custom(raw_rgb, ybands[2][0], ybands[2][1], "magenta", min_gap=10)
    r3 = slice_row_items_custom(raw_rgb, ybands[3][0], ybands[3][1], "magenta", min_gap=10)

    assert len(r0) == 5, f"dungeon row0 expected 5, got {len(r0)}"
    assert len(r1) == 6, f"dungeon row1 expected 6, got {len(r1)}"
    assert len(r2) == 5, f"dungeon row2 expected 5, got {len(r2)}"
    assert len(r3) == 5, f"dungeon row3 expected 5, got {len(r3)}"

    # Palette subsets (strictly ZERO scarf red)
    stone_blight_rgb, stone_blight_lab = make_palette_subset([
        C_SHADOW_CORE, C_OUTLINE, C_ASH_DEEP, C_ASH_DARK, C_ASH_MID, C_ASH_LIGHT, C_ASH_PALE,
        C_BLIGHT_0, C_BLIGHT_1, C_BLIGHT_2, C_BLIGHT_3, C_BLIGHT_4, C_BLIGHT_5, C_BLIGHT_GLOW, C_BLIGHT_HOT,
    ])
    estate_rgb, estate_lab = make_palette_subset([
        C_SHADOW_CORE, C_OUTLINE, C_ASH_DEEP, C_ASH_DARK, C_ASH_MID, C_ASH_LIGHT,
        C_WOOD_0, C_WOOD_1, C_WOOD_2, C_WOOD_3, C_WOOD_4, C_SAND_0, C_SAND_1,
        C_BLIGHT_0, C_BLIGHT_1,
    ])
    mech_rgb, mech_lab = make_palette_subset([
        C_SHADOW_CORE, C_OUTLINE, C_ASH_DEEP, C_ASH_DARK, C_ASH_MID, C_ASH_LIGHT, C_ASH_PALE,
        C_BRASS_0, C_BRASS_1, C_BRASS_2, C_BRASS_3, C_BRASS_4, C_BRASS_5,
        C_STEEL_0, C_STEEL_1,
        C_TEAL_0, C_TEAL_1, C_TEAL_2, C_TEAL_3, C_CYAN_0, C_CYAN_1, C_CYAN_2, C_PURE_WHITE,
        C_BLIGHT_0, C_BLIGHT_1, C_BLIGHT_2, C_BLIGHT_3, C_BLIGHT_4, C_BLIGHT_5,
        C_WOOD_0, C_WOOD_1, C_WOOD_2, C_WOOD_3, C_SAND_0, C_SAND_1, C_SAND_2,
        C_MOSS_2, C_MOSS_3, C_MOSS_4,
    ])

    def clean_tight(raw_im, shift_blight=False):
        c = remove_magenta_cell(raw_im)
        bb = get_alpha_bbox(c)
        c = c.crop(bb)
        if shift_blight:
            c = neutralize_scarf_reds_to_blight(c)
        return c

    # ── Row 0: Floors (0..7) ──
    f_plain_raw = clean_tight(r0[0])
    f_crack1_raw = clean_tight(r0[1])
    f_vein_raw = clean_tight(r0[2], shift_blight=True)
    f_puddle_raw = clean_tight(r0[3])
    f_estate_raw = clean_tight(r0[4])

    t0_plain = make_seamless_floor(f_plain_raw, stone_blight_rgb, stone_blight_lab)
    t1_crack1 = make_seamless_floor(f_crack1_raw, stone_blight_rgb, stone_blight_lab)

    # 2: floor_crack2 (rotated + chipped stone variant derived from floor_crack1)
    t2_crack2 = t1_crack1.rotate(90).transpose(Image.Transpose.FLIP_LEFT_RIGHT)
    d2 = ImageDraw.Draw(t2_crack2)
    d2.line([(6, 22), (14, 17), (23, 21)], fill=(*C_ASH_DEEP, 255), width=1)
    d2.point((15, 16), fill=(*C_ASH_LIGHT, 255))

    t3_vein = make_seamless_floor(f_vein_raw, stone_blight_rgb, stone_blight_lab)
    # 4: floor_puddle — blend stone surround onto floor_plain so puddle pools naturally without purple square borders
    puddle_raw_32 = make_seamless_floor(f_puddle_raw, stone_blight_rgb, stone_blight_lab, edge_blend=5, inset=10)
    t4_puddle = t0_plain.copy()
    p_arr = np.array(puddle_raw_32)
    t4_arr = np.array(t4_puddle)
    yy_p, xx_p = np.mgrid[0:32, 0:32]
    dist_c = np.sqrt((xx_p - 15.5) ** 2 + (yy_p - 15.5) ** 2)
    # Keep central dark-violet pool (dist < 11) and crisp rim
    pool_mask = (dist_c < 11.5) & (
        np.all(p_arr[..., :3] == C_BLIGHT_0, axis=-1)
        | np.all(p_arr[..., :3] == C_BLIGHT_1, axis=-1)
        | np.all(p_arr[..., :3] == C_BLIGHT_2, axis=-1)
        | np.all(p_arr[..., :3] == C_BLIGHT_3, axis=-1)
        | np.all(p_arr[..., :3] == C_BLIGHT_4, axis=-1)
        | np.all(p_arr[..., :3] == C_ASH_DEEP, axis=-1)
    )
    t4_arr[pool_mask] = p_arr[pool_mask]
    t4_puddle = Image.fromarray(t4_arr)
    t5_estate = make_seamless_floor(f_estate_raw, estate_rgb, estate_lab)

    # 6: void (deep chasm pit #0b0a10 with faint rim)
    t6_void = Image.new("RGBA", (32, 32), (*C_SHADOW_CORE, 255))
    dv = ImageDraw.Draw(t6_void)
    for x, y in [(4, 6), (22, 11), (11, 24), (26, 27)]:
        dv.point((x, y), fill=(*C_OUTLINE, 255))

    # 7: floor_altar (recessed carved stone circle on floor_plain)
    t7_altar = t0_plain.copy()
    da = ImageDraw.Draw(t7_altar)
    da.ellipse([3, 3, 28, 28], fill=(*C_ASH_DEEP, 255), outline=(*C_OUTLINE, 255), width=1)
    da.ellipse([6, 6, 25, 25], fill=(*C_BLIGHT_0, 255), outline=(*C_BLIGHT_3, 255), width=1)
    da.ellipse([11, 11, 20, 20], fill=(*C_BLIGHT_1, 255), outline=(*C_BLIGHT_4, 255), width=1)
    da.point((15, 15), fill=(*C_BLIGHT_5, 255))
    da.point((16, 16), fill=(*C_BLIGHT_5, 255))

    # ── Row 1: Walls & Archway & Pipe (8..15) ──
    def build_wall_tile(raw_im, p_rgb, p_lab, shift_blight=True):
        c = clean_tight(raw_im, shift_blight=shift_blight)
        cw, ch = c.size
        # Crop slight left/right edge border (6px) so adjacent horizontal wall tiles connect smoothly
        c_inner = c.crop((6, 0, cw - 6, ch))
        ds = c_inner.resize((32, 32), Image.Resampling.BILINEAR)
        arr = np.array(ds)
        arr[..., 3] = 255
        q = quantize_image(Image.fromarray(arr), p_rgb, p_lab)
        # Add crisp 1px top/bottom structural cap rim so DungeonScene walls read cleanly in grid
        dw = ImageDraw.Draw(q)
        dw.line([(0, 0), (31, 0)], fill=(*C_OUTLINE, 255))
        dw.line([(0, 1), (31, 1)], fill=(*C_ASH_MID, 255))
        dw.line([(0, 31), (31, 31)], fill=(*C_OUTLINE, 255))
        return q

    t8_wall_top = build_wall_tile(r1[0], stone_blight_rgb, stone_blight_lab, shift_blight=True)
    t9_wall_front = build_wall_tile(r1[1], stone_blight_rgb, stone_blight_lab, shift_blight=True)
    t10_wall_conduit = build_wall_tile(r1[2], stone_blight_rgb, stone_blight_lab, shift_blight=True)
    t11_wall_estate = build_wall_tile(r1[3], estate_rgb, estate_lab, shift_blight=False)

    # 12: wall_pillar (tall stone column w/ brass collar over transparent floor)
    pillar_raw = clean_tight(r1[4])
    pw, ph = pillar_raw.size
    psc = 30.0 / ph
    p_ds = smart_downsample(pillar_raw, max(6, int(round(pw * psc))), 30, cov_thresh=0.36, dark_thresh=0.30)
    p_q = cleanup_outline(quantize_image(p_ds, mech_rgb, mech_lab), lum_thresh=50)
    t12_wall_pillar = place_in_frame(p_q, 32, 32, cx=16, baseline_y=31, pad=1)

    t13_wall_eye = build_wall_tile(r1[5], stone_blight_rgb, stone_blight_lab, shift_blight=True)

    # ── Row 2: Plates, Membrane Doors, Vents, Pustule (16..23) ──
    def build_full_tile(raw_im, p_rgb, p_lab, shift_blight=False, crop_top_extra=False):
        c = clean_tight(raw_im, shift_blight=shift_blight)
        cw, ch = c.size
        if crop_top_extra and ch > cw:
            # For vent_open whose swung-up lid rises above square tile: keep full height into 32x32
            ds = c.resize((32, 32), Image.Resampling.BILINEAR)
        elif ch > cw:
            ds = c.crop((0, 0, cw, ch)).resize((32, 32), Image.Resampling.BILINEAR)
        else:
            ds = c.resize((32, 32), Image.Resampling.BILINEAR)
        arr = np.array(ds)
        arr[..., 3] = 255
        return quantize_image(Image.fromarray(arr), p_rgb, p_lab)

    t16_plate_up = build_full_tile(r2[0], mech_rgb, mech_lab)
    t17_plate_down = build_full_tile(r2[1], mech_rgb, mech_lab)
    t18_door_closed = build_full_tile(r2[2], stone_blight_rgb, stone_blight_lab, shift_blight=True)
    t19_door_opening = build_full_tile(r2[3], stone_blight_rgb, stone_blight_lab, shift_blight=True)
    t20_door_open = build_full_tile(r2[4], stone_blight_rgb, stone_blight_lab, shift_blight=True)

    # 14: archway (framed stone arch derived from membrane_door_open without fleshy side threads)
    t14_archway = t20_door_open.copy()
    d_arch = ImageDraw.Draw(t14_archway)
    d_arch.ellipse([8, 8, 23, 27], fill=(*C_SHADOW_CORE, 255))
    d_arch.rectangle([8, 18, 23, 31], fill=(*C_SHADOW_CORE, 255))
    d_arch.arc([6, 6, 25, 25], 180, 360, fill=(*C_ASH_MID, 255), width=2)
    d_arch.line([(7, 15), (7, 31)], fill=(*C_ASH_MID, 255), width=2)
    d_arch.line([(24, 15), (24, 31)], fill=(*C_ASH_MID, 255), width=2)

    # 15: pipe (corroded copper/brass industrial pipe section across dark stone)
    t15_pipe = t0_plain.copy()
    dp = ImageDraw.Draw(t15_pipe)
    dp.rectangle([0, 9, 31, 22], fill=(*C_OUTLINE, 255))
    dp.rectangle([0, 10, 31, 21], fill=(*C_BRASS_1, 255))
    dp.rectangle([0, 12, 31, 18], fill=(*C_BRASS_2, 255))
    dp.rectangle([0, 13, 31, 15], fill=(*C_BRASS_3, 255))
    # Riveted flanges
    for fx in [6, 23]:
        dp.rectangle([fx, 7, fx + 3, 24], fill=(*C_OUTLINE, 255))
        dp.rectangle([fx + 1, 8, fx + 2, 23], fill=(*C_STEEL_0, 255))
        dp.point((fx + 1, 10), fill=(*C_STEEL_1, 255))
        dp.point((fx + 1, 20), fill=(*C_STEEL_1, 255))

    t21_vent_closed = build_full_tile(r3[0], mech_rgb, mech_lab)
    t22_vent_open = build_full_tile(r3[1], mech_rgb, mech_lab, crop_top_extra=True)
    t23_pustule_light = build_full_tile(r3[2], stone_blight_rgb, stone_blight_lab, shift_blight=True)

    # ── Row 3: Shrines, Arena Rune & Rubble (24..27) ──
    def build_shrine_tile(raw_im):
        c = clean_tight(raw_im)
        # Keep full square alcove -> 32x32, matching dungeon stone dark surround cleanly
        ds = c.resize((32, 32), Image.Resampling.BILINEAR)
        arr = np.array(ds)
        arr[..., 3] = 255
        q = quantize_image(Image.fromarray(arr), mech_rgb, mech_lab)
        # Add clean 1px dark perimeter blend so it sits crisply on floor tiles
        d_s = ImageDraw.Draw(q)
        d_s.rectangle([0, 0, 31, 31], outline=(*C_ASH_DEEP, 255))
        return q

    t24_shrine_dormant = build_shrine_tile(r3[3])
    t25_shrine_lit = build_shrine_tile(r3[4])

    # 26: arena_rune (faint carved violet/teal stone circle rune on floor_plain)
    t26_arena_rune = t0_plain.copy()
    dr = ImageDraw.Draw(t26_arena_rune)
    dr.ellipse([3, 3, 28, 28], outline=(*C_BLIGHT_2, 255), width=1)
    dr.ellipse([8, 8, 23, 23], outline=(*C_TEAL_1, 255), width=1)
    for k in range(4):
        ang = k * math.pi / 2.0
        px = int(round(15.5 + math.cos(ang) * 10.0))
        py = int(round(15.5 + math.sin(ang) * 10.0))
        dr.point((px, py), fill=(*C_TEAL_3, 255))
    dr.point((15, 15), fill=(*C_BLIGHT_4, 255))
    dr.point((16, 16), fill=(*C_BLIGHT_4, 255))

    # 27: rubble (from boss_raw Row 2 Item 4 composited cleanly onto floor_plain)
    t27_rubble = t0_plain.copy()
    t27_rubble.paste(rubble_32, (0, 0), rubble_32)

    tiles = [
        t0_plain, t1_crack1, t2_crack2, t3_vein, t4_puddle, t5_estate, t6_void, t7_altar,
        t8_wall_top, t9_wall_front, t10_wall_conduit, t11_wall_estate, t12_wall_pillar, t13_wall_eye, t14_archway, t15_pipe,
        t16_plate_up, t17_plate_down, t18_door_closed, t19_door_opening, t20_door_open, t21_vent_closed, t22_vent_open, t23_pustule_light,
        t24_shrine_dormant, t25_shrine_lit, t26_arena_rune, t27_rubble,
    ]

    # QA every tile (1px padded inside 34x34 so full-bleed tiles pass qa_sheet edge-padding check;
    # wall_pillar has transparent sides so pad it identically and verify each tile individually!)
    dt_dir = os.path.join(FRAMES_ROOT, "dungeon_tiles")
    tile_dict = {f"tile_{idx:02d}": [pad_frame_1px(t)] for idx, t in enumerate(tiles)}
    save_frames_dir(tile_dict, dt_dir)
    if not qa_sheet(dt_dir, palette_path=PALETTE_PATH, allow_fx=True):
        raise RuntimeError("qa_sheet failed for dungeon_tiles")

    # Pack exact 256x128 (8x4, 32x32) sheet preserving dungeon_tiles.json indices 0..27
    sheet = Image.new("RGBA", (256, 128), (0, 0, 0, 0))
    for idx, t in enumerate(tiles):
        col = idx % 8
        row = idx // 8
        sheet.paste(t, (col * 32, row * 32), t)

    out_png = os.path.join(OUT_TILES_DIR, "dungeon_tiles.png")
    sheet.save(out_png)
    verify_no_forbidden_colors(out_png, FORBIDDEN_SCARF_REDS, "dungeon_tiles")
    return tiles


# ─────────────────────────────────────────────────────────────────────────────
# 3. BLIGHT FOG (256x256 seamless periodic Bayer-dithered mist, 0/255 alpha)
# ─────────────────────────────────────────────────────────────────────────────


def build_blight_fog():
    N = 256
    yy, xx = np.mgrid[0:N, 0:N].astype(np.float32)
    tx = 2.0 * np.pi * xx / N
    ty = 2.0 * np.pi * yy / N

    # Strictly periodic multi-octave cellular/trig noise -> guaranteed zero seam on wrap_x / wrap_y!
    n1 = (
        np.sin(tx * 2.0 + 0.4) * np.cos(ty * 2.0 - 0.3)
        + 0.70 * np.sin(tx * 3.0 - ty * 2.0 + 1.1)
        + 0.55 * np.cos(tx * 1.0 + ty * 4.0 + 0.8)
    )
    n2 = (
        0.45 * np.sin(tx * 5.0 + ty * 3.0 - 0.7)
        + 0.35 * np.cos(tx * 6.0 - ty * 5.0 + 1.9)
        + 0.25 * np.sin(tx * 8.0 + ty * 7.0 + 0.2)
    )
    field = (n1 + n2 + 2.8) / 5.6
    field = np.clip(field, 0.0, 1.0)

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
    bayer = np.tile(bayer4, (N // 4, N // 4))

    # Density thresholded with Bayer 4x4 dither -> crisp 0/255 alpha wisps
    density = np.clip((field - 0.28) / 0.72, 0.0, 1.0)
    visible = density > bayer

    fog_arr = np.zeros((N, N, 4), dtype=np.uint8)
    fog_arr[visible, 3] = 255
    # Shade wisps from deep #0b0a10 -> #1a0f24 -> #2c153e -> #481e62 -> sparse #6e2a86 crests
    c0 = visible & (field < 0.45)
    c1 = visible & (field >= 0.45) & (field < 0.58)
    c2 = visible & (field >= 0.58) & (field < 0.72)
    c3 = visible & (field >= 0.72) & (field < 0.86)
    c4 = visible & (field >= 0.86)
    fog_arr[c0, :3] = C_SHADOW_CORE
    fog_arr[c1, :3] = C_BLIGHT_0
    fog_arr[c2, :3] = C_BLIGHT_1
    fog_arr[c3, :3] = C_BLIGHT_2
    fog_arr[c4, :3] = C_BLIGHT_3

    fog_img = Image.fromarray(fog_arr, "RGBA")

    # QA with 1px pad wrapper so qa_sheet checks 0/255 alpha & 100% Palette v2 compliance
    bf_dir = os.path.join(FRAMES_ROOT, "blight_fog")
    save_frames_dir({"fog": [pad_frame_1px(fog_img)]}, bf_dir)
    if not qa_sheet(bf_dir, palette_path=PALETTE_PATH, allow_fx=True):
        raise RuntimeError("qa_sheet failed for blight_fog")

    out_fog = os.path.join(OUT_FX_DIR, "blight_fog.png")
    fog_img.save(out_fog)
    verify_no_forbidden_colors(out_fog, FORBIDDEN_SCARF_REDS, "blight_fog")
    return fog_img


# ─────────────────────────────────────────────────────────────────────────────
# 4. VISUAL PROOF CARD ARTIFACTS (art06_contact_4x, art06_preview.gif, art06_map_composite_2x)
# ─────────────────────────────────────────────────────────────────────────────


def build_proof_artifacts(boss, tiles, fog_img):
    os.makedirs(PROOF_DIR, exist_ok=True)
    heart_rows = boss["heart_rows"]
    vessels = boss["vessels"]
    spores = boss["spores"]
    slam = boss["slam_telegraph"]

    # ── 1. art06_contact_4x.png ──
    W = 1660
    H = 2180
    contact = Image.new("RGBA", (W, H), (18, 12, 24, 255))
    d = ImageDraw.Draw(contact)
    d.text(
        (16, 12),
        "ART-06: BLIGHT ARTERY DUNGEON & STRAIN HEART BOSS (Palette v2 · Contact Sheet)",
        fill=(235, 200, 106, 255),
    )

    y = 40
    # Section 1: Strain Heart Boss (192x192 @ 1x/1x = 192x192 per cell, 8 cols max)
    d.text((16, y), "STRAIN HEART BOSS (192x192 · idle 6f, telegraph 4f, hurt 2f, mutate 4f, death 8f)", fill=(255, 110, 242, 255))
    y += 20
    left_w = 130
    for r_name in ["idle", "telegraph", "hurt", "mutate", "death"]:
        d.text((16, y + 88), r_name.upper(), fill=(220, 230, 236, 255))
        for c_idx, fr in enumerate(heart_rows[r_name]):
            x0 = left_w + c_idx * 190
            checker_bg(d, x0, y, 184, 184, cell=16)
            scaled = fr.resize((184, 184), Image.Resampling.NEAREST)
            contact.paste(scaled, (x0, y), scaled)
            d.rectangle([x0, y, x0 + 183, y + 183], outline=(72, 78, 92, 255))
            d.text((x0 + 4, y + 4), str(c_idx), fill=(150, 145, 150, 220))
        y += 190

    # Section 2: Vessels (64x64 @ 3x = 192x192) + Boss Spore (16x16 @ 4x = 64x64) + Slam Telegraph (32x32 @ 4x = 128x128)
    y += 12
    d.text((16, y), "SHIELD VESSELS (64x64 @ 3x: dormant, active, cracked, broken) · BOSS SPORE (16x16 @ 4x) · SLAM TELEGRAPH (32x32 @ 4x)", fill=(158, 240, 230, 255))
    y += 20
    v_labels = ["0: dormant", "1: active", "2: cracked", "3: broken"]
    for i, vf in enumerate(vessels):
        x0 = 16 + i * 204
        checker_bg(d, x0, y, 192, 192, cell=16)
        big = vf.resize((192, 192), Image.Resampling.NEAREST)
        contact.paste(big, (x0, y), big)
        d.rectangle([x0, y, x0 + 191, y + 191], outline=(72, 78, 92, 255))
        d.text((x0 + 6, y + 4), v_labels[i], fill=(220, 230, 236, 255))

    sx_base = 16 + 4 * 204 + 16
    for i, sf in enumerate(spores):
        x0 = sx_base + i * 74
        checker_bg(d, x0, y + 64, 64, 64, cell=8)
        big = sf.resize((64, 64), Image.Resampling.NEAREST)
        contact.paste(big, (x0, y + 64), big)
        d.rectangle([x0, y + 64, x0 + 63, y + 127], outline=(72, 78, 92, 255))
        d.text((x0 + 4, y + 44), f"sp {i}", fill=(255, 110, 242, 255))

    stx = sx_base + 4 * 74 + 24
    checker_bg(d, stx, y + 32, 128, 128, cell=16)
    big_slam = slam.resize((128, 128), Image.Resampling.NEAREST)
    contact.paste(big_slam, (stx, y + 32), big_slam)
    d.rectangle([stx, y + 32, stx + 127, y + 159], outline=(255, 154, 60, 255))
    d.text((stx + 4, y + 14), "slam_telegraph 32x32 @4x", fill=(255, 211, 107, 255))

    # Section 3: Dungeon Tiles (32x32 @ 4x = 128x128, 8x4 grid matching dungeon_tiles.json 0..27) + Blight Fog sample
    y += 212
    d.text((16, y), "DUNGEON TILESET (32x32 @ 4x · Exact dungeon_tiles.json Indices 0..27) + BLIGHT FOG (256x256 @ 1x)", fill=(235, 200, 106, 255))
    y += 20
    tile_names = [
        "0:floor_plain", "1:crack1", "2:crack2", "3:vein", "4:puddle", "5:estate", "6:void", "7:altar",
        "8:wall_top", "9:wall_front", "10:conduit", "11:wall_est", "12:pillar", "13:wall_eye", "14:archway", "15:pipe",
        "16:plate_up", "17:plate_dn", "18:door_cl", "19:door_opn", "20:door_op", "21:vent_cl", "22:vent_op", "23:pustule",
        "24:shrine_0", "25:shrine_1", "26:rune", "27:rubble",
    ]
    for idx, tname in enumerate(tile_names):
        col = idx % 8
        row = idx // 8
        x0 = 16 + col * 140
        y0 = y + row * 150
        checker_bg(d, x0, y0, 128, 128, cell=16)
        big = tiles[idx].resize((128, 128), Image.Resampling.NEAREST)
        contact.paste(big, (x0, y0), big)
        d.rectangle([x0, y0, x0 + 127, y0 + 127], outline=(72, 78, 92, 255))
        d.text((x0 + 2, y0 + 131), tname, fill=(220, 230, 236, 255))

    # Blight Fog 256x256 tileable sample next to dungeon tiles
    fx0 = 16 + 8 * 140 + 24
    d.rectangle([fx0, y, fx0 + 256, y + 256], fill=(28, 22, 36, 255), outline=(106, 214, 204, 255))
    contact.paste(fog_img, (fx0, y), fog_img)
    d.text((fx0, y + 264), "blight_fog.png (256x256 seamless)", fill=(158, 240, 230, 255))

    y += 4 * 150 + 16
    contact = contact.crop((0, 0, W, y))
    contact_path = os.path.join(PROOF_DIR, "art06_contact_4x.png")
    contact.save(contact_path)
    print(f"[proof] Saved {contact_path}")

    # ── 2. art06_preview.gif (Animated 3x2 showcase) ──
    pw, ph = 256, 256
    gif_w, gif_h = pw * 3, ph * 2
    titles = [
        "STRAIN HEART: IDLE PULSE",
        "STRAIN HEART: TELEGRAPH",
        "STRAIN HEART: DEATH RUPTURE",
        "VESSELS (0 -> 1 -> 2 -> 3)",
        "SPORE ORB & SLAM TELEGRAPH",
        "PLATE / DOOR / SHRINE / FOG",
    ]
    gif_frames = []
    for tick in range(16):
        frame = Image.new("RGBA", (gif_w, gif_h), (20, 14, 28, 255))
        gd = ImageDraw.Draw(frame)
        for pidx, title in enumerate(titles):
            px = (pidx % 3) * pw
            py = (pidx // 3) * ph
            gd.rectangle([px + 2, py + 2, px + pw - 3, py + ph - 3], outline=(72, 78, 92, 255))
            gd.text((px + 10, py + 8), title, fill=(235, 200, 106, 255))
            if pidx == 0:
                sp = heart_rows["idle"][tick % 6]
                frame.paste(sp, (px + (pw - 192) // 2, py + 40), sp)
            elif pidx == 1:
                sp = heart_rows["telegraph"][(tick // 2) % 4]
                frame.paste(sp, (px + (pw - 192) // 2, py + 40), sp)
            elif pidx == 2:
                sp = heart_rows["death"][(tick // 2) % 8]
                frame.paste(sp, (px + (pw - 192) // 2, py + 40), sp)
            elif pidx == 3:
                vi = (tick // 4) % 4
                big_v = vessels[vi].resize((192, 192), Image.Resampling.NEAREST)
                frame.paste(big_v, (px + (pw - 192) // 2, py + 40), big_v)
            elif pidx == 4:
                big_slam = slam.resize((128, 128), Image.Resampling.NEAREST)
                frame.paste(big_slam, (px + 28, py + 76), big_slam)
                sp = spores[tick % 4].resize((64, 64), Image.Resampling.NEAREST)
                frame.paste(sp, (px + 168, py + 108), sp)
            elif pidx == 5:
                # Cycle interactive dungeon mechanisms & scrolling fog preview
                plate = tiles[16 if (tick // 4) % 2 == 0 else 17].resize((64, 64), Image.Resampling.NEAREST)
                door = tiles[[18, 19, 20, 19][(tick // 4) % 4]].resize((64, 64), Image.Resampling.NEAREST)
                shrine = tiles[24 if (tick // 4) % 2 == 0 else 25].resize((64, 64), Image.Resampling.NEAREST)
                frame.paste(plate, (px + 20, py + 96), plate)
                frame.paste(door, (px + 96, py + 96), door)
                frame.paste(shrine, (px + 172, py + 96), shrine)

        gif_frames.append(frame.convert("P", palette=Image.Palette.ADAPTIVE))

    gif_path = os.path.join(PROOF_DIR, "art06_preview.gif")
    gif_frames[0].save(gif_path, save_all=True, append_images=gif_frames[1:], duration=150, loop=0, disposal=2)
    print(f"[proof] Saved {gif_path}")

    # ── 3. art06_map_composite_2x.png (In-Engine Dungeon Boss Arena Diorama @ 2x) ──
    # 15x11 dungeon tiles @ 32px scaled 2x = 960x704 (generous headroom below header banner!)
    cols, rows = 15, 11
    arena_1x = Image.new("RGBA", (cols * 32, rows * 32), (*C_SHADOW_CORE, 255))

    for r in range(rows):
        for c in range(cols):
            # Base floor
            f_idx = (c + r * 3) % 4
            if 5 <= c <= 9 and 3 <= r <= 6:
                f_idx = 26 if (c + r) % 2 == 0 else 0
            arena_1x.paste(tiles[f_idx], (c * 32, r * 32), tiles[f_idx])

            # Perimeter walls + doorway + props
            if r == 1:
                w_idx = 13 if c in (4, 10) else (10 if c in (6, 8) else (8 if c != 7 else 18))
                arena_1x.paste(tiles[w_idx], (c * 32, r * 32), tiles[w_idx])
            elif r == 0:
                arena_1x.paste(tiles[6], (c * 32, r * 32), tiles[6])
            elif r == 2 and c in (1, 13):
                arena_1x.paste(tiles[9], (c * 32, r * 32), tiles[9])
            elif r == rows - 1:
                if c == 7:
                    arena_1x.paste(tiles[20], (c * 32, r * 32), tiles[20])  # Open entry door
                else:
                    arena_1x.paste(tiles[8], (c * 32, r * 32), tiles[8])
            elif c == 0 or c == cols - 1:
                arena_1x.paste(tiles[23 if r == 5 else 8], (c * 32, r * 32), tiles[23 if r == 5 else 8])

    # Altar under central Strain Heart
    arena_1x.paste(tiles[7], (7 * 32, 4 * 32), tiles[7])
    # Pillars flanking arena, puddle, vent, rubble, rest shrine in corner alcove
    arena_1x.paste(tiles[12], (4 * 32, 3 * 32), tiles[12])
    arena_1x.paste(tiles[12], (10 * 32, 3 * 32), tiles[12])
    arena_1x.paste(tiles[4], (3 * 32, 6 * 32), tiles[4])
    arena_1x.paste(tiles[25], (1 * 32, 9 * 32), tiles[25])
    arena_1x.paste(tiles[17], (12 * 32, 9 * 32), tiles[17])
    arena_1x.paste(tiles[21], (2 * 32, 9 * 32), tiles[21])
    arena_1x.paste(tiles[27], (2 * 32, 7 * 32), tiles[27])
    arena_1x.paste(tiles[27], (12 * 32, 6 * 32), tiles[27])

    # Slam telegraph decals & boss spores in 1x world space
    arena_1x.paste(slam, (176, 224), slam)
    arena_1x.paste(spores[1], (182, 174), spores[1])
    arena_1x.paste(spores[2], (282, 182), spores[2])
    arena_1x.paste(spores[0], (232, 214), spores[0])

    # Vessels: left=broken(3), right=cracked(2), upper-left=active(1)
    arena_1x.paste(vessels[3], (96 - 32, 208 - 54), vessels[3])
    arena_1x.paste(vessels[2], (384 - 32, 208 - 54), vessels[2])
    arena_1x.paste(vessels[1], (104 - 32, 122 - 54), vessels[1])

    # Central Strain Heart Boss (telegraph pose)
    boss_sp = heart_rows["telegraph"][2]
    arena_1x.paste(boss_sp, (240 - 96, 188 - 178), boss_sp)

    # Weaver & Sparky (actual ART-01/ART-02 assets!) confronting the boss
    shadow_img = Image.open("assets/sprites/fx/shadow.png").convert("RGBA")
    weaver_walk = Image.open("assets/sprites/weaver/weaver_walk.png").convert("RGBA")
    weaver_n = weaver_walk.crop((0, 256, 64, 320))  # North-facing
    bow_sheet = Image.open("assets/sprites/weaver/bow_overlay.png").convert("RGBA")
    bow_n_full = bow_sheet.crop((64, 64, 96, 96))
    sparky = Image.open("assets/sprites/sparky/sparky.png").convert("RGBA")
    sparky_n = sparky.crop((0, 64, 32, 96))

    wx, wy = 240, 272
    arena_1x.paste(shadow_img, (wx - shadow_img.width // 2, wy - shadow_img.height // 2), shadow_img)
    arena_1x.paste(bow_n_full, (wx + 3 - 16, wy - 20 - 16), bow_n_full)
    arena_1x.paste(weaver_n, (wx - 32, wy - 56), weaver_n)

    sx, sy = 192, 280
    arena_1x.paste(shadow_img, (sx - shadow_img.width // 2, sy - shadow_img.height // 2), shadow_img)
    arena_1x.paste(sparky_n, (sx - 16, sy - 28), sparky_n)

    # Subtle seamless Blight-Fog overlay (2x2 tiled at 0.35 opacity to showcase scrolling fog)
    fog_tiled = Image.new("RGBA", arena_1x.size, (0, 0, 0, 0))
    for fy in range(0, arena_1x.height, 256):
        for fx in range(0, arena_1x.width, 256):
            fog_tiled.paste(fog_img, (fx, fy), fog_img)
    f_arr = np.array(fog_tiled).astype(np.float32)
    f_arr[..., 3] *= 0.38
    fog_layer = Image.fromarray(np.clip(f_arr, 0, 255).astype(np.uint8))
    arena_1x.alpha_composite(fog_layer)

    # Upscale 2x nearest-neighbor matching DungeonScene zoom 2
    comp_2x = arena_1x.resize((arena_1x.width * 2, arena_1x.height * 2), Image.Resampling.NEAREST)
    dc = ImageDraw.Draw(comp_2x)
    dc.rectangle([12, 10, comp_2x.width - 12, 38], fill=(18, 12, 24, 225), outline=(166, 122, 56, 255))
    dc.text(
        (22, 18),
        "ART-06 IN-ENGINE ARENA COMPOSITE @ 2x · Dungeon Tiles + Strain Heart Boss + Shield Vessels + Spores + Slam Telegraph + Blight Fog",
        fill=(235, 200, 106, 255),
    )

    comp_path = os.path.join(PROOF_DIR, "art06_map_composite_2x.png")
    comp_2x.save(comp_path)
    print(f"[proof] Saved {comp_path}")


def main():
    shutil.rmtree(FRAMES_ROOT, ignore_errors=True)
    os.makedirs(FRAMES_ROOT, exist_ok=True)
    os.makedirs(OUT_BOSS_DIR, exist_ok=True)
    os.makedirs(OUT_TILES_DIR, exist_ok=True)
    os.makedirs(OUT_FX_DIR, exist_ok=True)

    print("[ART-06] Building Strain Heart Boss, Shield Vessels, Spores & Slam Telegraph...")
    boss = build_boss_assets()

    print("[ART-06] Building Blight Artery Dungeon Tileset (256x128, 32x32, indices 0..27)...")
    tiles = build_dungeon_tiles(boss["rubble_32"])

    print("[ART-06] Building Seamless Tileable Blight-Fog (256x256)...")
    fog_img = build_blight_fog()

    print("[ART-06] Building Visual Proof Card artifacts...")
    build_proof_artifacts(boss, tiles, fog_img)
    print("[ART-06] Complete!")


if __name__ == "__main__":
    main()
