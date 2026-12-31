#!/usr/bin/env python3
"""
Blightmind V3-M3.2 Subway Sump & The Sunken Conductor (`V3-ART-09b`)
Hand-sculpted 4x-supersampled directional-lit pixel art quantized strictly to
64-color Master Palette v2 (`assets/palette/blightmind_v2.png`, strict 0/255 alpha,
0 magenta residue, 0 saturated Weaver scarf red) + crisp #120c18 1px outlines.

Deliverables in `assets/sprites/v3/`:
  1. `world_tileset_subway_extruded.png` (272x136, 8x4 = 32 tiles @ 32x32, margin=1, spacing=2) + .json
     (plus source `world_tileset_subway.png` 256x128 + .json)
  2. `subway_props.png` (128x32, 4 frames @ 32x32: switch_off, switch_on, conduit_plinth, blight_cyst) + .json
  3. `sunken_conductor.png` (384x192, 6x3 = 18 frames @ 64x64: idle/prowl, telegraph+charge_cleave, shockwave/stagger/dissolve) + .json

QA & Proofs:
  - `assets/_raw/v3_m3b/frames/<set>/...` (for `tools/art/qa_sheet.py`)
  - `assets/style/proofs/v3_m3b/subway_contact_sheet.png` (3x contact sheet + 2x Subway Sump diorama)
  - `assets/style/proofs/v3_m3b/sunken_conductor_showcase.gif` (animated 3x boss & props showcase)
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
from build_v3_m2_hub_art import (
    PALETTE_PATH,
    OUT_DIR,
    SCARF_REDS,
    BLIGHT_MAGENTAS,
    C,
    BRASS_RAMP,
    SLATE_RAMP,
    STONE_RAMP,
    TEAL_RAMP,
    WOOD_RAMP,
    BLIGHT_RAMP,
    AMBER_RAMP,
    build_sub_palette,
    quantize_rgba,
    downscale_and_outline,
    shade_ramp,
    paint_shaded_ellipse,
    paint_shaded_capsule,
    paint_shaded_poly,
)

FRAMES_ROOT = os.path.join(ROOT, "assets/_raw/v3_m3b/frames")
PROOF_DIR = os.path.join(ROOT, "assets/style/proofs/v3_m3b")
WEAVER_REF = os.path.join(OUT_DIR, "weaver_idle.png")
LUNGER_REF = os.path.join(OUT_DIR, "soot_lunger_combat.png")
BRUTE_REF = os.path.join(OUT_DIR, "ash_brute_combat.png")

# Additional exact Master Palette v2 colors used in Subway Sump
SC = {
    **C,
    "navy_0":   (14, 44, 68),
    "navy_1":   (29, 72, 98),
    "rust_0":   (60, 40, 34),
    "rust_1":   (90, 61, 52),
    "rust_2":   (140, 50, 20),
    "tile_0":   (168, 126, 68),
    "tile_1":   (196, 152, 84),
    "tile_2":   (222, 192, 128),
    "tile_3":   (227, 181, 156),
    "moss_0":   (28, 36, 24),
    "moss_1":   (43, 52, 30),
    "moss_2":   (62, 70, 36),
    "moss_3":   (84, 92, 44),
    "moss_4":   (109, 118, 58),
    "moss_5":   (138, 148, 76),
    "mag_pale": (255, 208, 251),
}

MOSS_RAMP = [SC["moss_0"], SC["moss_1"], SC["moss_2"], SC["moss_3"], SC["moss_4"], SC["moss_5"]]
RUST_RAMP = [SC["rust_0"], SC["rust_1"], SC["brass_1"], SC["rust_2"], SC["amber_0"]]
WATER_RAMP = [SC["void"], SC["navy_0"], SC["teal_0"], SC["navy_1"], SC["teal_1"], SC["teal_2"], SC["teal_3"]]
CERAMIC_RAMP = [SC["stone_1"], SC["stone_2"], SC["tile_1"], SC["tile_2"], SC["ice"], SC["cream"]]
IRON_RAMP = [SC["outline"], SC["slate_0"], SC["slate_2"], SC["stone_1"], SC["steel_0"], SC["steel_1"]]
CONDUCTOR_ARMOR = [SC["slate_0"], SC["slate_2"], SC["stone_0"], SC["stone_1"], SC["steel_0"], SC["steel_1"]]
CONDUCTOR_BRASS = [SC["brass_0"], SC["brass_1"], SC["brass_2"], SC["brass_3"], SC["brass_4"], SC["brass_5"]]
CONDUCTOR_BLIGHT = [SC["plum_0"], SC["plum_1"], SC["violet_0"], SC["violet_1"], SC["violet_2"], SC["mag_1"], SC["mag_2"]]

BAYER_4X4 = np.array([
    [0,  8,  2, 10],
    [12, 4, 14,  6],
    [3, 11,  1,  9],
    [15, 7, 13,  5],
], dtype=np.float32) / 16.0


def paint_shaded_rect(canvas, x0, y0, x1, y1, ramp, light_dir=(-0.55, -0.70), bevel=0.38):
    paint_shaded_poly(canvas, [(x0, y0), (x1, y0), (x1, y1), (x0, y1)], ramp, light_dir=light_dir, bevel=bevel)


def hhash(x, y, seed=13):
    """Deterministic pseudo-random float in [0, 1) for pixel textures (wrap-friendly)."""
    n = (x * 374761393 + y * 668265263 + seed * 1442695041) & 0xFFFFFFFF
    n = ((n ^ (n >> 13)) * 1274126177) & 0xFFFFFFFF
    return ((n ^ (n >> 16)) & 0xFFFF) / 65536.0


def draw_pixel_line(arr, x0, y0, x1, y1, color):
    """Crisp Bresenham line on a 32x32 or 64x64 RGBA array."""
    h, w, _ = arr.shape
    steps = max(abs(x1 - x0), abs(y1 - y0), 1)
    for i in range(steps + 1):
        t = i / steps
        px = int(round(x0 + (x1 - x0) * t))
        py = int(round(y0 + (y1 - y0) * t))
        if 0 <= px < w and 0 <= py < h:
            arr[py, px, :3] = color
            arr[py, px, 3] = 255


# ═════════════════════════════════════════════════════════════════════════════
# 1. SUBWAY SUMP TILESET (256x128 source + 272x136 1px extruded, 8x4 @ 32x32)
# ═════════════════════════════════════════════════════════════════════════════
def make_concrete_base(seed=7):
    """Seamless 32x32 damp metro concrete slate slab."""
    tile = np.zeros((32, 32, 4), dtype=np.uint8)
    for y in range(32):
        for x in range(32):
            v = hhash(x % 32, y % 32, seed)
            # Subtle damp streaks (periodic in x,y)
            wave = 0.5 + 0.5 * math.sin((x + y * 0.5) * math.pi / 16.0)
            if v < 0.08:
                c = SC["slate_0"]
            elif v < 0.36:
                c = SC["slate_1"]
            elif v < 0.72:
                c = SC["slate_2"] if wave < 0.65 else SC["slate_3"]
            elif v < 0.93:
                c = SC["slate_3"]
            else:
                c = SC["stone_0"]
            tile[y, x, :3] = c
            tile[y, x, 3] = 255
    # Expansion slab joint seams (subtle, seamless)
    for x in range(32):
        if x % 3 != 0:
            tile[15, x, :3] = SC["slate_0"]
        tile[16, x, :3] = SC["stone_0"] if hhash(x, 16, seed + 2) > 0.4 else SC["slate_3"]
    for y in range(32):
        if y % 4 != 0:
            tile[y, 15, :3] = SC["slate_0"]
    return tile


def make_sump_water_base(seed=31, extra_ripple=False):
    """Seamless 32x32 flooded dark teal-emerald rail trench sump water."""
    tile = np.zeros((32, 32, 4), dtype=np.uint8)
    for y in range(32):
        for x in range(32):
            wave = (
                math.sin((x * 2 * math.pi) / 32.0 + y * 0.25)
                + 0.6 * math.cos((y * 2 * math.pi) / 16.0 - x * 0.18)
            )
            n = hhash(x, y, seed)
            val = wave * 0.5 + (n - 0.5) * 0.65
            if val < -0.42:
                c = SC["void"]
            elif val < -0.10:
                c = SC["navy_0"]
            elif val < 0.32:
                c = SC["teal_0"]
            elif val < 0.68:
                c = SC["navy_1"] if (x + y) % 5 == 0 else SC["teal_1"]
            else:
                c = SC["teal_1"]
            tile[y, x, :3] = c
            tile[y, x, 3] = 255

    # Oily/toxic teal surface ripple streaks (wrap horizontally)
    ripples = [(4, 6, 9), (18, 13, 8), (9, 23, 10), (24, 28, 7)]
    if extra_ripple:
        ripples += [(2, 17, 11), (16, 4, 8), (22, 20, 9)]
    for rx, ry, rlen in ripples:
        for dx in range(rlen):
            px = (rx + dx) % 32
            tile[ry, px, :3] = SC["teal_2"] if 1 <= dx < rlen - 1 else SC["teal_1"]
            if extra_ripple and dx == rlen // 2:
                tile[ry, px, :3] = SC["teal_3"]
    return tile


def make_ceramic_wall_base(seed=55, moss=False, blight=False, plaque=False):
    """Dirty cream/moss-stained ceramic metro station tiles (32x32)."""
    tile = np.zeros((32, 32, 4), dtype=np.uint8)
    # 8px wide x 6px tall ceramic subway bricks, staggered rows, 1px mortar
    for y in range(32):
        row = y // 6
        ry = y % 6
        shift = 4 if (row % 2 == 1) else 0
        for x in range(32):
            cx = (x + shift) % 8
            col_idx = ((x + shift) // 8) % 4
            is_mortar = (ry == 0) or (cx == 0)
            # Bottom skirting grime & top lintel shadow
            if y >= 28:
                tile[y, x, :3] = SC["slate_0"] if y == 31 else (SC["moss_0"] if (x + y) % 2 == 0 else SC["slate_1"])
                tile[y, x, 3] = 255
                continue
            if y == 0:
                tile[y, x, :3] = SC["slate_0"]
                tile[y, x, 3] = 255
                continue

            if is_mortar:
                c = SC["slate_1"] if y < 22 else SC["slate_0"]
            else:
                n = hhash(x, y, seed + col_idx * 7 + row * 13)
                # Subtle top-left bevel highlight on each ceramic brick
                if ry == 1 or cx == 1:
                    if y < 12 and n > 0.25:
                        c = SC["cream"] if n > 0.72 else SC["tile_2"]
                    else:
                        c = SC["tile_2"] if n > 0.35 else SC["stone_3"]
                elif ry == 5:
                    c = SC["stone_2"] if y < 18 else SC["stone_1"]
                else:
                    if y < 14:
                        c = SC["tile_2"] if n > 0.35 else SC["tile_1"]
                    elif y < 23:
                        c = SC["tile_1"] if n > 0.45 else SC["stone_2"]
                    else:
                        c = SC["stone_1"] if n > 0.4 else SC["moss_1"]
                # Vertical water-drip grime streaks
                drip_x = hhash((x // 2), 0, seed + 99)
                if drip_x > 0.76 and y > 6 and n > 0.3:
                    c = SC["moss_1"] if y > 18 else SC["stone_0"]
            tile[y, x, :3] = c
            tile[y, x, 3] = 255

    if moss:
        # Missing chipped ceramic patch + lush damp moss drapes
        for y in range(7, 17):
            for x in range(17, 27):
                if (x - 22) ** 2 / 25.0 + (y - 12) ** 2 / 20.0 < 0.9:
                    tile[y, x, :3] = SC["slate_0"] if (x + y) % 3 == 0 else SC["rust_0"]
        for (mx, my, r) in [(6, 5, 4.5), (9, 10, 4.0), (8, 17, 3.8), (24, 22, 4.5), (27, 15, 3.5), (14, 26, 5.0)]:
            for y in range(max(0, int(my - r - 1)), min(32, int(my + r + 2))):
                for x in range(max(0, int(mx - r - 1)), min(32, int(mx + r + 2))):
                    d = math.hypot(x - mx, y - my)
                    if d <= r + (hhash(x, y, 21) - 0.5) * 1.4:
                        if d < r * 0.45 and y < my:
                            tile[y, x, :3] = SC["moss_4"]
                        elif d < r * 0.78:
                            tile[y, x, :3] = SC["moss_2"]
                        else:
                            tile[y, x, :3] = SC["moss_0"]

    if blight:
        # Cracked tiles + violet/plum Blight Artery vines bursting through mortar
        vines = [
            [(2, 2), (8, 9), (15, 13), (22, 20), (29, 27)],
            [(15, 13), (12, 22), (8, 30)],
            [(24, 4), (19, 11), (22, 20)],
        ]
        for chain in vines:
            for i in range(len(chain) - 1):
                x0, y0 = chain[i]
                x1, y1 = chain[i + 1]
                steps = max(abs(x1 - x0), abs(y1 - y0), 1)
                for s in range(steps + 1):
                    px = int(round(x0 + (x1 - x0) * s / steps))
                    py = int(round(y0 + (y1 - y0) * s / steps))
                    for dy in range(-2, 3):
                        for dx in range(-2, 3):
                            qx, qy = px + dx, py + dy
                            if 0 <= qx < 32 and 0 <= qy < 32:
                                dd = math.hypot(dx, dy)
                                if dd <= 1.1:
                                    tile[qy, qx, :3] = SC["violet_1"] if (qx + qy) % 2 == 0 else SC["violet_2"]
                                elif dd <= 2.1:
                                    tile[qy, qx, :3] = SC["plum_1"] if tile[qy, qx, 0] > 70 else SC["plum_0"]
        # Glowing Artery nodes
        for (nx, ny) in [(15, 13), (22, 20), (9, 9)]:
            tile[ny, nx, :3] = SC["mag_2"]
            if nx + 1 < 32:
                tile[ny, nx + 1, :3] = SC["mag_1"]

    if plaque:
        # Tarnished brass Old Engineer station nameplate + warm amber sconce
        for y in range(9, 21):
            for x in range(5, 27):
                if y in (9, 20) or x in (5, 26):
                    tile[y, x, :3] = SC["outline"]
                elif y in (10, 19) or x in (6, 25):
                    tile[y, x, :3] = SC["brass_2"] if (y == 10 or x == 6) else SC["brass_1"]
                else:
                    tile[y, x, :3] = SC["slate_0"]
        # Engraved brass transit dashes inside plaque
        tile[13, 9:23, :3] = SC["brass_4"]
        tile[16, 11:21, :3] = SC["brass_3"]
        # Tiny flickering amber sconce lamp at top center
        tile[4:8, 14:18, :3] = SC["brass_2"]
        tile[5:7, 15:17, :3] = SC["amber_2"]
        tile[5, 15, :3] = SC["cream"]

    return tile


def build_subway_tileset(pal_clean, pal_clean_lab, pal_nored, pal_nored_lab):
    """Build 8x4 = 32 tiles @ 32x32 (`world_tileset_subway.png` + `world_tileset_subway_extruded.png`)."""
    tiles = [None] * 32

    # ── Row 0: Platform Concrete Floors & Blight Creep (0..7) ──
    t0 = make_concrete_base(seed=7)
    tiles[0] = t0

    # 1: Cracked damp concrete platform + moss specks
    t1 = make_concrete_base(seed=19)
    cracks = [(4, 5, 12, 12), (12, 12, 15, 20), (12, 12, 22, 10), (22, 10, 27, 16), (6, 24, 14, 27)]
    for x0, y0, x1, y1 in cracks:
        draw_pixel_line(t1, x0, y0, x1, y1, SC["outline"])
        draw_pixel_line(t1, x0 + 1, y0, x1 + 1, y1, SC["stone_1"])
    for (mx, my) in [(12, 13), (23, 11), (15, 26), (5, 6)]:
        t1[my, mx, :3] = SC["moss_2"]
        t1[my, min(31, mx + 1), :3] = SC["moss_1"]
    tiles[1] = t1

    # 2: Tactile amber/ochre safety strip along SOUTH platform edge (NOT scarf red!)
    t2 = make_concrete_base(seed=23)
    for y in range(21, 32):
        for x in range(32):
            if y == 21:
                t2[y, x, :3] = SC["slate_0"]
            elif y == 22:
                t2[y, x, :3] = SC["brass_4"] if x % 4 != 0 else SC["brass_2"]
            elif 23 <= y <= 28:
                # Weathered raised tactile warning bumps in warm amber/brass
                is_bump = ((x % 4) in (1, 2)) and ((y % 3) in (0, 1))
                weathered = hhash(x, y, 44) < 0.16
                if weathered:
                    t2[y, x, :3] = SC["brass_1"]
                elif is_bump:
                    t2[y, x, :3] = SC["amber_2"] if y % 3 == 0 else SC["amber_1"]
                else:
                    t2[y, x, :3] = SC["amber_0"] if y < 27 else SC["brass_2"]
            elif y == 29:
                t2[y, x, :3] = SC["brass_0"]
            else:
                t2[y, x, :3] = SC["stone_1"] if y == 30 else SC["outline"]
    tiles[2] = t2

    # 3: Tactile amber/ochre safety strip along NORTH platform edge
    t3 = np.flipud(t2).copy()
    tiles[3] = t3

    # 4: Platform concrete with reflective teal-slate sump puddle
    t4 = make_concrete_base(seed=37)
    for y in range(7, 26):
        for x in range(5, 28):
            nx = (x - 16.0) / 10.5
            ny = (y - 16.0) / 7.5
            wob = 0.18 * math.sin(x * 0.55) + 0.12 * math.cos(y * 0.7)
            d = math.hypot(nx, ny) + wob
            if d < 0.72:
                t4[y, x, :3] = SC["teal_1"] if (x + y) % 4 == 0 else SC["navy_0"]
            elif d < 0.88:
                t4[y, x, :3] = SC["teal_0"]
            elif d < 1.0:
                t4[y, x, :3] = SC["slate_0"]
    # Puddle surface reflection glint
    t4[13, 12:18, :3] = SC["teal_2"]
    t4[14, 14:16, :3] = SC["teal_4"]
    t4[18, 17:21, :3] = SC["steel_0"]
    tiles[4] = t4

    # 5: Old Engineer riveted industrial iron drainage grate floor
    t5 = np.zeros((32, 32, 4), dtype=np.uint8)
    for y in range(32):
        for x in range(32):
            border = x < 3 or x >= 29 or y < 3 or y >= 29
            mid_bar = (14 <= x <= 17) or (14 <= y <= 17)
            if border or mid_bar:
                t5[y, x, :3] = SC["steel_0"] if (x in (1, 14) or y in (1, 14)) else SC["slate_3"]
                if x in (0, 31) or y in (0, 31):
                    t5[y, x, :3] = SC["slate_0"]
            else:
                # Vertical slotted grate bars over dark sump void
                slot = (x % 4) in (1, 2)
                if slot and not (y in (3, 28)):
                    t5[y, x, :3] = SC["void"] if (x + y) % 3 != 0 else SC["teal_0"]
                else:
                    t5[y, x, :3] = SC["stone_1"] if (x % 4 == 0) else SC["slate_2"]
            t5[y, x, 3] = 255
    # Brass corner rivets
    for (rx, ry) in [(2, 2), (29, 2), (2, 29), (29, 29)]:
        t5[ry, rx, :3] = SC["brass_4"]
    tiles[5] = t5

    # 6: Creeping Blight Artery flesh-vein platform floor
    t6 = make_concrete_base(seed=41)
    for y in range(32):
        for x in range(32):
            v1 = math.sin(x * 0.31 + math.cos(y * 0.25) * 1.4)
            v2 = math.cos(y * 0.28 - math.sin(x * 0.22) * 1.3)
            vein = abs(v1 + v2)
            if vein < 0.22:
                t6[y, x, :3] = SC["violet_1"] if (x + y) % 2 == 0 else SC["violet_2"]
            elif vein < 0.45:
                t6[y, x, :3] = SC["plum_1"]
            elif vein < 0.65:
                t6[y, x, :3] = SC["plum_0"]
    t6[8, 12, :3] = SC["mag_1"]
    t6[22, 21, :3] = SC["mag_1"]
    tiles[6] = t6

    # 7: Dense pulsing Blight Artery floor w/ glowing conduit nodes
    t7 = make_concrete_base(seed=43)
    for y in range(32):
        for x in range(32):
            d = math.hypot((x - 16) * 0.9, (y - 16) * 0.9)
            w = math.sin(x * 0.4) * 2.0 + math.cos(y * 0.4) * 2.0
            val = (d + w) % 9.0
            if val < 2.2:
                t7[y, x, :3] = SC["violet_2"] if (x + y) % 3 == 0 else SC["violet_1"]
            elif val < 4.5:
                t7[y, x, :3] = SC["violet_0"]
            elif val < 7.0:
                t7[y, x, :3] = SC["plum_1"]
            else:
                t7[y, x, :3] = SC["plum_0"]
    for (nx, ny) in [(16, 16), (6, 9), (25, 22)]:
        t7[ny, nx, :3] = SC["mag_2"]
        t7[max(0, ny - 1):min(32, ny + 2), max(0, nx - 1):min(32, nx + 2), :3] = SC["mag_1"]
        t7[ny, nx, :3] = SC["mag_pale"]
    tiles[7] = t7

    # ── Row 1: Flooded Rail Trench / Sump Water & Rail Tracks (8..15) ──
    tiles[8] = make_sump_water_base(seed=31, extra_ripple=False)
    tiles[9] = make_sump_water_base(seed=67, extra_ripple=True)

    # 10: Horizontal rusted rail track segments submerged in dark teal sump water
    t10 = make_sump_water_base(seed=73, extra_ripple=False)
    # Submerged rotting timber/concrete railroad ties every 8px in x
    for tx in (2, 10, 18, 26):
        for y in range(2, 30):
            for x in range(tx, tx + 4):
                if hhash(x, y, 81) > 0.25:
                    t10[y, x, :3] = SC["wood_0"] if x == tx + 3 else (SC["teal_0"] if y in (2, 29) else SC["wood_1"])
    # Twin horizontal rusted steel rails at y=7..9 and y=22..24
    for ry in (7, 22):
        for x in range(32):
            t10[ry, x, :3] = SC["steel_0"] if (x % 5 != 0) else SC["brass_2"]
            t10[ry + 1, x, :3] = SC["rust_2"] if (x % 4 == 0) else SC["rust_1"]
            t10[ry + 2, x, :3] = SC["outline"]
    # Brass rail spikes at tie intersections
    for tx in (3, 11, 19, 27):
        t10[7, tx, :3] = SC["brass_4"]
        t10[22, tx, :3] = SC["brass_4"]
    tiles[10] = t10

    # 11: Vertical rusted rail track segments submerged in dark teal sump water
    t11 = make_sump_water_base(seed=79, extra_ripple=False)
    for ty in (2, 10, 18, 26):
        for y in range(ty, ty + 4):
            for x in range(2, 30):
                if hhash(x, y, 83) > 0.25:
                    t11[y, x, :3] = SC["wood_0"] if y == ty + 3 else (SC["teal_0"] if x in (2, 29) else SC["wood_1"])
    for rx in (7, 22):
        for y in range(32):
            t11[y, rx, :3] = SC["steel_0"] if (y % 5 != 0) else SC["brass_2"]
            t11[y, rx + 1, :3] = SC["rust_2"] if (y % 4 == 0) else SC["rust_1"]
            t11[y, rx + 2, :3] = SC["outline"]
    for ty in (3, 11, 19, 27):
        t11[ty, 7, :3] = SC["brass_4"]
        t11[ty, 22, :3] = SC["brass_4"]
    tiles[11] = t11

    # 12: North trench curb drop-off wall (platform lip overhanging flooded sump trench)
    t12 = np.zeros((32, 32, 4), dtype=np.uint8)
    for y in range(32):
        for x in range(32):
            n = hhash(x, y, 91)
            if y < 3:
                c = SC["stone_1"] if y == 1 else SC["slate_2"]
            elif y == 3:
                c = SC["outline"]
            elif y < 17:
                # Dark damp concrete apron wall w/ vertical water stains
                streak = hhash(x, 0, 92) > 0.72
                c = SC["slate_0"] if (streak or y > 13) else (SC["slate_1"] if n < 0.6 else SC["slate_2"])
            elif y < 22:
                # Mossy waterline algae band
                c = SC["moss_1"] if (x + y) % 2 == 0 else SC["teal_0"]
            else:
                # Sump water bottom band
                c = SC["navy_0"] if (y % 3 == 0 and x % 4 < 2) else SC["teal_0"]
            t12[y, x, :3] = c
            t12[y, x, 3] = 255
    tiles[12] = t12

    # 13: South trench curb drop-off (water at top transitioning to south platform curb)
    t13 = np.zeros((32, 32, 4), dtype=np.uint8)
    for y in range(32):
        for x in range(32):
            if y < 20:
                t13[y, x, :3] = SC["navy_0"] if (y % 4 == 0 and x % 5 < 2) else SC["teal_0"]
            elif y < 24:
                t13[y, x, :3] = SC["teal_1"] if (x + y) % 3 == 0 else SC["moss_0"]
            elif y < 28:
                t13[y, x, :3] = SC["slate_1"] if y > 24 else SC["outline"]
            else:
                t13[y, x, :3] = SC["stone_1"] if y == 29 else SC["slate_2"]
            t13[y, x, 3] = 255
    tiles[13] = t13

    # 14: Extendable Conduit Power-Bridge Plank spanning dark sump water!
    t14 = make_sump_water_base(seed=97, extra_ripple=False)
    for y in range(4, 28):
        for x in range(32):
            if y in (4, 27):
                c = SC["outline"]
            elif y in (5, 26):
                c = SC["brass_3"] if x % 6 != 0 else SC["brass_1"]
            elif y in (6, 25):
                c = SC["brass_1"]
            elif y in (15, 16):
                # Glowing cyan Sparky conduit power spine down center of bridge!
                c = SC["teal_5"] if (x % 8 in (2, 3, 4, 5)) else SC["teal_3"]
            else:
                # Non-slip grated steel deck plates
                c = SC["steel_0"] if (x % 4 == 0 or y % 4 == 0) else SC["slate_3"]
            t14[y, x, :3] = c
    tiles[14] = t14

    # 15: Pitch-dark tunnel void
    t15 = np.zeros((32, 32, 4), dtype=np.uint8)
    t15[:, :, :3] = SC["void"]
    t15[:, :, 3] = 255
    tiles[15] = t15

    # ── Row 2: Tall 2-Tile Tiled Metro Station Walls, Pillars & Bayer Shadows (16..23) ──
    # 16: Wall top concrete/slate coping bevel
    t16 = np.zeros((32, 32, 4), dtype=np.uint8)
    for y in range(32):
        for x in range(32):
            n = hhash(x, y, 101)
            if y in (0, 31):
                c = SC["outline"]
            elif y == 1:
                c = SC["stone_1"]
            elif y in (28, 29, 30):
                # Bottom coping lip overhang
                c = SC["stone_2"] if y == 28 else (SC["stone_0"] if y == 29 else SC["slate_0"])
            elif x % 16 == 0 and 2 <= y <= 27:
                c = SC["slate_0"]
            else:
                c = SC["slate_2"] if n < 0.55 else (SC["slate_3"] if n < 0.88 else SC["slate_1"])
            t16[y, x, :3] = c
            t16[y, x, 3] = 255
    tiles[16] = t16

    # 17: Dirty cream ceramic subway tiles w/ grime
    tiles[17] = make_ceramic_wall_base(seed=55, moss=False, blight=False)
    # 18: Moss-stained & chipped ceramic subway tiles
    tiles[18] = make_ceramic_wall_base(seed=59, moss=True, blight=False)
    # 19: Blight-vein ruptured ceramic subway tiles
    tiles[19] = make_ceramic_wall_base(seed=61, moss=False, blight=True)

    # 20: Metro station pillar top cap (4x sculpted)
    hi20 = np.zeros((128, 128, 4), dtype=np.uint8)
    paint_shaded_rect(hi20, 12, 12, 116, 116, IRON_RAMP[1:], bevel=0.45)
    paint_shaded_rect(hi20, 22, 22, 106, 106, CONDUCTOR_BRASS[:5], bevel=0.40)
    paint_shaded_rect(hi20, 34, 34, 94, 94, IRON_RAMP[2:], bevel=0.38)
    q20 = quantize_rgba(
        np.array(Image.fromarray(hi20).resize((32, 32), Image.Resampling.LANCZOS)),
        pal_clean, pal_clean_lab, alpha_thresh=64
    )
    q20[q20[..., 3] == 0, :3] = SC["outline"]
    q20[0, :, :3] = q20[31, :, :3] = q20[:, 0, :3] = q20[:, 31, :3] = SC["outline"]
    q20[:, :, 3] = 255
    for (rx, ry) in [(6, 6), (25, 6), (6, 25), (25, 25)]:
        q20[ry, rx, :3] = SC["brass_5"]
    tiles[20] = q20

    # 21: Cracked ceramic & rusted I-beam pillar base (grounded on transparent bg or solid tile -> let's make solid pillar front/base w/ crisp 3/4 drop!)
    hi21 = np.zeros((128, 128, 4), dtype=np.uint8)
    # Ceramic/concrete pedestal & steel I-beam core
    paint_shaded_rect(hi21, 16, 8, 112, 116, CERAMIC_RAMP[:5], bevel=0.42)
    paint_shaded_rect(hi21, 32, 8, 96, 108, IRON_RAMP[1:], bevel=0.45)
    # Tarnished brass flange band
    paint_shaded_rect(hi21, 20, 74, 108, 92, CONDUCTOR_BRASS[:5], bevel=0.38)
    # Plinth base + moss grime
    paint_shaded_rect(hi21, 12, 96, 116, 120, IRON_RAMP[:4], bevel=0.36)
    paint_shaded_ellipse(hi21, 34, 114, 16, 8, MOSS_RAMP)
    paint_shaded_ellipse(hi21, 96, 112, 14, 7, MOSS_RAMP)
    q21 = downscale_and_outline(hi21, 32, 32, pal_clean, pal_clean_lab, add_outline=True, alpha_thresh=105)
    # Vertical I-beam highlight & crack
    q21[4:22, 15, :3] = SC["steel_1"]
    q21[4:22, 16, :3] = SC["slate_0"]
    tiles[21] = q21

    # 22: Bayer 4x4 north-wall cast shadow overlay (transparent + #0b0a10)
    t22 = np.zeros((32, 32, 4), dtype=np.uint8)
    for y in range(18):
        strength = 0.85 - (y / 18.0) * 0.80
        for x in range(32):
            if strength > BAYER_4X4[y % 4, x % 4]:
                t22[y, x, :3] = SC["void"]
                t22[y, x, 3] = 255
    tiles[22] = t22

    # 23: Bayer 4x4 west-wall cast shadow overlay
    t23 = np.zeros((32, 32, 4), dtype=np.uint8)
    for x in range(14):
        strength = 0.82 - (x / 14.0) * 0.78
        for y in range(32):
            if strength > BAYER_4X4[y % 4, x % 4]:
                t23[y, x, :3] = SC["void"]
                t23[y, x, 3] = 255
    tiles[23] = t23

    # ── Row 3: Decals, Conduit Vents, Bulkhead Floodgates & Exit Hatch (24..31) ──
    # 24: Creeping Blight Artery flesh-vein decal (transparent bg, organic curved tendrils)
    hi24 = np.zeros((128, 128, 4), dtype=np.uint8)
    organic_chains = [
        [(64, 66), (48, 44), (26, 36), (16, 20)],
        [(64, 66), (84, 48), (104, 34), (112, 50)],
        [(64, 66), (46, 86), (24, 96), (34, 112)],
        [(64, 66), (82, 88), (102, 100), (88, 114)],
        [(48, 44), (58, 22)],
        [(82, 88), (110, 80)],
    ]
    for pts in organic_chains:
        for k in range(len(pts) - 1):
            paint_shaded_capsule(hi24, pts[k][0], pts[k][1], pts[k + 1][0], pts[k + 1][1], 5.6 - k * 1.1, CONDUCTOR_BLIGHT[:6])
    paint_shaded_ellipse(hi24, 64, 66, 15, 12, CONDUCTOR_BLIGHT[1:], spec=0.45)
    paint_shaded_ellipse(hi24, 34, 92, 6.5, 5.5, CONDUCTOR_BLIGHT[2:])
    paint_shaded_ellipse(hi24, 96, 38, 6.5, 5.5, CONDUCTOR_BLIGHT[2:])
    q24 = downscale_and_outline(hi24, 32, 32, pal_nored, pal_nored_lab, add_outline=True, alpha_thresh=105)
    q24[16, 16, :3] = SC["mag_2"]
    q24[15, 15, :3] = SC["mag_1"]
    q24[9, 24, :3] = SC["mag_1"]
    tiles[24] = q24

    # 25: Glowing Old Engineer Conduit Vent set in concrete floor
    hi25 = np.zeros((128, 128, 4), dtype=np.uint8)
    paint_shaded_rect(hi25, 0, 0, 128, 128, IRON_RAMP[:4], bevel=0.2)
    paint_shaded_rect(hi25, 14, 14, 114, 114, CONDUCTOR_BRASS[:5], bevel=0.42)
    paint_shaded_rect(hi25, 24, 24, 104, 104, [SC["void"], SC["teal_0"], SC["teal_2"], SC["teal_4"]], bevel=0.4)
    # Glowing cyan core slit behind dark iron louvers
    paint_shaded_ellipse(hi25, 64, 64, 30, 26, TEAL_RAMP[2:], spec=0.6)
    for ly in (36, 54, 72, 90):
        paint_shaded_rect(hi25, 24, ly, 104, ly + 8, IRON_RAMP[1:5], bevel=0.35)
    q25 = quantize_rgba(
        np.array(Image.fromarray(hi25).resize((32, 32), Image.Resampling.LANCZOS)),
        pal_clean, pal_clean_lab, alpha_thresh=64
    )
    q25[q25[..., 3] == 0, :3] = SC["slate_0"]
    q25[:, :, 3] = 255
    # Crisp louver cyan glow bleed & corner brass rivets
    for y in (10, 15, 20):
        q25[y, 12:20, :3] = SC["teal_5"] if y == 15 else SC["teal_4"]
    q25[15, 15:17, :3] = SC["white"]
    for (rx, ry) in [(5, 5), (26, 5), (5, 26), (26, 26)]:
        q25[ry, rx, :3] = SC["brass_5"]
    tiles[25] = q25

    # 26: Closed Armored Bulkhead Floodgate
    hi26 = np.zeros((128, 128, 4), dtype=np.uint8)
    paint_shaded_rect(hi26, 0, 0, 128, 128, IRON_RAMP[1:5], bevel=0.38)
    # Heavy outer steel doorframe
    paint_shaded_rect(hi26, 4, 4, 22, 124, CONDUCTOR_BRASS[:5], bevel=0.4)
    paint_shaded_rect(hi26, 106, 4, 124, 124, CONDUCTOR_BRASS[:5], bevel=0.4)
    paint_shaded_rect(hi26, 4, 4, 124, 22, CONDUCTOR_BRASS[:5], bevel=0.4)
    # Twin blast-door leaves meeting at center seam
    paint_shaded_rect(hi26, 22, 22, 62, 122, IRON_RAMP[1:], bevel=0.42)
    paint_shaded_rect(hi26, 66, 22, 106, 122, IRON_RAMP[1:], bevel=0.42)
    # Amber caution stripe band near bottom
    paint_shaded_rect(hi26, 24, 94, 104, 110, AMBER_RAMP[:4], bevel=0.35)
    # Central brass pressure valve wheel
    paint_shaded_ellipse(hi26, 64, 64, 24, 24, CONDUCTOR_BRASS, spec=0.42)
    paint_shaded_ellipse(hi26, 64, 64, 14, 14, IRON_RAMP[:3], spec=0.0)
    paint_shaded_capsule(hi26, 44, 64, 84, 64, 3.5, CONDUCTOR_BRASS[2:])
    paint_shaded_capsule(hi26, 64, 44, 64, 84, 3.5, CONDUCTOR_BRASS[2:])
    q26 = quantize_rgba(
        np.array(Image.fromarray(hi26).resize((32, 32), Image.Resampling.LANCZOS)),
        pal_clean, pal_clean_lab, alpha_thresh=64
    )
    q26[q26[..., 3] == 0, :3] = SC["outline"]
    q26[:, :, 3] = 255
    q26[:, 0, :3] = q26[:, 31, :3] = q26[0, :, :3] = SC["outline"]
    for sx in range(7, 25, 4):
        q26[24:27, sx:sx + 2, :3] = SC["slate_0"]
    tiles[26] = q26

    # 27: Open Recessed Bulkhead Floodgate Frame (walkable threshold!)
    hi27 = np.zeros((128, 128, 4), dtype=np.uint8)
    paint_shaded_rect(hi27, 0, 0, 128, 128, IRON_RAMP[:4], bevel=0.25)
    # Left & right retracted armored jambs
    paint_shaded_rect(hi27, 2, 2, 28, 126, CONDUCTOR_BRASS[:5], bevel=0.42)
    paint_shaded_rect(hi27, 100, 2, 126, 126, CONDUCTOR_BRASS[:5], bevel=0.42)
    paint_shaded_rect(hi27, 2, 2, 126, 20, CONDUCTOR_BRASS[:5], bevel=0.38)
    # Open concrete threshold floor in center
    paint_shaded_rect(hi27, 28, 20, 100, 126, STONE_RAMP[:4], bevel=0.32)
    # Retracted steel lock-bolts & lit teal status pips
    paint_shaded_ellipse(hi27, 15, 36, 5, 5, TEAL_RAMP[3:], spec=0.5)
    paint_shaded_ellipse(hi27, 113, 36, 5, 5, TEAL_RAMP[3:], spec=0.5)
    q27 = quantize_rgba(
        np.array(Image.fromarray(hi27).resize((32, 32), Image.Resampling.LANCZOS)),
        pal_clean, pal_clean_lab, alpha_thresh=64
    )
    q27[q27[..., 3] == 0, :3] = SC["outline"]
    q27[:, :, 3] = 255
    q27[9, 4, :3] = SC["teal_6"]
    q27[9, 28, :3] = SC["teal_6"]
    # Grated floor threshold lines
    for y in (12, 20, 27):
        q27[y, 8:24, :3] = SC["slate_0"]
    tiles[27] = q27

    # 28: Return Maintenance Hatch / Iron Ladder Exit out of Subway Sump
    hi28 = np.zeros((128, 128, 4), dtype=np.uint8)
    paint_shaded_rect(hi28, 0, 0, 128, 128, STONE_RAMP[:4], bevel=0.28)
    # Brass-rimmed square maintenance hatch frame
    paint_shaded_rect(hi28, 14, 12, 114, 116, CONDUCTOR_BRASS[:5], bevel=0.42)
    # Dark vertical exit shaft + warm surface light spill near top
    paint_shaded_rect(hi28, 26, 24, 102, 104, [SC["void"], SC["outline"], SC["teal_0"]], bevel=0.35)
    paint_shaded_poly(hi28, [(30, 24), (98, 24), (86, 54), (42, 54)], [SC["teal_1"], SC["amber_1"], SC["amber_2"]], bevel=0.5)
    # Heavy steel ladder rails & rungs
    paint_shaded_capsule(hi28, 42, 22, 42, 106, 4.5, IRON_RAMP[2:])
    paint_shaded_capsule(hi28, 86, 22, 86, 106, 4.5, IRON_RAMP[2:])
    for ry in (36, 54, 72, 90):
        paint_shaded_capsule(hi28, 42, ry, 86, ry, 3.6, CONDUCTOR_BRASS[1:])
    q28 = quantize_rgba(
        np.array(Image.fromarray(hi28).resize((32, 32), Image.Resampling.LANCZOS)),
        pal_clean, pal_clean_lab, alpha_thresh=64
    )
    q28[q28[..., 3] == 0, :3] = SC["slate_1"]
    q28[:, :, 3] = 255
    q28[7:10, 14:18, :3] = SC["cream"]
    tiles[28] = q28

    # 29: Transparent cracked concrete & scattered bolt debris decal
    t29 = np.zeros((32, 32, 4), dtype=np.uint8)
    draw_pixel_line(t29, 5, 8, 16, 15, SC["outline"])
    draw_pixel_line(t29, 16, 15, 25, 11, SC["outline"])
    draw_pixel_line(t29, 16, 15, 13, 25, SC["outline"])
    draw_pixel_line(t29, 6, 8, 16, 14, SC["stone_1"])
    for (bx, by, bc) in [(9, 20, SC["stone_2"]), (21, 21, SC["steel_0"]), (22, 22, SC["outline"]), (7, 19, SC["outline"])]:
        t29[by, bx, :3] = bc
        t29[by, bx, 3] = 255
    tiles[29] = t29

    # 30: Transparent damp moss & sump slime splatter decal
    hi30 = np.zeros((128, 128, 4), dtype=np.uint8)
    for (mx, my, rx, ry) in [(44, 52, 24, 16), (82, 66, 20, 14), (58, 88, 16, 10)]:
        paint_shaded_ellipse(hi30, mx, my, rx, ry, MOSS_RAMP, spec=0.15)
    q30 = downscale_and_outline(hi30, 32, 32, pal_clean, pal_clean_lab, add_outline=True, alpha_thresh=110)
    tiles[30] = q30

    # 31: Weathered ceramic subway wall tile w/ brass station plaque & amber sconce
    tiles[31] = make_ceramic_wall_base(seed=63, moss=False, blight=False, plaque=True)

    # Assemble 256x128 unextruded source tileset
    src_sheet = Image.new("RGBA", (256, 128), (0, 0, 0, 0))
    for idx, t_arr in enumerate(tiles):
        c = idx % 8
        r = idx // 8
        src_sheet.paste(Image.fromarray(t_arr, mode="RGBA"), (c * 32, r * 32))

    src_path = os.path.join(OUT_DIR, "world_tileset_subway.png")
    src_sheet.save(src_path, format="PNG")

    tile_names = [
        "platform_slate", "platform_cracked", "platform_safety_s", "platform_safety_n",
        "platform_puddle", "floor_grate", "blight_floor", "blight_floor_pulse",
        "sump_water", "sump_water_ripple", "rail_track_h", "rail_track_v",
        "trench_curb_n", "trench_curb_s", "conduit_bridge_h", "void_sump",
        "wall_top", "wall_tile_cream", "wall_tile_moss", "wall_tile_blight",
        "pillar_top", "pillar_base", "wall_shadow_s", "wall_shadow_e",
        "decal_blight_vein", "conduit_vent", "bulkhead_closed", "bulkhead_open",
        "exit_hatch", "decal_cracks", "decal_grime_moss", "station_plaque",
    ]
    tile_mapping = {name: i for i, name in enumerate(tile_names)}

    with open(os.path.join(OUT_DIR, "world_tileset_subway.json"), "w") as f:
        json.dump({
            "tileWidth": 32, "tileHeight": 32, "columns": 8, "rows": 4,
            "tileMapping": tile_mapping, "tiles": tile_names,
        }, f, indent=2)

    # Build 272x136 1px-extruded tileset (margin=1, spacing=2 -> stride=34)
    src_arr = np.array(src_sheet)
    cols, rows, tw, th = 8, 4, 32, 32
    margin, spacing = 1, 2
    stride = 34
    out_w, out_h = cols * stride, rows * stride  # 272x136
    ext = np.zeros((out_h, out_w, 4), dtype=np.uint8)
    for r in range(rows):
        for c in range(cols):
            tile = src_arr[r * th:(r + 1) * th, c * tw:(c + 1) * tw]
            dx = margin + c * stride
            dy = margin + r * stride
            ext[dy:dy + th, dx:dx + tw] = tile
            ext[dy - 1, dx:dx + tw] = tile[0, :]
            ext[dy + th, dx:dx + tw] = tile[-1, :]
            ext[dy:dy + th, dx - 1] = tile[:, 0]
            ext[dy:dy + th, dx + tw] = tile[:, -1]
            ext[dy - 1, dx - 1] = tile[0, 0]
            ext[dy - 1, dx + tw] = tile[0, -1]
            ext[dy + th, dx - 1] = tile[-1, 0]
            ext[dy + th, dx + tw] = tile[-1, -1]

    ext_img = Image.fromarray(ext, mode="RGBA")
    ext_path = os.path.join(OUT_DIR, "world_tileset_subway_extruded.png")
    ext_img.save(ext_path, format="PNG")
    with open(os.path.join(OUT_DIR, "world_tileset_subway_extruded.json"), "w") as f:
        json.dump({
            "tileWidth": 32, "tileHeight": 32,
            "margin": 1, "spacing": 2,
            "columns": 8, "rows": 4,
            "imageWidth": out_w, "imageHeight": out_h,
            "source": "world_tileset_subway.png",
            "tileMapping": tile_mapping,
            "tiles": tile_names,
        }, f, indent=2)

    print(f"[build_v3_m3_subway] Saved {ext_path} ({out_w}x{out_h}, 8x4 @ 32x32, margin=1, spacing=2)")
    return ext_img, tiles


# ═════════════════════════════════════════════════════════════════════════════
# 2. SUBWAY PROPS (128x32, 4 frames @ 32x32)
# ═════════════════════════════════════════════════════════════════════════════
def build_capacitor_switch(energized, pal_clean, pal_clean_lab):
    """Frames 0 & 1: Old Engineer Capacitor Switch (unpowered vs cyan Sparky energized!)."""
    hi = np.zeros((128, 128, 4), dtype=np.uint8)
    # Stepped slate & brass anchor pedestal (grounded y=114 -> 32x32 y=28)
    paint_shaded_poly(hi, [(24, 96), (104, 96), (110, 114), (18, 114)], IRON_RAMP[1:5], bevel=0.40)
    paint_shaded_poly(hi, [(32, 84), (96, 84), (100, 98), (28, 98)], CONDUCTOR_BRASS[:5], bevel=0.38)
    # Heavy brass base collar & rear iron stanchions
    paint_shaded_capsule(hi, 36, 30, 36, 88, 5.5, IRON_RAMP[1:])
    paint_shaded_capsule(hi, 92, 30, 92, 88, 5.5, IRON_RAMP[1:])
    # Top tarnished brass dome cap & twin Sparky conductor horns
    paint_shaded_capsule(hi, 42, 24, 34, 12, 3.6, CONDUCTOR_BRASS[1:])
    paint_shaded_capsule(hi, 86, 24, 94, 12, 3.6, CONDUCTOR_BRASS[1:])
    paint_shaded_ellipse(hi, 64, 28, 30, 8.5, CONDUCTOR_BRASS, spec=0.35)
    # Glass vacuum capacitor cylinder in center
    if not energized:
        paint_shaded_rect(hi, 42, 34, 86, 84, [SC["void"], SC["slate_0"], SC["teal_0"], SC["steel_0"]], bevel=0.42)
        # Dormant internal copper coil
        for cy in (46, 58, 70):
            paint_shaded_capsule(hi, 48, cy, 80, cy, 2.8, CONDUCTOR_BRASS[:4])
        # Mechanical lever tilted DOWN-LEFT (off)
        paint_shaded_capsule(hi, 34, 62, 16, 78, 3.8, CONDUCTOR_BRASS[1:])
        paint_shaded_ellipse(hi, 15, 79, 5.5, 5.5, SLATE_RAMP[2:6])
        # Dark unlit indicator bezel on front plinth
        paint_shaded_ellipse(hi, 64, 92, 8.5, 4.5, [SC["void"], SC["slate_0"], SC["amber_0"]])
    else:
        paint_shaded_rect(hi, 42, 34, 86, 84, TEAL_RAMP[1:7], bevel=0.48)
        # Blazing cyan/jade plasma core & energized coil
        paint_shaded_ellipse(hi, 64, 59, 14, 20, TEAL_RAMP[3:], spec=0.72, dark_rim=0.0)
        # Mechanical lever flipped UP-LEFT (engaged!)
        paint_shaded_capsule(hi, 34, 58, 18, 36, 3.8, CONDUCTOR_BRASS[2:])
        paint_shaded_ellipse(hi, 17, 35, 5.5, 5.5, TEAL_RAMP[4:], spec=0.6)
        # Bright teal/cream lit indicator bezel
        paint_shaded_ellipse(hi, 64, 92, 8.5, 4.5, TEAL_RAMP[4:], spec=0.6)
        # Brass-to-horn cyan electrical arc!
        paint_shaded_capsule(hi, 36, 14, 56, 20, 2.5, TEAL_RAMP[4:])
        paint_shaded_capsule(hi, 56, 20, 74, 12, 2.5, TEAL_RAMP[5:])
        paint_shaded_capsule(hi, 74, 12, 92, 15, 2.5, TEAL_RAMP[4:])

    q = downscale_and_outline(hi, 32, 32, pal_clean, pal_clean_lab, add_outline=True, alpha_thresh=105)
    if not energized:
        # Subtle glass reflection line
        q[10:19, 13, :3] = SC["steel_0"]
    else:
        # Crisp bright Sparky core & electric arc glints
        q[12:18, 15:17, :3] = SC["white"]
        q[11, 16, :3] = SC["teal_6"]
        q[18, 15, :3] = SC["teal_6"]
        q[4, 16, :3] = SC["white"]
        q[3, 18, :3] = SC["teal_6"]
        q[23, 16, :3] = SC["white"]
    return Image.fromarray(q, mode="RGBA")


def build_conduit_plinth(pal_clean, pal_clean_lab):
    """Frame 2: Extendable Conduit / Power Bridge Plinth (brushed iron + amber/cyan strip)."""
    hi = np.zeros((128, 128, 4), dtype=np.uint8)
    # Heavy bolted concrete & iron subway bridge winch base (grounded y=114)
    paint_shaded_poly(hi, [(20, 94), (108, 94), (114, 114), (14, 114)], IRON_RAMP[1:5], bevel=0.40)
    # Brushed steel armored plinth body
    paint_shaded_poly(hi, [(26, 36), (102, 36), (108, 98), (20, 98)], IRON_RAMP[1:], bevel=0.44)
    # Tarnished brass side brackets & top cap
    paint_shaded_poly(hi, [(30, 22), (98, 22), (104, 38), (24, 38)], CONDUCTOR_BRASS, bevel=0.42)
    paint_shaded_ellipse(hi, 64, 22, 22, 6.5, IRON_RAMP[3:], spec=0.32)
    # Retracted/extendable iron bridge plate lip protruding on front-right
    paint_shaded_poly(hi, [(34, 80), (94, 80), (102, 96), (26, 96)], [SC["slate_2"], SC["steel_0"], SC["steel_1"]], bevel=0.38)
    # Vertical amber + cyan directional conduit status strip panel!
    paint_shaded_rect(hi, 48, 42, 80, 76, [SC["void"], SC["slate_0"]], bevel=0.15)
    paint_shaded_rect(hi, 52, 46, 63, 72, AMBER_RAMP[1:5], bevel=0.45)
    paint_shaded_rect(hi, 65, 46, 76, 72, TEAL_RAMP[2:7], bevel=0.45)

    q = downscale_and_outline(hi, 32, 32, pal_clean, pal_clean_lab, add_outline=True, alpha_thresh=105)
    # Crisp amber/cyan strip glints & brass anchor studs
    q[13:17, 14, :3] = SC["amber_2"]
    q[13:17, 17, :3] = SC["teal_6"]
    q[14, 17, :3] = SC["white"]
    for (rx, ry) in [(7, 25), (24, 25), (8, 8), (23, 8)]:
        q[ry, rx, :3] = SC["brass_5"]
    return Image.fromarray(q, mode="RGBA")


def build_blight_cyst(pal_nored, pal_nored_lab):
    """Frame 3: Glowing Blight Cyst / Tumor Node (corrupted violet/plum pulsing node, ZERO scarf red!)."""
    hi = np.zeros((128, 128, 4), dtype=np.uint8)
    # Cracked concrete & dark plum root anchor cradle (grounded y=114)
    paint_shaded_ellipse(hi, 36, 104, 18, 9, STONE_RAMP[:4])
    paint_shaded_ellipse(hi, 92, 104, 18, 9, STONE_RAMP[:4])
    # Sinewy violet-black Blight roots gripping the concrete
    roots = [
        (22, 108, 44, 72, 6.2), (106, 108, 84, 72, 6.2),
        (36, 110, 56, 84, 5.5), (92, 110, 72, 84, 5.5),
        (40, 54, 24, 26, 4.2), (88, 54, 104, 26, 4.2),
        # Upper Blight spore-horn crest for menacing silhouette & height match
        (60, 38, 54, 16, 4.4), (72, 38, 82, 20, 4.0),
    ]
    for x0, y0, x1, y1, r in roots:
        paint_shaded_capsule(hi, x0, y0, x1, y1, r, CONDUCTOR_BLIGHT[:4])
    # Bulbous glowing plum/violet/magenta Blight tumor sac!
    paint_shaded_ellipse(hi, 64, 62, 34, 36, CONDUCTOR_BLIGHT[:6], spec=0.40, dark_rim=0.25)
    # Secondary asymmetric lobe on upper-right & glowing spore bud at apex
    paint_shaded_ellipse(hi, 82, 46, 16, 15, CONDUCTOR_BLIGHT[1:], spec=0.45, dark_rim=0.18)
    paint_shaded_ellipse(hi, 54, 16, 6.0, 6.0, [SC["violet_2"], SC["mag_1"], SC["mag_2"]], spec=0.55)
    # Pulsing glowing magenta-amber core pustules (ZERO red — strictly violet/magenta + amber-cream core!)
    paint_shaded_ellipse(hi, 58, 58, 13, 13, [SC["violet_2"], SC["mag_1"], SC["mag_2"], SC["mag_pale"]], spec=0.6)
    paint_shaded_ellipse(hi, 60, 58, 6.5, 6.5, AMBER_RAMP[2:], spec=0.55, dark_rim=0.0)
    paint_shaded_ellipse(hi, 80, 48, 6.5, 6.5, [SC["mag_1"], SC["mag_2"], SC["mag_pale"]], spec=0.5)
    paint_shaded_ellipse(hi, 50, 78, 5.5, 5.0, [SC["violet_2"], SC["mag_1"], SC["amber_2"]], spec=0.4)

    q = downscale_and_outline(hi, 32, 32, pal_nored, pal_nored_lab, add_outline=True, alpha_thresh=105)
    q[14, 14, :3] = SC["cream"]
    q[15, 15, :3] = SC["amber_2"]
    q[12, 20, :3] = SC["mag_pale"]
    q[4, 13, :3] = SC["mag_2"]
    return Image.fromarray(q, mode="RGBA")


def build_subway_props(pal_clean, pal_clean_lab, pal_nored, pal_nored_lab):
    frames = [
        build_capacitor_switch(False, pal_clean, pal_clean_lab),
        build_capacitor_switch(True, pal_clean, pal_clean_lab),
        build_conduit_plinth(pal_clean, pal_clean_lab),
        build_blight_cyst(pal_nored, pal_nored_lab),
    ]
    sheet = Image.new("RGBA", (128, 32), (0, 0, 0, 0))
    for i, fr in enumerate(frames):
        sheet.paste(fr, (i * 32, 0))
    out_path = os.path.join(OUT_DIR, "subway_props.png")
    sheet.save(out_path, format="PNG")
    with open(os.path.join(OUT_DIR, "subway_props.json"), "w") as f:
        json.dump({
            "frameWidth": 32, "frameHeight": 32, "columns": 4, "rows": 1,
            "frames": {
                "capacitor_switch_off": 0,
                "capacitor_switch_on": 1,
                "conduit_plinth": 2,
                "blight_cyst": 3,
            },
        }, f, indent=2)
    print(f"[build_v3_m3_subway] Saved {out_path} (128x32, 4 props @ 32x32)")
    return sheet, frames


# ═════════════════════════════════════════════════════════════════════════════
# 3. BOSS #1: THE SUNKEN CONDUCTOR (384x192, 6x3 = 18 frames @ 64x64)
# ═════════════════════════════════════════════════════════════════════════════
def draw_conductor_chassis(
    hi,
    cx=128.0,
    bob_y=0.0,
    lean_x=0.0,
    left_step=0.0,
    right_step=0.0,
    arm_angle_deg=-35.0,
    arm_lift_y=0.0,
    offarm_pose="hang",
    visor_level=1.0,
    core_exposed=False,
    kneeling=False,
    tendril_phase=0.0,
):
    """
    Sculpt The Sunken Conductor at 4x (256x256 -> 64x64) with grounded boots at y=236 (y=59).
    Rusted-brass & drowned-concrete Old Engineer rail-chassis hulking automaton corrupted
    by glowing violet/amethyst Blight Heart-filaments and cracked amber headlight visor.
    ZERO saturated scarf red!
    """
    ty = bob_y + (26.0 if kneeling else 0.0)
    tx = cx + lean_x

    # ── 1. Trailing Violet Blight Artery Filaments & Back Exhaust Stacks ──
    for i, side in enumerate((-1, 1)):
        sx = tx + side * 42
        sy = 84 + ty
        # Rusted brass locomotive exhaust pipes angled outward slightly on upper back
        paint_shaded_capsule(hi, sx, sy, sx + side * 14, sy - 34, 7.0, CONDUCTOR_BRASS[:5])
        paint_shaded_ellipse(hi, sx + side * 14, sy - 35, 8.5, 4.2, IRON_RAMP[:4])
        # Trailing Blight tendrils from shoulders/back
        w1 = math.sin(tendril_phase + i * 2.1) * 8.0
        w2 = math.cos(tendril_phase * 1.2 + i * 1.7) * 10.0
        pts = [
            (tx + side * 44, 108 + ty),
            (tx + side * 66 + w1, 134 + ty * 0.7),
            (tx + side * 74 + w2, 168 + ty * 0.4),
        ]
        for k in range(len(pts) - 1):
            paint_shaded_capsule(hi, pts[k][0], pts[k][1], pts[k + 1][0], pts[k + 1][1], 5.5 - k * 1.4, CONDUCTOR_BLIGHT[:5])

    # ── 2. Grounded Heavy Iron Rail-Boots / Piston Greaves (anchored y=232..236 -> y=58..59!) ──
    if not kneeling:
        lx0 = cx - 26 + lean_x * 0.25 + left_step * 0.4
        rx0 = cx + 26 + lean_x * 0.25 + right_step * 0.4
        ly_foot = 228 - max(0.0, -left_step) * 0.25
        ry_foot = 228 - max(0.0, -right_step) * 0.25
        # Thigh & knee pistons
        paint_shaded_capsule(hi, tx - 22, 164 + ty, lx0, ly_foot - 14, 13.0, CONDUCTOR_ARMOR[:5])
        paint_shaded_capsule(hi, tx + 22, 164 + ty, rx0, ry_foot - 14, 13.0, CONDUCTOR_ARMOR[:5])
        # Tarnished brass knee caps
        paint_shaded_ellipse(hi, (tx - 22 + lx0) * 0.5, 192 + ty * 0.5, 12.5, 9.5, CONDUCTOR_BRASS[:5])
        paint_shaded_ellipse(hi, (tx + 22 + rx0) * 0.5, 192 + ty * 0.5, 12.5, 9.5, CONDUCTOR_BRASS[:5])
        # Heavy grounded flanged iron rail-boots
        paint_shaded_ellipse(hi, lx0 - 2, ly_foot, 19.0, 10.5, CONDUCTOR_ARMOR[:5], patina=0.35, dark_rim=0.28)
        paint_shaded_ellipse(hi, rx0 + 2, ry_foot, 19.0, 10.5, CONDUCTOR_ARMOR[:5], patina=0.35, dark_rim=0.28)
        # Mossy sump crust on lower boot rims
        paint_shaded_ellipse(hi, lx0 - 4, ly_foot + 4, 12.0, 4.5, MOSS_RAMP[:4])
        paint_shaded_ellipse(hi, rx0 + 4, ry_foot + 4, 12.0, 4.5, MOSS_RAMP[:4])
    else:
        # Stagger kneeling pose (one knee grounded, heavy boots splayed back)
        paint_shaded_capsule(hi, tx - 24, 178 + ty, cx - 34, 226, 13.0, CONDUCTOR_ARMOR[:5])
        paint_shaded_capsule(hi, tx + 22, 178 + ty, cx + 30, 228, 13.0, CONDUCTOR_ARMOR[:5])
        paint_shaded_ellipse(hi, cx - 36, 228, 20.0, 10.5, CONDUCTOR_ARMOR[:5], patina=0.35)
        paint_shaded_ellipse(hi, cx + 32, 228, 20.0, 10.5, CONDUCTOR_ARMOR[:5], patina=0.35)

    # ── 3. Hulking Drowned-Concrete & Rusted-Brass Torso Boiler ──
    # Pelvis / lower riveted iron waist plate
    paint_shaded_poly(
        hi,
        [(tx - 38, 146 + ty), (tx + 38, 146 + ty), (tx + 32, 176 + ty), (tx - 32, 176 + ty)],
        CONDUCTOR_BRASS[:5], bevel=0.38
    )
    # Main wide barrel torso
    paint_shaded_ellipse(hi, tx, 118 + ty, 52.0, 42.0, CONDUCTOR_ARMOR, patina=0.32, spec=0.28, dark_rim=0.26)
    # Brass boiler shoulder collar & chest harness ribs
    paint_shaded_ellipse(hi, tx, 86 + ty, 44.0, 16.0, CONDUCTOR_BRASS, patina=0.25, spec=0.35)
    paint_shaded_capsule(hi, tx - 38, 102 + ty, tx - 14, 144 + ty, 7.5, CONDUCTOR_BRASS[:5])
    paint_shaded_capsule(hi, tx + 38, 102 + ty, tx + 14, 144 + ty, 7.5, CONDUCTOR_BRASS[:5])

    # Split-open sternum revealing pulsing violet/amethyst Blight Heart-filaments!
    if core_exposed:
        # Wide-split glowing vulnerable core during stagger!
        paint_shaded_ellipse(hi, tx, 118 + ty, 23.0, 24.0, [SC["void"], SC["plum_0"], SC["plum_1"]], spec=0.0, dark_rim=0.0)
        paint_shaded_ellipse(hi, tx, 118 + ty, 16.5, 17.5, CONDUCTOR_BLIGHT[2:], spec=0.65, dark_rim=0.0)
        paint_shaded_ellipse(hi, tx, 118 + ty, 9.5, 9.5, AMBER_RAMP[2:], spec=0.72, dark_rim=0.0)
    else:
        # Cracked sternum fissure with pulsing violet Blight Heart-filaments
        paint_shaded_poly(
            hi,
            [(tx - 9, 96 + ty), (tx + 9, 96 + ty), (tx + 14, 122 + ty), (tx, 144 + ty), (tx - 14, 122 + ty)],
            [SC["void"], SC["plum_0"]], bevel=0.15
        )
        paint_shaded_capsule(hi, tx - 6, 102 + ty, tx + 6, 134 + ty, 4.5, CONDUCTOR_BLIGHT[2:])
        paint_shaded_capsule(hi, tx + 7, 104 + ty, tx - 5, 132 + ty, 4.0, CONDUCTOR_BLIGHT[3:])
        paint_shaded_ellipse(hi, tx, 118 + ty, 8.5, 9.5, CONDUCTOR_BLIGHT[3:], spec=0.55)

    # Heavy riveted drowned-concrete & brass shoulder pauldrons
    paint_shaded_ellipse(hi, tx - 46, 94 + ty, 22.0, 17.0, CONDUCTOR_BRASS, patina=0.30, spec=0.34)
    paint_shaded_ellipse(hi, tx + 46, 94 + ty, 22.0, 17.0, CONDUCTOR_BRASS, patina=0.30, spec=0.34)

    # ── 4. Locomotive Diving-Bell Conductor Head & Cracked Amber Headlight Visor ──
    hx, hy = tx, 62 + ty
    # Domed rusted-brass & concrete boiler head
    paint_shaded_ellipse(hi, hx, hy, 28.0, 26.0, CONDUCTOR_BRASS, patina=0.25, spec=0.38, dark_rim=0.25)
    # Flanged conductor cap visor brow
    paint_shaded_ellipse(hi, hx, hy - 14, 32.0, 9.0, IRON_RAMP[1:], spec=0.3)
    # Recessed dark ocular headlight housing
    paint_shaded_ellipse(hi, hx, hy + 3, 21.0, 13.0, [SC["void"], SC["outline"], SC["slate_0"]], spec=0.0, dark_rim=0.0)
    # Glowing cracked amber headlight visor!
    if visor_level > 0.0:
        vramp = AMBER_RAMP[1:] if visor_level >= 1.2 else (AMBER_RAMP[:5] if visor_level >= 0.7 else AMBER_RAMP[:3])
        paint_shaded_ellipse(hi, hx, hy + 3, 14.5 * min(1.15, max(0.7, visor_level)), 8.5, vramp, spec=0.58 * visor_level, dark_rim=0.05)
        # Diagonal crack line across amber lens!
        paint_shaded_capsule(hi, hx - 7, hy - 4, hx + 5, hy + 10, 1.8, [SC["outline"], SC["slate_0"]])

    # ── 5. Off-Hand (Left Coupling-Claw Arm) ──
    if offarm_pose == "hang":
        sx, sy = tx - 50, 102 + ty
        ex, ey = tx - 66, 136 + ty
        wx, wy = tx - 60, 168 + ty
    elif offarm_pose == "back":
        sx, sy = tx - 50, 102 + ty
        ex, ey = tx - 72, 118 + ty
        wx, wy = tx - 82, 144 + ty
    elif offarm_pose == "slam":
        sx, sy = tx - 48, 104 + ty
        ex, ey = tx - 58, 154 + ty
        wx, wy = tx - 48, 206
    else:  # "raise"
        sx, sy = tx - 48, 96 + ty
        ex, ey = tx - 70, 68 + ty
        wx, wy = tx - 62, 42 + ty * 0.5
    paint_shaded_capsule(hi, sx, sy, ex, ey, 11.5, CONDUCTOR_ARMOR[:5])
    paint_shaded_capsule(hi, ex, ey, wx, wy, 12.5, CONDUCTOR_BRASS[:5])
    paint_shaded_ellipse(hi, wx, wy, 15.0, 13.0, IRON_RAMP[1:5], dark_rim=0.25)

    # ── 6. Weapon Arm: Massive Old Engineer Brass Rail-Arm / Track-Cleaver! ──
    rad = math.radians(arm_angle_deg)
    wsx, wsy = tx + 48, 100 + ty + arm_lift_y
    wex = wsx + math.cos(rad) * 28
    wey = wsy + math.sin(rad) * 28
    wwx = wex + math.cos(rad) * 30
    wwy = wey + math.sin(rad) * 30
    paint_shaded_capsule(hi, wsx, wsy, wex, wey, 12.0, CONDUCTOR_ARMOR[:5])
    paint_shaded_capsule(hi, wex, wey, wwx, wwy, 13.0, CONDUCTOR_BRASS)
    # Massive notched rusted-steel subway I-rail cleaver blade extending from brass piston wrist!
    bx0, by0 = wwx, wwy
    bx1 = bx0 + math.cos(rad) * 42
    by1 = by0 + math.sin(rad) * 42
    px, py = -math.sin(rad) * 10.5, math.cos(rad) * 10.5
    blade_poly = [
        (bx0 - px * 0.75, by0 - py * 0.75),
        (bx1 - px * 1.15, by1 - py * 1.15),
        (bx1 + math.cos(rad) * 11, by1 + math.sin(rad) * 11),
        (bx1 + px * 1.15, by1 + py * 1.15),
        (bx0 + px * 0.75, by0 + py * 0.75),
    ]
    paint_shaded_poly(hi, blade_poly, IRON_RAMP[1:], bevel=0.45)
    # Recessed rusted I-rail fuller groove down center of cleaver
    paint_shaded_capsule(hi, bx0 + math.cos(rad) * 6, by0 + math.sin(rad) * 6, bx1 - math.cos(rad) * 4, by1 - math.sin(rad) * 4, 2.8, [SC["rust_0"], SC["rust_2"]])
    # Brass coupling clamp around rail-blade hilt
    paint_shaded_ellipse(hi, bx0, by0, 12.0, 11.0, CONDUCTOR_BRASS[1:], spec=0.35)


def build_sunken_conductor(pal_nored, pal_nored_lab):
    """
    Build `assets/sprites/v3/sunken_conductor.png` (`384x192`, `6x3` = 18 frames @ `64x64`):
      Row 0 (0..5):   idle / prowl
      Row 1 (6..8):   telegraph, (9..11): charge_cleave
      Row 2 (12..13): shockwave, (14..15): stagger, (16..17): dissolve
    """
    frames = []

    # ── ROW 0 (0..5): IDLE / PROWL ──
    idle_specs = [
        # bob_y, lean_x, lstep, rstep, arm_deg, visor, phase
        (0.0,   0.0,  0.0,   0.0,  58.0, 1.0, 0.0),
        (-5.0, -3.0, -6.0,   4.0,  52.0, 1.2, 1.0),
        (-7.0, -1.0, -4.0,   2.0,  46.0, 1.1, 2.0),
        (-2.0,  4.0,  4.0,  -6.0,  62.0, 0.9, 3.1),
        (3.0,   2.0,  2.0,  -2.0,  66.0, 0.8, 4.2),
        (1.0,   0.0,  0.0,   0.0,  60.0, 1.0, 5.2),
    ]
    for fi, (bob, lx, ls, rs, adeg, vis, ph) in enumerate(idle_specs):
        hi = np.zeros((256, 256, 4), dtype=np.uint8)
        draw_conductor_chassis(
            hi, cx=128.0, bob_y=bob, lean_x=lx, left_step=ls, right_step=rs,
            arm_angle_deg=adeg, offarm_pose="hang", visor_level=vis, tendril_phase=ph,
        )
        q = downscale_and_outline(hi, 64, 64, pal_nored, pal_nored_lab, add_outline=True, alpha_thresh=105)
        # Crisp pixel accents: amber visor spark & violet chest core glint
        vx = int(round((128 + lx) / 4))
        vy = int(round((65 + bob) / 4))
        q[vy, vx - 1:vx + 2, :3] = SC["amber_2"]
        if fi in (1, 2):
            q[vy, vx, :3] = SC["cream"]
        q[int(round((118 + bob) / 4)), vx, :3] = SC["mag_2"]
        frames.append(Image.fromarray(q, mode="RGBA"))

    # ── ROW 1 (6..8): TELEGRAPH + (9..11): CHARGE_CLEAVE ──
    # 6: Telegraph 0 (coiling back, arm hoisting)
    # 7: Telegraph 1 (arm raised high, amber+cyan charging flare)
    # 8: Telegraph 2 (PEAK telegraph: weapon cocked overhead + bright star flare!)
    tele_specs = [
        (4.0,  6.0, -56.0, -4.0,  "hang",  1.2, 0.4),
        (-2.0, 8.0, -88.0, -14.0, "raise", 1.5, 1.2),
        (-4.0, 10.0, -104.0, -18.0, "raise", 1.8, 2.0),
    ]
    for ti, (bob, lx, adeg, alift, opose, vis, ph) in enumerate(tele_specs):
        hi = np.zeros((256, 256, 4), dtype=np.uint8)
        draw_conductor_chassis(
            hi, cx=128.0, bob_y=bob, lean_x=lx,
            arm_angle_deg=adeg, arm_lift_y=alift, offarm_pose=opose,
            visor_level=vis, tendril_phase=ph,
        )
        # Bright amber/cyan warning charge flare around raised rail-cleaver tip on f7/f8
        if ti >= 1:
            fx = int(128 + lx + 48 + math.cos(math.radians(adeg)) * 96)
            fy = int(100 + bob + alift + math.sin(math.radians(adeg)) * 96)
            fx = max(24, min(226, fx))
            fy = max(28, min(220, fy))
            rad = 14 if ti == 1 else 19
            paint_shaded_ellipse(hi, fx, fy, rad, rad, AMBER_RAMP[2:], spec=0.7, dark_rim=0.0)
            if ti == 2:
                # 4-point crisp warning diamond star + cyan arc around piston!
                paint_shaded_poly(hi, [(fx, fy - 24), (fx + 6, fy), (fx, fy + 24), (fx - 6, fy)], [SC["amber_2"], SC["cream"], SC["white"]], bevel=0.5)
                paint_shaded_poly(hi, [(fx - 26, fy), (fx, fy - 6), (fx + 26, fy), (fx, fy + 6)], [SC["amber_2"], SC["cream"], SC["white"]], bevel=0.5)
                paint_shaded_capsule(hi, 128 + lx + 30, 82 + bob, fx, fy, 2.8, TEAL_RAMP[4:])

        q = downscale_and_outline(hi, 64, 64, pal_nored, pal_nored_lab, add_outline=True, alpha_thresh=105)
        vx = int(round((128 + lx) / 4))
        vy = int(round((65 + bob) / 4))
        q[vy, vx - 1:vx + 2, :3] = SC["cream"]
        if ti == 2:
            q[vy, vx, :3] = SC["white"]
        frames.append(Image.fromarray(q, mode="RGBA"))

    # 9..11: Charge Cleave (explosive forward-left lunge + razor-sharp HLD crescent cleave arc!)
    cleave_specs = [
        # bob, lx, adeg, alift, opose, smear_mode
        (2.0,  -4.0,  132.0,  8.0,  "back", 1),
        (6.0,  -8.0,  166.0,  18.0, "back", 2),
        (8.0,  -4.0,  148.0,  20.0, "back", 3),
    ]
    for ci, (bob, lx, adeg, alift, opose, smode) in enumerate(cleave_specs):
        hi = np.zeros((256, 256, 4), dtype=np.uint8)
        draw_conductor_chassis(
            hi, cx=128.0, bob_y=bob, lean_x=lx, left_step=-8.0, right_step=10.0,
            arm_angle_deg=adeg, arm_lift_y=alift, offarm_pose=opose,
            visor_level=1.4, tendril_phase=3.0 + ci,
        )
        # Sleek, razor-sharp HLD-style crescent slash sweeping cleanly in front/left of the blade (never obscuring torso!)
        if smode == 1:
            # Upper-front sweeping crescent wind-slash
            outer = [(164, 24), (112, 24), (62, 54), (24, 112), (24, 160), (42, 118), (78, 68), (124, 40)]
            paint_shaded_poly(hi, outer, [SC["violet_2"], SC["mag_1"], SC["amber_1"], SC["amber_2"]], bevel=0.45)
            paint_shaded_capsule(hi, 112, 28, 28, 128, 3.2, [SC["amber_2"], SC["cream"], SC["white"]])
        elif smode == 2:
            # Peak diagonal front-left crescent arc extending cleanly around the swung rail-blade
            outer = [(94, 52), (52, 76), (20, 122), (16, 174), (36, 212), (62, 218), (44, 186), (44, 138), (68, 92)]
            paint_shaded_poly(hi, outer, [SC["violet_1"], SC["violet_2"], SC["mag_1"], SC["amber_1"], SC["amber_2"]], bevel=0.50)
            # Razor-bright outer blade shock edge
            edge_pts = [(54, 78), (22, 124), (18, 172), (38, 208), (28, 168), (34, 124), (62, 84)]
            paint_shaded_poly(hi, edge_pts, [SC["amber_2"], SC["cream"], SC["white"]], bevel=0.5)
        else:
            # Follow-through crisp sparks & dissipating cleave ribbon
            paint_shaded_capsule(hi, 24, 194, 62, 176, 4.2, [SC["violet_1"], SC["mag_1"], SC["amber_1"]])
            paint_shaded_capsule(hi, 26, 172, 48, 152, 3.0, [SC["amber_1"], SC["amber_2"], SC["cream"]])
            for (sx, sy) in [(28, 204), (44, 186), (20, 164)]:
                paint_shaded_ellipse(hi, sx, sy, 4.5, 4.5, AMBER_RAMP[2:], spec=0.6)

        q = downscale_and_outline(hi, 64, 64, pal_nored, pal_nored_lab, add_outline=True, alpha_thresh=105)
        vx = int(round((128 + lx) / 4))
        vy = int(round((65 + bob) / 4))
        q[vy, max(2, vx - 1):min(62, vx + 2), :3] = SC["cream"]
        frames.append(Image.fromarray(q, mode="RGBA"))

    # ── ROW 2 (12..13): SHOCKWAVE, (14..15): STAGGER, (16..17): DISSOLVE ──
    # 12: Shockwave windup — BOTH arms raised wide & charging teal/amber energy rings at wrists (head stays crisp & clear!)
    hi12 = np.zeros((256, 256, 4), dtype=np.uint8)
    draw_conductor_chassis(
        hi12, cx=128.0, bob_y=-4.0, lean_x=0.0,
        arm_angle_deg=-26.0, arm_lift_y=-6.0, offarm_pose="raise",
        visor_level=1.6, tendril_phase=1.5,
    )
    # Charging conduit halos around raised left claw & right brass piston wrist
    paint_shaded_ellipse(hi12, 66, 46, 16, 12, [SC["teal_3"], SC["teal_5"], SC["white"]], spec=0.65, dark_rim=0.0)
    paint_shaded_ellipse(hi12, 224, 64, 15, 12, [SC["teal_3"], SC["teal_5"], SC["white"]], spec=0.65, dark_rim=0.0)
    paint_shaded_capsule(hi12, 72, 46, 100, 74, 2.8, TEAL_RAMP[4:])
    paint_shaded_capsule(hi12, 214, 64, 166, 82, 2.8, TEAL_RAMP[4:])
    q12 = downscale_and_outline(hi12, 64, 64, pal_nored, pal_nored_lab, add_outline=True, alpha_thresh=105)
    q12[15, 31:34, :3] = SC["cream"]
    frames.append(Image.fromarray(q12, mode="RGBA"))

    # 13: Shockwave ground slam! Both fists/rail-arm slammed into floor + cyan/violet shock ring!
    hi13 = np.zeros((256, 256, 4), dtype=np.uint8)
    draw_conductor_chassis(
        hi13, cx=128.0, bob_y=12.0, lean_x=0.0,
        arm_angle_deg=110.0, arm_lift_y=16.0, offarm_pose="slam",
        visor_level=1.6, tendril_phase=4.2,
    )
    # Erupting ground conduit shockwave spikes & arc around boots (y=200..234)
    paint_shaded_ellipse(hi13, 128, 224, 96, 14, [SC["violet_1"], SC["mag_1"], SC["teal_4"], SC["teal_6"]], spec=0.5)
    for (sx0, sy0, sx1, sy1) in [
        (36, 228, 18, 198), (58, 224, 42, 190), (198, 224, 214, 190), (220, 228, 238, 198),
        (92, 228, 84, 194), (164, 228, 172, 194),
    ]:
        paint_shaded_capsule(hi13, sx0, sy0, sx1, sy1, 4.2, [SC["mag_1"], SC["amber_2"], SC["teal_5"]])
    q13 = downscale_and_outline(hi13, 64, 64, pal_nored, pal_nored_lab, add_outline=True, alpha_thresh=105)
    q13[55, 10:54, :3] = np.where(q13[55, 10:54, 3:4] > 0, SC["teal_5"], q13[55, 10:54, :3])
    q13[55, 24:40, :3] = SC["white"]
    frames.append(Image.fromarray(q13, mode="RGBA"))

    # 14..15: Stagger (kneeling sparking core reveal — unmistakable vulnerable window!)
    for si in range(2):
        hi_st = np.zeros((256, 256, 4), dtype=np.uint8)
        jx = -4.0 if si == 0 else 4.0
        draw_conductor_chassis(
            hi_st, cx=128.0 + jx, bob_y=4.0 + si * 2.0, lean_x=jx * 0.5,
            arm_angle_deg=35.0 + si * 8.0, arm_lift_y=12.0, offarm_pose="back",
            visor_level=0.4, core_exposed=True, kneeling=True, tendril_phase=5.0 + si,
        )
        # Crackling cyan short-circuit sparks around exposed chest core & shoulders!
        sp_pts = [
            (108, 128, 88, 114), (148, 128, 168, 112),
            (116, 152, 96, 170), (140, 152, 160, 168),
        ] if si == 0 else [
            (104, 134, 82, 148), (152, 134, 174, 148),
            (120, 114, 102, 92), (136, 114, 154, 92),
        ]
        for x0, y0, x1, y1 in sp_pts:
            paint_shaded_capsule(hi_st, x0 + jx, y0, x1 + jx, y1, 2.8, TEAL_RAMP[4:])
        q_st = downscale_and_outline(hi_st, 64, 64, pal_nored, pal_nored_lab, add_outline=True, alpha_thresh=105)
        cx_px = int(round((128 + jx) / 4))
        q_st[36, cx_px - 1:cx_px + 2, :3] = SC["cream"]
        q_st[36, cx_px, :3] = SC["white"]
        frames.append(Image.fromarray(q_st, mode="RGBA"))

    # 16..17: Dissolve (collapsing mechanical chassis wreckage & rising dissipating violet Blight wisps!)
    # 16: Buckling armor chest, slumped broken boiler head, detached rail-cleaver & surging violet wisps
    hi16 = np.zeros((256, 256, 4), dtype=np.uint8)
    paint_shaded_ellipse(hi16, 94, 224, 24, 12, CONDUCTOR_ARMOR[:4])
    paint_shaded_ellipse(hi16, 164, 224, 24, 12, CONDUCTOR_ARMOR[:4])
    paint_shaded_ellipse(hi16, 128, 194, 54, 34, CONDUCTOR_ARMOR[:5], patina=0.3)
    paint_shaded_ellipse(hi16, 86, 178, 22, 16, CONDUCTOR_BRASS[:5])
    # Tilted cracked brass boiler head slumping off to right
    paint_shaded_ellipse(hi16, 150, 158, 26, 22, CONDUCTOR_BRASS[:5])
    paint_shaded_ellipse(hi16, 150, 160, 14, 9, [SC["void"], SC["outline"]])
    # Dropped detached brass rail-arm resting on ground
    paint_shaded_capsule(hi16, 54, 206, 108, 226, 11.0, CONDUCTOR_BRASS[:5])
    paint_shaded_capsule(hi16, 28, 222, 68, 226, 9.0, IRON_RAMP[1:5])
    # Tall surging violet Blight wisps venting upward from collapsing torso!
    wisp_chains_16 = [
        [(112, 184), (96, 142), (110, 96), (94, 56)],
        [(128, 178), (138, 132), (124, 84), (136, 44)],
        [(144, 180), (166, 140), (154, 98), (170, 62)],
    ]
    for pts in wisp_chains_16:
        for k in range(len(pts) - 1):
            paint_shaded_capsule(hi16, pts[k][0], pts[k][1], pts[k + 1][0], pts[k + 1][1], 8.5 - k * 2.1, CONDUCTOR_BLIGHT[1:])
    q16 = downscale_and_outline(hi16, 64, 64, pal_nored, pal_nored_lab, add_outline=True, alpha_thresh=105)
    q16[12, 34, :3] = SC["mag_2"]
    q16[16, 24, :3] = SC["mag_1"]
    frames.append(Image.fromarray(q16, mode="RGBA"))

    # 17: Shattered brass pauldrons & cracked diving-bell helmet half-buried in ash + curling violet Blight wisps
    hi17 = np.zeros((256, 256, 4), dtype=np.uint8)
    # Rubble & shattered drowned-concrete/brass wreckage mound grounded y=184..236
    paint_shaded_ellipse(hi17, 128, 218, 66, 18, CONDUCTOR_ARMOR[:4], patina=0.25)
    paint_shaded_ellipse(hi17, 84, 210, 26, 15, CONDUCTOR_BRASS[:5])
    paint_shaded_ellipse(hi17, 166, 212, 24, 14, CONDUCTOR_BRASS[:4])
    # Cracked sunken boiler helmet resting sideways in center-right ash
    paint_shaded_ellipse(hi17, 132, 198, 25, 20, CONDUCTOR_BRASS[:5], patina=0.35)
    paint_shaded_ellipse(hi17, 136, 200, 12, 7, [SC["void"], SC["outline"]])
    # Fallen rusted rail-blade fragment sticking out left
    paint_shaded_capsule(hi17, 46, 224, 84, 214, 7.5, IRON_RAMP[1:5])
    # Curling organic dissipating violet/amethyst Blight wisp ribbons rising upward!
    wisp_chains_17 = [
        [(112, 190), (100, 150), (118, 114), (104, 78)],
        [(134, 186), (146, 144), (128, 100), (142, 60)],
    ]
    for pts in wisp_chains_17:
        for k in range(len(pts) - 1):
            paint_shaded_capsule(hi17, pts[k][0], pts[k][1], pts[k + 1][0], pts[k + 1][1], 6.8 - k * 1.8, CONDUCTOR_BLIGHT[2:])
    q17 = downscale_and_outline(hi17, 64, 64, pal_nored, pal_nored_lab, add_outline=True, alpha_thresh=105)
    for (mx, my, mc) in [(26, 19, SC["mag_2"]), (35, 15, SC["mag_pale"]), (31, 27, SC["mag_2"]), (24, 34, SC["amber_2"]), (40, 32, SC["mag_1"])]:
        q17[my, mx, :3] = mc
        q17[my, mx, 3] = 255
    frames.append(Image.fromarray(q17, mode="RGBA"))

    # Assemble 384x192 (6x3 @ 64x64)
    sheet = Image.new("RGBA", (384, 192), (0, 0, 0, 0))
    for i, fr in enumerate(frames):
        c = i % 6
        r = i // 6
        sheet.paste(fr, (c * 64, r * 64))

    out_path = os.path.join(OUT_DIR, "sunken_conductor.png")
    sheet.save(out_path, format="PNG")
    with open(os.path.join(OUT_DIR, "sunken_conductor.json"), "w") as f:
        json.dump({
            "frameWidth": 64, "frameHeight": 64, "columns": 6, "rows": 3,
            "anims": {
                "idle_prowl":    {"start": 0,  "end": 5,  "frameRate": 6, "repeat": -1},
                "telegraph":     {"start": 6,  "end": 8,  "frameRate": 6, "repeat": 0},
                "charge_cleave": {"start": 9,  "end": 11, "frameRate": 10, "repeat": 0},
                "shockwave":     {"start": 12, "end": 13, "frameRate": 8, "repeat": 0},
                "stagger":       {"start": 14, "end": 15, "frameRate": 6, "repeat": -1},
                "dissolve":      {"start": 16, "end": 17, "frameRate": 4, "repeat": 0},
            },
        }, f, indent=2)
    print(f"[build_v3_m3_subway] Saved {out_path} (384x192, 6x3 = 18 frames @ 64x64)")
    return sheet, frames


# ═════════════════════════════════════════════════════════════════════════════
# 4. QA FRAME EXPORT & PROOF CARDS
# ═════════════════════════════════════════════════════════════════════════════
def export_qa_frames(prop_frames, boss_frames):
    if os.path.exists(FRAMES_ROOT):
        shutil.rmtree(FRAMES_ROOT)

    def save_set(name, rows_dict):
        for rname, imgs in rows_dict.items():
            d = os.path.join(FRAMES_ROOT, name, rname)
            os.makedirs(d, exist_ok=True)
            for i, im in enumerate(imgs):
                im.save(os.path.join(d, f"frame_{i:02d}.png"), format="PNG")

    save_set("subway_props", {"props": prop_frames})
    save_set("sunken_conductor", {
        "row0_idle_prowl": boss_frames[0:6],
        "row1_telegraph": boss_frames[6:9],
        "row1_charge_cleave": boss_frames[9:12],
        "row2_shockwave": boss_frames[12:14],
        "row2_stagger": boss_frames[14:16],
        "row2_dissolve": boss_frames[16:18],
    })
    print(f"[build_v3_m3_subway] Exported QA frames to {FRAMES_ROOT}")


def build_proof_cards(ext_tileset, prop_sheet, prop_frames, boss_sheet, boss_frames):
    os.makedirs(PROOF_DIR, exist_ok=True)

    def get_ext_tile(idx):
        c = idx % 8
        r = idx // 8
        dx = 1 + c * 34
        dy = 1 + r * 34
        return ext_tileset.crop((dx, dy, dx + 32, dy + 32))

    weaver_im = Image.open(WEAVER_REF).convert("RGBA").crop((0, 0, 64, 64)) if os.path.exists(WEAVER_REF) else None
    lunger_im = Image.open(LUNGER_REF).convert("RGBA").crop((0, 0, 64, 64)) if os.path.exists(LUNGER_REF) else None
    brute_im = Image.open(BRUTE_REF).convert("RGBA").crop((0, 0, 64, 64)) if os.path.exists(BRUTE_REF) else None

    # ── 1. 3x Contact Sheet + Subway Sump Boss Arena Diorama @ 2x (`subway_contact_sheet.png`) ──
    cw, ch = 1220, 1280
    contact = Image.new("RGBA", (cw, ch), SC["void"] + (255,))
    dr = ImageDraw.Draw(contact)

    def panel(x, y, w, h, title):
        dr.rectangle([x, y, x + w, y + h], fill=SC["slate_1"] + (255,), outline=SC["brass_3"] + (255,), width=2)
        dr.rectangle([x + 2, y + 2, x + w - 2, y + 22], fill=SC["slate_0"] + (255,))
        dr.text((x + 10, y + 6), title, fill=SC["cream"] + (255,))

    # Panel 1: 1px Extruded Subway Tileset @ 2x (544x272)
    panel(16, 16, 580, 344, "1. world_tileset_subway_extruded.png (272x136 @ 2x, 8x4 @ 32x32, margin=1, spacing=2)")
    contact.alpha_composite(ext_tileset.resize((544, 272), Image.Resampling.NEAREST), (34, 42))
    dr.text((34, 322), "R0: Platform/Blight  R1: Sump Water/Rails/Bridge  R2: Ceramic Walls/Pillars/Shadows  R3: Vents/Bulkheads/Hatch", fill=SC["teal_5"] + (255,))

    # Panel 2: Subway Props @ 3x (384x96) + Scale Cohesion vs Weaver & Enemies
    panel(612, 16, 592, 344, "2. subway_props.png (128x32 @ 3x) & Scale Cohesion vs Weaver / Soot-Lunger / Ash-Brute")
    contact.alpha_composite(prop_sheet.resize((384, 96), Image.Resampling.NEAREST), (640, 48))
    dr.text((642, 152), "0:SwitchOff   1:SwitchOn    2:Plinth     3:BlightCyst", fill=SC["amber_2"] + (255,))
    dr.line([(624, 174), (1188, 174)], fill=SC["stone_1"] + (255,), width=2)
    # Scale strip @ 2x (128x128 each)
    if weaver_im:
        contact.alpha_composite(weaver_im.resize((128, 128), Image.Resampling.NEAREST), (634, 190))
        dr.text((674, 322), "Weaver (2x)", fill=SC["cream"] + (255,))
    if lunger_im:
        contact.alpha_composite(lunger_im.resize((128, 128), Image.Resampling.NEAREST), (768, 190))
        dr.text((792, 322), "Lunger (2x)", fill=SC["teal_5"] + (255,))
    if brute_im:
        contact.alpha_composite(brute_im.resize((128, 128), Image.Resampling.NEAREST), (904, 190))
        dr.text((936, 322), "Brute (2x)", fill=SC["teal_5"] + (255,))
    contact.alpha_composite(boss_frames[0].resize((128, 128), Image.Resampling.NEAREST), (1046, 190))
    dr.text((1058, 322), "Conductor (2x)", fill=SC["amber_2"] + (255,))

    # Panel 3: Sunken Conductor Full 18-Frame Sheet @ 3x (1152x576)
    panel(16, 376, 1188, 636, "3. sunken_conductor.png (384x192 @ 3x, 6x3 = 18 frames @ 64x64) - ZERO Scarf Red")
    # Subtle grid cells behind 3x sheet for frame-index verification
    ox, oy = 34, 410
    for r in range(3):
        for c in range(6):
            cx0 = ox + c * 192
            cy0 = oy + r * 192
            dr.rectangle([cx0, cy0, cx0 + 191, cy0 + 191], outline=SC["slate_3"] + (255,))
            dr.line([(cx0 + 4, cy0 + 59 * 3), (cx0 + 188, cy0 + 59 * 3)], fill=SC["teal_1"] + (255,))
    contact.alpha_composite(boss_sheet.resize((1152, 576), Image.Resampling.NEAREST), (ox, oy))
    dr.text((40, 990), "R0 (0..5): Idle/Prowl   |   R1 (6..8): Telegraph  (9..11): Charge Cleave   |   R2 (12..13): Shockwave  (14..15): Stagger  (16..17): Dissolve", fill=SC["amber_2"] + (255,))

    # Panel 4: Subway Sump Boss Arena Diorama @ 2x (using extruded tileset + props + Conductor + Weaver!)
    panel(16, 1024, 1188, 240, "4. SUBWAY SUMP ARENA COHESION DIORAMA (18x3 tiles @ 2x -> 1152x192)")
    gw, gh = 18, 3
    # Actually let's use a 6-row tall diorama at 1x? Wait: 18x5 @ 1x = 576x160 -> at 2x = 1152x320, let's adjust canvas height if needed!
    # Let's check: 18x3 is too narrow vertically to show wall + shadow + trench + platform. Let's make canvas ch=1410 so diorama can be 18x5 @ 2x (1152x320)!
    cw, ch = 1220, 1410
    contact_big = Image.new("RGBA", (cw, ch), SC["void"] + (255,))
    contact_big.paste(contact, (0, 0))
    contact = contact_big
    dr = ImageDraw.Draw(contact)
    # Redraw panel 4 cleanly at bottom
    dr.rectangle([16, 1024, 1204, 1394], fill=SC["slate_1"] + (255,), outline=SC["brass_3"] + (255,), width=2)
    dr.rectangle([18, 1026, 1202, 1046], fill=SC["slate_0"] + (255,))
    dr.text((26, 1030), "4. SUBWAY SUMP DUNGEON & BOSS ARENA DIORAMA @ 2x (world_tileset_subway_extruded + subway_props + sunken_conductor + weaver)", fill=SC["cream"] + (255,))

    gw, gh = 18, 5  # 576x160 -> 1152x320 @ 2x!
    dio = Image.new("RGBA", (gw * 32, gh * 32), SC["void"] + (255,))
    for ty in range(gh):
        for tx in range(gw):
            if ty == 0:
                tid = 20 if tx in (4, 13) else 16
            elif ty == 1:
                if tx in (4, 13):
                    # Composite ceramic wall behind transparent-sided pillar base!
                    dio.alpha_composite(get_ext_tile(17), (tx * 32, ty * 32))
                    tid = 21
                elif tx == 8:
                    tid = 26  # Closed Bulkhead Floodgate
                elif tx == 15:
                    tid = 27  # Open Bulkhead Threshold
                elif tx in (2, 11):
                    tid = 31  # Station Plaque + amber sconce
                elif tx in (6, 14):
                    tid = 18  # Moss ceramic wall
                elif tx in (9, 10):
                    tid = 19  # Blight-ruptured ceramic wall
                else:
                    tid = 17  # Cream ceramic subway wall
            elif ty == 2:
                if tx in (1, 16):
                    tid = 5  # Floor grate
                elif tx in (9, 10):
                    tid = 7 if tx == 10 else 6  # Blight creep around boss
                elif tx == 5:
                    tid = 4  # Puddle
                elif tx == 12:
                    tid = 25  # Glowing Conduit Vent
                else:
                    tid = 1 if (tx % 3 == 0) else 0
            elif ty == 3:
                tid = 2  # Amber tactile safety edge overhanging rail trench!
            else:
                if tx in (7, 8):
                    tid = 14  # Extendable Conduit Power-Bridge spanning trench!
                elif tx % 2 == 0:
                    tid = 10  # Rusted horizontal rail tracks in sump water
                else:
                    tid = 9 if tx in (3, 11) else 8  # Flooded teal-emerald sump water
            dio.alpha_composite(get_ext_tile(tid), (tx * 32, ty * 32))
            if ty == 2:
                dio.alpha_composite(get_ext_tile(22), (tx * 32, ty * 32))  # Bayer north wall shadow

    # Decals & Return Exit Hatch
    dio.alpha_composite(get_ext_tile(28), (1 * 32, 2 * 32))  # Exit hatch ladder
    dio.alpha_composite(get_ext_tile(24), (10 * 32, 3 * 32))  # Blight vein decal
    dio.alpha_composite(get_ext_tile(29), (6 * 32, 2 * 32))   # Cracks decal

    # Place 4 new Subway Props + Weaver + Sunken Conductor!
    dio.alpha_composite(prop_frames[0], (3 * 32, 2 * 32 - 4))   # Capacitor Switch Off
    dio.alpha_composite(prop_frames[1], (5 * 32, 2 * 32 - 4))   # Capacitor Switch On!
    dio.alpha_composite(prop_frames[2], (7 * 32, 2 * 32 + 4))   # Conduit Bridge Plinth
    dio.alpha_composite(prop_frames[3], (12 * 32, 2 * 32 + 4))  # Glowing Blight Cyst
    if weaver_im:
        dio.alpha_composite(weaver_im, (4 * 32 + 4, 2 * 32 - 2))
    dio.alpha_composite(boss_frames[8], (10 * 32 - 4, 2 * 32 - 14))  # Telegraph Peak Sunken Conductor!

    contact.alpha_composite(dio.resize((gw * 64, gh * 64), Image.Resampling.NEAREST), (34, 1060))
    contact.save(os.path.join(PROOF_DIR, "subway_contact_sheet.png"), format="PNG")

    # ── 2. Live Animated 3x Showcase GIF (`sunken_conductor_showcase.gif`) ──
    pw, ph = 820, 340
    base_bg = Image.new("RGBA", (pw, ph), SC["slate_1"] + (255,))
    t0_2x = get_ext_tile(0).resize((64, 64), Image.Resampling.NEAREST)
    t6_2x = get_ext_tile(6).resize((64, 64), Image.Resampling.NEAREST)
    t2_2x = get_ext_tile(2).resize((64, 64), Image.Resampling.NEAREST)
    t10_2x = get_ext_tile(10).resize((64, 64), Image.Resampling.NEAREST)
    for ty in range(0, ph, 64):
        for tx in range(0, pw, 64):
            if ty >= 256:
                pick = t10_2x
            elif ty >= 192:
                pick = t2_2x
            else:
                pick = t6_2x if ((tx // 64) in (3, 4, 8, 9)) else t0_2x
            base_bg.alpha_composite(pick, (tx, ty))
    base_bg = Image.alpha_composite(base_bg, Image.new("RGBA", (pw, ph), (11, 10, 16, 72)))

    bd = ImageDraw.Draw(base_bg)
    bd.rectangle([0, 0, pw - 1, 24], fill=SC["void"] + (255,))
    bd.text((12, 6), "V3-ART-09b THE SUNKEN CONDUCTOR & SUBWAY PROPS SHOWCASE (3x Live Animation)", fill=SC["cream"] + (255,))

    # Labels for 3 Boss animation showcases + Props panel
    bd.text((34, 244), "Idle / Prowl (0..5)", fill=SC["amber_2"] + (255,))
    bd.text((228, 244), "Telegraph -> Cleave (6..11)", fill=SC["amber_2"] + (255,))
    bd.text((442, 244), "Shockwave / Stagger / Dissolve", fill=SC["amber_2"] + (255,))
    bd.text((674, 244), "Subway Props (3x)", fill=SC["teal_5"] + (255,))

    # Static plinth & cyst on right, animated switch above
    base_bg.alpha_composite(prop_frames[2].resize((96, 96), Image.Resampling.NEAREST), (636, 144))
    base_bg.alpha_composite(prop_frames[3].resize((96, 96), Image.Resampling.NEAREST), (720, 144))

    gif_frames = []
    for tick in range(18):
        fr = base_bg.copy()
        fd = ImageDraw.Draw(fr)
        # Ground shadows under 3 boss showcases
        for (sx, sy) in [(112, 224), (316, 224), (528, 224)]:
            fd.ellipse([sx - 44, sy - 10, sx + 44, sy + 10], fill=(11, 10, 16, 145))

        f_idle = boss_frames[tick % 6]
        f_comb = boss_frames[6 + (tick % 6)]
        f_spec = boss_frames[12 + (tick % 6)]
        sw_on = 1 if (tick % 6) >= 3 else 0

        fr.alpha_composite(f_idle.resize((192, 192), Image.Resampling.NEAREST), (16, 46))
        fr.alpha_composite(f_comb.resize((192, 192), Image.Resampling.NEAREST), (220, 46))
        fr.alpha_composite(f_spec.resize((192, 192), Image.Resampling.NEAREST), (432, 46))
        fr.alpha_composite(prop_frames[sw_on].resize((96, 96), Image.Resampling.NEAREST), (678, 46))
        gif_frames.append(fr.convert("P", palette=Image.Palette.ADAPTIVE))

    gif_frames[0].save(
        os.path.join(PROOF_DIR, "sunken_conductor_showcase.gif"),
        save_all=True,
        append_images=gif_frames[1:],
        duration=180,
        loop=0,
    )
    print(f"[build_v3_m3_subway] Saved Proof Cards to {PROOF_DIR}")


def main():
    os.makedirs(OUT_DIR, exist_ok=True)
    pal_full = load_palette(PALETTE_PATH)
    pal_nored, pal_nored_lab = build_sub_palette(pal_full, SCARF_REDS)
    pal_clean, pal_clean_lab = build_sub_palette(pal_full, SCARF_REDS | BLIGHT_MAGENTAS)

    ext_tileset, _ = build_subway_tileset(pal_clean, pal_clean_lab, pal_nored, pal_nored_lab)
    prop_sheet, prop_frames = build_subway_props(pal_clean, pal_clean_lab, pal_nored, pal_nored_lab)
    boss_sheet, boss_frames = build_sunken_conductor(pal_nored, pal_nored_lab)

    export_qa_frames(prop_frames, boss_frames)
    build_proof_cards(ext_tileset, prop_sheet, prop_frames, boss_sheet, boss_frames)

    # Strict audit on all generated outputs
    for fn in [
        "world_tileset_subway.png",
        "world_tileset_subway_extruded.png",
        "subway_props.png",
        "sunken_conductor.png",
    ]:
        fp = os.path.join(OUT_DIR, fn)
        arr = np.array(Image.open(fp).convert("RGBA"))
        op = arr[..., 3] > 0
        semi = int(np.sum((arr[..., 3] > 0) & (arr[..., 3] < 255)))
        uniq = np.unique(arr[op, :3], axis=0)
        matches = np.all(uniq[:, None, :] == pal_full[None, :, :], axis=-1)
        unmatched = int(np.sum(~np.any(matches, axis=1)))
        red_cnt = sum(int(np.sum(op & (arr[..., 0] == r) & (arr[..., 1] == g) & (arr[..., 2] == b))) for (r, g, b) in SCARF_REDS)
        high_red_cnt = int(np.sum(op & (arr[..., 0] > 170) & (arr[..., 1] < 80) & (arr[..., 2] < 90)))
        mag_cnt = int(np.sum(op & (arr[..., 0] > 200) & (arr[..., 1] < 80) & (arr[..., 2] > 200)))
        print(f"  [check] {fn:<35} size={arr.shape[1]}x{arr.shape[0]} colors={len(uniq):2d} semi={semi} unpal={unmatched} scarf_red={red_cnt} high_red={high_red_cnt} mag_res={mag_cnt}")
        assert semi == 0 and unmatched == 0 and red_cnt == 0 and high_red_cnt == 0 and mag_cnt == 0, f"Sanity failed on {fn}"


if __name__ == "__main__":
    main()
