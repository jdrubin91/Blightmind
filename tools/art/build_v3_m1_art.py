#!/usr/bin/env python3
"""
Blightmind V3-M1 Art Pipeline (`V3-ART-01` .. `V3-ART-04`)
Processes raw generated pixel-art plates + procedural Palette v2 FX into
production-ready spritesheets, JSON metadata, QA frames, and Visual Proof Cards.

Outputs:
  - assets/sprites/v3/world_tileset_avenue.png  (256x128, 32x32, 8x4) + .json
  - assets/sprites/v3/ruin_props_destructibles.png (256x64, 32x32, 8x2) + .json
  - assets/sprites/v3/prop_car.png              (64x48)
  - assets/sprites/v3/spore_lobber.png          (256x128, 64x64, 4x2) + .json
  - assets/sprites/v3/slash_arc.png             (192x48, 48x48, 4x1) + .json
  - assets/sprites/v3/impacts.png               (128x32, 32x32, 4x1) + .json
  - assets/sprites/v3/telegraph_ring.png        (128x32, 32x32, 4x1) + .json
  - assets/_raw/v3/frames/<set>/...             (per-frame PNGs for qa_sheet.py)
  - assets/style/proofs/v3_m1/v3_m1_contact_4x.png
  - assets/style/proofs/v3_m1/v3_m1_preview.gif
  - assets/style/proofs/v3_m1/v3_m1_courtyard_mockup_2x.png
"""

import os
import sys
import json
import math
from collections import deque
import numpy as np
from PIL import Image, ImageDraw, ImageEnhance

ROOT = os.path.abspath(os.path.join(os.path.dirname(__file__), "..", ".."))
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from palette_quantize import load_palette, rgb_to_lab

PALETTE_PATH = os.path.join(ROOT, "assets/palette/blightmind_v2.png")
RAW_TILESET = os.path.join(ROOT, "assets/_raw/v3/tileset_avenue_raw.png")
RAW_PROPS = os.path.join(ROOT, "assets/_raw/v3/props_lobber_raw.png")
OUT_DIR = os.path.join(ROOT, "assets/sprites/v3")
FRAMES_ROOT = os.path.join(ROOT, "assets/_raw/v3/frames")
PROOF_DIR = os.path.join(ROOT, "assets/style/proofs/v3_m1")

# Palette v2 exact hex lookup (verified against blightmind_v2.png)
HEX_COLORS = {
    "void": (11, 10, 16),          # #0b0a10
    "outline": (18, 12, 24),       # #120c18
    "plum_dark": (26, 15, 36),     # #1a0f24
    "plum_mid": (44, 21, 62),      # #2c153e
    "violet_dark": (72, 30, 98),   # #481e62
    "violet_mid": (110, 42, 134),  # #6e2a86
    "violet_hi": (152, 59, 176),   # #983bb0
    "magenta_mid": (201, 90, 214), # #c95ad6
    "magenta_hi": (255, 110, 242), # #ff6ef2
    "magenta_pale": (255, 208, 251), # #ffd0fb
    "slate_0": (29, 26, 36),       # #1d1a24
    "slate_1": (35, 38, 46),       # #23262e
    "slate_2": (44, 42, 50),       # #2c2a32
    "slate_3": (50, 54, 66),       # #323642
    "stone_0": (68, 64, 72),       # #444048
    "stone_1": (72, 78, 92),       # #484e5c
    "stone_2": (102, 98, 106),     # #66626a
    "stone_3": (150, 145, 150),    # #969196
    "steel_0": (91, 108, 122),     # #5b6c7a
    "steel_1": (139, 160, 173),    # #8ba0ad
    "ice_0": (220, 230, 236),      # #dce6ec
    "white": (244, 248, 250),      # #f4f8fa
    "moss_0": (28, 36, 24),        # #1c2418
    "moss_1": (43, 52, 30),        # #2b341e
    "moss_2": (62, 70, 36),        # #3e4624
    "moss_3": (84, 92, 44),        # #545c2c
    "moss_4": (109, 118, 58),      # #6d763a
    "moss_5": (138, 148, 76),      # #8a944c
    "teal_0": (16, 56, 60),        # #10383c
    "teal_1": (27, 94, 96),        # #1b5e60
    "teal_2": (44, 140, 138),      # #2c8c8a
    "teal_3": (63, 182, 176),      # #3fb6b0
    "teal_4": (106, 214, 204),     # #6ad6cc
    "teal_5": (158, 240, 230),     # #9ef0e6
    "teal_6": (200, 251, 248),     # #c8fbf8
    "brass_0": (61, 36, 20),       # #3d2414
    "brass_1": (94, 56, 28),       # #5e381c
    "brass_2": (130, 86, 40),      # #825628
    "brass_3": (166, 122, 56),     # #a67a38
    "brass_4": (201, 158, 76),     # #c99e4c
    "brass_5": (235, 200, 106),    # #ebc86a
    "amber_0": (204, 90, 28),      # #cc5a1c
    "amber_1": (255, 154, 60),     # #ff9a3c
    "amber_2": (255, 211, 107),    # #ffd36b
    "cream": (255, 240, 184),      # #fff0b8
    "wood_0": (40, 30, 24),        # #281e18
    "wood_1": (60, 44, 34),        # #3c2c22
    "wood_2": (84, 60, 44),        # #543c2c
    "wood_3": (110, 78, 52),       # #6e4e34
    "wood_4": (140, 102, 58),      # #8c663a
}

# Excluded colors for readability hierarchy:
# Weaver scarf reds NEVER appear on non-scarf sprites/tiles/FX
SCARF_REDS = {(122, 31, 36), (196, 52, 58), (255, 90, 79)}
# Bright Blight magentas excluded from non-Blight props/tiles so zero magenta tint can sneak in
BLIGHT_MAGENTAS = {(110, 42, 134), (152, 59, 176), (201, 90, 214), (255, 110, 242), (255, 208, 251)}

BAYER_4X4 = np.array([
    [0,  8,  2, 10],
    [12, 4, 14,  6],
    [3, 11,  1,  9],
    [15, 7, 13,  5],
], dtype=np.float32) / 16.0


def build_sub_palette(full_rgb, exclude_set):
    keep = [c for c in full_rgb if tuple(int(v) for v in c) not in exclude_set]
    arr = np.array(keep, dtype=np.uint8)
    return arr, rgb_to_lab(arr)


def quantize_rgba(img, pal_rgb, pal_lab, alpha_thresh=128):
    """Quantize RGBA image to exact palette colors with strictly binary 0/255 alpha."""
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


def flood_fill_bg(rgb, predicate, seeds=None, connectivity=4):
    """Flood-fill background mask starting from border seeds matching predicate."""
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

    dirs = [(-1, 0), (1, 0), (0, -1), (0, 1)]
    if connectivity == 8:
        dirs += [(-1, -1), (-1, 1), (1, -1), (1, 1)]

    while q:
        cy, cx = q.popleft()
        for dy, dx in dirs:
            ny, nx = cy + dy, cx + dx
            if 0 <= ny < h and 0 <= nx < w and not bg[ny, nx] and match[ny, nx]:
                bg[ny, nx] = True
                q.append((ny, nx))
    return bg


def clean_small_components(alpha_mask, min_pixels=8):
    """Remove isolated tiny dust specks from binary alpha mask."""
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


def extract_magenta_sprite(plate_rgb, bbox, pad=4, aggressive_halo=False, keep_interior_magenta=False):
    """
    Extract a sprite from the #ff00ff magenta plate with clean border flood-fill,
    anti-halo cleanup, and despill on boundary pixels.
    """
    H, W, _ = plate_rgb.shape
    x0 = max(0, bbox[0] - pad)
    y0 = max(0, bbox[1] - pad)
    x1 = min(W, bbox[2] + pad)
    y1 = min(H, bbox[3] + pad)
    crop = plate_rgb[y0:y1, x0:x1].copy()
    ch, cw, _ = crop.shape

    def is_mag_bg(arr):
        r = arr[..., 0].astype(np.int32)
        g = arr[..., 1].astype(np.int32)
        b = arr[..., 2].astype(np.int32)
        # Pure magenta or pink/violet halo from anti-aliasing against #ff00ff
        if aggressive_halo:
            # For glowing teal sapling: eat any pink/lavender halo where r+b dominates g
            # or where pixel is blended toward #ff00ff (r > 130, b > 140, min(r,b) - g > 12)
            # OR faint pale lavender glow outside dark outline
            mag1 = (np.minimum(r, b) - g) > 14
            mag2 = (r > 140) & (b > 140) & ((r + b) - 2 * g > 30)
            return mag1 | mag2
        else:
            # Standard crisp extraction: magenta and pink anti-aliased fringe
            mag1 = (np.minimum(r, b) - g) > 32
            mag2 = (r > 170) & (b > 170) & (g < 140)
            return mag1 | mag2

    bg = flood_fill_bg(crop, is_mag_bg, connectivity=4)

    # Also remove enclosed magenta pockets (e.g., between bench legs, under car, between roots)
    r = crop[..., 0].astype(np.int32)
    g = crop[..., 1].astype(np.int32)
    b = crop[..., 2].astype(np.int32)
    pure_mag = (r > 205) & (g < 85) & (b > 205)
    if not keep_interior_magenta:
        # Any strongly magenta pixel anywhere in non-blight props is background hole
        holes = (np.minimum(r, b) - g) > 45
        bg = bg | pure_mag | holes
    else:
        # For Spore-Lobber: ONLY remove true chroma-key #ff00ff magenta background (g < 45)!
        # Never eat the glowing violet/magenta spore orb inside the petals (which has g >= 55).
        def is_pure_chroma(a):
            ar = a[..., 0].astype(np.int32)
            ag = a[..., 1].astype(np.int32)
            ab = a[..., 2].astype(np.int32)
            return (ar > 215) & (ag < 52) & (ab > 215)

        bg = flood_fill_bg(crop, is_pure_chroma, connectivity=4)
        # Also remove enclosed pure chroma pockets (e.g. between roots) where g < 35
        pure_chroma = (r > 230) & (g < 35) & (b > 230)
        seeds = list(zip(*np.where(pure_chroma)))
        if seeds:
            bg2 = flood_fill_bg(crop, is_pure_chroma, seeds=seeds, connectivity=4)
            bg = bg | bg2 | pure_chroma

    # Erode 1px of residual magenta fringe right next to bg
    fg = ~bg
    # Neighbor-of-bg mask
    bg_dil = np.zeros_like(bg)
    bg_dil[:-1, :] |= bg[1:, :]
    bg_dil[1:, :] |= bg[:-1, :]
    bg_dil[:, :-1] |= bg[:, 1:]
    bg_dil[:, 1:] |= bg[:, :-1]

    fringe_edge = fg & bg_dil
    if aggressive_halo:
        # Strip any residual pink/purple-tinted edge pixels around sapling
        bad_edge = fringe_edge & (((r > g + 5) & (b > g + 5)) | ((r > 140) & (b > 160) & (r > g)))
        fg[bad_edge] = False
        # Do a second pass for 2px soft glow around sapling
        bg2 = ~fg
        bg2_dil = np.zeros_like(bg2)
        bg2_dil[:-1, :] |= bg2[1:, :]
        bg2_dil[1:, :] |= bg2[:-1, :]
        bg2_dil[:, :-1] |= bg2[:, 1:]
        bg2_dil[:, 1:] |= bg2[:, :-1]
        fe2 = fg & bg2_dil
        bad_edge2 = fe2 & ((r > 110) & (b > 130) & (r > g - 5))
        fg[bad_edge2] = False
    else:
        if keep_interior_magenta:
            bad_edge = fringe_edge & (r > 185) & (g < 75) & (b > 185)
        else:
            bad_edge = fringe_edge & ((np.minimum(r, b) - g) > 15)
        fg[bad_edge] = False

    fg = clean_small_components(fg, min_pixels=12)

    # Despill boundary pixels so downscaling never blends pink into edges
    bg_final = ~fg
    bgf_dil = np.zeros_like(bg_final)
    bgf_dil[:-1, :] |= bg_final[1:, :]
    bgf_dil[1:, :] |= bg_final[:-1, :]
    bgf_dil[:, :-1] |= bg_final[:, 1:]
    bgf_dil[:, 1:] |= bg_final[:, :-1]
    edge = fg & bgf_dil

    rgba = np.zeros((ch, cw, 4), dtype=np.uint8)
    rgba[..., :3] = crop
    rgba[fg, 3] = 255
    # Despill magenta on edge pixels (clamp r & b if both exceed g excessively on dark outlines)
    if not keep_interior_magenta:
        pink_edge = edge & (r > g + 8) & (b > g + 8)
        if np.any(pink_edge):
            # Snap pink-tinted outline edges toward dark outline color
            lum = (0.3 * r + 0.59 * g + 0.11 * b)
            dark_pink = pink_edge & (lum < 110)
            rgba[dark_pink, :3] = HEX_COLORS["outline"]
            light_pink = pink_edge & (lum >= 110)
            rgba[light_pink, 0] = np.minimum(rgba[light_pink, 0], rgba[light_pink, 1])

    return Image.fromarray(rgba, mode="RGBA")


def resize_and_place_rgba(sprite_img, target_w, target_h, max_w, max_h, pal_rgb, pal_lab,
                          bottom_pad=2, add_outline=False, alpha_thresh=115, center_x=True,
                          use_full_canvas_scale=False):
    """
    Crop to tight bbox (unless use_full_canvas_scale), downscale cleanly with LANCZOS
    (premultiplied alpha to avoid dark/magenta halo), quantize to Palette v2 with strict
    0/255 alpha, and place horizontally centered + bottom-grounded inside target cell
    with guaranteed >=1px margin on all 4 borders.
    """
    arr = np.array(sprite_img.convert("RGBA"))
    if not use_full_canvas_scale:
        ys, xs = np.where(arr[..., 3] > 0)
        if len(xs) == 0:
            return Image.new("RGBA", (target_w, target_h), (0, 0, 0, 0))
        arr = arr[ys.min():ys.max() + 1, xs.min():xs.max() + 1]

    sh, sw, _ = arr.shape
    scale = min(max_w / sw, max_h / sh)
    nw = max(1, int(round(sw * scale)))
    nh = max(1, int(round(sh * scale)))

    # Premultiplied-alpha resize so transparent pixels don't bleed garbage colors
    a = arr[..., 3:4].astype(np.float32) / 255.0
    pm = np.zeros_like(arr, dtype=np.float32)
    pm[..., :3] = arr[..., :3].astype(np.float32) * a
    pm[..., 3] = arr[..., 3].astype(np.float32)
    # Resize each channel via PIL LANCZOS
    ch_imgs = [Image.fromarray(np.clip(pm[..., c], 0, 255).astype(np.uint8)).resize((nw, nh), Image.Resampling.LANCZOS) for c in range(4)]
    resized = np.stack([np.array(ci, dtype=np.float32) for ci in ch_imgs], axis=-1)
    ra = resized[..., 3]
    out_rgba = np.zeros((nh, nw, 4), dtype=np.uint8)
    vis = ra >= alpha_thresh
    if np.any(vis):
        inv_a = 255.0 / np.maximum(ra[vis], 1.0)
        for c in range(3):
            out_rgba[vis, c] = np.clip(resized[vis, c] * inv_a, 0, 255).astype(np.uint8)
        out_rgba[vis, 3] = 255

    # Quantize to target palette
    q_img = quantize_rgba(Image.fromarray(out_rgba), pal_rgb, pal_lab, alpha_thresh=128)
    q_arr = np.array(q_img)

    # Optional crisp 1px dark outline (#120c18) around silhouette (staying inside max bounds)
    if add_outline:
        canvas = np.zeros((nh + 2, nw + 2, 4), dtype=np.uint8)
        canvas[1:-1, 1:-1] = q_arr
        op = canvas[..., 3] > 0
        dil = np.zeros_like(op)
        dil[:-1, :] |= op[1:, :]
        dil[1:, :] |= op[:-1, :]
        dil[:, :-1] |= op[:, 1:]
        dil[:, 1:] |= op[:, :-1]
        ring = dil & (~op)
        canvas[ring, :3] = HEX_COLORS["outline"]
        canvas[ring, 3] = 255
        q_arr = canvas
        nh, nw = q_arr.shape[:2]

    # Trim again to actual opaque pixels so placement is exact
    ys, xs = np.where(q_arr[..., 3] > 0)
    if len(xs) == 0:
        return Image.new("RGBA", (target_w, target_h), (0, 0, 0, 0))
    q_arr = q_arr[ys.min():ys.max() + 1, xs.min():xs.max() + 1]
    nh, nw = q_arr.shape[:2]
    # Safety clamp so sprite NEVER touches cell edge (1px margin minimum)
    if nw > target_w - 2 or nh > target_h - 2:
        q_pil = Image.fromarray(q_arr).resize(
            (min(nw, target_w - 2), min(nh, target_h - 2)),
            Image.Resampling.NEAREST
        )
        q_arr = np.array(q_pil)
        nh, nw = q_arr.shape[:2]

    cell = np.zeros((target_h, target_w, 4), dtype=np.uint8)
    if center_x:
        # Center by horizontal centroid of opaque pixels for zero jitter
        oy, ox = np.where(q_arr[..., 3] > 0)
        cx_local = float(np.mean(ox))
        px = int(round((target_w - 1) / 2.0 - cx_local))
    else:
        px = (target_w - nw) // 2
    px = max(1, min(target_w - 1 - nw, px))
    py = target_h - bottom_pad - nh
    py = max(1, min(target_h - 1 - nh, py))

    cell[py:py + nh, px:px + nw] = q_arr
    return Image.fromarray(cell, mode="RGBA")


def build_tileset(pal_full, pal_nored, pal_nored_lab, pal_clean, pal_clean_lab):
    """
    Build assets/sprites/v3/world_tileset_avenue.png (256x128, 32x32, 8x4 = 32 tiles) + .json
    """
    im = Image.open(RAW_TILESET).convert("RGB")
    arr = np.array(im)
    bg_corner = arr[5, 5].astype(np.int32)
    dist = np.abs(arr.astype(np.int32) - bg_corner).sum(axis=-1)
    non_bg = dist > 20
    r_runs = find_runs(non_bg.mean(axis=1) > 0.15, min_len=40)
    c_runs = find_runs(non_bg.mean(axis=0) > 0.15, min_len=40)
    assert len(r_runs) == 4 and len(c_runs) == 8, f"Expected 4x8 tiles, got {len(r_runs)}x{len(c_runs)}"

    def raw_tile(r, c, inset=2):
        y0, y1 = r_runs[r]
        x0, x1 = c_runs[c]
        return arr[y0 + inset:y1 - inset, x0 + inset:x1 - inset].copy()

    def downscale_opaque(rgb_crop, pal_rgb, pal_lab):
        pil = Image.fromarray(rgb_crop, mode="RGB").resize((32, 32), Image.Resampling.LANCZOS)
        return quantize_rgba(pil.convert("RGBA"), pal_rgb, pal_lab)

    def key_slate_void(rgb_crop, ref_rgb=(33, 37, 45), tol=20, seeds=None, interior_holes=False):
        """Remove flat dark slate void (#21252d) around architectural tiles."""
        ref = np.array(ref_rgb, dtype=np.int32)
        def pred(a):
            d = np.sqrt(np.sum((a.astype(np.int32) - ref) ** 2, axis=-1))
            return d <= tol
        bg = flood_fill_bg(rgb_crop, pred, seeds=seeds, connectivity=4)
        if interior_holes:
            bg = bg | pred(rgb_crop)
        rgba = np.zeros((rgb_crop.shape[0], rgb_crop.shape[1], 4), dtype=np.uint8)
        rgba[..., :3] = rgb_crop
        rgba[~bg, 3] = 255
        return rgba

    def downscale_transparent_tile(rgba_crop, pal_rgb, pal_lab, alpha_thresh=120):
        """Downscale a transparent-bg tile to 32x32 with premultiplied alpha."""
        a = rgba_crop[..., 3:4].astype(np.float32) / 255.0
        pm = np.zeros_like(rgba_crop, dtype=np.float32)
        pm[..., :3] = rgba_crop[..., :3].astype(np.float32) * a
        pm[..., 3] = rgba_crop[..., 3].astype(np.float32)
        ch = [Image.fromarray(np.clip(pm[..., c], 0, 255).astype(np.uint8)).resize((32, 32), Image.Resampling.LANCZOS) for c in range(4)]
        res = np.stack([np.array(ci, dtype=np.float32) for ci in ch], axis=-1)
        ra = res[..., 3]
        out = np.zeros((32, 32, 4), dtype=np.uint8)
        vis = ra >= alpha_thresh
        if np.any(vis):
            inv = 255.0 / np.maximum(ra[vis], 1.0)
            for c in range(3):
                out[vis, c] = np.clip(res[vis, c] * inv, 0, 255).astype(np.uint8)
            out[vis, 3] = 255
        return quantize_rgba(Image.fromarray(out), pal_rgb, pal_lab)

    tiles = [None] * 32

    # ── ROW 0: Ground (walkable, opaque 32x32) ──
    # 0..6 use clean palette (no red, no blight magenta); 7:blight_floor allows blight purples
    tiles[0] = downscale_opaque(raw_tile(0, 0), pal_clean, pal_clean_lab)   # cobble_clean
    tiles[1] = downscale_opaque(raw_tile(0, 1), pal_clean, pal_clean_lab)   # cobble_moss
    # 2: asphalt_clean — seamless weathered twilight asphalt (clean center texture of R0C2, zero dark corner chasm!)
    r0c2 = raw_tile(0, 2)
    t2_raw = downscale_opaque(r0c2, pal_clean, pal_clean_lab)
    t2_arr = np.array(t2_raw)
    # Soften overly dark corner crack chasm so open plaza tiles seamlessly without polka-dot repetition
    rng_a = np.random.RandomState(202)
    for y in range(32):
        for x in range(32):
            c = tuple(int(v) for v in t2_arr[y, x, :3])
            if c in (HEX_COLORS["void"], HEX_COLORS["outline"], HEX_COLORS["slate_0"], HEX_COLORS["slate_1"]):
                # Keep only subtle hairline crack hints in center; replace corner voids with slate_3/stone_1
                if x < 10 or x > 22 or y < 8 or y > 22:
                    t2_arr[y, x, :3] = HEX_COLORS["slate_3"] if rng_a.rand() < 0.7 else HEX_COLORS["stone_1"]
                else:
                    t2_arr[y, x, :3] = HEX_COLORS["slate_2"]
    # Add subtle organic asphalt grain speckles
    for _ in range(28):
        gx, gy = rng_a.randint(0, 32), rng_a.randint(0, 32)
        t2_arr[gy, gx, :3] = HEX_COLORS["stone_1"] if rng_a.rand() < 0.55 else HEX_COLORS["slate_2"]
    tiles[2] = Image.fromarray(t2_arr, mode="RGBA")
    tiles[3] = downscale_opaque(raw_tile(0, 3), pal_clean, pal_clean_lab)   # asphalt_crack
    tiles[4] = downscale_opaque(raw_tile(0, 4), pal_clean, pal_clean_lab)   # dirt_path
    tiles[5] = downscale_opaque(raw_tile(0, 5), pal_clean, pal_clean_lab)   # moss_grass
    tiles[6] = downscale_opaque(raw_tile(0, 6), pal_clean, pal_clean_lab)   # puddle
    tiles[7] = downscale_opaque(raw_tile(0, 7), pal_nored, pal_nored_lab)   # blight_floor

    # ── ROW 1: Walls & Obstacles (8..15) ──
    # 8: wall_top — weathered stone coping roof cap harmonized with wall_front & ruined arches
    t8 = Image.new("RGBA", (32, 32), HEX_COLORS["stone_0"] + (255,))
    d8 = ImageDraw.Draw(t8)
    # Recessed weathered stone roof interior (y=0..25) with subtle warm/cool masonry variation
    d8.rectangle([0, 0, 31, 31], fill=HEX_COLORS["slate_2"])
    # Staggered weathered coping slabs with soft mortar (no harsh black grid!)
    slab_rects = [
        (0, 0, 14, 11), (15, 0, 31, 11),
        (0, 12, 8, 22), (9, 12, 23, 22), (24, 12, 31, 22),
        (0, 23, 15, 29), (16, 23, 31, 29),
    ]
    for idx_s, (sx0, sy0, sx1, sy1) in enumerate(slab_rects):
        base_col = HEX_COLORS["stone_0"] if idx_s < 5 else HEX_COLORS["stone_2"]
        hi_col = HEX_COLORS["stone_2"] if idx_s < 5 else HEX_COLORS["stone_3"]
        sh_col = HEX_COLORS["slate_2"] if idx_s < 5 else HEX_COLORS["stone_0"]
        d8.rectangle([sx0, sy0, sx1, sy1], fill=base_col)
        d8.line([(sx0, sy0), (sx1, sy0)], fill=hi_col)
        d8.line([(sx0, sy0), (sx0, sy1)], fill=hi_col)
        d8.line([(sx0, sy1), (sx1, sy1)], fill=sh_col)
        d8.line([(sx1, sy0), (sx1, sy1)], fill=sh_col)
    # Bottom coping lip that meets wall_front's stone top smoothly
    d8.rectangle([0, 30, 31, 30], fill=HEX_COLORS["slate_1"])
    d8.rectangle([0, 31, 31, 31], fill=HEX_COLORS["slate_0"])
    # Weathered speckles, chipped cracks & mossy mortar seams
    rng = np.random.RandomState(301)
    t8_arr = np.array(t8)
    for y in range(1, 29):
        for x in range(0, 32):
            v = rng.rand()
            cur = tuple(int(c) for c in t8_arr[y, x, :3])
            if v < 0.08 and cur in (HEX_COLORS["stone_0"], HEX_COLORS["stone_2"]):
                t8_arr[y, x, :3] = HEX_COLORS["stone_1"]
            elif v > 0.93 and cur == HEX_COLORS["stone_0"]:
                t8_arr[y, x, :3] = HEX_COLORS["stone_2"]
    for (cx, cy) in [(5, 4), (6, 5), (6, 6), (22, 8), (23, 9), (13, 17), (14, 18), (14, 19)]:
        t8_arr[cy, cx, :3] = HEX_COLORS["slate_1"]
    for (mx, my) in [(1, 11), (2, 11), (2, 12), (3, 12), (26, 11), (27, 11), (27, 12), (16, 22), (17, 22)]:
        t8_arr[my, mx, :3] = HEX_COLORS["moss_2"] if (mx + my) % 2 == 0 else HEX_COLORS["moss_3"]
    tiles[8] = Image.fromarray(t8_arr, mode="RGBA")

    # 9: wall_front (weathered brick facade from Raw R1C1, cropping out the dark void strip above the brick)
    # Inspect where the wall starts vertically in R1C1 (around top 18% is dark void)
    r1c1_arr = raw_tile(1, 1)
    ref_void = np.array([33, 37, 45], dtype=np.int32)
    r1c1_nonvoid = np.sqrt(np.sum((r1c1_arr.astype(np.int32) - ref_void) ** 2, axis=-1)) > 24
    # Find first row where >60% of pixels are wall
    wall_rows = np.where(r1c1_nonvoid.mean(axis=1) > 0.55)[0]
    wy0 = int(wall_rows[0]) if len(wall_rows) > 0 else 0
    tiles[9] = downscale_opaque(r1c1_arr[wy0:, :], pal_clean, pal_clean_lab)

    # 10: wall_front_moss (ivy-draped brick from Raw R1C2, same vertical crop alignment)
    r1c2_arr = raw_tile(1, 2)
    r1c2_nonvoid = np.sqrt(np.sum((r1c2_arr.astype(np.int32) - ref_void) ** 2, axis=-1)) > 24
    wall_rows2 = np.where(r1c2_nonvoid.mean(axis=1) > 0.55)[0]
    wy0_2 = int(wall_rows2[0]) if len(wall_rows2) > 0 else wy0
    tiles[10] = downscale_opaque(r1c2_arr[wy0_2:, :], pal_clean, pal_clean_lab)

    # 11: wall_curb_n (Raw R1C3)
    tiles[11] = downscale_opaque(raw_tile(1, 3), pal_clean, pal_clean_lab)

    # 12: pillar_top (Raw R1C4 rebar concrete pillar top, transparent bg around pillar!)
    r1c4_rgba = key_slate_void(raw_tile(1, 4), ref_rgb=(34, 38, 44), tol=22, interior_holes=False)
    tiles[12] = downscale_transparent_tile(r1c4_rgba, pal_clean, pal_clean_lab, alpha_thresh=110)

    # 13: pillar_base (Raw R1C5 pillar base — key out both upper void & flat grey floor around column/rubble!)
    r1c5 = raw_tile(1, 5)
    h5p, w5p, _ = r1c5.shape
    # Flood-fill upper dark slate void AND lower flat grey floor from edges, stopping at the warm concrete pillar & rubble stones!
    def is_pillar_bg(a):
        ar = a[..., 0].astype(np.int32)
        ag = a[..., 1].astype(np.int32)
        ab = a[..., 2].astype(np.int32)
        d_void = np.sqrt((ar - 34) ** 2 + (ag - 39) ** 2 + (ab - 43) ** 2)
        d_floor = np.sqrt((ar - 74) ** 2 + (ag - 74) ** 2 + (ab - 81) ** 2)
        return (d_void <= 22) | ((d_floor <= 18) & (ab >= ar))
    bg13 = flood_fill_bg(r1c5, is_pillar_bg, connectivity=4)
    r1c5_rgba = np.zeros((h5p, w5p, 4), dtype=np.uint8)
    r1c5_rgba[..., :3] = r1c5
    r1c5_rgba[~bg13, 3] = 255
    tiles[13] = downscale_transparent_tile(r1c5_rgba, pal_clean, pal_clean_lab, alpha_thresh=115)

    # 14: fence_iron (Raw R1C6 wrought-iron fence, clean transparent upper gaps between pickets!)
    r1c6 = raw_tile(1, 6)
    # Key out all flat dark slate void pockets between iron bars (tol=18 catches [35,38,44] void while preserving dark iron/rust)
    r1c6_rgba = key_slate_void(r1c6, ref_rgb=(35, 38, 44), tol=18, interior_holes=True)
    tiles[14] = downscale_transparent_tile(r1c6_rgba, pal_clean, pal_clean_lab, alpha_thresh=105)

    # 15: water_deep (Raw R1C7 storm-drain/flooded channel)
    tiles[15] = downscale_opaque(raw_tile(1, 7), pal_clean, pal_clean_lab)

    # ── ROW 2: Architectural Details & Gates (16..23) ──
    # 16: wall_shadow_s (transparent tile with 8px Bayer-dithered #0b0a10 strip along TOP edge)
    s16 = np.zeros((32, 32, 4), dtype=np.uint8)
    for y in range(8):
        # Density ramp: y=0..1 -> 1.0, y=2..3 -> 0.75, y=4..5 -> 0.50, y=6 -> 0.30, y=7 -> 0.15
        density = [1.0, 1.0, 0.78, 0.65, 0.50, 0.38, 0.25, 0.14][y]
        for x in range(32):
            if density > BAYER_4X4[y % 4, x % 4]:
                s16[y, x, :3] = HEX_COLORS["void"]
                s16[y, x, 3] = 255
    tiles[16] = Image.fromarray(s16, mode="RGBA")

    # 17: wall_shadow_e (transparent tile with 8px Bayer-dithered #0b0a10 strip along LEFT edge)
    s17 = np.zeros((32, 32, 4), dtype=np.uint8)
    for x in range(8):
        density = [1.0, 1.0, 0.78, 0.65, 0.50, 0.38, 0.25, 0.14][x]
        for y in range(32):
            if density > BAYER_4X4[y % 4, x % 4]:
                s17[y, x, :3] = HEX_COLORS["void"]
                s17[y, x, 3] = 255
    tiles[17] = Image.fromarray(s17, mode="RGBA")

    # 18: stairs_stone (Raw R2C0)
    tiles[18] = downscale_opaque(raw_tile(2, 0), pal_clean, pal_clean_lab)

    # 19: gate_closed (Ornate brass-and-iron closed gate from Raw R2C2 + R2C3 combined symmetrically!)
    r2c2 = raw_tile(2, 2)
    r2c3 = raw_tile(2, 3)
    # Combine inner gate leaves (skipping outer brick half-pillars or keeping narrow edge posts)
    # R2C2 has brick post on left ~18% and gate leaf on right 82%; R2C3 is mirror.
    # Stitching R2C2[:, 14:] + R2C3[:, :-14] creates a glorious symmetric double-leaf brass gate!
    gl = r2c2[:, 16:]
    gr = r2c3[:, :-16]
    gate_full = np.concatenate([gl, gr], axis=1)
    # Key out dark slate void behind top spikes and between bars
    gate_rgba = key_slate_void(gate_full, ref_rgb=(31, 34, 43), tol=20, interior_holes=False)
    # Also punch out top-half slate void pockets between spears
    top_half = gate_full[:gate_full.shape[0] // 2]
    d_top = np.sqrt(np.sum((top_half.astype(np.int32) - np.array([31, 34, 43])) ** 2, axis=-1))
    gate_rgba[:gate_full.shape[0] // 2][d_top <= 16, 3] = 0
    tiles[19] = downscale_transparent_tile(gate_rgba, pal_clean, pal_clean_lab, alpha_thresh=110)

    # 20: gate_open (Raw R2C4 open gate stone threshold)
    tiles[20] = downscale_opaque(raw_tile(2, 4), pal_clean, pal_clean_lab)

    # 21: arch_top_l (Raw R2C5 left ruined arch — transparent cutout under arch & above top!)
    r2c5 = raw_tile(2, 5)
    # Flood-fill from top edge and bottom-right opening of arch
    h5, w5, _ = r2c5.shape
    seeds5 = [(0, x) for x in range(w5)] + [(h5 - 1, x) for x in range(w5 // 3, w5)] + [(y, w5 - 1) for y in range(h5 // 2, h5)]
    r2c5_rgba = key_slate_void(r2c5, ref_rgb=(32, 36, 44), tol=22, seeds=seeds5, interior_holes=False)
    tiles[21] = downscale_transparent_tile(r2c5_rgba, pal_clean, pal_clean_lab, alpha_thresh=115)

    # 23: arch_top_r (Raw R2C6 right ruined arch — transparent cutout under arch & above top!)
    r2c6 = raw_tile(2, 6)
    h6, w6, _ = r2c6.shape
    seeds6 = [(0, x) for x in range(w6)] + [(h6 - 1, x) for x in range(0, 2 * w6 // 3)] + [(y, 0) for y in range(h6 // 2, h6)]
    r2c6_rgba = key_slate_void(r2c6, ref_rgb=(32, 36, 44), tol=22, seeds=seeds6, interior_holes=False)
    tiles[23] = downscale_transparent_tile(r2c6_rgba, pal_clean, pal_clean_lab, alpha_thresh=115)

    # 22: arch_top_m (continuous cracked mossy stone arch lintel bridge joining arch_top_l & arch_top_r seamlessly!)
    a21 = np.array(tiles[21])
    a23 = np.array(tiles[23])
    # Extract the upper masonry crown from right edge of arch_top_l (x=20..31) & left edge of arch_top_r (x=0..11)
    # so the arch spans smoothly across the middle without a dipping seam!
    a22 = np.zeros((32, 32, 4), dtype=np.uint8)
    # Left 12px mirrors arch_top_l's top span, right 12px mirrors arch_top_r's top span, center 8px keystone bridge
    a22[:, 0:12] = a21[:, 20:32]
    a22[:, 20:32] = a23[:, 0:12]
    # Smoothly fill center 8px (x=12..19) by blending/cloning masonry from columns 10..11 and 20..21
    for x in range(12, 20):
        src_x = 11 if x < 16 else 20
        a22[:, x] = a22[:, src_x]
    # Carve clean gentle keystone arch underside so it arches up smoothly across the middle (bottom y=17 at edges -> y=15 at center)
    for x in range(32):
        # Smooth arch ceiling height
        norm = (x - 15.5) / 16.0
        arch_bot = int(round(15 + 2.5 * (norm * norm)))
        a22[arch_bot + 1:, x, :] = 0
        # Crisp keystone seam & dark underside shadow rim
        if a22[arch_bot, x, 3] > 0:
            a22[arch_bot, x, :3] = HEX_COLORS["outline"]
        if arch_bot - 1 >= 0 and a22[arch_bot - 1, x, 3] > 0:
            a22[arch_bot - 1, x, :3] = HEX_COLORS["stone_0"]
    # Add a central cracked stone keystone accent + hanging moss tuft
    for y in range(6, 15):
        a22[y, 13, :3] = HEX_COLORS["slate_2"]
        a22[y, 18, :3] = HEX_COLORS["slate_2"]
    for (mx, my, col) in [(11, 7, "moss_3"), (12, 8, "moss_4"), (12, 9, "moss_2"), (19, 8, "moss_3"), (20, 9, "moss_4")]:
        if a22[my, mx, 3] > 0:
            a22[my, mx, :3] = HEX_COLORS[col]
    tiles[22] = Image.fromarray(a22, mode="RGBA")

    # ── ROW 3: Ground Decals & Accent Floor (24..31) ──
    # 24: decal_cracks (transparent tile with crisp dark floor cracks + bevel highlight)
    d24 = Image.new("RGBA", (32, 32), (0, 0, 0, 0))
    dr24 = ImageDraw.Draw(d24)
    crack_paths = [
        [(4, 6), (8, 9), (12, 11), (15, 15), (20, 17), (25, 22), (27, 25)],
        [(15, 15), (12, 19), (10, 24), (8, 26)],
        [(12, 11), (16, 8), (21, 7), (24, 5)],
        [(20, 17), (22, 14), (26, 13)],
    ]
    for path in crack_paths:
        # Subtle bevel highlight 1px below-right
        for i in range(len(path) - 1):
            x0, y0 = path[i]
            x1, y1 = path[i + 1]
            dr24.line([(x0 + 1, y0 + 1), (x1 + 1, y1 + 1)], fill=HEX_COLORS["stone_1"] + (255,), width=1)
        for i in range(len(path) - 1):
            dr24.line([path[i], path[i + 1]], fill=HEX_COLORS["outline"] + (255,), width=1)
    # Small chipped stone flake
    dr24.rectangle([14, 14, 16, 15], fill=HEX_COLORS["slate_1"] + (255,))
    tiles[24] = d24

    # 25: decal_leaves (transparent tile with scattered mossy leaf tufts)
    d25 = Image.new("RGBA", (32, 32), (0, 0, 0, 0))
    p25 = d25.load()
    clusters = [
        (7, 8, True), (21, 6, False), (14, 16, True),
        (24, 21, True), (6, 23, False), (16, 26, False),
    ]
    for (cx, cy, big) in clusters:
        # Shadow underneath
        for dx, dy in [(0, 1), (1, 1), (-1, 1)]:
            if 0 <= cx + dx < 32 and 0 <= cy + dy < 32:
                p25[cx + dx, cy + dy] = HEX_COLORS["moss_0"] + (255,)
        # Leaf blades
        pts = [(-2, 0, "moss_2"), (-1, -1, "moss_3"), (0, 0, "moss_3"), (1, -1, "moss_4"), (2, 0, "moss_2")]
        if big:
            pts += [(0, -2, "moss_4"), (-1, 0, "moss_4"), (1, 0, "moss_5"), (-2, -1, "moss_1")]
        for dx, dy, col in pts:
            if 0 <= cx + dx < 32 and 0 <= cy + dy < 32:
                p25[cx + dx, cy + dy] = HEX_COLORS[col] + (255,)
    tiles[25] = d25

    # 26: decal_blight_vein (transparent tile with creeping dark-plum/magenta vein extracted from Raw R3C7!)
    r3c7 = raw_tile(3, 7)
    r7 = r3c7[..., 0].astype(np.int32)
    g7 = r3c7[..., 1].astype(np.int32)
    b7 = r3c7[..., 2].astype(np.int32)
    # In R3C7, the floor tiles are cool grey (~[70, 75, 86] where g ~= r and b slightly higher)
    # while the Blight veins are strongly purple/plum/magenta (r > g + 8 AND b > g + 10) OR very dark vein outline (< 46)
    is_vein = ((r7 - g7) > 8) & ((b7 - g7) > 10)
    # Include dark outline pixels adjacent to purple veins
    is_dark = (r7 < 48) & (g7 < 46) & (b7 < 58)
    # Dilate is_vein by 3px so dark outlines of the tendrils are preserved
    vein_dil = is_vein.copy()
    for _ in range(3):
        tmp = vein_dil.copy()
        tmp[:-1, :] |= vein_dil[1:, :]
        tmp[1:, :] |= vein_dil[:-1, :]
        tmp[:, :-1] |= vein_dil[:, 1:]
        tmp[:, 1:] |= vein_dil[:, :-1]
        vein_dil = tmp
    vein_mask = is_vein | (is_dark & vein_dil)
    vein_mask = clean_small_components(vein_mask, min_pixels=15)
    r3c7_rgba = np.zeros((r3c7.shape[0], r3c7.shape[1], 4), dtype=np.uint8)
    r3c7_rgba[..., :3] = r3c7
    r3c7_rgba[vein_mask, 3] = 255
    tiles[26] = downscale_transparent_tile(r3c7_rgba, pal_nored, pal_nored_lab, alpha_thresh=100)

    # 27: sanctuary_mosaic (Raw R3C1 brass Old Engineer circular courtyard seal!)
    tiles[27] = downscale_opaque(raw_tile(3, 1), pal_clean, pal_clean_lab)

    # 28: curb_edge_s (transparent subtle stone curb south lip)
    d28 = Image.new("RGBA", (32, 32), (0, 0, 0, 0))
    dr28 = ImageDraw.Draw(d28)
    # Stone curb lip along bottom 6px (y=26..31) with mortar seams and shadow
    dr28.rectangle([0, 25, 31, 25], fill=HEX_COLORS["stone_3"] + (255,))
    dr28.rectangle([0, 26, 31, 27], fill=HEX_COLORS["stone_2"] + (255,))
    dr28.rectangle([0, 28, 31, 29], fill=HEX_COLORS["stone_0"] + (255,))
    dr28.rectangle([0, 30, 31, 30], fill=HEX_COLORS["outline"] + (255,))
    # Dithered drop shadow at y=31
    for x in range(0, 32, 2):
        dr28.point((x, 31), fill=HEX_COLORS["void"] + (255,))
    # Vertical stone block seams
    for sx in (7, 16, 25):
        dr28.line([(sx, 25), (sx, 29)], fill=HEX_COLORS["slate_1"] + (255,))
    tiles[28] = d28

    # 29: rubble_decal (transparent rubble stones extracted cleanly from Raw R3C4!)
    r3c4 = raw_tile(3, 4)
    # In R3C4, asphalt floor is cool dark blue-grey (~[33..68, 36..68, 45..78] where b > r + 4 and lum < 80)
    # Concrete rubble slabs are warm grey/tan ([100..155, 95..148, 85..135] where r >= b - 3) + dark edges
    r4 = r3c4[..., 0].astype(np.int32)
    g4 = r3c4[..., 1].astype(np.int32)
    b4 = r3c4[..., 2].astype(np.int32)
    # Floor background is cool dark slate: b > r + 4 and r < 76
    is_floor4 = (b4 > r4 + 3) & (r4 < 78) & (g4 < 78)
    # Keep rubble stones & shadows right around them
    stone_core = (~is_floor4) & (r4 > 75)
    # Dilate stone_core slightly to capture crisp dark rock outlines
    s_dil = stone_core.copy()
    for _ in range(3):
        tmp = s_dil.copy()
        tmp[:-1, :] |= s_dil[1:, :]
        tmp[1:, :] |= s_dil[:-1, :]
        tmp[:, :-1] |= s_dil[:, 1:]
        tmp[:, 1:] |= s_dil[:, :-1]
        s_dil = tmp
    rubble_mask = stone_core | (s_dil & (r4 < 50) & (b4 < 62))
    rubble_mask = clean_small_components(rubble_mask, min_pixels=18)
    r3c4_rgba = np.zeros((r3c4.shape[0], r3c4.shape[1], 4), dtype=np.uint8)
    r3c4_rgba[..., :3] = r3c4
    r3c4_rgba[rubble_mask, 3] = 255
    tiles[29] = downscale_transparent_tile(r3c4_rgba, pal_clean, pal_clean_lab, alpha_thresh=115)

    # 30: white_root_bloom (transparent glowing cream-teal White-Root flowers from Raw R3C6 + blossoms!)
    r3c6 = raw_tile(3, 6)
    # R3C6 sits on uniform flat dark slate [32, 36, 45] — flood-fill keys out the background cleanly!
    r3c6_rgba = key_slate_void(r3c6, ref_rgb=(33, 37, 45), tol=18, interior_holes=False)
    t30 = downscale_transparent_tile(r3c6_rgba, pal_clean, pal_clean_lab, alpha_thresh=110).copy()
    # Accent with 3 crisp glowing White-Root blossom tips (from R3C5 inspiration)
    p30 = t30.load()
    for (fx, fy) in [(11, 10), (20, 12), (16, 17)]:
        p30[fx, fy] = HEX_COLORS["white"] + (255,)
        for dx, dy in [(-1, 0), (1, 0), (0, -1), (0, 1)]:
            if p30[fx + dx, fy + dy][3] > 0:
                p30[fx + dx, fy + dy] = HEX_COLORS["teal_6"] + (255,)
    tiles[30] = t30

    # 31: void_dark (solid #0b0a10)
    tiles[31] = Image.new("RGBA", (32, 32), HEX_COLORS["void"] + (255,))

    # Pack into 256x128 (8x4)
    sheet = Image.new("RGBA", (256, 128), (0, 0, 0, 0))
    for idx, t in enumerate(tiles):
        col = idx % 8
        row = idx // 8
        sheet.paste(t, (col * 32, row * 32))

    os.makedirs(OUT_DIR, exist_ok=True)
    sheet_path = os.path.join(OUT_DIR, "world_tileset_avenue.png")
    sheet.save(sheet_path, format="PNG")

    tile_names = [
        "cobble_clean", "cobble_moss", "asphalt_clean", "asphalt_crack",
        "dirt_path", "moss_grass", "puddle", "blight_floor",
        "wall_top", "wall_front", "wall_front_moss", "wall_curb_n",
        "pillar_top", "pillar_base", "fence_iron", "water_deep",
        "wall_shadow_s", "wall_shadow_e", "stairs_stone", "gate_closed",
        "gate_open", "arch_top_l", "arch_top_m", "arch_top_r",
        "decal_cracks", "decal_leaves", "decal_blight_vein", "sanctuary_mosaic",
        "curb_edge_s", "rubble_decal", "white_root_bloom", "void_dark"
    ]
    meta = {
        "tileWidth": 32,
        "tileHeight": 32,
        "columns": 8,
        "rows": 4,
        "tileMapping": {name: i for i, name in enumerate(tile_names)},
        "tiles": tile_names,
    }
    with open(os.path.join(OUT_DIR, "world_tileset_avenue.json"), "w") as f:
        json.dump(meta, f, indent=2)

    print(f"[build_v3_m1] Saved {sheet_path} (256x128, 32 tiles)")
    return sheet, tiles, tile_names


def detect_props_plate():
    """Auto-detect the 3 rows (6 + 7 + 4 objects) in props_lobber_raw.png."""
    im = Image.open(RAW_PROPS).convert("RGB")
    arr = np.array(im)
    is_bg = (arr[..., 0] > 210) & (arr[..., 1] < 90) & (arr[..., 2] > 210)
    fg = ~is_bg
    rbands = find_runs(fg.sum(axis=1) > 10, min_len=20)
    assert len(rbands) == 3, f"Expected 3 rows in props plate, got {len(rbands)}"
    rows = []
    for (y0, y1) in rbands:
        cbands = find_runs(fg[y0:y1].sum(axis=0) > 5, min_len=15)
        items = []
        for (x0, x1) in cbands:
            sub = fg[y0:y1, x0:x1]
            ys, xs = np.where(sub)
            items.append((int(x0 + xs.min()), int(y0 + ys.min()), int(x0 + xs.max() + 1), int(y0 + ys.max() + 1)))
        rows.append(items)
    assert len(rows[0]) == 6 and len(rows[1]) == 7 and len(rows[2]) == 4, (
        f"Expected 6, 7, 4 items; got {[len(r) for r in rows]}"
    )
    return arr, rows


def draw_canister_broken():
    """Craft crisp 32x32 shattered Old Engineer teal-glass canister + weathered brass caps matching canister_intact."""
    img = Image.new("RGBA", (32, 32), (0, 0, 0, 0))
    d = ImageDraw.Draw(img)
    # Subtle glowing teal liquid spill puddle on ground (y=21..29)
    d.ellipse([5, 22, 26, 29], fill=HEX_COLORS["teal_0"] + (255,), outline=HEX_COLORS["slate_0"] + (255,))
    d.ellipse([7, 23, 24, 28], fill=HEX_COLORS["teal_2"] + (255,))
    d.ellipse([10, 24, 21, 27], fill=HEX_COLORS["teal_3"] + (255,))
    d.line([(12, 25), (18, 25)], fill=HEX_COLORS["teal_5"] + (255,))

    # Broken weathered brass base cylinder (left-center, matching canister_intact palette!)
    d.rectangle([7, 17, 17, 25], fill=HEX_COLORS["brass_1"] + (255,), outline=HEX_COLORS["wood_0"] + (255,))
    d.rectangle([8, 18, 16, 24], fill=HEX_COLORS["brass_2"] + (255,))
    d.rectangle([9, 18, 14, 22], fill=HEX_COLORS["brass_3"] + (255,))
    d.line([(9, 18), (15, 18)], fill=HEX_COLORS["brass_4"] + (255,))
    d.line([(8, 24), (16, 24)], fill=HEX_COLORS["brass_0"] + (255,))
    # Rivet dots on brass collar
    for rx in (9, 12, 15):
        img.putpixel((rx, 23), HEX_COLORS["brass_4"] + (255,))

    # Jagged broken teal glass walls rising from brass base
    d.polygon([(8, 17), (9, 12), (12, 16), (13, 13), (16, 17)], fill=HEX_COLORS["teal_3"] + (255,), outline=HEX_COLORS["teal_0"] + (255,))
    d.line([(9, 13), (10, 16)], fill=HEX_COLORS["teal_5"] + (255,))
    d.line([(13, 14), (14, 17)], fill=HEX_COLORS["teal_4"] + (255,))
    img.putpixel((9, 12), HEX_COLORS["teal_6"] + (255,))

    # Knocked-off weathered brass top cap tilted to the right
    d.ellipse([18, 19, 26, 25], fill=HEX_COLORS["brass_1"] + (255,), outline=HEX_COLORS["wood_0"] + (255,))
    d.ellipse([19, 19, 25, 23], fill=HEX_COLORS["brass_3"] + (255,))
    d.line([(20, 20), (24, 20)], fill=HEX_COLORS["brass_4"] + (255,))
    d.point((22, 21), fill=HEX_COLORS["brass_5"] + (255,))

    # Scattered glittering teal glass shards around spill
    shards = [
        [(6, 26), (8, 24), (9, 27)],
        [(16, 26), (18, 25), (19, 28)],
        [(23, 26), (26, 25), (25, 28)],
        [(11, 27), (13, 26), (14, 28)],
    ]
    for sh in shards:
        d.polygon(sh, fill=HEX_COLORS["teal_4"] + (255,), outline=HEX_COLORS["teal_0"] + (255,))
    img.putpixel((7, 25), HEX_COLORS["teal_6"] + (255,))
    img.putpixel((24, 26), HEX_COLORS["teal_5"] + (255,))
    return img


def draw_grass_tuft(sway_right=0):
    """Craft lush 32x32 swaying mossy twilight grass cluster (softer foliage outlines matching planter_moss)."""
    img = Image.new("RGBA", (32, 32), (0, 0, 0, 0))
    d = ImageDraw.Draw(img)
    # Soft grounded shadow & soil base
    d.ellipse([8, 25, 23, 29], fill=HEX_COLORS["moss_0"] + (255,))
    d.ellipse([10, 25, 21, 28], fill=HEX_COLORS["wood_1"] + (255,))

    blades = [
        (10, 10, -4 + sway_right, "moss_1", "moss_3"),
        (12, 14, -2 + sway_right, "moss_2", "moss_4"),
        (14, 17, -1 + sway_right, "moss_2", "moss_5"),
        (16, 18,  1 + sway_right, "moss_3", "moss_5"),
        (18, 15,  2 + sway_right, "moss_2", "moss_4"),
        (20, 12,  4 + sway_right, "moss_2", "moss_3"),
        (22,  9,  5 + sway_right, "moss_1", "moss_3"),
        (15, 11,  0 + sway_right, "moss_3", "moss_5"),
    ]
    # Soft dark-moss foliage backing (never harsh black grids between blades!)
    for bx, bh, lx, _, _ in blades:
        tx = max(3, min(28, bx + lx))
        ty = max(5, 27 - bh)
        mx = (bx + tx) // 2
        my = (27 + ty) // 2
        for ox, oy in [(-1, 0), (1, 0), (0, 1)]:
            d.line([(bx + ox, 27 + oy), (mx + ox, my + oy), (tx + ox, ty + oy)],
                   fill=HEX_COLORS["moss_0"] + (255,), width=1)
    # Lush moss blades with top-left sunlit tips
    for bx, bh, lx, cmid, ctip in blades:
        tx = max(3, min(28, bx + lx))
        ty = max(5, 27 - bh)
        mx = (bx + tx) // 2
        my = (27 + ty) // 2
        d.line([(bx, 27), (mx, my)], fill=HEX_COLORS[cmid] + (255,), width=2)
        d.line([(mx, my), (tx, ty)], fill=HEX_COLORS[ctip] + (255,), width=1)
        img.putpixel((tx, ty), HEX_COLORS["moss_5"] + (255,))
    return img


def draw_vine_hang():
    """Craft lush 32x32 hanging ivy + dark-plum Blight vine drape with soft foliage shading."""
    img = Image.new("RGBA", (32, 32), (0, 0, 0, 0))
    d = ImageDraw.Draw(img)
    strands = [
        [(9, 2), (8, 8), (10, 14), (9, 21), (11, 26)],
        [(16, 2), (17, 9), (15, 16), (17, 23), (16, 29)],
        [(23, 2), (22, 7), (24, 13), (22, 19), (23, 24)],
    ]
    # Soft moss/plum shadow pass
    for idx_st, pts in enumerate(strands):
        sh_col = HEX_COLORS["plum_dark"] if idx_st == 1 else HEX_COLORS["moss_0"]
        for i in range(len(pts) - 1):
            d.line([(pts[i][0] + 1, pts[i][1] + 1), (pts[i + 1][0] + 1, pts[i + 1][1] + 1)],
                   fill=sh_col + (255,), width=1)
    stem_cols = [HEX_COLORS["moss_1"], HEX_COLORS["plum_mid"], HEX_COLORS["moss_1"]]
    for pts, scol in zip(strands, stem_cols):
        for i in range(len(pts) - 1):
            d.line([pts[i], pts[i + 1]], fill=scol + (255,), width=1)

    leaves = [
        (7, 5, "moss_3"), (11, 6, "moss_4"), (7, 11, "moss_2"), (11, 15, "moss_4"),
        (8, 19, "moss_3"), (12, 23, "moss_2"),
        (14, 5, "moss_4"), (19, 7, "moss_3"), (13, 12, "violet_dark"), (18, 14, "moss_4"),
        (14, 20, "violet_mid"), (19, 22, "moss_3"), (15, 26, "violet_dark"),
        (21, 4, "moss_3"), (25, 8, "moss_4"), (21, 12, "moss_3"), (25, 16, "moss_2"),
        (21, 20, "moss_3"),
    ]
    for (lx, ly, col) in leaves:
        base_sh = HEX_COLORS["moss_0"] if "moss" in col else HEX_COLORS["plum_dark"]
        d.rectangle([lx - 1, ly, lx + 1, ly + 1], fill=base_sh + (255,))
        d.rectangle([lx - 1, ly - 1, lx + 1, ly], fill=HEX_COLORS[col] + (255,))
        d.point((lx, ly - 1), fill=HEX_COLORS["moss_5" if "moss" in col else "violet_hi"] + (255,))
    img.putpixel((15, 19), HEX_COLORS["magenta_mid"] + (255,))
    img.putpixel((16, 19), HEX_COLORS["violet_hi"] + (255,))
    return img


def build_props_and_car(plate_rgb, rows, pal_nored, pal_nored_lab, pal_clean, pal_clean_lab):
    """
    Build:
      - assets/sprites/v3/prop_car.png (64x48)
      - assets/sprites/v3/ruin_props_destructibles.png (256x64, 32x32, 8x2) + .json
    """
    # 1. Standalone prop_car.png (64x48) from Row 0 col 0
    car_raw = extract_magenta_sprite(plate_rgb, rows[0][0], pad=6, aggressive_halo=False)
    car_img = resize_and_place_rgba(
        car_raw, 64, 48, max_w=60, max_h=42,
        pal_rgb=pal_clean, pal_lab=pal_clean_lab,
        bottom_pad=3, add_outline=False, alpha_thresh=115
    )
    car_path = os.path.join(OUT_DIR, "prop_car.png")
    car_img.save(car_path, format="PNG")
    print(f"[build_v3_m1] Saved {car_path} (64x48)")

    # 2. 16 props in ruin_props_destructibles.png (256x64, 32x32, 8x2)
    # Extract each raw prop cleanly
    def prep_prop(r_idx, c_idx, max_w=28, max_h=28, bottom_pad=2, aggressive_halo=False, add_outline=False):
        raw = extract_magenta_sprite(plate_rgb, rows[r_idx][c_idx], pad=6, aggressive_halo=aggressive_halo)
        return resize_and_place_rgba(
            raw, 32, 32, max_w=max_w, max_h=max_h,
            pal_rgb=pal_clean, pal_lab=pal_clean_lab,
            bottom_pad=bottom_pad, add_outline=add_outline, alpha_thresh=115
        )

    props = [None] * 16
    props[0] = prep_prop(0, 1, max_w=26, max_h=26, bottom_pad=2)              # crate_intact
    props[1] = prep_prop(0, 2, max_w=28, max_h=22, bottom_pad=2)              # crate_broken
    props[2] = prep_prop(0, 3, max_w=20, max_h=28, bottom_pad=2)              # canister_intact
    props[3] = draw_canister_broken()                                          # canister_broken
    props[4] = prep_prop(0, 4, max_w=28, max_h=26, bottom_pad=2)              # chest_closed
    props[5] = prep_prop(0, 5, max_w=28, max_h=28, bottom_pad=2)              # chest_open
    props[6] = prep_prop(1, 0, max_w=26, max_h=26, bottom_pad=2)              # lever_off
    props[7] = prep_prop(1, 1, max_w=26, max_h=26, bottom_pad=2)              # lever_on
    props[8] = prep_prop(1, 2, max_w=24, max_h=28, bottom_pad=2)              # terminal_idle
    props[9] = prep_prop(1, 3, max_w=16, max_h=29, bottom_pad=1)              # lamp_post_lit
    # Sapling: aggressive halo removal + crisp dark outline around canopy!
    props[10] = prep_prop(1, 4, max_w=26, max_h=27, bottom_pad=2, aggressive_halo=True, add_outline=True)
    props[11] = prep_prop(1, 5, max_w=28, max_h=26, bottom_pad=2)             # planter_moss
    props[12] = draw_grass_tuft(sway_right=0)                                  # grass_tuft_1
    props[13] = draw_grass_tuft(sway_right=3)                                  # grass_tuft_2
    props[14] = draw_vine_hang()                                               # vine_hang_1
    props[15] = prep_prop(1, 6, max_w=28, max_h=28, bottom_pad=2)             # bench_ruin

    sheet = Image.new("RGBA", (256, 64), (0, 0, 0, 0))
    for i, p in enumerate(props):
        sheet.paste(p, ((i % 8) * 32, (i // 8) * 32))
    sheet_path = os.path.join(OUT_DIR, "ruin_props_destructibles.png")
    sheet.save(sheet_path, format="PNG")

    prop_names = [
        "crate_intact", "crate_broken", "canister_intact", "canister_broken",
        "chest_closed", "chest_open", "lever_off", "lever_on",
        "terminal_idle", "lamp_post_lit", "sapling_glow", "planter_moss",
        "grass_tuft_1", "grass_tuft_2", "vine_hang_1", "bench_ruin"
    ]
    meta = {
        "frameWidth": 32,
        "frameHeight": 32,
        "columns": 8,
        "rows": 2,
        "frameMapping": {name: i for i, name in enumerate(prop_names)},
        "frames": prop_names,
    }
    with open(os.path.join(OUT_DIR, "ruin_props_destructibles.json"), "w") as f:
        json.dump(meta, f, indent=2)
    print(f"[build_v3_m1] Saved {sheet_path} (256x64, 16 props)")
    return car_img, sheet, props, prop_names


def build_spore_lobber(plate_rgb, rows, pal_nored, pal_nored_lab):
    """
    Build assets/sprites/v3/spore_lobber.png (256x128, 64x64, 4x2 = 8 frames) + .json
    Unified crop box across all 4 raw frames so roots stay 100% locked!
    """
    lobber_boxes = rows[2]
    # Compute unified bottom and height across all 4 frames
    max_y1 = max(b[3] for b in lobber_boxes)
    min_y0 = min(b[1] for b in lobber_boxes)
    uni_h = max_y1 - min_y0 + 10
    max_w_raw = max(b[2] - b[0] for b in lobber_boxes) + 12

    raw_frames = []
    for (x0, y0, x1, y1) in lobber_boxes:
        cx = (x0 + x1) // 2
        ux0 = max(0, cx - max_w_raw // 2)
        ux1 = min(plate_rgb.shape[1], ux0 + max_w_raw)
        uy0 = max(0, max_y1 - uni_h + 4)
        uy1 = min(plate_rgb.shape[0], max_y1 + 4)
        spr = extract_magenta_sprite(plate_rgb, (ux0, uy0, ux1, uy1), pad=0, aggressive_halo=False, keep_interior_magenta=True)
        raw_frames.append(spr)

    def to_64(spr_img, scale_x=1.0, scale_y=1.0, brighten_amber=False):
        # Uniform scaling based on unified canvas so roots stay identical size!
        arr = np.array(spr_img.convert("RGBA"))
        sh, sw, _ = arr.shape
        # Target height ~58px (leaves 2px top + 4px bottom margin inside 64x64)
        base_scale = min(56.0 / sw, 58.0 / sh)
        nw = max(1, int(round(sw * base_scale * scale_x)))
        nh = max(1, int(round(sh * base_scale * scale_y)))

        if brighten_amber:
            # Boost warm amber/yellow glow pixels for peak telegraph flash!
            r = arr[..., 0].astype(np.float32)
            g = arr[..., 1].astype(np.float32)
            b = arr[..., 2].astype(np.float32)
            warm = (arr[..., 3] > 0) & (r > 135) & (g > 75)
            arr = arr.copy()
            arr[warm, 0] = np.clip(r[warm] * 1.25 + 25, 0, 255).astype(np.uint8)
            arr[warm, 1] = np.clip(g[warm] * 1.32 + 25, 0, 255).astype(np.uint8)
            arr[warm, 2] = np.clip(b[warm] * 1.15 + 18, 0, 255).astype(np.uint8)

        # Premultiplied LANCZOS resize
        a = arr[..., 3:4].astype(np.float32) / 255.0
        pm = np.zeros_like(arr, dtype=np.float32)
        pm[..., :3] = arr[..., :3].astype(np.float32) * a
        pm[..., 3] = arr[..., 3].astype(np.float32)
        ch = [Image.fromarray(np.clip(pm[..., c], 0, 255).astype(np.uint8)).resize((nw, nh), Image.Resampling.LANCZOS) for c in range(4)]
        res = np.stack([np.array(ci, dtype=np.float32) for ci in ch], axis=-1)
        ra = res[..., 3]
        out = np.zeros((nh, nw, 4), dtype=np.uint8)
        vis = ra >= 115
        if np.any(vis):
            inv = 255.0 / np.maximum(ra[vis], 1.0)
            for c in range(3):
                out[vis, c] = np.clip(res[vis, c] * inv, 0, 255).astype(np.uint8)
            out[vis, 3] = 255

        q = np.array(quantize_rgba(Image.fromarray(out), pal_nored, pal_nored_lab))
        # Ensure zero pure chroma-key magenta residue
        mag = (q[..., 3] > 0) & (q[..., 0] > 200) & (q[..., 1] < 80) & (q[..., 2] > 200)
        q[mag, :3] = HEX_COLORS["magenta_mid"]

        # Anchor bottom of roots at y=61, horizontally centered at x=31.5
        ys, xs = np.where(q[..., 3] > 0)
        sub = q[ys.min():ys.max() + 1, xs.min():xs.max() + 1]
        sh2, sw2 = sub.shape[:2]
        cell = np.zeros((64, 64, 4), dtype=np.uint8)
        # Center horizontally by overall sprite box (keeps root centerline locked)
        px = (64 - sw2) // 2
        px = max(2, min(62 - sw2, px))
        py = 61 - sh2
        py = max(2, min(62 - sh2, py))
        cell[py:py + sh2, px:px + sw2] = sub
        return Image.fromarray(cell, mode="RGBA")

    f0 = to_64(raw_frames[0], scale_x=1.00, scale_y=1.00)                       # idle 0: closed
    f1 = to_64(raw_frames[0], scale_x=1.04, scale_y=0.95)                       # idle 1: breathing squash
    f2 = to_64(raw_frames[1], scale_x=1.00, scale_y=1.00)                       # idle 2: partial petal glow
    f3 = to_64(raw_frames[0], scale_x=0.98, scale_y=1.03)                       # idle 3: closing settle

    f4 = to_64(raw_frames[1], scale_x=1.00, scale_y=1.00)                       # telegraph 0: opening glow
    f5 = to_64(raw_frames[2], scale_x=1.00, scale_y=1.00)                       # telegraph 1: swelling amber
    f6 = to_64(raw_frames[2], scale_x=1.05, scale_y=1.04, brighten_amber=True)  # telegraph 2: peak flash!
    f7 = to_64(raw_frames[3], scale_x=1.00, scale_y=1.00)                       # telegraph 3: firing spore!

    frames = [f0, f1, f2, f3, f4, f5, f6, f7]
    sheet = Image.new("RGBA", (256, 128), (0, 0, 0, 0))
    for i, fr in enumerate(frames):
        sheet.paste(fr, ((i % 4) * 64, (i // 4) * 64))

    sheet_path = os.path.join(OUT_DIR, "spore_lobber.png")
    sheet.save(sheet_path, format="PNG")

    meta = {
        "frameWidth": 64,
        "frameHeight": 64,
        "columns": 4,
        "rows": 2,
        "anims": {
            "idle": {"start": 0, "end": 3, "frameRate": 5, "repeat": -1},
            "telegraph_spit": {"start": 4, "end": 7, "frameRate": 7, "repeat": 0},
        },
    }
    with open(os.path.join(OUT_DIR, "spore_lobber.json"), "w") as f:
        json.dump(meta, f, indent=2)
    print(f"[build_v3_m1] Saved {sheet_path} (256x128, 8 frames)")
    return sheet, frames


def build_combat_fx():
    """
    Build crisp pure-pixel-art Palette v2 combat FX (0/255 alpha, zero anti-aliasing, zero scarf red):
      - slash_arc.png      (192x48, 48x48 x 4f) + .json
      - impacts.png        (128x32, 32x32 x 4f) + .json
      - telegraph_ring.png (128x32, 32x32 x 4f) + .json
    """
    # ── 1. slash_arc.png (48x48 x 4f, East-facing HLD crescent sweep, steady cx ~ 28-30) ──
    slash_frames = []
    cx_origin, cy_origin = 15.0, 23.5
    for fi in range(4):
        arr = np.zeros((48, 48, 4), dtype=np.uint8)
        for y in range(2, 46):
            for x in range(2, 46):
                dx = x - cx_origin
                dy = y - cy_origin
                r = math.hypot(dx, dy)
                ang = math.atan2(dy, dx)  # -pi..pi, 0 is East

                if fi == 0:
                    # Frame 0: crisp thin spark startup arc (upper-to-mid crescent)
                    if -1.18 <= ang <= 0.72:
                        # Tapered crescent width
                        t = (ang + 1.18) / (0.72 + 1.18)
                        r_out = 21.5 + 1.2 * math.sin(t * math.pi)
                        thick = 2.6 * math.sin(t * math.pi) + 0.6
                        if r_out - thick <= r <= r_out:
                            if r >= r_out - 1.1:
                                col = HEX_COLORS["white"]
                            elif r >= r_out - 2.0:
                                col = HEX_COLORS["teal_6"]
                            else:
                                col = HEX_COLORS["brass_5"]
                            arr[y, x, :3] = col
                            arr[y, x, 3] = 255

                elif fi == 1:
                    # Frame 1: bold sweeping full HLD crescent smear (-1.38 .. +1.35 rad)
                    if -1.38 <= ang <= 1.35:
                        t = (ang + 1.38) / (1.35 + 1.38)
                        env = math.sin(t * math.pi) ** 0.72
                        r_out = 23.5 + 1.8 * env
                        thick = 10.5 * env + 1.0
                        if r_out - thick <= r <= r_out:
                            depth = (r_out - r) / max(thick, 0.01)
                            if depth < 0.22:
                                col = HEX_COLORS["white"]
                            elif depth < 0.44:
                                col = HEX_COLORS["teal_6"]
                            elif 0.44 <= depth < 0.56 and 0.18 < t < 0.85:
                                # Woven brass Old-Engineer thread spine!
                                col = HEX_COLORS["amber_2"] if depth < 0.50 else HEX_COLORS["brass_4"]
                            elif depth < 0.74:
                                col = HEX_COLORS["teal_5"]
                            elif depth < 0.89:
                                col = HEX_COLORS["teal_4"]
                            else:
                                col = HEX_COLORS["teal_3"]
                            arr[y, x, :3] = col
                            arr[y, x, 3] = 255

                elif fi == 2:
                    # Frame 2: trailing wispy arc with pixel breakup notches (-0.95 .. +1.42 rad)
                    if -0.95 <= ang <= 1.42:
                        t = (ang + 0.95) / (1.42 + 0.95)
                        env = math.sin(t * math.pi) ** 0.85
                        r_out = 25.0 + 1.0 * env
                        thick = 5.8 * env + 0.6
                        # Stepped pixel breakup on inner trail
                        notch = ((x * 3 + y * 5) % 7 == 0)
                        if r_out - thick <= r <= r_out:
                            depth = (r_out - r) / max(thick, 0.01)
                            if depth > 0.65 and notch:
                                continue
                            if depth < 0.28 and t > 0.35:
                                col = HEX_COLORS["teal_6"]
                            elif depth < 0.52:
                                col = HEX_COLORS["teal_5"]
                            elif 0.52 <= depth < 0.68 and 0.25 < t < 0.8:
                                col = HEX_COLORS["brass_5"]
                            else:
                                col = HEX_COLORS["teal_3"] if depth < 0.82 else HEX_COLORS["teal_2"]
                            arr[y, x, :3] = col
                            arr[y, x, 3] = 255

                elif fi == 3:
                    # Frame 3: fading crisp pixel flecks along outer arc (-0.85 .. +1.25 rad)
                    if -0.85 <= ang <= 1.25:
                        if 23.0 <= r <= 27.0:
                            # Deterministic crisp spark clusters
                            hval = (x * 17 + y * 31) % 19
                            if hval in (0, 1, 7):
                                col = HEX_COLORS["teal_5"] if hval == 0 else (HEX_COLORS["brass_5"] if hval == 1 else HEX_COLORS["teal_3"])
                                arr[y, x, :3] = col
                                arr[y, x, 3] = 255

        # Add crisp accent spark flecks for dynamic HLD feel
        extra_sparks = {
            0: [(35, 11, "white"), (36, 12, "teal_5"), (37, 17, "amber_2"), (36, 26, "teal_5"), (33, 33, "brass_5")],
            1: [(38, 9, "white"), (42, 18, "teal_6"), (42, 29, "white"), (37, 38, "amber_2"), (28, 6, "teal_5"), (29, 41, "teal_5")],
            2: [(40, 13, "teal_5"), (43, 24, "white"), (41, 34, "amber_2"), (34, 41, "teal_4"), (32, 8, "teal_3")],
            3: [(38, 12, "teal_5"), (39, 12, "teal_4"), (42, 22, "teal_6"), (42, 23, "teal_4"), (40, 32, "amber_2"), (35, 38, "teal_3"), (33, 9, "brass_4")],
        }
        for (sx, sy, cname) in extra_sparks[fi]:
            arr[sy, sx, :3] = HEX_COLORS[cname]
            arr[sy, sx, 3] = 255

        slash_frames.append(Image.fromarray(arr, mode="RGBA"))

    slash_sheet = Image.new("RGBA", (192, 48), (0, 0, 0, 0))
    for i, fr in enumerate(slash_frames):
        slash_sheet.paste(fr, (i * 48, 0))
    slash_sheet.save(os.path.join(OUT_DIR, "slash_arc.png"), format="PNG")
    with open(os.path.join(OUT_DIR, "slash_arc.json"), "w") as f:
        json.dump({
            "frameWidth": 48, "frameHeight": 48, "columns": 4, "rows": 1,
            "anims": {"slash": {"start": 0, "end": 3, "frameRate": 20, "repeat": 0}},
        }, f, indent=2)

    # ── 2. impacts.png (128x32, 32x32 x 4f, crisp radial hit-spark burst) ──
    impact_frames = []
    for fi in range(4):
        im = Image.new("RGBA", (32, 32), (0, 0, 0, 0))
        d = ImageDraw.Draw(im)
        cx, cy = 15, 15
        if fi == 0:
            # Star flash: bold bright 4-point star + diagonal teal ticks
            d.line([(cx - 10, cy), (cx + 10, cy)], fill=HEX_COLORS["amber_2"] + (255,), width=1)
            d.line([(cx, cy - 10), (cx, cy + 10)], fill=HEX_COLORS["amber_2"] + (255,), width=1)
            d.line([(cx - 7, cy), (cx + 7, cy)], fill=HEX_COLORS["white"] + (255,), width=1)
            d.line([(cx, cy - 7), (cx, cy + 7)], fill=HEX_COLORS["white"] + (255,), width=1)
            d.rectangle([cx - 3, cy - 3, cx + 3, cy + 3], fill=HEX_COLORS["cream"] + (255,))
            d.rectangle([cx - 2, cy - 2, cx + 2, cy + 2], fill=HEX_COLORS["white"] + (255,))
            for sgnx in (-1, 1):
                for sgny in (-1, 1):
                    d.line([(cx + sgnx * 3, cy + sgny * 3), (cx + sgnx * 6, cy + sgny * 6)],
                           fill=HEX_COLORS["teal_5"] + (255,), width=1)
        elif fi == 1:
            # Radial pixel sparks + crisp hollow diamond burst
            d.polygon([(cx, cy - 9), (cx + 9, cy), (cx, cy + 9), (cx - 9, cy)],
                      outline=HEX_COLORS["teal_5"] + (255,))
            d.polygon([(cx, cy - 7), (cx + 7, cy), (cx, cy + 7), (cx - 7, cy)],
                      outline=HEX_COLORS["white"] + (255,))
            rays = [
                (0, -12, "amber_2"), (0, 12, "amber_2"), (-12, 0, "amber_2"), (12, 0, "amber_2"),
                (-8, -8, "amber_1"), (8, -8, "amber_1"), (-8, 8, "amber_1"), (8, 8, "amber_1"),
            ]
            for dx, dy, c in rays:
                sx, sy = cx + int(dx * 0.55), cy + int(dy * 0.55)
                d.line([(sx, sy), (cx + dx, cy + dy)], fill=HEX_COLORS[c] + (255,), width=1)
                im.putpixel((cx + dx, cy + dy), HEX_COLORS["cream"] + (255,))
        elif fi == 2:
            # Expanding embers & ash flecks
            pts = [
                (cx - 12, cy - 2, "amber_1"), (cx - 11, cy - 2, "amber_2"),
                (cx + 12, cy + 2, "amber_1"), (cx + 11, cy + 2, "amber_2"),
                (cx - 2, cy - 12, "teal_4"), (cx - 2, cy - 11, "teal_5"),
                (cx + 2, cy + 12, "teal_4"), (cx + 2, cy + 11, "teal_5"),
                (cx - 9, cy - 9, "amber_2"), (cx + 9, cy - 9, "brass_5"),
                (cx - 9, cy + 9, "brass_5"), (cx + 9, cy + 9, "amber_2"),
                (cx - 6, cy + 3, "stone_3"), (cx + 6, cy - 3, "stone_3"),
                (cx + 3, cy + 7, "teal_3"), (cx - 3, cy - 7, "teal_3"),
            ]
            for px, py, c in pts:
                im.putpixel((px, py), HEX_COLORS[c] + (255,))
        elif fi == 3:
            # Settling outer flecks
            pts = [
                (cx - 13, cy - 3, "brass_4"), (cx + 13, cy + 3, "brass_4"),
                (cx - 3, cy - 13, "teal_3"), (cx + 3, cy + 13, "teal_3"),
                (cx - 10, cy - 10, "stone_2"), (cx + 10, cy - 10, "stone_2"),
                (cx - 10, cy + 10, "stone_2"), (cx + 10, cy + 10, "stone_2"),
            ]
            for px, py, c in pts:
                im.putpixel((px, py), HEX_COLORS[c] + (255,))
        impact_frames.append(im)

    imp_sheet = Image.new("RGBA", (128, 32), (0, 0, 0, 0))
    for i, fr in enumerate(impact_frames):
        imp_sheet.paste(fr, (i * 32, 0))
    imp_sheet.save(os.path.join(OUT_DIR, "impacts.png"), format="PNG")
    with open(os.path.join(OUT_DIR, "impacts.json"), "w") as f:
        json.dump({
            "frameWidth": 32, "frameHeight": 32, "columns": 4, "rows": 1,
            "anims": {"impact": {"start": 0, "end": 3, "frameRate": 18, "repeat": 0}},
        }, f, indent=2)

    # ── 3. telegraph_ring.png (128x32, 32x32 x 4f, expanding amber -> cream/magenta danger ring) ──
    ring_frames = []
    radii = [6.0, 9.0, 11.8, 13.5]
    for fi, rad in enumerate(radii):
        arr = np.zeros((32, 32, 4), dtype=np.uint8)
        cx, cy = 15.5, 15.5
        for y in range(1, 31):
            for x in range(1, 31):
                d = math.hypot(x - cx, y - cy)
                if fi == 0:
                    if rad - 1.5 <= d <= rad:
                        arr[y, x, :3] = HEX_COLORS["amber_1"]
                        arr[y, x, 3] = 255
                    elif rad < d <= rad + 1.0:
                        arr[y, x, :3] = HEX_COLORS["outline"]
                        arr[y, x, 3] = 255
                    elif d <= 1.3:
                        arr[y, x, :3] = HEX_COLORS["amber_2"]
                        arr[y, x, 3] = 255
                elif fi == 1:
                    if rad - 1.6 <= d <= rad - 0.5:
                        arr[y, x, :3] = HEX_COLORS["amber_2"]
                        arr[y, x, 3] = 255
                    elif rad - 0.5 < d <= rad + 0.4:
                        arr[y, x, :3] = HEX_COLORS["amber_1"]
                        arr[y, x, 3] = 255
                    elif rad + 0.4 < d <= rad + 1.2:
                        arr[y, x, :3] = HEX_COLORS["outline"]
                        arr[y, x, 3] = 255
                elif fi == 2:
                    if rad - 2.0 <= d <= rad - 0.8:
                        arr[y, x, :3] = HEX_COLORS["amber_2"]
                        arr[y, x, 3] = 255
                    elif rad - 0.8 < d <= rad + 0.3:
                        arr[y, x, :3] = HEX_COLORS["amber_1"]
                        arr[y, x, 3] = 255
                    elif rad + 0.3 < d <= rad + 1.1:
                        arr[y, x, :3] = HEX_COLORS["outline"]
                        arr[y, x, 3] = 255
                    # Diagonal Blight-magenta warning notches
                    if abs(abs(x - cx) - abs(y - cy)) <= 1.0 and rad - 4.0 <= d <= rad - 1.8:
                        arr[y, x, :3] = HEX_COLORS["magenta_hi"]
                        arr[y, x, 3] = 255
                elif fi == 3:
                    # Peak flash ring: bold cream-amber outer + inner magenta pulse ring!
                    if rad - 1.8 <= d <= rad - 0.6:
                        arr[y, x, :3] = HEX_COLORS["cream"]
                        arr[y, x, 3] = 255
                    elif rad - 0.6 < d <= rad + 0.3:
                        arr[y, x, :3] = HEX_COLORS["amber_2"]
                        arr[y, x, 3] = 255
                    elif rad + 0.3 < d <= rad + 1.0:
                        arr[y, x, :3] = HEX_COLORS["outline"]
                        arr[y, x, 3] = 255
                    elif rad - 4.8 <= d <= rad - 3.6:
                        # Dashed inner magenta danger ring
                        ang = math.atan2(y - cy, x - cx)
                        if int((ang + math.pi) * 4 / math.pi) % 2 == 0:
                            arr[y, x, :3] = HEX_COLORS["magenta_hi"]
                            arr[y, x, 3] = 255
        # Crisp cardinal ticks on frames 1..3
        if fi >= 1:
            t_in = int(round(rad - 3))
            t_out = int(round(rad - 1))
            tick_col = HEX_COLORS["cream"] if fi == 3 else HEX_COLORS["amber_2"]
            for k in range(t_in, t_out + 1):
                for (tx, ty) in [(15, 15 - k), (16, 15 - k), (15, 16 + k), (16, 16 + k),
                                 (15 - k, 15), (15 - k, 16), (16 + k, 15), (16 + k, 16)]:
                    if 1 <= tx <= 30 and 1 <= ty <= 30:
                        arr[ty, tx, :3] = tick_col
                        arr[ty, tx, 3] = 255
        ring_frames.append(Image.fromarray(arr, mode="RGBA"))

    ring_sheet = Image.new("RGBA", (128, 32), (0, 0, 0, 0))
    for i, fr in enumerate(ring_frames):
        ring_sheet.paste(fr, (i * 32, 0))
    ring_sheet.save(os.path.join(OUT_DIR, "telegraph_ring.png"), format="PNG")
    with open(os.path.join(OUT_DIR, "telegraph_ring.json"), "w") as f:
        json.dump({
            "frameWidth": 32, "frameHeight": 32, "columns": 4, "rows": 1,
            "anims": {"telegraph_ring": {"start": 0, "end": 3, "frameRate": 10, "repeat": 0}},
        }, f, indent=2)

    print("[build_v3_m1] Saved slash_arc.png, impacts.png, telegraph_ring.png + .json")
    return slash_sheet, slash_frames, imp_sheet, impact_frames, ring_sheet, ring_frames


def export_qa_frames(car_img, props, prop_names, lobber_frames, slash_frames, impact_frames, ring_frames):
    """Export per-frame PNGs under assets/_raw/v3/frames/<set>/ for qa_sheet.py."""
    import shutil
    if os.path.exists(FRAMES_ROOT):
        shutil.rmtree(FRAMES_ROOT)

    def save_set(set_name, rows_dict):
        for row_name, imgs in rows_dict.items():
            d = os.path.join(FRAMES_ROOT, set_name, row_name)
            os.makedirs(d, exist_ok=True)
            for idx, im in enumerate(imgs):
                im.save(os.path.join(d, f"frame_{idx:02d}.png"), format="PNG")

    # ruin_props: group each prop in row0/row1 (all horizontally centered!)
    save_set("ruin_props", {
        "row0": props[:8],
        "row1": props[8:],
    })
    save_set("prop_car", {"car": [car_img]})
    save_set("spore_lobber", {
        "idle": lobber_frames[:4],
        "telegraph_spit": lobber_frames[4:],
    })
    save_set("slash_arc", {"slash": slash_frames})
    save_set("impacts", {"impact": impact_frames})
    save_set("telegraph_ring", {"ring": ring_frames})
    print(f"[build_v3_m1] Exported QA frames to {FRAMES_ROOT}")


def build_proof_cards(tileset_sheet, tiles, car_img, props_sheet, props, lobber_sheet, lobber_frames,
                      slash_sheet, slash_frames, imp_sheet, impact_frames, ring_sheet, ring_frames):
    """
    Build Visual Proof Cards under assets/style/proofs/v3_m1/:
      1. v3_m1_contact_4x.png
      2. v3_m1_preview.gif
      3. v3_m1_courtyard_mockup_2x.png
    """
    os.makedirs(PROOF_DIR, exist_ok=True)

    # ── 1. Contact Sheet (v3_m1_contact_4x.png) ──
    # Clean dark slate backdrop (#120c18) with labeled panels at 2x-4x
    cw, ch = 1120, 860
    contact = Image.new("RGBA", (cw, ch), HEX_COLORS["outline"] + (255,))
    dr = ImageDraw.Draw(contact)

    def draw_panel(x, y, w, h, title):
        dr.rectangle([x, y, x + w, y + h], fill=HEX_COLORS["slate_1"] + (255,), outline=HEX_COLORS["brass_3"] + (255,), width=2)
        dr.rectangle([x + 2, y + 2, x + w - 2, y + 22], fill=HEX_COLORS["slate_0"] + (255,))
        dr.text((x + 10, y + 6), title, fill=HEX_COLORS["cream"] + (255,))

    # Panel A: world_tileset_avenue.png at 2x (512x256)
    draw_panel(16, 16, 540, 304, "V3-ART-01: world_tileset_avenue.png (256x128 @ 2x, 32x32 x 8x4)")
    # Subtle checkerboard behind transparent tiles
    checker = Image.new("RGBA", (512, 256), HEX_COLORS["slate_2"] + (255,))
    cd = ImageDraw.Draw(checker)
    for cy in range(0, 256, 16):
        for cx in range(0, 512, 16):
            if ((cx // 16) + (cy // 16)) % 2 == 0:
                cd.rectangle([cx, cy, cx + 15, cy + 15], fill=HEX_COLORS["slate_1"] + (255,))
    ts_2x = tileset_sheet.resize((512, 256), Image.Resampling.NEAREST)
    checker.alpha_composite(ts_2x)
    contact.alpha_composite(checker, (30, 48))

    # Panel B: spore_lobber.png at 2x (512x256)
    draw_panel(572, 16, 532, 304, "V3-ART-04: spore_lobber.png (256x128 @ 2x, 64x64 x 4x2)")
    lob_2x = lobber_sheet.resize((512, 256), Image.Resampling.NEAREST)
    contact.alpha_composite(lob_2x, (582, 48))

    # Panel C: ruin_props_destructibles.png at 3x (768x192) + prop_car.png at 4x (256x192)
    draw_panel(16, 336, 1088, 240, "V3-ART-02: ruin_props_destructibles.png (256x64 @ 3x) + prop_car.png (64x48 @ 4x)")
    pr_3x = props_sheet.resize((768, 192), Image.Resampling.NEAREST)
    car_4x = car_img.resize((256, 192), Image.Resampling.NEAREST)
    contact.alpha_composite(pr_3x, (32, 372))
    dr.line([(816, 368), (816, 566)], fill=HEX_COLORS["stone_1"] + (255,), width=2)
    contact.alpha_composite(car_4x, (832, 372))

    # Panel D: Combat FX at 3x-4x
    draw_panel(16, 592, 1088, 252, "V3-ART-03: Combat FX - slash_arc (48x48 @ 3x), impacts (32x32 @ 3x), telegraph_ring (32x32 @ 3x)")
    sl_3x = slash_sheet.resize((192 * 3, 48 * 3), Image.Resampling.NEAREST)
    contact.alpha_composite(sl_3x, (32, 650))
    dr.text((32, 626), "slash_arc.png (192x48)", fill=HEX_COLORS["teal_5"] + (255,))

    imp_3x = imp_sheet.resize((128 * 3, 32 * 3), Image.Resampling.NEAREST)
    contact.alpha_composite(imp_3x, (648, 628))
    dr.text((648, 614), "impacts.png (128x32 @ 3x)", fill=HEX_COLORS["amber_2"] + (255,))

    rng_3x = ring_sheet.resize((128 * 3, 32 * 3), Image.Resampling.NEAREST)
    contact.alpha_composite(rng_3x, (648, 738))
    dr.text((648, 724), "telegraph_ring.png (128x32 @ 3x)", fill=HEX_COLORS["magenta_hi"] + (255,))

    contact.save(os.path.join(PROOF_DIR, "v3_m1_contact_4x.png"), format="PNG")

    # ── 2. Animated Preview GIF (v3_m1_preview.gif) ──
    gif_frames = []
    # 16 ticks showing Lobber idle->telegraph_spit + slash_arc + impacts + telegraph_ring + swaying grass
    for t in range(16):
        fr = Image.new("RGBA", (480, 220), HEX_COLORS["slate_1"] + (255,))
        fd = ImageDraw.Draw(fr)
        fd.rectangle([0, 0, 479, 219], outline=HEX_COLORS["brass_3"] + (255,), width=2)
        fd.text((14, 8), "V3-M1 LIVE ANIMATION PROOF (3x)", fill=HEX_COLORS["cream"] + (255,))

        # Spore-Lobber: 8 ticks idle (0..3 x2), 8 ticks telegraph_spit (4..7 x2)
        lob_idx = (t // 2) % 8
        lob_im = lobber_frames[lob_idx].resize((192, 192), Image.Resampling.NEAREST)
        fr.alpha_composite(lob_im, (14, 22))
        lbl = "IDLE" if lob_idx < 4 else "TELEGRAPH / SPIT"
        fd.text((52, 198), f"Spore-Lobber: {lbl}", fill=HEX_COLORS["amber_2" if lob_idx >= 4 else "teal_5"] + (255,))

        # Slash arc (4f loop)
        sl_im = slash_frames[t % 4].resize((144, 144), Image.Resampling.NEAREST)
        fr.alpha_composite(sl_im, (212, 34))
        fd.text((240, 186), "slash_arc", fill=HEX_COLORS["teal_5"] + (255,))

        # Impact (top right) & Telegraph ring (bottom right)
        im_im = impact_frames[t % 4].resize((96, 96), Image.Resampling.NEAREST)
        fr.alpha_composite(im_im, (366, 22))
        rg_im = ring_frames[t % 4].resize((96, 96), Image.Resampling.NEAREST)
        fr.alpha_composite(rg_im, (366, 114))

        gif_frames.append(fr.convert("P", palette=Image.Palette.ADAPTIVE))

    gif_frames[0].save(
        os.path.join(PROOF_DIR, "v3_m1_preview.gif"),
        save_all=True,
        append_images=gif_frames[1:],
        duration=135,
        loop=0,
    )

    # ── 3. In-Game Courtyard Mockup at 2x (v3_m1_courtyard_mockup_2x.png) ──
    # Build an actual 14x10 tile (448x320 -> 896x640 at 2x) miniature Hollow Courtyard scene!
    gw, gh = 14, 10
    scene = Image.new("RGBA", (gw * 32, gh * 32), HEX_COLORS["void"] + (255,))

    def put_tile(tid, tx, ty):
        scene.alpha_composite(tiles[tid], (tx * 32, ty * 32))

    # Layer 0: Ground layout (Sanctuary Alcove on left, Overgrown Avenue plaza center/right, Blight encroachment top-right)
    for ty in range(gh):
        for tx in range(gw):
            if tx <= 3:
                tid = 0 if (tx + ty) % 3 != 0 else 1  # Sanctuary cobble + moss
            elif tx == 4:
                tid = 1  # mossy flagstone transition
            elif 5 <= tx <= 10:
                if tx == 7 and 3 <= ty <= 8:
                    tid = 3  # cracked road center dash
                elif (tx, ty) in [(9, 6), (6, 8)]:
                    tid = 6  # puddle
                elif ty == 9:
                    tid = 5  # moss grass edge
                else:
                    tid = 2  # asphalt
            else:
                if ty <= 5:
                    tid = 7 if (tx + ty) % 2 == 0 else 2  # Blight encroachment!
                else:
                    tid = 5 if tx == 13 else 4  # dirt & grass
            put_tile(tid, tx, ty)

    # Sanctuary circular brass mosaic at (2, 5)
    put_tile(27, 2, 5)
    # Stone stairs leading from sanctuary to avenue at (4, 5)
    put_tile(18, 4, 5)
    # Storm drain water channel at bottom-left (0, 8), (0, 9)
    put_tile(15, 0, 8)
    put_tile(15, 0, 9)

    # Layer 0b: Ground Decals
    put_tile(24, 6, 4)   # cracks
    put_tile(24, 8, 7)   # cracks
    put_tile(25, 5, 3)   # leaves
    put_tile(25, 11, 7)  # leaves
    put_tile(26, 11, 3)  # blight vein
    put_tile(26, 12, 4)  # blight vein
    put_tile(29, 9, 3)   # rubble
    put_tile(30, 1, 6)   # white root bloom
    put_tile(30, 3, 4)   # white root bloom

    # Layer 1: Walls (Row 0 = wall_top, Row 1 = wall_front/moss/gate/arch, Row 2 = wall_shadow_s)
    for tx in range(gw):
        if tx in (6, 7):
            continue  # Open gate / arch entryway
        put_tile(8, tx, 0)
        put_tile(10 if tx in (2, 5, 10, 12) else 9, tx, 1)
        put_tile(16, tx, 2)  # crisp north wall drop shadow!

    # Ornate Arch + Gate at top center (5..8)
    put_tile(20, 6, 1)  # gate_open threshold
    put_tile(20, 7, 1)
    put_tile(19, 6, 1)  # closed brass gate on left half
    put_tile(21, 5, 0)  # ruined arch L
    put_tile(22, 6, 0)  # arch M
    put_tile(22, 7, 0)  # arch M
    put_tile(23, 8, 0)  # ruined arch R

    # Left vertical boundary wall & east shadow
    for ty in range(2, 8):
        put_tile(8, 0, ty)
        put_tile(17, 1, ty)

    # Iron fence dividing lower plaza
    for tx in (1, 2, 3):
        put_tile(14, tx, 8)
    # Broken highway pillar at (10, 5..6)
    put_tile(13, 10, 6)
    put_tile(12, 10, 5)

    # Layer 2: Y-Sorted Props & Characters!
    # Load existing Weaver & Sparky v2 sprites to prove 100% scale & palette cohesion!
    weaver_path = os.path.join(ROOT, "assets/sprites/weaver/weaver_idle.png")
    sparky_path = os.path.join(ROOT, "assets/sprites/sparky/sparky.png")
    shadow_path = os.path.join(ROOT, "assets/sprites/fx/shadow.png")
    shadow_im = Image.open(shadow_path).convert("RGBA") if os.path.exists(shadow_path) else None

    def put_prop(pid, px, py):
        scene.alpha_composite(props[pid], (px, py))

    # Hanging vines along wall
    put_prop(14, 3 * 32, 1 * 32)
    put_prop(14, 9 * 32, 1 * 32)
    # Streetlamps & glowing sapling & terminal & lever & chest
    put_prop(10, 1 * 32 + 4, 3 * 32 - 8)   # sapling_glow
    put_prop(9, 4 * 32 + 2, 2 * 32 - 4)    # lamp_post_lit
    put_prop(8, 2 * 32 + 6, 2 * 32 + 4)    # terminal_idle
    put_prop(7, 5 * 32 + 6, 2 * 32 + 4)    # lever_on
    put_prop(4, 1 * 32 + 6, 6 * 32 + 4)    # chest_closed
    put_prop(11, 3 * 32 + 2, 6 * 32 + 8)   # planter_moss
    put_prop(15, 2 * 32 + 4, 7 * 32 + 2)   # bench_ruin
    # Destructibles (crates + canisters)
    put_prop(0, 5 * 32 + 8, 6 * 32 + 8)    # crate_intact
    put_prop(1, 6 * 32 + 4, 7 * 32 + 6)    # crate_broken
    put_prop(2, 8 * 32 + 6, 3 * 32 + 2)    # canister_intact
    put_prop(3, 9 * 32 + 4, 4 * 32 + 6)    # canister_broken
    # Grass tufts
    put_prop(12, 4 * 32 + 4, 7 * 32 + 8)
    put_prop(13, 12 * 32 + 2, 7 * 32 + 4)
    put_prop(12, 11 * 32 + 8, 8 * 32 + 2)

    # Rusted Sedan Cover in the Avenue!
    scene.alpha_composite(car_img, (7 * 32 - 8, 5 * 32 - 4))

    # Telegraph ring under pending mortar strike
    scene.alpha_composite(ring_frames[2], (9 * 32 - 4, 6 * 32 + 4))

    # Weaver (East facing, frame row 2 col 0) + Sparky + Slash Arc!
    if os.path.exists(weaver_path):
        w_sheet = Image.open(weaver_path).convert("RGBA")
        # Row 2 = east in 8-dir sheet (0:S, 1:SE, 2:E)
        w_fr = w_sheet.crop((0, 2 * 64, 64, 3 * 64))
        if shadow_im:
            scene.alpha_composite(shadow_im, (5 * 32 + 24, 5 * 32 + 24))
        scene.alpha_composite(w_fr, (5 * 32 + 4, 4 * 32 + 8))
        # Slash arc right in front of Weaver!
        scene.alpha_composite(slash_frames[1], (6 * 32 + 6, 4 * 32 + 24))
        scene.alpha_composite(impact_frames[1], (7 * 32 + 20, 4 * 32 + 32))

    if os.path.exists(sparky_path):
        sp_sheet = Image.open(sparky_path).convert("RGBA")
        sp_fr = sp_sheet.crop((0, 0, 32, 32))
        scene.alpha_composite(sp_fr, (4 * 32 + 12, 5 * 32 + 8))

    # Spore-Lobber (telegraphing amber swell!) in upper-right Blight corner
    if shadow_im:
        scene.alpha_composite(shadow_im, (11 * 32 + 14, 4 * 32 + 24))
    scene.alpha_composite(lobber_frames[6], (10 * 32 + 26, 3 * 32 + 2))

    # Scale 2x nearest-neighbor for crisp presentation
    mockup_2x = scene.resize((gw * 64, gh * 64), Image.Resampling.NEAREST)
    mockup_2x.save(os.path.join(PROOF_DIR, "v3_m1_courtyard_mockup_2x.png"), format="PNG")
    print(f"[build_v3_m1] Saved Proof Cards to {PROOF_DIR}")


def main():
    pal_full = load_palette(PALETTE_PATH)
    # Non-scarf palette (allows Blight purples/magentas, zero Weaver reds)
    pal_nored, pal_nored_lab = build_sub_palette(pal_full, SCARF_REDS)
    # Clean non-scarf, non-blight-magenta palette (for ruins/architecture/props)
    pal_clean, pal_clean_lab = build_sub_palette(pal_full, SCARF_REDS | BLIGHT_MAGENTAS)

    tileset_sheet, tiles, tile_names = build_tileset(pal_full, pal_nored, pal_nored_lab, pal_clean, pal_clean_lab)
    plate_rgb, rows = detect_props_plate()
    car_img, props_sheet, props, prop_names = build_props_and_car(plate_rgb, rows, pal_nored, pal_nored_lab, pal_clean, pal_clean_lab)
    lobber_sheet, lobber_frames = build_spore_lobber(plate_rgb, rows, pal_nored, pal_nored_lab)
    slash_sheet, slash_frames, imp_sheet, impact_frames, ring_sheet, ring_frames = build_combat_fx()

    export_qa_frames(car_img, props, prop_names, lobber_frames, slash_frames, impact_frames, ring_frames)
    build_proof_cards(
        tileset_sheet, tiles, car_img, props_sheet, props, lobber_sheet, lobber_frames,
        slash_sheet, slash_frames, imp_sheet, impact_frames, ring_sheet, ring_frames
    )

    # Extra sanity check: verify ZERO Weaver scarf reds in ANY output file!
    for fn in ["world_tileset_avenue.png", "ruin_props_destructibles.png", "prop_car.png",
               "spore_lobber.png", "slash_arc.png", "impacts.png", "telegraph_ring.png"]:
        fp = os.path.join(OUT_DIR, fn)
        arr = np.array(Image.open(fp).convert("RGBA"))
        op = arr[..., 3] > 0
        # Check semi-transparency
        semi = np.sum((arr[..., 3] > 0) & (arr[..., 3] < 255))
        # Check palette membership
        uniq = np.unique(arr[op, :3], axis=0) if np.any(op) else np.zeros((0, 3), dtype=np.uint8)
        matches = np.all(uniq[:, None, :] == pal_full[None, :, :], axis=-1) if len(uniq) else np.ones((0, 1), dtype=bool)
        unmatched = int(np.sum(~np.any(matches, axis=1))) if len(uniq) else 0
        red_cnt = sum(int(np.sum(op & (arr[..., 0] == r) & (arr[..., 1] == g) & (arr[..., 2] == b))) for (r, g, b) in SCARF_REDS)
        mag_cnt = int(np.sum(op & (arr[..., 0] > 200) & (arr[..., 1] < 80) & (arr[..., 2] > 200)))
        print(f"  [check] {fn:<30} size={arr.shape[1]}x{arr.shape[0]} colors={len(uniq):2d} semi={semi} unpal={unmatched} scarf_red={red_cnt} mag_res={mag_cnt}")
        assert semi == 0 and unmatched == 0 and red_cnt == 0 and mag_cnt == 0, f"Sanity check failed on {fn}!"


if __name__ == "__main__":
    main()
