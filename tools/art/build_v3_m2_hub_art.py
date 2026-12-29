#!/usr/bin/env python3
"""
Blightmind V3-M2 Hollow Haven Hub & Extruded Tileset Art Pack (`V3-ART-08`)
Hand-sculpted 4x-supersampled directional-lit pixel art quantized cleanly to
64-color Master Palette v2 (`assets/palette/blightmind_v2.png`, strict 0/255 alpha,
0 magenta residue, 0 saturated Weaver scarf red) + crisp #120c18 1px outlines.

Outputs:
  - assets/sprites/v3/archivist_npc.png                (128x32, 32x32 x 4f) + .json
  - assets/sprites/v3/loom_keeper_npc.png              (128x32, 32x32 x 4f) + .json
  - assets/sprites/v3/hub_portraits.png                (96x48,  48x48 x 2f) + .json
  - assets/sprites/v3/hub_stations.png                 (128x32, 32x32 x 4f) + .json
  - assets/sprites/v3/world_tileset_avenue_extruded.png (272x136, margin=1, spacing=2) + .json
  - assets/_raw/v3_m2/frames/<set>/...                 (per-frame PNGs for qa_sheet.py)
  - assets/style/proofs/v3_m2/v3_m2_hub_contact_3x.png
  - assets/style/proofs/v3_m2/v3_m2_hub_preview.gif
"""

import os
import sys
import json
import math
import shutil
import numpy as np
from PIL import Image, ImageDraw

ROOT = os.path.abspath(os.path.join(os.path.dirname(__file__), "..", ".."))
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from palette_quantize import load_palette, rgb_to_lab

PALETTE_PATH = os.path.join(ROOT, "assets/palette/blightmind_v2.png")
OUT_DIR = os.path.join(ROOT, "assets/sprites/v3")
FRAMES_ROOT = os.path.join(ROOT, "assets/_raw/v3_m2/frames")
PROOF_DIR = os.path.join(ROOT, "assets/style/proofs/v3_m2")
TILESET_SRC = os.path.join(OUT_DIR, "world_tileset_avenue.png")
TILESET_JSON_SRC = os.path.join(OUT_DIR, "world_tileset_avenue.json")
SPARKY_REF = os.path.join(ROOT, "assets/sprites/sparky/sparky.png")
WEAVER_REF = os.path.join(OUT_DIR, "weaver_idle.png")

# Weaver scarf reds: STRICTLY forbidden on all Hub NPCs, portraits, and stations!
SCARF_REDS = {(122, 31, 36), (196, 52, 58), (255, 90, 79)}
BLIGHT_MAGENTAS = {(110, 42, 134), (152, 59, 176), (201, 90, 214), (255, 110, 242), (255, 208, 251)}

C = {
    "void":      (11, 10, 16),
    "outline":   (18, 12, 24),
    "plum_0":    (26, 15, 36),
    "plum_1":    (44, 21, 62),
    "violet_0":  (72, 30, 98),
    "violet_1":  (110, 42, 134),
    "violet_2":  (152, 59, 176),
    "mag_1":     (201, 90, 214),
    "mag_2":     (255, 110, 242),
    "slate_0":   (29, 26, 36),
    "slate_1":   (35, 38, 46),
    "slate_2":   (44, 42, 50),
    "slate_3":   (50, 54, 66),
    "stone_0":   (68, 64, 72),
    "stone_1":   (72, 78, 92),
    "stone_2":   (102, 98, 106),
    "stone_3":   (150, 145, 150),
    "steel_0":   (91, 108, 122),
    "steel_1":   (139, 160, 173),
    "ice":       (220, 230, 236),
    "white":     (244, 248, 250),
    "teal_0":    (16, 56, 60),
    "teal_1":    (27, 94, 96),
    "teal_2":    (44, 140, 138),
    "teal_3":    (63, 182, 176),
    "teal_4":    (106, 214, 204),
    "teal_5":    (158, 240, 230),
    "teal_6":    (200, 251, 248),
    "brass_0":   (61, 36, 20),
    "brass_1":   (94, 56, 28),
    "brass_2":   (130, 86, 40),
    "brass_3":   (166, 122, 56),
    "brass_4":   (201, 158, 76),
    "brass_5":   (235, 200, 106),
    "amber_0":   (204, 90, 28),
    "amber_1":   (255, 154, 60),
    "amber_2":   (255, 211, 107),
    "cream":     (255, 240, 184),
    "wood_0":    (40, 30, 24),
    "wood_1":    (60, 44, 34),
    "wood_2":    (84, 60, 44),
    "wood_3":    (110, 78, 52),
    "wood_4":    (140, 102, 58),
    "parch":     (222, 192, 128),
}


def build_sub_palette(full_rgb, exclude_set):
    keep = [col for col in full_rgb if tuple(int(v) for v in col) not in exclude_set]
    arr = np.array(keep, dtype=np.uint8)
    return arr, rgb_to_lab(arr)


def quantize_rgba(arr, pal_rgb, pal_lab, alpha_thresh=128):
    h, w, _ = arr.shape
    op = arr[..., 3] >= alpha_thresh
    out = np.zeros((h, w, 4), dtype=np.uint8)
    if not np.any(op):
        return out
    rgb = arr[op, :3]
    lab = rgb_to_lab(rgb)
    nearest = np.empty(len(rgb), dtype=np.int64)
    chunk = 4096
    for i in range(0, len(rgb), chunk):
        diff = lab[i:i + chunk, None, :] - pal_lab[None, :, :]
        nearest[i:i + chunk] = np.argmin(np.sum(diff * diff, axis=-1), axis=1)
    out[op, :3] = pal_rgb[nearest]
    out[op, 3] = 255
    return out


def downscale_and_outline(hi_arr, tw, th, pal_rgb, pal_lab, add_outline=True, alpha_thresh=110):
    """Premultiplied LANCZOS downscale from 4x sculpt canvas -> Palette v2 quantization -> crisp #120c18 1px outline."""
    a = hi_arr[..., 3:4].astype(np.float32) / 255.0
    pm = np.zeros_like(hi_arr, dtype=np.float32)
    pm[..., :3] = hi_arr[..., :3].astype(np.float32) * a
    pm[..., 3] = hi_arr[..., 3].astype(np.float32)
    ch = [
        Image.fromarray(np.clip(pm[..., c], 0, 255).astype(np.uint8)).resize((tw, th), Image.Resampling.LANCZOS)
        for c in range(4)
    ]
    res = np.stack([np.array(ci, dtype=np.float32) for ci in ch], axis=-1)
    ra = res[..., 3]
    out = np.zeros((th, tw, 4), dtype=np.uint8)
    vis = ra >= alpha_thresh
    if np.any(vis):
        inv = 255.0 / np.maximum(ra[vis], 1.0)
        for c in range(3):
            out[vis, c] = np.clip(res[vis, c] * inv, 0, 255).astype(np.uint8)
        out[vis, 3] = 255

    q = quantize_rgba(out, pal_rgb, pal_lab, alpha_thresh=128)
    if add_outline:
        op = q[..., 3] > 0
        dil = np.zeros_like(op)
        dil[:-1, :] |= op[1:, :]
        dil[1:, :] |= op[:-1, :]
        dil[:, :-1] |= op[:, 1:]
        dil[:, 1:] |= op[:, :-1]
        ring = dil & (~op)
        # Keep 1px cell margin strictly transparent for qa_sheet.py!
        ring[0, :] = ring[-1, :] = ring[:, 0] = ring[:, -1] = False
        q[ring, :3] = C["outline"]
        q[ring, 3] = 255
    # Guarantee 1px cell border is strictly transparent
    q[0, :] = 0
    q[-1, :] = 0
    q[:, 0] = 0
    q[:, -1] = 0
    return q


def shade_ramp(t, ramp):
    """Interpolate smoothly along an RGB color ramp for t in [0, 1]."""
    t = np.clip(t, 0.0, 1.0)
    n = len(ramp) - 1
    idx = np.clip((t * n).astype(np.int32), 0, n - 1)
    frac = (t * n) - idx
    ramp_arr = np.array(ramp, dtype=np.float32)
    c0 = ramp_arr[idx]
    c1 = ramp_arr[np.minimum(idx + 1, n)]
    return c0 * (1.0 - frac[..., None]) + c1 * frac[..., None]


# Curated smooth material ramps matching sparky.png & ruin_props_destructibles.png
BRASS_RAMP = [C["brass_0"], C["brass_1"], C["brass_2"], C["brass_3"], C["brass_4"], C["brass_5"], C["cream"]]
SLATE_RAMP = [C["slate_0"], C["slate_1"], C["slate_2"], C["slate_3"], C["stone_1"], C["steel_0"], C["steel_1"]]
STONE_RAMP = [C["slate_1"], C["stone_0"], C["stone_1"], C["stone_2"], C["stone_3"], C["ice"]]
TEAL_RAMP  = [C["teal_0"], C["teal_1"], C["teal_2"], C["teal_3"], C["teal_4"], C["teal_5"], C["teal_6"], C["white"]]
WOOD_RAMP  = [C["wood_0"], C["wood_1"], C["wood_2"], C["wood_3"], C["wood_4"], C["brass_4"]]
BLIGHT_RAMP = [C["plum_0"], C["plum_1"], C["violet_0"], C["violet_1"], C["violet_2"], C["mag_1"]]
AMBER_RAMP = [C["brass_1"], C["amber_0"], C["amber_1"], C["amber_2"], C["cream"], C["white"]]


def paint_shaded_ellipse(canvas, cx, cy, rx, ry, ramp, light_dir=(-0.55, -0.70, 0.45),
                         patina=0.0, spec=0.22, dark_rim=0.18, y_clip=None):
    """Paint a 3D top-left-lit ellipsoid onto a 4x supersampled RGBA canvas."""
    H, W, _ = canvas.shape
    x0 = max(0, int(cx - rx - 2))
    x1 = min(W, int(cx + rx + 3))
    y0 = max(0, int(cy - ry - 2))
    y1 = min(H, int(cy + ry + 3))
    if y_clip is not None:
        y0 = max(y0, int(y_clip[0]))
        y1 = min(y1, int(y_clip[1]))
    if x1 <= x0 or y1 <= y0:
        return
    yy, xx = np.mgrid[y0:y1, x0:x1]
    nx = (xx - cx) / max(rx, 1e-4)
    ny = (yy - cy) / max(ry, 1e-4)
    r2 = nx * nx + ny * ny
    inside = r2 <= 1.0
    if not np.any(inside):
        return
    nz = np.sqrt(np.maximum(0.0, 1.0 - np.minimum(r2, 1.0)))
    lx, ly, lz = light_dir
    ndotl = nx * lx + ny * ly + nz * lz
    t = np.clip(0.32 + ndotl * 0.62, 0.0, 1.0)
    # Specular top-left highlight
    hx, hy, hz = lx, ly, lz + 1.0
    hlen = math.sqrt(hx * hx + hy * hy + hz * hz)
    spec_term = np.maximum(0.0, (nx * hx + ny * hy + nz * hz) / hlen) ** 10.0
    t = np.clip(t + spec_term * spec - (1.0 - nz) * dark_rim, 0.0, 1.0)
    cols = shade_ramp(t, ramp)
    if patina > 0.0:
        # Subtle verdigris teal weathering on lower-right crevices
        pat_mask = inside & (ny > 0.15) & (((xx * 7 + yy * 13) % 19) < int(patina * 12))
        if np.any(pat_mask):
            pat_c = np.array(C["teal_1"], dtype=np.float32)
            cols[pat_mask] = cols[pat_mask] * 0.45 + pat_c * 0.55
    sub = canvas[y0:y1, x0:x1]
    sub[inside, :3] = np.clip(cols[inside], 0, 255).astype(np.uint8)
    sub[inside, 3] = 255


def paint_shaded_capsule(canvas, x0, y0, x1, y1, radius, ramp, light_dir=(-0.55, -0.70, 0.45)):
    """Paint a 3D cylindrical shaded rod/limb/staff segment onto 4x canvas."""
    H, W, _ = canvas.shape
    bx0 = max(0, int(min(x0, x1) - radius - 2))
    bx1 = min(W, int(max(x0, x1) + radius + 3))
    by0 = max(0, int(min(y0, y1) - radius - 2))
    by1 = min(H, int(max(y0, y1) + radius + 3))
    if bx1 <= bx0 or by1 <= by0:
        return
    yy, xx = np.mgrid[by0:by1, bx0:bx1]
    vx, vy = x1 - x0, y1 - y0
    l2 = max(vx * vx + vy * vy, 1e-5)
    proj = np.clip(((xx - x0) * vx + (yy - y0) * vy) / l2, 0.0, 1.0)
    px = x0 + proj * vx
    py = y0 + proj * vy
    dx = (xx - px) / max(radius, 1e-4)
    dy = (yy - py) / max(radius, 1e-4)
    r2 = dx * dx + dy * dy
    inside = r2 <= 1.0
    if not np.any(inside):
        return
    nz = np.sqrt(np.maximum(0.0, 1.0 - np.minimum(r2, 1.0)))
    ndotl = dx * light_dir[0] + dy * light_dir[1] + nz * light_dir[2]
    t = np.clip(0.35 + ndotl * 0.58, 0.0, 1.0)
    cols = shade_ramp(t, ramp)
    sub = canvas[by0:by1, bx0:bx1]
    sub[inside, :3] = np.clip(cols[inside], 0, 255).astype(np.uint8)
    sub[inside, 3] = 255


def paint_shaded_poly(canvas, pts, ramp, light_dir=(-0.55, -0.70), bevel=0.35):
    """Paint a 3D-shaded draped cloak / stone slab / wood polygon onto 4x canvas."""
    H, W, _ = canvas.shape
    mask_im = Image.new("L", (W, H), 0)
    ImageDraw.Draw(mask_im).polygon(pts, fill=255)
    m = np.array(mask_im) > 0
    if not np.any(m):
        return
    ys, xs = np.where(m)
    x0, x1 = int(xs.min()), int(xs.max()) + 1
    y0, y1 = int(ys.min()), int(ys.max()) + 1
    yy, xx = np.mgrid[y0:y1, x0:x1]
    nx = (xx - (x0 + x1) * 0.5) / max((x1 - x0) * 0.5, 1.0)
    ny = (yy - (y0 + y1) * 0.5) / max((y1 - y0) * 0.5, 1.0)
    # Soft vertical pleat wave + top-left directional gradient
    pleat = np.sin(nx * 5.2) * 0.14
    t = np.clip(0.42 + (nx * light_dir[0] + ny * light_dir[1]) * bevel + pleat, 0.0, 1.0)
    cols = shade_ramp(t, ramp)
    sub_m = m[y0:y1, x0:x1]
    sub = canvas[y0:y1, x0:x1]
    sub[sub_m, :3] = np.clip(cols[sub_m], 0, 255).astype(np.uint8)
    sub[sub_m, 3] = 255


# ═════════════════════════════════════════════════════════════════════════════
# 1. ARCHIVIST-UNIT 04 (128x32, 32x32 x 4 frames)
# ═════════════════════════════════════════════════════════════════════════════
def build_archivist_npc(pal_clean, pal_clean_lab):
    """
    Weathered-brass domed Old Engineer scholar automaton:
      f0: attentive neutral stance, steady glowing teal optic
      f1: subtle inhale lift (-1px dome/body) + bright teal optic scan pulse
      f2: curious head-tilt (+1px right on dome & antenna, optic glancing right)
      f3: charming shutter blink (1px crisp cyan visor scanline) + settle
    """
    frames = []
    for fi in range(4):
        hi = np.zeros((128, 128, 4), dtype=np.uint8)
        bob_y = -3 if fi == 1 else (1 if fi == 3 else 0)
        head_dx = 3 if fi == 2 else 0

        # ── Feet / tri-pad brass treads (grounded at hi y=114 -> 32x32 y=29!) ──
        paint_shaded_capsule(hi, 48, 96 + bob_y // 2, 46, 110, 6.5, SLATE_RAMP)
        paint_shaded_capsule(hi, 80, 96 + bob_y // 2, 82, 110, 6.5, SLATE_RAMP)
        paint_shaded_ellipse(hi, 45, 111, 10.5, 5.5, BRASS_RAMP, dark_rim=0.25)
        paint_shaded_ellipse(hi, 83, 111, 10.5, 5.5, BRASS_RAMP, dark_rim=0.25)

        # ── Rear brass scroll tube sticking slightly behind right hip ──
        paint_shaded_capsule(hi, 82, 74 + bob_y, 101, 90 + bob_y, 5.5, BRASS_RAMP)
        paint_shaded_ellipse(hi, 102, 91 + bob_y, 4.5, 4.5, [C["brass_3"], C["parch"], C["cream"]])

        # ── Tapered Old Engineer brass torso chassis + steel patina shoulder plates ──
        paint_shaded_ellipse(hi, 64, 84 + bob_y, 24, 21, BRASS_RAMP, patina=0.35, spec=0.28)
        # Patina steel shoulder pauldrons
        paint_shaded_ellipse(hi, 40, 74 + bob_y, 10, 9, SLATE_RAMP, patina=0.45)
        paint_shaded_ellipse(hi, 88, 74 + bob_y, 10, 9, SLATE_RAMP, patina=0.45)
        # Tiny articulated brass scholar arms
        paint_shaded_capsule(hi, 37, 79 + bob_y, 32, 95 + bob_y, 4.8, BRASS_RAMP)
        paint_shaded_capsule(hi, 91, 79 + bob_y, 96, 94 + bob_y, 4.8, BRASS_RAMP)

        # ── Folded leather satchel slung on left hip + diagonal brass strap ──
        paint_shaded_capsule(hi, 78, 68 + bob_y, 46, 94 + bob_y, 3.2, WOOD_RAMP)
        paint_shaded_poly(hi, [(34, 84 + bob_y), (53, 86 + bob_y), (51, 102 + bob_y), (32, 100 + bob_y)], WOOD_RAMP, bevel=0.4)
        # Tiny glowing amber data-tape slit on chest center
        paint_shaded_ellipse(hi, 66, 86 + bob_y, 8, 3.2, [C["slate_0"], C["slate_1"]])
        paint_shaded_ellipse(hi, 66, 86 + bob_y, 5.5, 1.8, AMBER_RAMP, spec=0.4)

        # ── Steel neck collar ring ──
        paint_shaded_ellipse(hi, 64, 65 + bob_y, 18, 6.5, SLATE_RAMP)

        # ── Domed weathered-brass scholar head + aerial finial ──
        hx = 64 + head_dx
        hy = 48 + bob_y
        # Curved brass sensor aerial on top-left of dome
        paint_shaded_capsule(hi, hx - 10, hy - 18, hx - 14, hy - 31, 2.8, BRASS_RAMP)
        paint_shaded_ellipse(hi, hx - 14, hy - 32, 4.5, 4.5, TEAL_RAMP, spec=0.45)

        # Main spherical brass head dome
        paint_shaded_ellipse(hi, hx, hy, 25, 21, BRASS_RAMP, patina=0.22, spec=0.36, dark_rim=0.22)
        # Recessed dark-iron visor slot band across face
        paint_shaded_ellipse(hi, hx, hy + 4, 21, 9.5, [C["void"], C["outline"], C["slate_0"]], spec=0.0, dark_rim=0.0)
        # Subtle brass rim ridge above visor
        paint_shaded_capsule(hi, hx - 17, hy - 5, hx + 17, hy - 5, 2.6, [C["brass_2"], C["brass_4"], C["brass_5"]])

        # ── Luminous cyan-teal optic lens (animates across f0..f3!) ──
        ox = hx + (4 if fi == 2 else 0)
        oy = hy + 4
        if fi == 3:
            # Cute optic blink: crisp horizontal glowing cyan shutter line!
            paint_shaded_capsule(hi, ox - 11, oy, ox + 11, oy, 2.2, [C["teal_3"], C["teal_5"], C["white"]])
        else:
            # Big dimensional glowing teal optic glass dome
            r_opt = 9.0 if fi == 1 else 8.2
            paint_shaded_ellipse(hi, ox, oy, r_opt, r_opt * 0.85, TEAL_RAMP, spec=0.55, dark_rim=0.1)
            # Small secondary indicator pip on side of visor
            paint_shaded_ellipse(hi, hx - 13, oy + 1, 2.8, 2.8, AMBER_RAMP, spec=0.4)

        q = downscale_and_outline(hi, 32, 32, pal_clean, pal_clean_lab, add_outline=True, alpha_thresh=105)
        # Hand-pixel crisp specular catchlights & brass rivets at 32x32!
        ox_px = 16 + (1 if fi == 2 else 0)
        oy_px = 13 + (-1 if fi == 1 else 0)
        if fi != 3:
            # Razor-crisp white specular pixel on optic top-left
            q[oy_px - 1, ox_px - 1, :3] = C["white"]
            q[oy_px, ox_px, :3] = C["teal_6"] if fi == 1 else C["teal_5"]
        # Subtle dome rim glint pixel
        q[9 + (-1 if fi == 1 else 0), 13 + (1 if fi == 2 else 0), :3] = C["cream"]
        frames.append(Image.fromarray(q, mode="RGBA"))

    sheet = Image.new("RGBA", (128, 32), (0, 0, 0, 0))
    for i, fr in enumerate(frames):
        sheet.paste(fr, (i * 32, 0))
    out_path = os.path.join(OUT_DIR, "archivist_npc.png")
    sheet.save(out_path, format="PNG")
    with open(os.path.join(OUT_DIR, "archivist_npc.json"), "w") as f:
        json.dump({
            "frameWidth": 32, "frameHeight": 32, "columns": 4, "rows": 1,
            "anims": {"idle": {"start": 0, "end": 3, "frameRate": 4, "repeat": -1}},
        }, f, indent=2)
    print(f"[build_v3_m2] Saved {out_path} (128x32, 4 frames)")
    return sheet, frames


# ═════════════════════════════════════════════════════════════════════════════
# 2. LOOM-KEEPER AUTOMATON (128x32, 32x32 x 4 frames)
# ═════════════════════════════════════════════════════════════════════════════
def build_loom_keeper_npc(pal_clean, pal_clean_lab):
    """
    Tranquil carved-brass & slate-mantled shrine tender holding an amber-teal spindle staff:
      f0: serene upright stance, warm amber-teal spindle glow
      f1: subtle cloak-hem wind sway right + brightening teal spindle
      f2: gentle reverent head nod (+1px) + peak luminous spindle star pulse
      f3: returning cloak-hem sway + warm amber settle
    """
    frames = []
    for fi in range(4):
        hi = np.zeros((128, 128, 4), dtype=np.uint8)
        nod_y = 3 if fi == 2 else (-1 if fi == 1 else 0)
        sway_x = 4 if fi == 1 else (-3 if fi == 3 else 0)

        # ── Brass base feet peeking under flowing shrine mantle (y=114 -> y=29) ──
        paint_shaded_ellipse(hi, 52, 111, 8, 4.5, BRASS_RAMP)
        paint_shaded_ellipse(hi, 72, 111, 8, 4.5, BRASS_RAMP)

        # ── Flowing slate-navy shrine robe & layered mantle ──
        robe_pts = [
            (46, 56), (78, 56),
            (88 + sway_x, 108), (74 + sway_x // 2, 112),
            (50 + sway_x // 2, 112), (36 + sway_x, 108),
        ]
        paint_shaded_poly(hi, robe_pts, SLATE_RAMP, bevel=0.45)

        # Draped upper shoulder shawl (slightly lighter steel-slate)
        shawl_pts = [
            (42, 54), (82, 54),
            (92 + sway_x // 2, 78), (76, 84), (48, 84), (32 + sway_x // 2, 78),
        ]
        paint_shaded_poly(hi, shawl_pts, SLATE_RAMP[1:], bevel=0.42)

        # Ornate weathered-brass vertical stole & collar band down center chest
        stole_pts = [(56, 56), (68, 56), (70 + sway_x // 3, 104), (54 + sway_x // 3, 104)]
        paint_shaded_poly(hi, stole_pts, BRASS_RAMP[:6], bevel=0.35)
        paint_shaded_ellipse(hi, 62, 58, 16, 6, BRASS_RAMP, spec=0.3)

        # ── Pointed serene shrine hood framing carved bronze automaton mask ──
        hx, hy = 62, 37 + nod_y
        hood_pts = [
            (hx, hy - 22), (hx + 18, hy - 10), (hx + 22, hy + 12),
            (hx + 14, hy + 20), (hx - 14, hy + 20), (hx - 22, hy + 12), (hx - 18, hy - 10),
        ]
        paint_shaded_poly(hi, hood_pts, SLATE_RAMP, bevel=0.48)
        # Dark recessed interior under hood brow
        paint_shaded_ellipse(hi, hx, hy + 3, 14.5, 13.5, [C["void"], C["outline"]], spec=0.0, dark_rim=0.0)
        # Tranquil oval carved weathered-brass face mask
        paint_shaded_ellipse(hi, hx, hy + 4, 12.2, 12.8, BRASS_RAMP, spec=0.32, dark_rim=0.22)
        # Serene glowing teal rune-slit eyes
        paint_shaded_capsule(hi, hx - 7, hy + 3, hx - 3, hy + 3, 1.9, TEAL_RAMP[3:])
        paint_shaded_capsule(hi, hx + 3, hy + 3, hx + 7, hy + 3, 1.9, TEAL_RAMP[3:])

        # ── Amber-Teal Glowing Spindle Staff held on right side (x ~ 96) ──
        sx = 97
        # Slender dark-brass shaft anchored on ground y=113
        paint_shaded_capsule(hi, sx, 38, sx - 2, 112, 3.2, BRASS_RAMP[:5])
        # Brass hand clasping staff
        paint_shaded_ellipse(hi, sx - 4, 78, 5.5, 5.0, BRASS_RAMP)
        # Ornate diamond brass spindle cage at top of staff
        cage_pts = [(sx, 14), (sx + 11, 28), (sx, 42), (sx - 11, 28)]
        paint_shaded_poly(hi, cage_pts, BRASS_RAMP[1:], bevel=0.42)
        # Glowing inner spindle core (alternates warm amber & luminous White-Root teal!)
        core_r = 7.8 if fi == 2 else (6.8 if fi == 1 else 6.0)
        core_ramp = TEAL_RAMP[2:] if fi in (1, 2) else AMBER_RAMP[1:]
        paint_shaded_ellipse(hi, sx, 28, core_r * 0.85, core_r * 1.15, core_ramp, spec=0.6, dark_rim=0.0)
        # Warm amber glow ring around base of spindle
        paint_shaded_ellipse(hi, sx, 36, 5.5, 3.0, AMBER_RAMP[1:], spec=0.4)

        q = downscale_and_outline(hi, 32, 32, pal_clean, pal_clean_lab, add_outline=True, alpha_thresh=105)
        # Hand-pixel crisp tranquil teal eye glints & spindle star sparkle!
        ey = 10 + (1 if fi == 2 else 0)
        q[ey, 14, :3] = C["teal_5"]
        q[ey, 17, :3] = C["teal_5"]
        # Spindle luminous center pixel
        q[7, 24, :3] = C["white"] if fi == 2 else (C["teal_6"] if fi == 1 else C["cream"])
        if fi == 2:
            # Tiny 1px white-teal shimmer cross on peak pulse
            for (px, py) in [(24, 5), (24, 9), (22, 7), (26, 7)]:
                q[py, px, :3] = C["teal_5"]
                q[py, px, 3] = 255
        frames.append(Image.fromarray(q, mode="RGBA"))

    sheet = Image.new("RGBA", (128, 32), (0, 0, 0, 0))
    for i, fr in enumerate(frames):
        sheet.paste(fr, (i * 32, 0))
    out_path = os.path.join(OUT_DIR, "loom_keeper_npc.png")
    sheet.save(out_path, format="PNG")
    with open(os.path.join(OUT_DIR, "loom_keeper_npc.json"), "w") as f:
        json.dump({
            "frameWidth": 32, "frameHeight": 32, "columns": 4, "rows": 1,
            "anims": {"idle": {"start": 0, "end": 3, "frameRate": 4, "repeat": -1}},
        }, f, indent=2)
    print(f"[build_v3_m2] Saved {out_path} (128x32, 4 frames)")
    return sheet, frames


# ═════════════════════════════════════════════════════════════════════════════
# 3. HUB DIALOGUE PORTRAITS (96x48, 2 frames @ 48x48)
# ═════════════════════════════════════════════════════════════════════════════
def make_portrait_backdrop():
    """Create a rich dark-twilight recessed backdrop (44x44 inside 48x48 with 2px pad for qa_sheet.py)."""
    hi = np.zeros((192, 192, 4), dtype=np.uint8)
    # Recessed dark slate-plum gradient vignette inside [10..182]
    yy, xx = np.mgrid[12:180, 12:180]
    dx = (xx - 96.0) / 84.0
    dy = (yy - 96.0) / 84.0
    dist = np.sqrt(dx * dx + dy * dy)
    t = np.clip(0.55 - dist * 0.45, 0.0, 1.0)
    bg_ramp = [C["void"], C["outline"], C["slate_0"], C["slate_1"], C["teal_0"]]
    cols = shade_ramp(t, bg_ramp)
    hi[12:180, 12:180, :3] = np.clip(cols, 0, 255).astype(np.uint8)
    hi[12:180, 12:180, 3] = 255
    return hi


def finish_portrait_frame(q):
    """Add crisp weathered-brass corner rivets & double bezel strictly inside [2..45] (2px outer pad)."""
    # Clear 2px outer border so qa_sheet.py never flags edge-touching!
    q[:2, :] = 0
    q[-2:, :] = 0
    q[:, :2] = 0
    q[:, -2:] = 0
    # Outer dark outline frame at [2..45]
    q[2, 2:46] = C["outline"] + (255,)
    q[45, 2:46] = C["outline"] + (255,)
    q[2:46, 2] = C["outline"] + (255,)
    q[2:46, 45] = C["outline"] + (255,)
    # Inner weathered brass bezel at [3..44] (top/left lit brass_4, bottom/right shaded brass_1)
    q[3, 3:45] = C["brass_3"] + (255,)
    q[3:45, 3] = C["brass_3"] + (255,)
    q[44, 3:45] = C["brass_1"] + (255,)
    q[3:45, 44] = C["brass_1"] + (255,)
    # Ornate bright brass corner studs
    for (cx, cy) in [(4, 4), (43, 4), (4, 43), (43, 43)]:
        q[cy, cx] = C["brass_5"] + (255,)
        q[cy + (1 if cy == 4 else -1), cx] = C["brass_2"] + (255,)
        q[cy, cx + (1 if cx == 4 else -1)] = C["brass_2"] + (255,)
    return q


def build_hub_portraits(pal_clean, pal_clean_lab):
    """
    Frame 0 (48x48): Archivist-Unit 04 detailed bust portrait
    Frame 1 (48x48): Loom-Keeper Automaton detailed bust portrait
    """
    portraits = []

    # ── Portrait 0: Archivist-Unit 04 ──
    hi0 = make_portrait_backdrop()
    # Scroll tube peeking over right shoulder
    paint_shaded_capsule(hi0, 128, 118, 162, 148, 12.0, BRASS_RAMP)
    paint_shaded_ellipse(hi0, 162, 148, 9.5, 9.5, [C["brass_3"], C["parch"], C["cream"]])
    # Broad rounded weathered-brass torso & steel shoulder pauldrons
    paint_shaded_ellipse(hi0, 96, 168, 60, 42, BRASS_RAMP, patina=0.35, spec=0.28, y_clip=(12, 178))
    paint_shaded_ellipse(hi0, 46, 154, 24, 20, SLATE_RAMP, patina=0.45, y_clip=(12, 178))
    paint_shaded_ellipse(hi0, 146, 154, 24, 20, SLATE_RAMP, patina=0.45, y_clip=(12, 178))
    # Leather scholar satchel strap across chest
    paint_shaded_capsule(hi0, 130, 134, 62, 176, 8.0, WOOD_RAMP)
    # Amber chest data-gauge
    paint_shaded_ellipse(hi0, 102, 162, 15, 6, [C["void"], C["slate_0"]])
    paint_shaded_ellipse(hi0, 102, 162, 10, 3.5, AMBER_RAMP[1:], spec=0.5)
    # Riveted steel neck gorget
    paint_shaded_ellipse(hi0, 96, 132, 36, 12, SLATE_RAMP)
    # Sensor aerial rising on left of dome
    paint_shaded_capsule(hi0, 62, 54, 48, 26, 4.5, BRASS_RAMP)
    paint_shaded_ellipse(hi0, 48, 25, 8.5, 8.5, TEAL_RAMP[1:], spec=0.55)
    # Large iconic curved weathered-brass scholar dome
    paint_shaded_ellipse(hi0, 96, 84, 52, 46, BRASS_RAMP, patina=0.22, spec=0.38, dark_rim=0.24)
    # Dark-iron recessed horizontal visor slot
    paint_shaded_ellipse(hi0, 100, 92, 43, 21, [C["void"], C["outline"], C["slate_0"]], spec=0.0, dark_rim=0.0)
    # Prominent riveted brass brow visor hood rim
    paint_shaded_capsule(hi0, 60, 72, 138, 72, 6.0, [C["brass_2"], C["brass_4"], C["brass_5"]])
    # Big dimensional glowing cyan-teal optic lens (slightly right-of-center 3/4 turn!)
    paint_shaded_ellipse(hi0, 104, 92, 20, 17, TEAL_RAMP, spec=0.62, dark_rim=0.12)
    # Secondary brass aperture ring around lens + tiny amber status light
    paint_shaded_ellipse(hi0, 72, 95, 6.5, 6.5, AMBER_RAMP[1:], spec=0.5)

    q0 = downscale_and_outline(hi0, 48, 48, pal_clean, pal_clean_lab, add_outline=False, alpha_thresh=128)
    # Hand-pixel crisp lens catchlight, brass dome rivets & visor outline details!
    q0[20, 24, :3] = C["white"]
    q0[21, 25, :3] = C["teal_6"]
    q0[23, 27, :3] = C["teal_5"]
    for rx in (16, 23, 30, 34):
        q0[17, rx, :3] = C["brass_5"]
    q0 = finish_portrait_frame(q0)
    portraits.append(Image.fromarray(q0, mode="RGBA"))

    # ── Portrait 1: Loom-Keeper Automaton ──
    hi1 = make_portrait_backdrop()
    # Glowing amber-teal spindle finial peeking beside right shoulder
    paint_shaded_capsule(hi1, 152, 82, 148, 178, 5.5, BRASS_RAMP[:5])
    cage1 = [(152, 40), (168, 66), (152, 92), (136, 66)]
    paint_shaded_poly(hi1, cage1, BRASS_RAMP[1:], bevel=0.45)
    paint_shaded_ellipse(hi1, 152, 66, 11, 16, TEAL_RAMP[2:], spec=0.65, dark_rim=0.0)
    paint_shaded_ellipse(hi1, 152, 82, 9, 5, AMBER_RAMP[1:], spec=0.45)

    # Draped slate-navy shrine shoulders & layered mantle
    sh_pts = [(22, 178), (38, 130), (146, 130), (164, 178)]
    paint_shaded_poly(hi1, sh_pts, SLATE_RAMP, bevel=0.45)
    # Ornate weathered-brass collar & vertical shrine stole
    paint_shaded_ellipse(hi1, 92, 134, 38, 14, BRASS_RAMP, spec=0.35)
    st_pts = [(78, 138), (106, 138), (112, 178), (72, 178)]
    paint_shaded_poly(hi1, st_pts, BRASS_RAMP[:6], bevel=0.35)

    # Tall sculpted slate-navy shrine hood framing the carved bronze mask
    hood1 = [
        (92, 22), (130, 44), (144, 94), (136, 138),
        (48, 138), (40, 94), (54, 44),
    ]
    paint_shaded_poly(hi1, hood1, SLATE_RAMP, bevel=0.48)
    # Deep twilight shadow cavity under hood rim
    paint_shaded_ellipse(hi1, 92, 86, 36, 40, [C["void"], C["outline"]], spec=0.0, dark_rim=0.0)
    # Carved tranquil bronze automaton face mask
    paint_shaded_ellipse(hi1, 92, 88, 30, 35, BRASS_RAMP, spec=0.36, dark_rim=0.25)
    # Subtle carved nose bridge & brow ridge
    paint_shaded_capsule(hi1, 92, 72, 92, 96, 3.2, [C["brass_2"], C["brass_4"], C["brass_5"]])
    paint_shaded_capsule(hi1, 70, 74, 114, 74, 2.8, [C["brass_0"], C["brass_1"]])
    # Luminous tranquil teal rune-slit eyes
    paint_shaded_capsule(hi1, 74, 84, 84, 84, 3.2, TEAL_RAMP[3:])
    paint_shaded_capsule(hi1, 100, 84, 110, 84, 3.2, TEAL_RAMP[3:])
    # Etched glowing teal loom-runes on forehead & cheeks!
    paint_shaded_ellipse(hi1, 92, 64, 4.5, 6.5, TEAL_RAMP[3:], spec=0.5)
    paint_shaded_capsule(hi1, 72, 96, 76, 106, 2.2, TEAL_RAMP[2:6])
    paint_shaded_capsule(hi1, 112, 96, 108, 106, 2.2, TEAL_RAMP[2:6])

    q1 = downscale_and_outline(hi1, 48, 48, pal_clean, pal_clean_lab, add_outline=False, alpha_thresh=128)
    # Hand-pixel crisp eye glints, forehead rune core & spindle sparkle
    q1[21, 19, :3] = C["white"]
    q1[21, 26, :3] = C["white"]
    q1[16, 23, :3] = C["teal_6"]
    q1[16, 38, :3] = C["white"]
    q1 = finish_portrait_frame(q1)
    portraits.append(Image.fromarray(q1, mode="RGBA"))

    sheet = Image.new("RGBA", (96, 48), (0, 0, 0, 0))
    sheet.paste(portraits[0], (0, 0))
    sheet.paste(portraits[1], (48, 0))
    out_path = os.path.join(OUT_DIR, "hub_portraits.png")
    sheet.save(out_path, format="PNG")
    with open(os.path.join(OUT_DIR, "hub_portraits.json"), "w") as f:
        json.dump({
            "frameWidth": 48, "frameHeight": 48, "columns": 2, "rows": 1,
            "frames": {"archivist": 0, "loom_keeper": 1},
        }, f, indent=2)
    print(f"[build_v3_m2] Saved {out_path} (96x48, 2 portraits @ 48x48)")
    return sheet, portraits


# ═════════════════════════════════════════════════════════════════════════════
# 4. HUB STATIONS (128x32, 4 frames @ 32x32)
# ═════════════════════════════════════════════════════════════════════════════
def build_hub_stations(pal_clean, pal_clean_lab, pal_nored, pal_nored_lab):
    """
    4 interactive hub & Cold Open stations (grounded y=29, cx ~ 15.5, 0 scarf red):
      0: Old Engineer Workbench (timber/iron table, brass vise, coiled bowstring, glowing teal blueprint gauge)
      1: Loom-Altar (carved basalt pedestal + brass horns cradling glowing White-Root loom filaments)
      2: Zone Portal Archway Marker (brass-and-basalt beacon plinth + glowing teal crystal)
      3: Blight Vine Barricade (tangled dark violet-bark roots + glowing magenta/amber nodes for Cold Open)
    """
    stations = []

    # ── Frame 0: Old Engineer Workbench ──
    hi0 = np.zeros((128, 128, 4), dtype=np.uint8)
    # Sturdy timber & iron table legs grounded y=114
    for lx in (24, 100):
        paint_shaded_capsule(hi0, lx, 68, lx, 110, 6.5, SLATE_RAMP[:5])
    # Lower cross-shelf beam
    paint_shaded_poly(hi0, [(26, 94), (102, 94), (102, 103), (26, 103)], WOOD_RAMP[:4], bevel=0.3)
    # Thick weathered oak tabletop slab
    paint_shaded_poly(hi0, [(14, 58), (114, 58), (110, 74), (18, 74)], WOOD_RAMP, bevel=0.45)
    # Front brass trim edge & corner rivets
    paint_shaded_poly(hi0, [(16, 70), (112, 70), (112, 78), (16, 78)], BRASS_RAMP[:5], bevel=0.35)
    # Left brass bowstring vise clamped onto tabletop
    paint_shaded_poly(hi0, [(20, 40), (38, 40), (40, 62), (18, 62)], BRASS_RAMP, bevel=0.42)
    paint_shaded_capsule(hi0, 14, 48, 32, 48, 3.2, SLATE_RAMP[2:])
    # Upright glowing teal blueprint gauge mounted at back-right
    paint_shaded_poly(hi0, [(64, 24), (108, 24), (108, 60), (64, 60)], BRASS_RAMP[:5], bevel=0.4)
    paint_shaded_poly(hi0, [(70, 30), (102, 30), (102, 54), (70, 54)], TEAL_RAMP[1:6], bevel=0.35)
    # Coiled golden-cream bowstring spool sitting center-left on tabletop
    paint_shaded_ellipse(hi0, 52, 56, 10, 7.5, [C["brass_2"], C["brass_4"], C["cream"]], spec=0.4)
    q0 = downscale_and_outline(hi0, 32, 32, pal_clean, pal_clean_lab, add_outline=True, alpha_thresh=105)
    # Hand-pixel crisp blueprint diagram lines on teal screen + brass highlights
    q0[10, 19:24, :3] = C["teal_6"]
    q0[12, 20:23, :3] = C["white"]
    q0[14, 13, :3] = C["cream"]
    stations.append(Image.fromarray(q0, mode="RGBA"))

    # ── Frame 1: Loom-Altar (carved basalt pedestal + brass loom-horns cradling delicate White-Root filament weave!) ──
    hi1 = np.zeros((128, 128, 4), dtype=np.uint8)
    # Stepped carved basalt plinth base (grounded y=114)
    paint_shaded_poly(hi1, [(22, 98), (106, 98), (110, 114), (18, 114)], STONE_RAMP[:5], bevel=0.4)
    paint_shaded_poly(hi1, [(32, 66), (96, 66), (100, 100), (28, 100)], STONE_RAMP, bevel=0.45)
    # Inlaid weathered brass altar collar & loom crossbar
    paint_shaded_poly(hi1, [(28, 60), (100, 60), (96, 70), (32, 70)], BRASS_RAMP, bevel=0.4)
    # Twin curved Old Engineer brass loom-horns framing open negative space!
    paint_shaded_capsule(hi1, 34, 62, 22, 34, 5.2, BRASS_RAMP)
    paint_shaded_capsule(hi1, 22, 34, 34, 16, 4.4, BRASS_RAMP[1:])
    paint_shaded_capsule(hi1, 94, 62, 106, 34, 5.2, BRASS_RAMP)
    paint_shaded_capsule(hi1, 106, 34, 94, 16, 4.4, BRASS_RAMP[1:])
    # Delicate suspended White-Root diamond spindle + vertical/diagonal loom warp filaments (NOT a bulky ball!)
    paint_shaded_capsule(hi1, 34, 22, 94, 22, 2.2, TEAL_RAMP[3:6])
    paint_shaded_capsule(hi1, 28, 38, 100, 38, 2.2, TEAL_RAMP[3:6])
    paint_shaded_capsule(hi1, 36, 52, 92, 52, 2.2, TEAL_RAMP[2:5])
    # Slender vertical glowing White-Root spindle crystal suspended in center weave
    spindle_pts = [(64, 18), (74, 38), (64, 58), (54, 38)]
    paint_shaded_poly(hi1, spindle_pts, TEAL_RAMP[3:], bevel=0.55)
    # Subtle glowing teal carved rune inset on stone altar front
    paint_shaded_ellipse(hi1, 64, 84, 7, 10, TEAL_RAMP[1:6], spec=0.45)
    q1 = downscale_and_outline(hi1, 32, 32, pal_clean, pal_clean_lab, add_outline=True, alpha_thresh=105)
    # Crisp glowing White-Root loom core & delicate filament glints
    q1[9, 16, :3] = C["white"]
    q1[8, 16, :3] = C["teal_6"]
    q1[10, 16, :3] = C["teal_6"]
    q1[9, 15, :3] = C["teal_5"]
    q1[9, 17, :3] = C["teal_5"]
    stations.append(Image.fromarray(q1, mode="RGBA"))

    # ── Frame 2: Zone Portal Archway Marker ──
    hi2 = np.zeros((128, 128, 4), dtype=np.uint8)
    # Stepped octagonal basalt waystone base (grounded y=114)
    paint_shaded_poly(hi2, [(28, 98), (100, 98), (106, 114), (22, 114)], STONE_RAMP[:5], bevel=0.42)
    # Slender brass-and-basalt beacon pillar
    paint_shaded_poly(hi2, [(44, 34), (84, 34), (90, 100), (38, 100)], SLATE_RAMP[1:], bevel=0.42)
    # Ornate brass framing fins & crown spire
    paint_shaded_poly(hi2, [(64, 12), (82, 34), (46, 34)], BRASS_RAMP[1:], bevel=0.45)
    paint_shaded_capsule(hi2, 40, 38, 30, 56, 4.5, BRASS_RAMP)
    paint_shaded_capsule(hi2, 88, 38, 98, 56, 4.5, BRASS_RAMP)
    paint_shaded_poly(hi2, [(38, 92), (90, 92), (90, 100), (38, 100)], BRASS_RAMP, bevel=0.38)
    # Tall glowing teal navigation crystal core inset in waystone
    crys_pts = [(64, 30), (76, 56), (64, 86), (52, 56)]
    paint_shaded_poly(hi2, crys_pts, TEAL_RAMP[2:], bevel=0.5)
    q2 = downscale_and_outline(hi2, 32, 32, pal_clean, pal_clean_lab, add_outline=True, alpha_thresh=105)
    q2[12:18, 16, :3] = C["white"]
    q2[11, 16, :3] = C["teal_6"]
    q2[18, 16, :3] = C["teal_5"]
    stations.append(Image.fromarray(q2, mode="RGBA"))

    # ── Frame 3: Blight Vine Barricade (menacing dark gnarled violet-black brambles + pulsing amber/magenta nodes!) ──
    hi3 = np.zeros((128, 128, 4), dtype=np.uint8)
    DARK_BLIGHT = [C["outline"], C["plum_0"], C["plum_1"], C["violet_0"], C["violet_1"]]
    # Cracked rubble anchor stones at bottom corners (grounded y=114)
    paint_shaded_ellipse(hi3, 28, 104, 15, 10, STONE_RAMP[:4])
    paint_shaded_ellipse(hi3, 100, 104, 15, 10, STONE_RAMP[:4])
    # Organic arching gnarled dark-plum Blight boughs (curved dome silhouette, NOT a square block!)
    root_segs = [
        (16, 106, 62, 30, 8.5),
        (112, 106, 66, 30, 8.5),
        (22, 86, 106, 54, 7.5),
        (24, 58, 104, 88, 7.5),
        (34, 108, 48, 44, 6.8),
        (94, 108, 80, 44, 6.8),
        (26, 96, 102, 96, 6.5),
    ]
    for (x0, y0, x1, y1, rad) in root_segs:
        paint_shaded_capsule(hi3, x0, y0, x1, y1, rad, DARK_BLIGHT)
    # Tapered organic thorn spurs arching outward
    thorns = [
        (46, 46, 30, 26), (82, 46, 98, 26), (64, 34, 64, 14),
        (30, 74, 14, 60), (98, 74, 114, 60),
    ]
    for (x0, y0, x1, y1) in thorns:
        paint_shaded_capsule(hi3, x0, y0, x1, y1, 3.2, DARK_BLIGHT[1:])
    # 3 pulsing glowing amber-magenta Blight spore-nodes telegraphing "slash me open!"
    paint_shaded_ellipse(hi3, 64, 68, 9.5, 9.0, [C["violet_1"], C["mag_1"], C["amber_1"], C["amber_2"]], spec=0.55)
    paint_shaded_ellipse(hi3, 46, 56, 6.5, 6.5, [C["violet_0"], C["mag_1"], C["mag_2"]], spec=0.45)
    paint_shaded_ellipse(hi3, 82, 84, 6.5, 6.5, [C["violet_0"], C["mag_1"], C["amber_2"]], spec=0.45)

    q3 = downscale_and_outline(hi3, 32, 32, pal_nored, pal_nored_lab, add_outline=True, alpha_thresh=105)
    q3[17, 16, :3] = C["cream"]
    q3[14, 11, :3] = C["mag_2"]
    q3[21, 20, :3] = C["amber_2"]
    stations.append(Image.fromarray(q3, mode="RGBA"))

    sheet = Image.new("RGBA", (128, 32), (0, 0, 0, 0))
    for i, st in enumerate(stations):
        sheet.paste(st, (i * 32, 0))
    out_path = os.path.join(OUT_DIR, "hub_stations.png")
    sheet.save(out_path, format="PNG")
    with open(os.path.join(OUT_DIR, "hub_stations.json"), "w") as f:
        json.dump({
            "frameWidth": 32, "frameHeight": 32, "columns": 4, "rows": 1,
            "frames": {
                "workbench": 0,
                "loom_altar": 1,
                "portal_marker": 2,
                "vine_barricade": 3,
            },
        }, f, indent=2)
    print(f"[build_v3_m2] Saved {out_path} (128x32, 4 stations @ 32x32)")
    return sheet, stations


# ═════════════════════════════════════════════════════════════════════════════
# 5. 1px EXTRUDED WORLD TILESET (272x136, margin=1, spacing=2)
# ═════════════════════════════════════════════════════════════════════════════
def build_extruded_tileset():
    """
    Generate `assets/sprites/v3/world_tileset_avenue_extruded.png` (272x136) + `.json`
    with exact 1px edge extrusion (margin=1, spacing=2) around every 32x32 tile of
    `world_tileset_avenue.png` — eliminates WebGL camera-shake subpixel hairlines 100%!
    """
    src = np.array(Image.open(TILESET_SRC).convert("RGBA"))
    assert src.shape == (128, 256, 4), f"Expected 256x128 tileset, got {src.shape}"
    cols, rows, tw, th = 8, 4, 32, 32
    margin, spacing = 1, 2
    stride_x = tw + spacing  # 34
    stride_y = th + spacing  # 34
    out_w = cols * stride_x  # 272
    out_h = rows * stride_y  # 136
    out = np.zeros((out_h, out_w, 4), dtype=np.uint8)

    for r in range(rows):
        for c in range(cols):
            tile = src[r * th:(r + 1) * th, c * tw:(c + 1) * tw]
            dx = margin + c * stride_x
            dy = margin + r * stride_y
            # Center 32x32 pixel-for-pixel copy
            out[dy:dy + th, dx:dx + tw] = tile
            # 1px edge extrusions
            out[dy - 1, dx:dx + tw] = tile[0, :]       # top edge
            out[dy + th, dx:dx + tw] = tile[-1, :]     # bottom edge
            out[dy:dy + th, dx - 1] = tile[:, 0]       # left edge
            out[dy:dy + th, dx + tw] = tile[:, -1]     # right edge
            # 4 diagonal corners
            out[dy - 1, dx - 1] = tile[0, 0]
            out[dy - 1, dx + tw] = tile[0, -1]
            out[dy + th, dx - 1] = tile[-1, 0]
            out[dy + th, dx + tw] = tile[-1, -1]

    out_img = Image.fromarray(out, mode="RGBA")
    out_path = os.path.join(OUT_DIR, "world_tileset_avenue_extruded.png")
    out_img.save(out_path, format="PNG")

    with open(TILESET_JSON_SRC, "r") as f:
        base_meta = json.load(f)
    ext_meta = {
        "tileWidth": 32,
        "tileHeight": 32,
        "margin": 1,
        "spacing": 2,
        "columns": 8,
        "rows": 4,
        "imageWidth": out_w,
        "imageHeight": out_h,
        "source": "world_tileset_avenue.png",
        "tileMapping": base_meta.get("tileMapping", {}),
        "tiles": base_meta.get("tiles", []),
    }
    with open(os.path.join(OUT_DIR, "world_tileset_avenue_extruded.json"), "w") as f:
        json.dump(ext_meta, f, indent=2)
    print(f"[build_v3_m2] Saved {out_path} ({out_w}x{out_h}, margin=1, spacing=2)")
    return out_img


def export_qa_frames(arch_frames, loom_frames, portraits, stations):
    if os.path.exists(FRAMES_ROOT):
        shutil.rmtree(FRAMES_ROOT)

    def save_set(name, rows_dict):
        for rname, imgs in rows_dict.items():
            d = os.path.join(FRAMES_ROOT, name, rname)
            os.makedirs(d, exist_ok=True)
            for i, im in enumerate(imgs):
                im.save(os.path.join(d, f"frame_{i:02d}.png"), format="PNG")

    save_set("archivist_npc", {"idle": arch_frames})
    save_set("loom_keeper_npc", {"idle": loom_frames})
    save_set("hub_portraits", {"busts": portraits})
    save_set("hub_stations", {"stations": stations})
    print(f"[build_v3_m2] Exported QA frames to {FRAMES_ROOT}")


def build_proof_cards(arch_sheet, arch_frames, loom_sheet, loom_frames,
                      port_sheet, portraits, stat_sheet, stations, ext_tileset):
    os.makedirs(PROOF_DIR, exist_ok=True)
    sparky_im = Image.open(SPARKY_REF).convert("RGBA").crop((0, 0, 32, 32)) if os.path.exists(SPARKY_REF) else None
    weaver_im = Image.open(WEAVER_REF).convert("RGBA").crop((0, 0, 64, 64)) if os.path.exists(WEAVER_REF) else None

    # ── 1. Contact Sheet at 3x (v3_m2_hub_contact_3x.png) ──
    cw, ch = 1080, 920
    contact = Image.new("RGBA", (cw, ch), C["void"] + (255,))
    dr = ImageDraw.Draw(contact)

    def panel(x, y, w, h, title):
        dr.rectangle([x, y, x + w, y + h], fill=C["slate_1"] + (255,), outline=C["brass_3"] + (255,), width=2)
        dr.rectangle([x + 2, y + 2, x + w - 2, y + 22], fill=C["slate_0"] + (255,))
        dr.text((x + 10, y + 6), title, fill=C["cream"] + (255,))

    # Panel 1: Archivist-Unit 04 @ 3x (384x96)
    panel(16, 16, 512, 160, "1. archivist_npc.png (128x32 @ 3x) - Archivist-Unit 04 (4f Idle)")
    contact.alpha_composite(arch_sheet.resize((384, 96), Image.Resampling.NEAREST), (48, 52))
    dr.text((52, 152), "f0: Idle          f1: Lift/Scan     f2: Head-Tilt     f3: Blink", fill=C["amber_2"] + (255,))

    # Panel 2: Loom-Keeper Automaton @ 3x (384x96)
    panel(548, 16, 516, 160, "2. loom_keeper_npc.png (128x32 @ 3x) - Loom-Keeper Automaton (4f Idle)")
    contact.alpha_composite(loom_sheet.resize((384, 96), Image.Resampling.NEAREST), (580, 52))
    dr.text((584, 152), "f0: Serene        f1: Sway/Glow     f2: Nod/Flare     f3: Settle", fill=C["amber_2"] + (255,))

    # Panel 3: Hub Portraits @ 3x (288x144)
    panel(16, 192, 420, 210, "3. hub_portraits.png (96x48 @ 3x, 2x 48x48 Busts)")
    contact.alpha_composite(port_sheet.resize((288, 144), Image.Resampling.NEAREST), (68, 228))
    dr.text((76, 378), "Archivist-Unit 04           Loom-Keeper", fill=C["teal_5"] + (255,))

    # Panel 4: Hub Stations @ 3x (384x96) + Scale Cohesion vs Sparky & Weaver!
    panel(452, 192, 612, 210, "4. hub_stations.png (128x32 @ 3x) + Craft Cohesion vs Sparky & Weaver")
    contact.alpha_composite(stat_sheet.resize((384, 96), Image.Resampling.NEAREST), (470, 240))
    dr.text((472, 344), "Workbench     Loom-Altar     Portal        Barricade", fill=C["amber_2"] + (255,))
    dr.line([(866, 224), (866, 390)], fill=C["stone_1"] + (255,), width=2)
    if sparky_im:
        contact.alpha_composite(sparky_im.resize((96, 96), Image.Resampling.NEAREST), (874, 246))
        dr.text((898, 344), "Sparky", fill=C["teal_5"] + (255,))
    if weaver_im:
        contact.alpha_composite(weaver_im.resize((128, 128), Image.Resampling.NEAREST), (944, 228))
        dr.text((984, 358), "Weaver", fill=C["cream"] + (255,))

    # Panel 5: 1px Extruded World Tileset @ 2x (544x272) + Mini Hub Diorama Preview @ 2x!
    panel(16, 418, 1048, 486, "5. world_tileset_avenue_extruded.png (272x136 @ 2x, margin=1, spacing=2) + Hollow Haven Sanctuary Diorama @ 2x")
    contact.alpha_composite(ext_tileset.resize((544, 272), Image.Resampling.NEAREST), (32, 468))
    dr.text((32, 750), "272x136 extruded (margin=1, spacing=2) -> zero WebGL subpixel seams!", fill=C["teal_5"] + (255,))

    # Right side: Mini Hollow Haven Sanctuary Diorama built from extruded cobble tiles + NPCs + Stations + Weaver + Sparky!
    ts_raw = Image.open(TILESET_SRC).convert("RGBA")
    def get_t(idx):
        return ts_raw.crop(((idx % 8) * 32, (idx // 8) * 32, (idx % 8 + 1) * 32, (idx // 8 + 1) * 32))

    d_w, d_h = 7, 6  # 224x192 -> 448x384 @ 2x
    diorama = Image.new("RGBA", (d_w * 32, d_h * 32), C["void"] + (255,))
    for ty in range(d_h):
        for tx in range(d_w):
            tid = 1 if (tx + ty) % 3 == 0 else 0
            diorama.alpha_composite(get_t(tid), (tx * 32, ty * 32))
    # Sanctuary brass mosaic center
    diorama.alpha_composite(get_t(27), (3 * 32, 3 * 32))
    # North wall + moss + Bayer shadow
    for tx in range(d_w):
        diorama.alpha_composite(get_t(8), (tx * 32, 0))
        diorama.alpha_composite(get_t(10 if tx in (1, 5) else 9), (tx * 32, 32))
        diorama.alpha_composite(get_t(16), (tx * 32, 64))
    # Place stations & NPCs & Weaver & Sparky!
    diorama.alpha_composite(stations[0], (1 * 32, 2 * 32 + 4))   # Workbench
    diorama.alpha_composite(stations[1], (5 * 32, 2 * 32 + 4))   # Loom-Altar
    diorama.alpha_composite(stations[2], (3 * 32, 1 * 32 + 20))  # Portal Marker
    diorama.alpha_composite(stations[3], (6 * 32 - 4, 4 * 32 + 4)) # Vine Barricade
    diorama.alpha_composite(arch_frames[0], (2 * 32 + 2, 2 * 32 + 12))  # Archivist
    diorama.alpha_composite(loom_frames[2], (4 * 32 + 2, 2 * 32 + 12))  # Loom-Keeper
    if weaver_im:
        diorama.alpha_composite(weaver_im, (2 * 32 + 16, 3 * 32 - 14))
    if sparky_im:
        diorama.alpha_composite(sparky_im, (1 * 32 + 14, 4 * 32 - 2))

    contact.alpha_composite(diorama.resize((448, 384), Image.Resampling.NEAREST), (598, 468))
    dr.text((640, 862), "Hollow Haven Sanctuary Mockup @ 2x (Cohesion Check)", fill=C["amber_2"] + (255,))

    contact.save(os.path.join(PROOF_DIR, "v3_m2_hub_contact_3x.png"), format="PNG")

    # ── 2. Live Animated 3x Showcase GIF (v3_m2_hub_preview.gif) ──
    gw, gh = 660, 320
    base_bg = Image.new("RGBA", (gw, gh), C["slate_1"] + (255,))
    t0_2x = get_t(0).resize((64, 64), Image.Resampling.NEAREST)
    t1_2x = get_t(1).resize((64, 64), Image.Resampling.NEAREST)
    for ty in range(0, gh, 64):
        for tx in range(0, gw, 64):
            base_bg.alpha_composite(t1_2x if ((tx // 64 + ty // 64) % 3 == 0) else t0_2x, (tx, ty))
    shade = Image.new("RGBA", (gw, gh), (11, 10, 16, 80))
    base_bg = Image.alpha_composite(base_bg, shade)

    bd = ImageDraw.Draw(base_bg)
    bd.rectangle([0, 0, gw - 1, 24], fill=C["void"] + (255,))
    bd.text((12, 6), "V3-ART-08 HOLLOW HAVEN HUB SHOWCASE (3x Live Idle + Portraits + Stations)", fill=C["cream"] + (255,))

    # Static portraits & stations on bottom row, live animated NPCs on top!
    base_bg.alpha_composite(portraits[0].resize((96, 96), Image.Resampling.NEAREST), (24, 198))
    base_bg.alpha_composite(portraits[1].resize((96, 96), Image.Resampling.NEAREST), (132, 198))
    for i, st in enumerate(stations):
        base_bg.alpha_composite(st.resize((96, 96), Image.Resampling.NEAREST), (256 + i * 96, 198))
    bd.text((28, 298), "Archivist       Loom-Keeper      Workbench    Loom-Altar     Portal      Barricade", fill=C["amber_2"] + (255,))

    gif_frames = []
    for tick in range(8):
        fr = base_bg.copy()
        fd = ImageDraw.Draw(fr)
        fi = tick % 4
        # Live animated Archivist-Unit 04, Loom-Keeper & Weaver Idle ALL at true 1:1 3x scale!
        for (cx, cy) in [(120, 158), (280, 158), (470, 158)]:
            fd.ellipse([cx - 24, cy - 7, cx + 24, cy + 7], fill=(11, 10, 16, 130))
        fr.alpha_composite(arch_frames[fi].resize((96, 96), Image.Resampling.NEAREST), (72, 70))
        fr.alpha_composite(loom_frames[fi].resize((96, 96), Image.Resampling.NEAREST), (232, 70))
        if weaver_im:
            w_sh = Image.open(WEAVER_REF).convert("RGBA")
            wf = w_sh.crop(((tick % 6) * 64, 0, ((tick % 6) + 1) * 64, 64))
            fr.alpha_composite(wf.resize((192, 192), Image.Resampling.NEAREST), (374, -4))
        fd.text((70, 172), "Archivist-04 (3x)", fill=C["teal_5"] + (255,))
        fd.text((230, 172), "Loom-Keeper (3x)", fill=C["teal_5"] + (255,))
        fd.text((414, 172), "Weaver (3x 1:1)", fill=C["cream"] + (255,))
        gif_frames.append(fr.convert("P", palette=Image.Palette.ADAPTIVE))

    gif_frames[0].save(
        os.path.join(PROOF_DIR, "v3_m2_hub_preview.gif"),
        save_all=True,
        append_images=gif_frames[1:],
        duration=220,
        loop=0,
    )
    print(f"[build_v3_m2] Saved Proof Cards to {PROOF_DIR}")


def main():
    os.makedirs(OUT_DIR, exist_ok=True)
    pal_full = load_palette(PALETTE_PATH)
    pal_nored, pal_nored_lab = build_sub_palette(pal_full, SCARF_REDS)
    pal_clean, pal_clean_lab = build_sub_palette(pal_full, SCARF_REDS | BLIGHT_MAGENTAS)

    arch_sheet, arch_frames = build_archivist_npc(pal_clean, pal_clean_lab)
    loom_sheet, loom_frames = build_loom_keeper_npc(pal_clean, pal_clean_lab)
    port_sheet, portraits = build_hub_portraits(pal_clean, pal_clean_lab)
    stat_sheet, stations = build_hub_stations(pal_clean, pal_clean_lab, pal_nored, pal_nored_lab)
    ext_tileset = build_extruded_tileset()

    export_qa_frames(arch_frames, loom_frames, portraits, stations)
    build_proof_cards(
        arch_sheet, arch_frames, loom_sheet, loom_frames,
        port_sheet, portraits, stat_sheet, stations, ext_tileset
    )

    # Strict audit on all 5 outputs
    for fn in [
        "archivist_npc.png",
        "loom_keeper_npc.png",
        "hub_portraits.png",
        "hub_stations.png",
        "world_tileset_avenue_extruded.png",
    ]:
        fp = os.path.join(OUT_DIR, fn)
        arr = np.array(Image.open(fp).convert("RGBA"))
        op = arr[..., 3] > 0
        semi = int(np.sum((arr[..., 3] > 0) & (arr[..., 3] < 255)))
        uniq = np.unique(arr[op, :3], axis=0)
        matches = np.all(uniq[:, None, :] == pal_full[None, :, :], axis=-1)
        unmatched = int(np.sum(~np.any(matches, axis=1)))
        red_cnt = sum(int(np.sum(op & (arr[..., 0] == r) & (arr[..., 1] == g) & (arr[..., 2] == b))) for (r, g, b) in SCARF_REDS)
        mag_cnt = int(np.sum(op & (arr[..., 0] > 200) & (arr[..., 1] < 80) & (arr[..., 2] > 200)))
        print(f"  [check] {fn:<35} size={arr.shape[1]}x{arr.shape[0]} colors={len(uniq):2d} semi={semi} unpal={unmatched} scarf_red={red_cnt} mag_res={mag_cnt}")
        assert semi == 0 and unmatched == 0 and red_cnt == 0 and mag_cnt == 0, f"Sanity failed on {fn}"


if __name__ == "__main__":
    main()
