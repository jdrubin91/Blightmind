#!/usr/bin/env python3
"""
Blightmind V3-ART-09 (Part 1: Sunken Rail Yard Biome & Zone 2 Enemies)
Hand-sculpted 4x-supersampled directional-lit pixel art quantized strictly to
64-color Master Palette v2 (`assets/palette/blightmind_v2.png`, strict 0/255 alpha,
0 magenta residue, ZERO saturated Weaver scarf red) + crisp #120c18 1px outlines.

Deliverables in `assets/sprites/v3/`:
  1. `world_tileset_railyard_extruded.png` (272x136, 8x4 = 32 tiles @ 32x32, margin=1, spacing=2) + .json
     (plus source `world_tileset_railyard.png` 256x128 + .json)
  2. `railyard_props.png` (128x32, 4x1 = 4 frames @ 32x32: crossing_signal_off, crossing_signal_on, freight_crate, blight_drum) + .json
  3. `stitch_stalker.png` (384x64, 6x1 = 6 frames @ 64x64, footBaselineY=56) + .json
  4. `signal_alpha_v3.png` (384x64, 6x1 = 6 frames @ 64x64, footBaselineY=58) + .json

QA & Proofs:
  - `assets/_raw/v3_m4a/frames/<set>/...` (for `tools/art/qa_sheet.py`)
  - `assets/style/proofs/v3_m4a/railyard_contact_sheet.png` (3x contact sheet + 2x Zone 2 Viaduct Diorama)
  - `assets/style/proofs/v3_m4a/zone2_enemies_showcase.gif` (animated 3x Stitch-Stalker, Signal-Alpha & Rail Yard props showcase)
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
from palette_quantize import load_palette
from build_v3_m2_hub_art import (
    PALETTE_PATH,
    OUT_DIR,
    SCARF_REDS,
    BLIGHT_MAGENTAS,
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
    paint_shaded_ellipse,
    paint_shaded_capsule,
    paint_shaded_poly,
)
from build_v3_m3_subway_art import (
    SC,
    MOSS_RAMP,
    RUST_RAMP,
    IRON_RAMP,
    CONDUCTOR_ARMOR,
    CONDUCTOR_BRASS,
    CONDUCTOR_BLIGHT,
    BAYER_4X4,
    paint_shaded_rect,
    hhash,
    draw_pixel_line,
)

FRAMES_ROOT = os.path.join(ROOT, "assets/_raw/v3_m4a/frames")
PROOF_DIR = os.path.join(ROOT, "assets/style/proofs/v3_m4a")
WEAVER_REF = os.path.join(OUT_DIR, "weaver_idle.png")
LUNGER_REF = os.path.join(OUT_DIR, "soot_lunger_combat.png")
BRUTE_REF = os.path.join(OUT_DIR, "ash_brute_combat.png")
CONDUCTOR_REF = os.path.join(OUT_DIR, "sunken_conductor.png")

# Additional Zone 2 material ramps (all strictly in Master Palette v2)
BALLAST_RAMP = [SC["void"], SC["slate_0"], SC["slate_1"], SC["slate_2"], SC["stone_0"], SC["stone_1"]]
RAIL_WATER_RAMP = [SC["void"], SC["moss_0"], SC["navy_0"], SC["teal_0"], SC["navy_1"], SC["teal_1"], SC["teal_2"]]
CARGO_TEAL_RAMP = [SC["void"], SC["navy_0"], SC["teal_0"], SC["navy_1"], SC["teal_1"], SC["teal_2"], SC["steel_0"]]
CARGO_OCHRE_RAMP = [SC["brass_0"], SC["brass_1"], SC["brass_2"], SC["tile_0"], SC["tile_1"], SC["brass_4"]]
CHITIN_RAMP = [SC["void"], SC["plum_0"], SC["plum_1"], SC["violet_0"], SC["slate_3"], SC["stone_1"]]
IVORY_MASK_RAMP = [SC["stone_1"], SC["stone_2"], SC["stone_3"], SC["ice"], SC["cream"], SC["white"]]
SIGNAL_HORN_RAMP = [SC["plum_1"], SC["violet_0"], SC["violet_1"], SC["violet_2"], SC["mag_1"], SC["mag_2"], SC["mag_pale"]]
SLASH_ICE_RAMP = [SC["violet_1"], SC["violet_2"], SC["mag_1"], SC["teal_4"], SC["teal_5"], SC["white"]]


# ═════════════════════════════════════════════════════════════════════════════
# 1. SUNKEN RAIL YARD TILESET (256x128 + 272x136 1px extruded, 8x4 @ 32x32)
# ═════════════════════════════════════════════════════════════════════════════
def make_ballast_asphalt(seed=11, wet=True):
    """Seamless 32x32 rain-slick dark asphalt & crushed yard ballast."""
    tile = np.zeros((32, 32, 4), dtype=np.uint8)
    for y in range(32):
        for x in range(32):
            v = hhash(x % 32, y % 32, seed)
            sheen = 0.5 + 0.5 * math.sin((x * 1.1 + y * 0.7) * math.pi / 16.0)
            if v < 0.14:
                c = SC["void"] if (x + y) % 3 == 0 else SC["slate_0"]
            elif v < 0.48:
                c = SC["slate_1"]
            elif v < 0.78:
                c = SC["slate_2"] if (not wet or sheen < 0.6) else SC["slate_3"]
            elif v < 0.94:
                c = SC["stone_0"] if (x % 2 == 0) else SC["slate_3"]
            else:
                c = SC["stone_1"]
            tile[y, x, :3] = c
            tile[y, x, 3] = 255
    # Subtle rain-slick specular speckles
    if wet:
        for (rx, ry) in [(5, 7), (19, 4), (12, 18), (26, 24), (8, 28)]:
            tile[ry, rx, :3] = SC["steel_0"]
            tile[ry, (rx + 1) % 32, :3] = SC["slate_3"]
    return tile


def make_flooded_rail_water(seed=33, extra_ripple=False):
    """Seamless 32x32 flooded green-slate rail trench water."""
    tile = np.zeros((32, 32, 4), dtype=np.uint8)
    for y in range(32):
        for x in range(32):
            wave = (
                math.sin((x * 2 * math.pi) / 32.0 + y * 0.22)
                + 0.65 * math.cos((y * 2 * math.pi) / 16.0 - x * 0.20)
            )
            n = hhash(x, y, seed)
            val = wave * 0.48 + (n - 0.5) * 0.60
            if val < -0.45:
                c = SC["void"]
            elif val < -0.14:
                c = SC["moss_0"] if (x + y) % 3 == 0 else SC["navy_0"]
            elif val < 0.28:
                c = SC["teal_0"]
            elif val < 0.62:
                c = SC["navy_1"] if (x + y) % 4 == 0 else SC["moss_1"]
            else:
                c = SC["teal_1"]
            tile[y, x, :3] = c
            tile[y, x, 3] = 255

    ripples = [(3, 5, 9), (17, 12, 8), (8, 22, 10), (22, 27, 7)]
    if extra_ripple:
        ripples += [(1, 16, 10), (14, 3, 8), (20, 19, 9), (11, 29, 7)]
    for rx, ry, rlen in ripples:
        for dx in range(rlen):
            px = (rx + dx) % 32
            if 2 <= dx < rlen - 2:
                tile[ry, px, :3] = SC["teal_2"] if not extra_ripple else SC["steel_0"]
            else:
                tile[ry, px, :3] = SC["teal_1"]
            if extra_ripple and dx == rlen // 2:
                tile[ry, px, :3] = SC["teal_3"]
    return tile


def make_corrugated_cargo_wall(variant="teal", seed=71):
    """2-tile-style 32x32 weathered corrugated boxcar / freight container wall front."""
    tile = np.zeros((32, 32, 4), dtype=np.uint8)
    for y in range(32):
        for x in range(32):
            rib = x % 4
            n = hhash(x, y, seed)
            # Top shadow lip & bottom grime skirt
            if y == 0:
                c = SC["outline"]
            elif y == 1:
                c = SC["slate_2"] if variant == "teal" else SC["brass_2"]
            elif y >= 28:
                c = SC["outline"] if y == 31 else (SC["rust_0"] if (x + y) % 2 == 0 else SC["slate_0"])
            else:
                if variant == "teal":
                    if rib == 0:
                        c = SC["navy_0"]
                    elif rib == 1:
                        c = SC["teal_1"] if n > 0.2 else SC["navy_1"]
                    elif rib == 2:
                        c = SC["teal_2"] if y < 14 and n > 0.35 else SC["teal_1"]
                    else:
                        c = SC["teal_0"]
                    # Rust corrosion patches along lower third & seams
                    if (y > 19 and hhash(x // 2, y // 2, seed + 5) > 0.68) or (7 <= x <= 12 and 12 <= y <= 17 and n > 0.45):
                        c = SC["rust_1"] if rib in (1, 2) else SC["rust_0"]
                else:  # ochre/brass freight container
                    if rib == 0:
                        c = SC["brass_0"]
                    elif rib == 1:
                        c = SC["tile_0"] if n > 0.25 else SC["brass_2"]
                    elif rib == 2:
                        c = SC["tile_1"] if y < 15 and n > 0.3 else SC["brass_3"]
                    else:
                        c = SC["brass_1"]
                    # Worn cream/slate horizontal cargo stripe at y=13..16
                    if 13 <= y <= 15 and n > 0.18:
                        c = SC["parch"] if rib in (1, 2) else SC["stone_2"]
                    if y > 21 and hhash(x // 2, y // 2, seed + 9) > 0.66:
                        c = SC["rust_1"] if rib in (1, 2) else SC["rust_0"]
            tile[y, x, :3] = c
            tile[y, x, 3] = 255
    # Horizontal lock-bar seam at y=7 and y=23
    for x in range(32):
        tile[7, x, :3] = SC["slate_0"] if x % 8 != 0 else SC["steel_0"]
        tile[23, x, :3] = SC["slate_0"]
    return tile


def build_railyard_tileset(pal_clean, pal_clean_lab, pal_nored, pal_nored_lab):
    """Build 8x4 = 32 tiles @ 32x32 (`world_tileset_railyard.png` + `world_tileset_railyard_extruded.png`)."""
    tiles = [None] * 32

    # ── Row 0: Walkable Floors (0..7) ──
    # 0: Rain-slick dark asphalt / ballast
    tiles[0] = make_ballast_asphalt(seed=11, wet=True)

    # 1: Rusted steel viaduct deck (riveted iron plates + rust weathering)
    t1 = np.zeros((32, 32, 4), dtype=np.uint8)
    for y in range(32):
        for x in range(32):
            seam = (x in (0, 15, 16)) or (y in (0, 15, 16))
            bevel = (x in (1, 17)) or (y in (1, 17))
            n = hhash(x, y, 27)
            if seam:
                c = SC["slate_0"]
            elif bevel:
                c = SC["steel_0"] if n > 0.3 else SC["slate_3"]
            else:
                rust = hhash(x // 2, y // 2, 29)
                if rust > 0.72:
                    c = SC["rust_1"] if n > 0.4 else SC["rust_0"]
                elif n > 0.65:
                    c = SC["slate_3"]
                else:
                    c = SC["slate_2"]
            t1[y, x, :3] = c
            t1[y, x, 3] = 255
    for (rx, ry) in [(3, 3), (13, 3), (3, 13), (13, 13), (19, 3), (29, 3), (19, 13), (29, 13),
                     (3, 19), (13, 19), (3, 29), (13, 29), (19, 19), (29, 19), (19, 29), (29, 29)]:
        t1[ry, rx, :3] = SC["brass_3"]
    tiles[1] = t1

    # 2: Weathered timber sleepers / yard boardwalk
    t2 = np.zeros((32, 32, 4), dtype=np.uint8)
    for y in range(32):
        plank_y = y % 8
        plank_idx = y // 8
        for x in range(32):
            n = hhash(x, y, 37 + plank_idx * 13)
            if plank_y == 0:
                c = SC["outline"]
            elif plank_y == 1:
                c = SC["wood_3"] if n > 0.35 else SC["wood_2"]
            elif plank_y == 7:
                c = SC["wood_0"]
            else:
                grain = hhash(x // 3, y, 41 + plank_idx)
                c = SC["wood_2"] if grain > 0.45 else (SC["wood_1"] if n > 0.2 else SC["moss_0"])
            if x == ((plank_idx * 11 + 6) % 32):
                c = SC["wood_0"]
            t2[y, x, :3] = c
            t2[y, x, 3] = 255
    for py in (2, 10, 18, 26):
        for sx in (5, 25):
            t2[py, sx, :3] = SC["steel_0"]
            t2[py + 1, sx, :3] = SC["slate_0"]
    tiles[2] = t2

    # 3: Shallow rainwater puddle on dark asphalt/ballast
    t3 = make_ballast_asphalt(seed=15, wet=True)
    for y in range(5, 28):
        for x in range(4, 29):
            nx = (x - 16.5) / 11.0
            ny = (y - 16.5) / 8.5
            wob = 0.16 * math.sin(x * 0.52) + 0.14 * math.cos(y * 0.68)
            d = math.hypot(nx, ny) + wob
            if d < 0.72:
                t3[y, x, :3] = SC["navy_1"] if (x + y) % 3 == 0 else SC["teal_0"]
            elif d < 0.88:
                t3[y, x, :3] = SC["navy_0"]
            elif d < 1.0:
                t3[y, x, :3] = SC["slate_0"]
    t3[13, 10:17, :3] = SC["teal_2"]
    t3[14, 13:16, :3] = SC["steel_1"]
    t3[19, 17:22, :3] = SC["teal_1"]
    tiles[3] = t3

    # 4: Mossy concrete platform slab
    t4 = np.zeros((32, 32, 4), dtype=np.uint8)
    for y in range(32):
        for x in range(32):
            n = hhash(x, y, 51)
            if x in (0, 16) or y in (0, 16):
                c = SC["slate_0"]
            elif x in (1, 17) or y in (1, 17):
                c = SC["stone_1"]
            else:
                moss_val = math.sin(x * 0.25) * math.cos(y * 0.28) + (n - 0.5) * 0.8
                if moss_val > 0.42:
                    c = SC["moss_2"] if n > 0.35 else SC["moss_1"]
                elif n < 0.25:
                    c = SC["slate_2"]
                elif n < 0.75:
                    c = SC["slate_3"]
                else:
                    c = SC["stone_0"]
            t4[y, x, :3] = c
            t4[y, x, 3] = 255
    tiles[4] = t4

    # 5: Blight-veined ballast (strictly periodic mod 32 violet/plum Blight veins over dark ballast, ZERO red)
    t5 = make_ballast_asphalt(seed=57, wet=False)
    for y in range(32):
        for x in range(32):
            v1 = math.sin((2.0 * math.pi * x) / 32.0 + math.cos((2.0 * math.pi * y) / 32.0) * 1.4)
            v2 = math.cos((2.0 * math.pi * y) / 32.0 - math.sin((2.0 * math.pi * x) / 32.0) * 1.3)
            vein = abs(v1 + v2)
            if vein < 0.24:
                t5[y, x, :3] = SC["violet_2"] if (x + y) % 2 == 0 else SC["violet_1"]
            elif vein < 0.48:
                t5[y, x, :3] = SC["plum_1"]
            elif vein < 0.68:
                t5[y, x, :3] = SC["plum_0"]
    t5[8, 12, :3] = SC["mag_1"]
    t5[23, 21, :3] = SC["mag_2"]
    tiles[5] = t5

    # 6: Iron drainage grating
    t6 = np.zeros((32, 32, 4), dtype=np.uint8)
    for y in range(32):
        for x in range(32):
            border = x < 3 or x >= 29 or y < 3 or y >= 29
            mid_bar = (14 <= x <= 17) or (14 <= y <= 17)
            if border or mid_bar:
                t6[y, x, :3] = SC["steel_0"] if (x in (1, 14) or y in (1, 14)) else SC["slate_3"]
                if x in (0, 31) or y in (0, 31):
                    t6[y, x, :3] = SC["slate_0"]
            else:
                slot = (x % 4) in (1, 2)
                if slot and not (y in (3, 28)):
                    t6[y, x, :3] = SC["void"] if (x + y) % 3 != 0 else SC["navy_0"]
                else:
                    t6[y, x, :3] = SC["stone_1"] if (x % 4 == 0) else SC["slate_2"]
            t6[y, x, 3] = 255
    for (rx, ry) in [(2, 2), (29, 2), (2, 29), (29, 29)]:
        t6[ry, rx, :3] = SC["brass_4"]
    tiles[6] = t6

    # 7: Weathered viaduct concrete w/ amber/ochre safety caution strip (walkable edge, ZERO red)
    t7 = make_ballast_asphalt(seed=61, wet=False)
    for y in range(22, 32):
        for x in range(32):
            if y == 22:
                t7[y, x, :3] = SC["slate_0"]
            elif y == 23:
                t7[y, x, :3] = SC["brass_4"] if x % 4 != 0 else SC["brass_2"]
            elif 24 <= y <= 29:
                stripe = ((x + y) // 4) % 2 == 0
                weathered = hhash(x, y, 63) < 0.16
                if weathered:
                    t7[y, x, :3] = SC["slate_2"]
                elif stripe:
                    t7[y, x, :3] = SC["amber_1"] if y < 27 else SC["amber_0"]
                else:
                    t7[y, x, :3] = SC["slate_1"]
            else:
                t7[y, x, :3] = SC["stone_1"] if y == 30 else SC["outline"]
    tiles[7] = t7

    # ── Row 1: Trenches / Rails / Viaduct Curbs / Bridges (8..15) ──
    tiles[8] = make_flooded_rail_water(seed=33, extra_ripple=False)
    tiles[9] = make_flooded_rail_water(seed=69, extra_ripple=True)

    # 10: Horizontal steel rail track over ballast & timber sleepers
    t10 = make_ballast_asphalt(seed=73, wet=False)
    for tx in (2, 10, 18, 26):
        for y in range(2, 30):
            for x in range(tx, tx + 4):
                if hhash(x, y, 81) > 0.18:
                    t10[y, x, :3] = SC["wood_0"] if x == tx + 3 else (SC["wood_2"] if y % 4 != 0 else SC["wood_1"])
    for ry in (7, 22):
        for x in range(32):
            t10[ry, x, :3] = SC["steel_1"] if (x % 6 != 0) else SC["steel_0"]
            t10[ry + 1, x, :3] = SC["rust_2"] if (x % 5 == 0) else SC["rust_1"]
            t10[ry + 2, x, :3] = SC["outline"]
    for tx in (3, 11, 19, 27):
        t10[7, tx, :3] = SC["brass_4"]
        t10[22, tx, :3] = SC["brass_4"]
    tiles[10] = t10

    # 11: Vertical steel rail track over ballast & timber sleepers
    t11 = make_ballast_asphalt(seed=79, wet=False)
    for ty in (2, 10, 18, 26):
        for y in range(ty, ty + 4):
            for x in range(2, 30):
                if hhash(x, y, 83) > 0.18:
                    t11[y, x, :3] = SC["wood_0"] if y == ty + 3 else (SC["wood_2"] if x % 4 != 0 else SC["wood_1"])
    for rx in (7, 22):
        for y in range(32):
            t11[y, rx, :3] = SC["steel_1"] if (y % 6 != 0) else SC["steel_0"]
            t11[y, rx + 1, :3] = SC["rust_2"] if (y % 5 == 0) else SC["rust_1"]
            t11[y, rx + 2, :3] = SC["outline"]
    for ty in (3, 11, 19, 27):
        t11[ty, 7, :3] = SC["brass_4"]
        t11[ty, 22, :3] = SC["brass_4"]
    tiles[11] = t11

    # 12: Concrete viaduct curb N (platform overhang -> mossy retaining wall -> flooded rail water)
    t12 = np.zeros((32, 32, 4), dtype=np.uint8)
    for y in range(32):
        for x in range(32):
            n = hhash(x, y, 91)
            if y < 3:
                c = SC["stone_1"] if y == 1 else SC["slate_2"]
            elif y == 3:
                c = SC["outline"]
            elif y < 17:
                streak = hhash(x, 0, 92) > 0.72
                c = SC["slate_0"] if (streak or y > 13) else (SC["slate_1"] if n < 0.6 else SC["slate_2"])
            elif y < 22:
                c = SC["moss_1"] if (x + y) % 2 == 0 else SC["teal_0"]
            else:
                c = SC["navy_0"] if (y % 3 == 0 and x % 4 < 2) else SC["teal_0"]
            t12[y, x, :3] = c
            t12[y, x, 3] = 255
    tiles[12] = t12

    # 13: Concrete viaduct curb S (flooded rail water at top -> mossy rim -> south deck curb)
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

    # 14: Extendable brass/steel Rail Bridge spanning flooded green-slate water!
    t14 = make_flooded_rail_water(seed=97, extra_ripple=False)
    for y in range(4, 28):
        for x in range(32):
            if y in (4, 27):
                c = SC["outline"]
            elif y in (5, 26):
                c = SC["brass_4"] if x % 6 != 0 else SC["brass_2"]
            elif y in (6, 25):
                c = SC["brass_1"]
            elif y in (15, 16):
                c = SC["teal_5"] if (x % 8 in (2, 3, 4, 5)) else SC["teal_3"]
            else:
                c = SC["steel_0"] if (x % 4 == 0 or y % 4 == 0) else SC["slate_3"]
            t14[y, x, :3] = c
    tiles[14] = t14

    # 15: Abyssal void trench
    t15 = np.zeros((32, 32, 4), dtype=np.uint8)
    t15[:, :, :3] = SC["void"]
    t15[:, :, 3] = 255
    tiles[15] = t15

    # ── Row 2: 2-Tile Walls / Boxcars / Containers / Pillars / Shadows (16..23) ──
    # 16: Corrugated boxcar roof top
    t16 = np.zeros((32, 32, 4), dtype=np.uint8)
    for y in range(32):
        for x in range(32):
            n = hhash(x, y, 105)
            if y in (0, 31):
                c = SC["outline"]
            elif y == 1:
                c = SC["steel_0"]
            elif y in (28, 29, 30):
                c = SC["stone_2"] if y == 28 else (SC["stone_0"] if y == 29 else SC["slate_0"])
            elif x % 4 == 0:
                c = SC["slate_1"]
            elif x % 4 == 2:
                c = SC["slate_3"] if n > 0.2 else SC["stone_0"]
            else:
                c = SC["slate_2"]
            if y > 20 and hhash(x // 2, y // 2, 107) > 0.78:
                c = SC["rust_1"]
            t16[y, x, :3] = c
            t16[y, x, 3] = 255
    tiles[16] = t16

    # 17: Rusted teal corrugated cargo wall front
    tiles[17] = make_corrugated_cargo_wall("teal", seed=71)

    # 18: Ochre/brass corrugated cargo wall front
    tiles[18] = make_corrugated_cargo_wall("ochre", seed=77)

    # 19: Blighted concrete retaining wall
    t19 = np.zeros((32, 32, 4), dtype=np.uint8)
    for y in range(32):
        for x in range(32):
            n = hhash(x, y, 113)
            if y in (0, 31):
                c = SC["outline"]
            elif y == 1:
                c = SC["stone_1"]
            elif y >= 28:
                c = SC["moss_0"] if (x + y) % 2 == 0 else SC["slate_0"]
            elif y == 15 or x == 15:
                c = SC["slate_0"]
            else:
                c = SC["slate_2"] if n < 0.55 else (SC["stone_0"] if n < 0.85 else SC["slate_1"])
            t19[y, x, :3] = c
            t19[y, x, 3] = 255
    vines = [
        [(0, 18), (9, 15), (18, 19), (26, 14), (31, 16)],
        [(9, 15), (6, 7), (11, 3)],
        [(18, 19), (22, 27), (25, 30)],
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
                                t19[qy, qx, :3] = SC["violet_1"] if (qx + qy) % 2 == 0 else SC["violet_2"]
                            elif dd <= 2.1:
                                t19[qy, qx, :3] = SC["plum_1"]
    for (nx, ny) in [(18, 19), (9, 15), (26, 14)]:
        t19[ny, nx, :3] = SC["mag_2"]
        if nx + 1 < 32:
            t19[ny, nx + 1, :3] = SC["mag_1"]
    tiles[19] = t19

    # 20: Gantry steel pillar top cap
    hi20 = np.zeros((128, 128, 4), dtype=np.uint8)
    paint_shaded_rect(hi20, 10, 10, 118, 118, IRON_RAMP[1:], bevel=0.44)
    paint_shaded_rect(hi20, 22, 22, 106, 106, CONDUCTOR_BRASS[:5], bevel=0.40)
    paint_shaded_rect(hi20, 34, 34, 94, 94, IRON_RAMP[2:], bevel=0.38)
    q20 = quantize_rgba(
        np.array(Image.fromarray(hi20).resize((32, 32), Image.Resampling.LANCZOS)),
        pal_clean, pal_clean_lab, alpha_thresh=64,
    )
    q20[q20[..., 3] == 0, :3] = SC["outline"]
    q20[0, :, :3] = q20[31, :, :3] = q20[:, 0, :3] = q20[:, 31, :3] = SC["outline"]
    q20[:, :, 3] = 255
    for (rx, ry) in [(6, 6), (25, 6), (6, 25), (25, 25)]:
        q20[ry, rx, :3] = SC["brass_5"]
    tiles[20] = q20

    # 21: Gantry steel truss pillar base (3/4 steel lattice + concrete/moss plinth)
    hi21 = np.zeros((128, 128, 4), dtype=np.uint8)
    paint_shaded_rect(hi21, 14, 92, 114, 120, STONE_RAMP[:4], bevel=0.38)
    paint_shaded_capsule(hi21, 30, 12, 30, 96, 8.0, IRON_RAMP[1:])
    paint_shaded_capsule(hi21, 98, 12, 98, 96, 8.0, IRON_RAMP[1:])
    paint_shaded_capsule(hi21, 30, 24, 98, 60, 5.5, RUST_RAMP[1:])
    paint_shaded_capsule(hi21, 98, 24, 30, 60, 5.5, RUST_RAMP[1:])
    paint_shaded_capsule(hi21, 30, 60, 98, 92, 5.5, IRON_RAMP[2:])
    paint_shaded_rect(hi21, 20, 48, 108, 60, CONDUCTOR_BRASS[:5], bevel=0.36)
    paint_shaded_ellipse(hi21, 34, 112, 14, 7, MOSS_RAMP)
    paint_shaded_ellipse(hi21, 94, 112, 14, 7, MOSS_RAMP)
    q21 = downscale_and_outline(hi21, 32, 32, pal_clean, pal_clean_lab, add_outline=True, alpha_thresh=105)
    tiles[21] = q21

    # 22: Wall shadow S (Bayer 4x4)
    t22 = np.zeros((32, 32, 4), dtype=np.uint8)
    for y in range(18):
        strength = 0.85 - (y / 18.0) * 0.80
        for x in range(32):
            if strength > BAYER_4X4[y % 4, x % 4]:
                t22[y, x, :3] = SC["void"]
                t22[y, x, 3] = 255
    tiles[22] = t22

    # 23: Wall shadow E (Bayer 4x4)
    t23 = np.zeros((32, 32, 4), dtype=np.uint8)
    for x in range(14):
        strength = 0.82 - (x / 14.0) * 0.78
        for y in range(32):
            if strength > BAYER_4X4[y % 4, x % 4]:
                t23[y, x, :3] = SC["void"]
                t23[y, x, 3] = 255
    tiles[23] = t23

    # ── Row 3: Details, Conduit, Rail Barriers, Archway Portal & Decals (24..31) ──
    # 24: Glowing Blight spore-vein decal (transparent bg)
    hi24 = np.zeros((128, 128, 4), dtype=np.uint8)
    chains = [
        [(64, 66), (46, 44), (24, 34), (16, 18)],
        [(64, 66), (86, 46), (108, 32), (112, 52)],
        [(64, 66), (46, 88), (22, 96), (34, 112)],
        [(64, 66), (84, 88), (106, 102), (90, 114)],
    ]
    for pts in chains:
        for k in range(len(pts) - 1):
            paint_shaded_capsule(hi24, pts[k][0], pts[k][1], pts[k + 1][0], pts[k + 1][1], 5.6 - k * 1.1, CONDUCTOR_BLIGHT[:6])
    paint_shaded_ellipse(hi24, 64, 66, 15, 13, CONDUCTOR_BLIGHT[1:], spec=0.45)
    paint_shaded_ellipse(hi24, 30, 92, 6.5, 5.5, CONDUCTOR_BLIGHT[2:])
    paint_shaded_ellipse(hi24, 98, 38, 6.5, 5.5, CONDUCTOR_BLIGHT[2:])
    q24 = downscale_and_outline(hi24, 32, 32, pal_nored, pal_nored_lab, add_outline=True, alpha_thresh=105)
    q24[16, 16, :3] = SC["mag_2"]
    q24[15, 15, :3] = SC["mag_pale"]
    q24[9, 24, :3] = SC["mag_2"]
    tiles[24] = q24

    # 25: Electrified rail conduit strip
    hi25 = np.zeros((128, 128, 4), dtype=np.uint8)
    paint_shaded_rect(hi25, 0, 0, 128, 128, BALLAST_RAMP[1:5], bevel=0.22)
    paint_shaded_rect(hi25, 0, 34, 128, 94, IRON_RAMP[1:5], bevel=0.35)
    paint_shaded_rect(hi25, 0, 40, 128, 48, CONDUCTOR_BRASS[:5], bevel=0.35)
    paint_shaded_rect(hi25, 0, 80, 128, 88, CONDUCTOR_BRASS[:5], bevel=0.35)
    paint_shaded_rect(hi25, 0, 52, 128, 76, TEAL_RAMP[1:7], bevel=0.45)
    q25 = quantize_rgba(
        np.array(Image.fromarray(hi25).resize((32, 32), Image.Resampling.LANCZOS)),
        pal_clean, pal_clean_lab, alpha_thresh=64,
    )
    q25[q25[..., 3] == 0, :3] = SC["slate_0"]
    q25[:, :, 3] = 255
    for x in range(32):
        if x % 6 in (1, 2, 3, 4):
            q25[15:17, x, :3] = SC["teal_6"] if x % 6 in (2, 3) else SC["teal_5"]
    for rx in (4, 12, 20, 28):
        q25[10, rx, :3] = SC["brass_5"]
        q25[21, rx, :3] = SC["brass_5"]
    tiles[25] = q25

    # 26: Closed rail barrier gate (heavy brass/iron stanchions + hazard crossing bar)
    hi26 = np.zeros((128, 128, 4), dtype=np.uint8)
    paint_shaded_rect(hi26, 0, 0, 128, 128, IRON_RAMP[1:5], bevel=0.30)
    paint_shaded_rect(hi26, 6, 8, 28, 122, CONDUCTOR_BRASS[:5], bevel=0.42)
    paint_shaded_rect(hi26, 100, 8, 122, 122, CONDUCTOR_BRASS[:5], bevel=0.42)
    paint_shaded_rect(hi26, 28, 22, 100, 118, IRON_RAMP[:4], bevel=0.36)
    # Crossbar hazard beam (amber/slate, ZERO red!)
    paint_shaded_rect(hi26, 16, 48, 112, 72, AMBER_RAMP[1:5], bevel=0.42)
    paint_shaded_ellipse(hi26, 64, 60, 14, 14, CONDUCTOR_BRASS, spec=0.42)
    q26 = quantize_rgba(
        np.array(Image.fromarray(hi26).resize((32, 32), Image.Resampling.LANCZOS)),
        pal_clean, pal_clean_lab, alpha_thresh=64,
    )
    q26[q26[..., 3] == 0, :3] = SC["outline"]
    q26[:, :, 3] = 255
    for sx in range(5, 27, 4):
        q26[13:17, sx:sx + 2, :3] = SC["slate_0"]
    q26[7, 4, :3] = SC["amber_2"]
    q26[7, 27, :3] = SC["amber_2"]
    tiles[26] = q26

    # 27: Open barrier recess (walkable threshold + lit teal clearance pips)
    hi27 = np.zeros((128, 128, 4), dtype=np.uint8)
    paint_shaded_rect(hi27, 0, 0, 128, 128, IRON_RAMP[:4], bevel=0.25)
    paint_shaded_rect(hi27, 2, 4, 24, 124, CONDUCTOR_BRASS[:5], bevel=0.42)
    paint_shaded_rect(hi27, 104, 4, 126, 124, CONDUCTOR_BRASS[:5], bevel=0.42)
    paint_shaded_rect(hi27, 24, 8, 104, 124, BALLAST_RAMP[2:], bevel=0.30)
    paint_shaded_ellipse(hi27, 13, 32, 5, 5, TEAL_RAMP[3:], spec=0.5)
    paint_shaded_ellipse(hi27, 115, 32, 5, 5, TEAL_RAMP[3:], spec=0.5)
    q27 = quantize_rgba(
        np.array(Image.fromarray(hi27).resize((32, 32), Image.Resampling.LANCZOS)),
        pal_clean, pal_clean_lab, alpha_thresh=64,
    )
    q27[q27[..., 3] == 0, :3] = SC["outline"]
    q27[:, :, 3] = 255
    q27[8, 3, :3] = SC["teal_6"]
    q27[8, 28, :3] = SC["teal_6"]
    for y in (10, 18, 26):
        q27[y, 7:25, :3] = SC["slate_0"]
    tiles[27] = q27

    # 28: Viaduct archway portal marker
    hi28 = np.zeros((128, 128, 4), dtype=np.uint8)
    paint_shaded_rect(hi28, 0, 0, 128, 128, STONE_RAMP[:4], bevel=0.28)
    paint_shaded_rect(hi28, 10, 8, 118, 120, IRON_RAMP[1:5], bevel=0.38)
    paint_shaded_ellipse(hi28, 64, 62, 42, 46, CONDUCTOR_BRASS[:5], spec=0.35)
    paint_shaded_ellipse(hi28, 64, 66, 30, 36, [SC["void"], SC["navy_0"], SC["teal_0"]], spec=0.1)
    paint_shaded_rect(hi28, 34, 66, 94, 116, [SC["void"], SC["outline"]], bevel=0.15)
    paint_shaded_ellipse(hi28, 64, 24, 9, 7, TEAL_RAMP[3:], spec=0.65)
    q28 = quantize_rgba(
        np.array(Image.fromarray(hi28).resize((32, 32), Image.Resampling.LANCZOS)),
        pal_clean, pal_clean_lab, alpha_thresh=64,
    )
    q28[q28[..., 3] == 0, :3] = SC["slate_0"]
    q28[:, :, 3] = 255
    q28[6, 15:17, :3] = SC["white"]
    q28[7, 15:17, :3] = SC["teal_5"]
    tiles[28] = q28

    # 29: Gravel / cracks decal (transparent bg)
    t29 = np.zeros((32, 32, 4), dtype=np.uint8)
    draw_pixel_line(t29, 5, 9, 16, 15, SC["outline"])
    draw_pixel_line(t29, 16, 15, 26, 10, SC["outline"])
    draw_pixel_line(t29, 16, 15, 13, 25, SC["outline"])
    draw_pixel_line(t29, 6, 9, 16, 14, SC["stone_1"])
    for (bx, by, bc) in [(8, 21, SC["stone_2"]), (21, 20, SC["stone_1"]), (22, 21, SC["outline"]), (7, 20, SC["outline"]), (19, 6, SC["stone_0"])]:
        t29[by, bx, :3] = bc
        t29[by, bx, 3] = 255
    tiles[29] = t29

    # 30: Mossy weeds decal (transparent bg)
    hi30 = np.zeros((128, 128, 4), dtype=np.uint8)
    for (mx, my, rx, ry) in [(44, 58, 22, 16), (82, 68, 20, 14), (60, 88, 16, 11)]:
        paint_shaded_ellipse(hi30, mx, my, rx, ry, MOSS_RAMP, spec=0.18)
    for (bx0, by0, bx1, by1) in [(40, 52, 30, 26), (50, 48, 54, 22), (82, 58, 92, 30), (62, 76, 66, 48)]:
        paint_shaded_capsule(hi30, bx0, by0, bx1, by1, 3.5, MOSS_RAMP[2:])
    q30 = downscale_and_outline(hi30, 32, 32, pal_clean, pal_clean_lab, add_outline=True, alpha_thresh=110)
    tiles[30] = q30

    # 31: Old Engineer yard signpost/plaque (on weathered steel/concrete wall)
    t31 = make_corrugated_cargo_wall("teal", seed=89)
    for y in range(10, 22):
        for x in range(5, 27):
            if y in (10, 21) or x in (5, 26):
                t31[y, x, :3] = SC["outline"]
            elif y in (11, 20) or x in (6, 25):
                t31[y, x, :3] = SC["brass_3"] if (y == 11 or x == 6) else SC["brass_1"]
            else:
                t31[y, x, :3] = SC["slate_0"]
    t31[14, 9:23, :3] = SC["brass_4"]
    t31[17, 10:20, :3] = SC["teal_4"]
    t31[4:8, 14:18, :3] = SC["brass_2"]
    t31[5:7, 15:17, :3] = SC["amber_2"]
    t31[5, 15, :3] = SC["cream"]
    tiles[31] = t31

    # Save 256x128 unextruded source
    src_sheet = Image.new("RGBA", (256, 128), (0, 0, 0, 0))
    for idx, t_arr in enumerate(tiles):
        c = idx % 8
        r = idx // 8
        src_sheet.paste(Image.fromarray(t_arr, mode="RGBA"), (c * 32, r * 32))

    src_path = os.path.join(OUT_DIR, "world_tileset_railyard.png")
    src_sheet.save(src_path, format="PNG")

    tile_names = [
        "ballast_asphalt", "viaduct_steel", "timber_sleepers", "rain_puddle",
        "moss_concrete", "blight_ballast", "iron_grating", "viaduct_caution_edge",
        "flooded_water", "flooded_water_ripple", "rail_track_h", "rail_track_v",
        "viaduct_curb_n", "viaduct_curb_s", "rail_bridge_h", "void_trench",
        "boxcar_wall_top", "cargo_wall_teal", "cargo_wall_ochre", "retaining_wall_blight",
        "gantry_pillar_top", "gantry_pillar_base", "wall_shadow_s", "wall_shadow_e",
        "decal_blight_spore_vein", "rail_conduit_strip", "rail_barrier_closed", "rail_barrier_open",
        "viaduct_arch_portal", "decal_gravel_cracks", "decal_moss_weeds", "yard_signpost_plaque",
    ]
    tile_mapping = {name: i for i, name in enumerate(tile_names)}

    with open(os.path.join(OUT_DIR, "world_tileset_railyard.json"), "w") as f:
        json.dump({
            "tileWidth": 32, "tileHeight": 32, "columns": 8, "rows": 4,
            "tileMapping": tile_mapping, "tiles": tile_names,
        }, f, indent=2)

    # Build 272x136 1px-extruded tileset (margin=1, spacing=2 -> stride=34)
    src_arr = np.array(src_sheet)
    cols, rows, tw, th = 8, 4, 32, 32
    margin, spacing, stride = 1, 2, 34
    out_w, out_h = cols * stride, rows * stride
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
    ext_path = os.path.join(OUT_DIR, "world_tileset_railyard_extruded.png")
    ext_img.save(ext_path, format="PNG")
    with open(os.path.join(OUT_DIR, "world_tileset_railyard_extruded.json"), "w") as f:
        json.dump({
            "tileWidth": 32, "tileHeight": 32,
            "margin": 1, "spacing": 2,
            "columns": 8, "rows": 4,
            "imageWidth": out_w, "imageHeight": out_h,
            "source": "world_tileset_railyard.png",
            "tileMapping": tile_mapping,
            "tiles": tile_names,
        }, f, indent=2)

    print(f"[build_v3_m4_railyard] Saved {ext_path} ({out_w}x{out_h}, 8x4 @ 32x32, margin=1, spacing=2)")
    return ext_img, tiles


# ═════════════════════════════════════════════════════════════════════════════
# 2. RAIL YARD PROPS (128x32, 4x1 @ 32x32)
# ═════════════════════════════════════════════════════════════════════════════
def build_crossing_signal(energized, pal_clean, pal_clean_lab):
    """Frames 0 & 1: Old Engineer Crossing Signal / Switch Lever (dormant amber vs energized cyan/jade)."""
    hi = np.zeros((128, 128, 4), dtype=np.uint8)
    # Bolted iron & brass rail-switch plinth (grounded y=114 -> y=28)
    paint_shaded_poly(hi, [(24, 96), (104, 96), (110, 114), (18, 114)], IRON_RAMP[1:5], bevel=0.40)
    paint_shaded_poly(hi, [(32, 82), (96, 82), (100, 98), (28, 98)], CONDUCTOR_BRASS[:5], bevel=0.38)
    # Central iron signal mast & brass collar
    paint_shaded_capsule(hi, 64, 34, 64, 86, 8.5, IRON_RAMP[1:])
    paint_shaded_ellipse(hi, 64, 84, 16, 6, CONDUCTOR_BRASS[:5])
    # Top twin conductor horns & signal cowl
    paint_shaded_capsule(hi, 42, 26, 32, 12, 3.6, CONDUCTOR_BRASS[1:])
    paint_shaded_capsule(hi, 86, 26, 96, 12, 3.6, CONDUCTOR_BRASS[1:])
    paint_shaded_rect(hi, 38, 22, 90, 62, IRON_RAMP[1:5], bevel=0.42)
    paint_shaded_ellipse(hi, 64, 22, 26, 7.5, CONDUCTOR_BRASS, spec=0.38)

    if not energized:
        # Dormant dark glass housing w/ faint warm amber filament
        paint_shaded_rect(hi, 46, 28, 82, 56, [SC["void"], SC["slate_0"], SC["brass_1"]], bevel=0.38)
        paint_shaded_ellipse(hi, 64, 42, 9.5, 9.5, AMBER_RAMP[:4], spec=0.35, dark_rim=0.1)
        # Mechanical switch lever pulled DOWN-LEFT
        paint_shaded_capsule(hi, 46, 72, 20, 88, 4.0, CONDUCTOR_BRASS[1:])
        paint_shaded_ellipse(hi, 19, 89, 6.0, 6.0, AMBER_RAMP[1:4])
        # Lower indicator pip (dim amber)
        paint_shaded_ellipse(hi, 64, 91, 7.0, 4.0, [SC["void"], SC["amber_0"], SC["amber_1"]])
    else:
        # Energized blazing cyan/jade beacon core & top arc!
        paint_shaded_rect(hi, 46, 28, 82, 56, TEAL_RAMP[1:7], bevel=0.48)
        paint_shaded_ellipse(hi, 64, 42, 13.0, 12.0, TEAL_RAMP[3:], spec=0.72, dark_rim=0.0)
        # Mechanical switch lever thrown UP-LEFT!
        paint_shaded_capsule(hi, 46, 68, 22, 42, 4.0, CONDUCTOR_BRASS[2:])
        paint_shaded_ellipse(hi, 21, 41, 6.0, 6.0, TEAL_RAMP[4:], spec=0.6)
        # Bright cyan indicator pip
        paint_shaded_ellipse(hi, 64, 91, 7.5, 4.5, TEAL_RAMP[4:], spec=0.65)
        # Crackling cyan arc across top brass horns
        paint_shaded_capsule(hi, 34, 14, 54, 19, 2.5, TEAL_RAMP[4:])
        paint_shaded_capsule(hi, 54, 19, 74, 12, 2.5, TEAL_RAMP[5:])
        paint_shaded_capsule(hi, 74, 12, 94, 16, 2.5, TEAL_RAMP[4:])

    q = downscale_and_outline(hi, 32, 32, pal_clean, pal_clean_lab, add_outline=True, alpha_thresh=105)
    if not energized:
        q[10, 15:17, :3] = SC["amber_2"]
        q[22, 16, :3] = SC["amber_1"]
    else:
        q[10:13, 15:17, :3] = SC["white"]
        q[9, 16, :3] = SC["teal_6"]
        q[4, 17, :3] = SC["white"]
        q[22, 16, :3] = SC["white"]
    return Image.fromarray(q, mode="RGBA")


def build_freight_crate(pal_clean, pal_clean_lab):
    """Frame 2: Destructible Freight Wooden Supply Crate (top-down 3/4 plank box w/ brass corner straps)."""
    hi = np.zeros((128, 128, 4), dtype=np.uint8)
    # Top lid face (y=22..58) + front face (y=58..112)
    paint_shaded_rect(hi, 20, 24, 108, 60, WOOD_RAMP[1:], bevel=0.45)
    paint_shaded_rect(hi, 20, 56, 108, 114, WOOD_RAMP[:5], bevel=0.40)
    # Plank groove lines
    for px in (42, 64, 86):
        paint_shaded_capsule(hi, px, 26, px, 112, 1.8, [SC["void"], SC["wood_0"]])
    paint_shaded_capsule(hi, 22, 58, 106, 58, 2.5, [SC["void"], SC["wood_0"]])
    # Diagonal wooden brace on front
    paint_shaded_capsule(hi, 28, 62, 100, 108, 5.0, WOOD_RAMP[2:])
    # Horizontal top & bottom timber frame rails
    paint_shaded_rect(hi, 18, 22, 110, 32, WOOD_RAMP[2:], bevel=0.38)
    paint_shaded_rect(hi, 18, 52, 110, 62, WOOD_RAMP[2:], bevel=0.38)
    paint_shaded_rect(hi, 18, 104, 110, 114, WOOD_RAMP[:4], bevel=0.35)
    # Tarnished brass corner straps
    for (cx0, cy0, cx1, cy1) in [(18, 22, 34, 38), (94, 22, 110, 38), (18, 98, 34, 114), (94, 98, 110, 114)]:
        paint_shaded_rect(hi, cx0, cy0, cx1, cy1, CONDUCTOR_BRASS[:5], bevel=0.40)

    q = downscale_and_outline(hi, 32, 32, pal_clean, pal_clean_lab, add_outline=True, alpha_thresh=105)
    for (rx, ry) in [(6, 7), (25, 7), (6, 26), (25, 26)]:
        q[ry, rx, :3] = SC["brass_5"]
    return Image.fromarray(q, mode="RGBA")


def build_blight_drum(pal_nored, pal_nored_lab):
    """Frame 3: Cracked Blighted Freight Drum / Spore Cylinder (destructible, glowing violet cracks, ZERO scarf red!)."""
    hi = np.zeros((128, 128, 4), dtype=np.uint8)
    # Corroded slate/iron cylinder barrel body (grounded y=114)
    paint_shaded_poly(hi, [(28, 36), (100, 36), (104, 104), (24, 104)], IRON_RAMP[1:5], bevel=0.45)
    paint_shaded_ellipse(hi, 64, 104, 40, 12, IRON_RAMP[:4], dark_rim=0.25)
    # Bulging steel barrel ribs
    paint_shaded_capsule(hi, 26, 58, 102, 58, 4.0, RUST_RAMP[1:])
    paint_shaded_capsule(hi, 26, 82, 102, 82, 4.0, RUST_RAMP[1:])
    # Top rim & cracked open spore well
    paint_shaded_ellipse(hi, 64, 34, 36, 12, IRON_RAMP[2:], spec=0.35)
    paint_shaded_ellipse(hi, 64, 34, 24, 7.5, [SC["void"], SC["plum_0"], SC["violet_1"]], spec=0.0)
    # Glowing Blight spore cluster erupting out the top & split front fissure!
    paint_shaded_ellipse(hi, 66, 26, 14, 11, CONDUCTOR_BLIGHT[2:], spec=0.55)
    paint_shaded_ellipse(hi, 52, 30, 8, 7, CONDUCTOR_BLIGHT[3:], spec=0.5)
    # Diagonal glowing violet/magenta Blight fissure splitting barrel front (ZERO red!)
    cracks = [(56, 40, 72, 66), (72, 66, 58, 92), (72, 66, 88, 76)]
    for x0, y0, x1, y1 in cracks:
        paint_shaded_capsule(hi, x0, y0, x1, y1, 4.2, CONDUCTOR_BLIGHT[2:])
    paint_shaded_ellipse(hi, 70, 66, 7.5, 7.5, [SC["violet_2"], SC["mag_1"], SC["mag_2"], SC["mag_pale"]], spec=0.6)

    q = downscale_and_outline(hi, 32, 32, pal_nored, pal_nored_lab, add_outline=True, alpha_thresh=105)
    q[6, 16, :3] = SC["mag_pale"]
    q[16, 17, :3] = SC["mag_2"]
    q[17, 18, :3] = SC["amber_2"]
    q[20, 15, :3] = SC["mag_1"]
    return Image.fromarray(q, mode="RGBA")


def build_railyard_props(pal_clean, pal_clean_lab, pal_nored, pal_nored_lab):
    frames = [
        build_crossing_signal(False, pal_clean, pal_clean_lab),
        build_crossing_signal(True, pal_clean, pal_clean_lab),
        build_freight_crate(pal_clean, pal_clean_lab),
        build_blight_drum(pal_nored, pal_nored_lab),
    ]
    sheet = Image.new("RGBA", (128, 32), (0, 0, 0, 0))
    for i, fr in enumerate(frames):
        sheet.paste(fr, (i * 32, 0))
    out_path = os.path.join(OUT_DIR, "railyard_props.png")
    sheet.save(out_path, format="PNG")
    with open(os.path.join(OUT_DIR, "railyard_props.json"), "w") as f:
        json.dump({
            "frameWidth": 32, "frameHeight": 32, "columns": 4, "rows": 1,
            "frames": {
                "crossing_signal_off": 0,
                "crossing_signal_on": 1,
                "freight_crate": 2,
                "blight_drum": 3,
            },
        }, f, indent=2)
    print(f"[build_v3_m4_railyard] Saved {out_path} (128x32, 4 props @ 32x32)")
    return sheet, frames


# ═════════════════════════════════════════════════════════════════════════════
# 3. ZONE 2 ENEMY #1: STITCH-STALKER (384x64, 6x1 @ 64x64, footBaselineY=56)
# ═════════════════════════════════════════════════════════════════════════════
def draw_stitch_stalker(
    hi,
    cx=128.0,
    cy_body=166.0,
    crouch=0.0,
    lean_x=0.0,
    stride=0.0,
    arm_cock=0.0,
    lunge_stretch=0.0,
    eye_mode="idle",
    smear_mode=0,
):
    """
    Sculpt Stitch-Stalker at 4x (256x256 -> 64x64, feet grounded around hi y=222 -> y=56).
    Lean needle-limbed shadow-violet chitin ambush predator with cracked ivory mask (NO scarf red!).
    Wide angled arachnid/mantis reverse-jointed needle legs + twin scythe forearms facing forward-left.
    """
    by = cy_body + crouch
    bx = cx + lean_x
    foot_y = 222.0

    # ── 1. Wide Angled Reverse-Jointed Chitin Needle Legs (grounded at y=222) ──
    # Back-right far arachnid leg (bends wide right > then spikes down-inward)
    r_hip = (bx + 26, by + 2)
    r_knee = (bx + 58 + stride * 6 + lunge_stretch * 6, by - 26 + crouch * 0.25)
    r_foot = (cx + 42 + stride * 8 + lunge_stretch * 10, foot_y)
    paint_shaded_capsule(hi, r_hip[0], r_hip[1], r_knee[0], r_knee[1], 4.8, CHITIN_RAMP[:4])
    paint_shaded_capsule(hi, r_knee[0], r_knee[1], r_foot[0], r_foot[1], 3.2, CHITIN_RAMP[1:5])
    paint_shaded_ellipse(hi, r_knee[0], r_knee[1], 5.0, 5.0, CHITIN_RAMP[2:])

    # Mid-rear arachnid leg
    b_hip = (bx + 12, by + 6)
    b_knee = (bx + 36 - stride * 7 + lunge_stretch * 4, by - 16 + crouch * 0.25)
    b_foot = (cx + 20 - stride * 8 + lunge_stretch * 6, foot_y)
    paint_shaded_capsule(hi, b_hip[0], b_hip[1], b_knee[0], b_knee[1], 5.0, CHITIN_RAMP[1:5])
    paint_shaded_capsule(hi, b_knee[0], b_knee[1], b_foot[0], b_foot[1], 3.4, CHITIN_RAMP[2:])
    paint_shaded_ellipse(hi, b_knee[0], b_knee[1], 5.0, 5.0, CHITIN_RAMP[2:])

    # ── 2. Lean Shadow-Violet Chitin Thorax, Rib Spines & Tapered Tail ──
    tail_pts = [
        (bx + 22, by),
        (bx + 48, by - 16),
        (bx + 66 + lunge_stretch * 6, by - 34),
    ]
    for k in range(len(tail_pts) - 1):
        paint_shaded_capsule(hi, tail_pts[k][0], tail_pts[k][1], tail_pts[k + 1][0], tail_pts[k + 1][1], 7.2 - k * 2.5, CHITIN_RAMP[:5])
    # Sharp chitin dorsal spines
    for (sx, sy, dx, dy) in [(bx + 2, by - 14, 14, -24), (bx + 14, by - 12, 16, -22), (bx + 26, by - 8, 14, -18)]:
        paint_shaded_capsule(hi, sx, sy, sx + dx, sy + dy, 3.0, CHITIN_RAMP[2:])

    # Main angular hunched chitin carapace
    paint_shaded_poly(
        hi,
        [(bx - 18, by - 12), (bx + 18, by - 16), (bx + 36, by - 2), (bx + 20, by + 16), (bx - 14, by + 14)],
        CHITIN_RAMP,
        bevel=0.45,
    )
    # Glowing violet Blight suture lines along carapace ribs
    paint_shaded_capsule(hi, bx - 6, by - 6, bx + 16, by + 6, 2.5, CONDUCTOR_BLIGHT[2:5])
    paint_shaded_capsule(hi, bx + 4, by - 10, bx + 24, by, 2.2, CONDUCTOR_BLIGHT[2:5])

    # ── 3. Front Wide Angled Arachnid/Mantis Needle Legs (grounded at y=222) ──
    # Far front leg (bends wide left < then angles inward to claw foot)
    ff_hip = (bx - 12, by + 4)
    ff_knee = (bx - 42 - stride * 6 - lunge_stretch * 8, by - 20 + crouch * 0.25)
    ff_foot = (cx - 26 - stride * 8 - lunge_stretch * 12, foot_y)
    paint_shaded_capsule(hi, ff_hip[0], ff_hip[1], ff_knee[0], ff_knee[1], 4.8, CHITIN_RAMP[1:5])
    paint_shaded_capsule(hi, ff_knee[0], ff_knee[1], ff_foot[0], ff_foot[1], 3.2, CHITIN_RAMP[2:])
    paint_shaded_ellipse(hi, ff_knee[0], ff_knee[1], 5.0, 5.0, CHITIN_RAMP[2:])

    # Near front leg (distinct < knee joint)
    nf_hip = (bx - 2, by + 8)
    nf_knee = (bx - 24 + stride * 6 - lunge_stretch * 6, by - 8 + crouch * 0.2)
    nf_foot = (cx - 6 + stride * 7 - lunge_stretch * 8, foot_y)
    paint_shaded_capsule(hi, nf_hip[0], nf_hip[1], nf_knee[0], nf_knee[1], 5.0, CHITIN_RAMP[1:])
    paint_shaded_capsule(hi, nf_knee[0], nf_knee[1], nf_foot[0], nf_foot[1], 3.4, CHITIN_RAMP[2:])
    paint_shaded_ellipse(hi, nf_knee[0], nf_knee[1], 4.8, 4.8, CHITIN_RAMP[2:])

    # ── 4. Cracked Ivory Porcelain Mask Head ──
    hx = bx - 24 - lunge_stretch * 10
    hy = by - 12 + crouch * 0.2
    # Shadow-violet chitin hood & jagged collar spikes
    paint_shaded_ellipse(hi, hx + 7, hy - 2, 17.5, 17.0, CHITIN_RAMP[:4], dark_rim=0.25)
    paint_shaded_capsule(hi, hx + 8, hy - 14, hx + 18, hy - 28, 3.2, CHITIN_RAMP[2:])
    # Angular cracked ivory mask facing forward-left
    paint_shaded_poly(
        hi,
        [(hx - 15, hy - 15), (hx + 7, hy - 19), (hx + 12, hy + 4), (hx - 6, hy + 20), (hx - 19, hy + 4)],
        IVORY_MASK_RAMP,
        bevel=0.46,
    )
    # Jagged suture crack + tiny horizontal stitch notches across mask!
    paint_shaded_capsule(hi, hx - 7, hy - 15, hx - 2, hy + 4, 1.8, [SC["outline"], SC["slate_0"]])
    paint_shaded_capsule(hi, hx - 10, hy - 8, hx - 2, hy - 7, 1.4, [SC["outline"]])
    paint_shaded_capsule(hi, hx - 8, hy - 1, hx, hy, 1.4, [SC["outline"]])
    # Piercing Amber Needle-Eye (+ pale cyan telegraph glint!)
    eye_x, eye_y = hx - 9, hy - 2
    paint_shaded_ellipse(hi, eye_x, eye_y, 5.2, 3.4, [SC["void"], SC["outline"]], spec=0.0)
    if eye_mode == "telegraph":
        paint_shaded_ellipse(hi, eye_x, eye_y, 5.5, 4.0, AMBER_RAMP[2:], spec=0.75, dark_rim=0.0)
        paint_shaded_poly(hi, [(eye_x, eye_y - 14), (eye_x + 3.5, eye_y), (eye_x, eye_y + 14), (eye_x - 3.5, eye_y)], [SC["teal_4"], SC["teal_6"], SC["white"]], bevel=0.5)
        paint_shaded_poly(hi, [(eye_x - 14, eye_y), (eye_x, eye_y - 3.5), (eye_x + 14, eye_y), (eye_x, eye_y + 3.5)], [SC["teal_4"], SC["teal_6"], SC["white"]], bevel=0.5)
    else:
        paint_shaded_ellipse(hi, eye_x, eye_y, 4.2, 2.8, AMBER_RAMP[1:5], spec=0.65, dark_rim=0.0)

    # ── 5. Twin Curved Needle-Scythe Forearms ──
    if smear_mode == 1:
        # Hyper-velocity dash lunge + crisp amethyst/ice-blue crescent slash streak!
        sh_x, sh_y = bx - 12, by + 2
        el_x, el_y = bx - 40, by + 4
        tip_x, tip_y = bx - 78, by - 4
        paint_shaded_capsule(hi, sh_x, sh_y, el_x, el_y, 5.0, CHITIN_RAMP[1:])
        paint_shaded_capsule(hi, el_x, el_y, tip_x, tip_y, 3.4, IVORY_MASK_RAMP[1:5])
        arc_pts = [(tip_x + 20, tip_y - 38), (tip_x - 14, tip_y - 18), (tip_x - 22, tip_y + 14), (tip_x + 8, tip_y + 40), (tip_x - 6, tip_y + 10), (tip_x + 4, tip_y - 16)]
        paint_shaded_poly(hi, arc_pts, SLASH_ICE_RAMP, bevel=0.5)
        paint_shaded_capsule(hi, tip_x - 14, tip_y - 16, tip_x - 18, tip_y + 12, 3.0, [SC["teal_5"], SC["white"]])
    elif smear_mode == 2:
        # Follow-through wide scythe extension
        paint_shaded_capsule(hi, bx - 10, by + 2, bx - 46, by + 16, 4.8, CHITIN_RAMP[1:])
        paint_shaded_capsule(hi, bx - 46, by + 16, bx - 74, by + 4, 3.2, IVORY_MASK_RAMP[1:5])
        paint_shaded_capsule(hi, bx + 4, by + 6, bx - 24, by + 28, 4.2, CHITIN_RAMP[:5])
        paint_shaded_capsule(hi, bx - 24, by + 28, bx - 48, by + 22, 3.0, IVORY_MASK_RAMP[1:5])
        paint_shaded_capsule(hi, bx - 72, by, bx - 44, by - 18, 2.8, [SC["violet_2"], SC["teal_4"]])
    else:
        sh_x, sh_y = bx - 8, by + 4
        el_x = bx - 20 + arm_cock * 26
        el_y = by + 22 - arm_cock * 12
        tip_x = el_x - 28 + arm_cock * 14
        tip_y = el_y + 6 - arm_cock * 22
        paint_shaded_capsule(hi, sh_x, sh_y, el_x, el_y, 4.8, CHITIN_RAMP[1:])
        paint_shaded_capsule(hi, el_x, el_y, tip_x, tip_y, 3.2, IVORY_MASK_RAMP[1:5])
        paint_shaded_capsule(hi, bx - 4, by + 2, bx - 30 + arm_cock * 18, by + 8 - arm_cock * 10, 4.2, CHITIN_RAMP[:5])
        paint_shaded_capsule(hi, bx - 30 + arm_cock * 18, by + 8 - arm_cock * 10, bx - 54 + arm_cock * 14, by + 16 - arm_cock * 18, 2.8, IVORY_MASK_RAMP[1:5])


def build_stitch_stalker(pal_nored, pal_nored_lab):
    """Build `stitch_stalker.png` (384x64, 6x1 @ 64x64, footBaselineY=56, ZERO scarf red)."""
    specs = [
        # (cx, crouch, lean_x, stride, arm_cock, lunge_stretch, eye_mode, smear_mode)
        (128.0,  0.0,  0.0,  1.0, 0.0, 0.0, "idle",      0),  # 0: crouch/prowl A
        (128.0,  3.5,  0.0, -1.0, 0.1, 0.0, "idle",      0),  # 1: crouch/prowl B
        (132.0,  6.0,  6.0,  0.4, 0.9, 0.0, "telegraph", 0),  # 2: deep coiled telegraph w/ amber+cyan glint
        (146.0,  5.0, -6.0,  1.1, 0.0, 0.9, "idle",      1),  # 3: hyper-velocity dash_lunge + amethyst/ice streak
        (138.0,  4.0, -4.0,  0.8, 0.0, 0.4, "idle",      2),  # 4: follow-through claw-extension
        (130.0,  0.0,  2.0, -0.4, 0.2, 0.0, "idle",      0),  # 5: recovery/recoil
    ]
    frames = []
    for fi, (cx, crouch, lx, stride, cock, lunge, emode, smode) in enumerate(specs):
        hi = np.zeros((256, 256, 4), dtype=np.uint8)
        draw_stitch_stalker(
            hi, cx=cx, crouch=crouch, lean_x=lx, stride=stride,
            arm_cock=cock, lunge_stretch=lunge, eye_mode=emode, smear_mode=smode,
        )
        q = downscale_and_outline(hi, 64, 64, pal_nored, pal_nored_lab, add_outline=True, alpha_thresh=105)
        if fi == 2:
            ex = int(round((cx + lx - 33) / 4))
            ey = int(round((166 + crouch - 14) / 4))
            q[ey, ex, :3] = SC["amber_2"]
            q[ey - 1, ex - 1, :3] = SC["teal_5"]
        elif fi == 3:
            q[36, 13, :3] = SC["white"]
            q[39, 12, :3] = SC["teal_5"]
        frames.append(Image.fromarray(q, mode="RGBA"))

    sheet = Image.new("RGBA", (384, 64), (0, 0, 0, 0))
    for i, fr in enumerate(frames):
        sheet.paste(fr, (i * 64, 0))
    out_path = os.path.join(OUT_DIR, "stitch_stalker.png")
    sheet.save(out_path, format="PNG")
    with open(os.path.join(OUT_DIR, "stitch_stalker.json"), "w") as f:
        json.dump({
            "frameWidth": 64, "frameHeight": 64, "columns": 6, "rows": 1, "footBaselineY": 56,
            "anims": {
                "prowl":      {"start": 0, "end": 1, "frameRate": 6, "repeat": -1},
                "telegraph":  {"start": 2, "end": 2, "frameRate": 6, "repeat": 0},
                "dash_lunge": {"start": 3, "end": 3, "frameRate": 12, "repeat": 0},
                "follow":     {"start": 4, "end": 4, "frameRate": 10, "repeat": 0},
                "recover":    {"start": 5, "end": 5, "frameRate": 6, "repeat": 0},
            },
        }, f, indent=2)
    print(f"[build_v3_m4_railyard] Saved {out_path} (384x64, 6 frames @ 64x64)")
    return sheet, frames


# ═════════════════════════════════════════════════════════════════════════════
# 4. ZONE 2 ENEMY #2: SIGNAL-ALPHA V3 (384x64, 6x1 @ 64x64, footBaselineY=58)
# ═════════════════════════════════════════════════════════════════════════════
def draw_signal_alpha(
    hi,
    cx=128.0,
    bob_y=0.0,
    lean_x=0.0,
    lstep=0.0,
    rstep=0.0,
    arm_mode="stride",
    horn_charge=0.0,
    pulse_ring=False,
    stagger=False,
):
    """
    Sculpt Towering Armored Echo-Mind Commander Signal-Alpha (~50px tall -> hi y=32..232).
    Brass-cracked shoulder pauldrons + dual branching violet/magenta signal-horns (NO scarf red!).
    """
    ty = bob_y + (10.0 if stagger else 0.0)
    tx = cx + lean_x
    foot_y = 230.0

    # ── 1. Heavy Armored Greaves & Grounded Boots (y=230 -> y=58) ──
    lx = cx - 20 + lean_x * 0.3 + lstep * 6
    rx = cx + 20 + lean_x * 0.3 + rstep * 6
    ly_f = foot_y - max(0.0, -lstep) * 3.0
    ry_f = foot_y - max(0.0, -rstep) * 3.0
    paint_shaded_capsule(hi, tx - 16, 162 + ty, lx, ly_f - 10, 10.5, CHITIN_RAMP[:5])
    paint_shaded_capsule(hi, tx + 16, 162 + ty, rx, ry_f - 10, 10.5, CHITIN_RAMP[:5])
    # Brass-rimmed knee plates
    paint_shaded_ellipse(hi, (tx - 16 + lx) * 0.5, 194 + ty * 0.5, 9.5, 7.5, CONDUCTOR_BRASS[:5])
    paint_shaded_ellipse(hi, (tx + 16 + rx) * 0.5, 194 + ty * 0.5, 9.5, 7.5, CONDUCTOR_BRASS[:5])
    paint_shaded_ellipse(hi, lx - 1, ly_f, 14.0, 7.5, CONDUCTOR_ARMOR[:5], dark_rim=0.25)
    paint_shaded_ellipse(hi, rx + 1, ry_f, 14.0, 7.5, CONDUCTOR_ARMOR[:5], dark_rim=0.25)

    # ── 2. Command Pulse Concentric Cyan/Violet Shockwave Ring (Frame 4) ──
    if pulse_ring:
        paint_shaded_ellipse(hi, cx, 218, 92, 16, [SC["violet_1"], SC["mag_1"], SC["teal_4"], SC["teal_6"]], spec=0.55, dark_rim=0.0)
        paint_shaded_ellipse(hi, cx, 218, 62, 10, [SC["void"], SC["plum_0"], SC["violet_0"]], spec=0.0, dark_rim=0.0)
        # Re-draw front boots slightly over inner ring center so commander sits inside the wave
        paint_shaded_ellipse(hi, lx - 1, ly_f, 13.0, 7.0, CONDUCTOR_ARMOR[:5])
        paint_shaded_ellipse(hi, rx + 1, ry_f, 13.0, 7.0, CONDUCTOR_ARMOR[:5])

    # ── 3. Angular V-Tapered Echo-Mind Armored Torso & Tassets (NO round snowman chest!) ──
    # Dark obsidian-violet armored tassets / waist plates w/ brass trim
    paint_shaded_poly(
        hi,
        [(tx - 24, 142 + ty), (tx + 24, 142 + ty), (tx + 30, 174 + ty), (tx + 6, 168 + ty), (tx - 6, 168 + ty), (tx - 30, 174 + ty)],
        CHITIN_RAMP[:5], bevel=0.42,
    )
    paint_shaded_poly(
        hi,
        [(tx - 20, 142 + ty), (tx + 20, 142 + ty), (tx + 14, 160 + ty), (tx - 14, 160 + ty)],
        CONDUCTOR_BRASS[:4], bevel=0.38,
    )
    # Angular faceted V-shaped Echo-Mind chestplate
    paint_shaded_poly(
        hi,
        [(tx - 40, 96 + ty), (tx + 40, 96 + ty), (tx + 28, 144 + ty), (tx, 152 + ty), (tx - 28, 144 + ty)],
        CHITIN_RAMP[1:], bevel=0.48,
    )
    # High armored gorget collar + violet/magenta Echo-Mind chest rune fissure
    paint_shaded_poly(
        hi,
        [(tx - 22, 86 + ty), (tx + 22, 86 + ty), (tx + 16, 102 + ty), (tx - 16, 102 + ty)],
        CONDUCTOR_ARMOR[1:], bevel=0.40,
    )
    paint_shaded_poly(
        hi,
        [(tx - 11, 106 + ty), (tx + 11, 106 + ty), (tx + 14, 124 + ty), (tx, 138 + ty), (tx - 14, 124 + ty)],
        [SC["void"], SC["plum_0"]], bevel=0.15,
    )
    paint_shaded_ellipse(hi, tx, 120 + ty, 8.0, 9.5, SIGNAL_HORN_RAMP[2:], spec=0.68, dark_rim=0.0)

    # ── 4. Jagged Brass-Cracked Shoulder Pauldrons! ──
    for side in (-1, 1):
        px, py = tx + side * 40, 98 + ty
        # Layered jagged pauldrons + spiked outer shoulder horn
        paint_shaded_poly(
            hi,
            [(px - side * 14, py - 14), (px + side * 18, py - 18), (px + side * 24, py + 4), (px + side * 10, py + 16), (px - side * 14, py + 10)],
            CHITIN_RAMP[1:], bevel=0.44,
        )
        paint_shaded_poly(
            hi,
            [(px - side * 8, py - 10), (px + side * 14, py - 12), (px + side * 16, py + 2), (px - side * 8, py + 6)],
            CONDUCTOR_BRASS[1:], bevel=0.42,
        )
        paint_shaded_capsule(hi, px + side * 14, py - 12, px + side * 26, py - 24, 3.2, CHITIN_RAMP[2:])
        # Glowing violet energy crack splitting the brass pauldron!
        paint_shaded_capsule(hi, px - side * 5, py - 8, px + side * 10, py + 5, 2.2, SIGNAL_HORN_RAMP[3:])

    # ── 5. Angular Echo-Mind Helm & Dual Branching Violet/Magenta Signal-Horns ──
    hx, hy = tx, 76 + ty
    for side in (-1, 1):
        paint_shaded_capsule(hi, hx + side * 11, hy - 8, hx + side * 28, hy - 34, 4.8, SIGNAL_HORN_RAMP[1:6])
        paint_shaded_capsule(hi, hx + side * 28, hy - 34, hx + side * 34, hy - 50, 3.2, SIGNAL_HORN_RAMP[2:])
        paint_shaded_capsule(hi, hx + side * 23, hy - 26, hx + side * 14, hy - 44, 2.8, SIGNAL_HORN_RAMP[3:])

    # Angular horned helm crown & tapered visor jaw
    paint_shaded_poly(
        hi,
        [(hx - 16, hy - 14), (hx + 16, hy - 14), (hx + 19, hy + 4), (hx + 8, hy + 18), (hx - 8, hy + 18), (hx - 19, hy + 4)],
        CHITIN_RAMP[1:], bevel=0.46,
    )
    paint_shaded_poly(
        hi,
        [(hx - 13, hy - 4), (hx + 13, hy - 4), (hx + 10, hy + 8), (hx - 10, hy + 8)],
        [SC["void"], SC["outline"]], bevel=0.1,
    )
    eye_ramp = [SC["amber_0"], SC["amber_1"]] if stagger else AMBER_RAMP[2:]
    paint_shaded_ellipse(hi, hx - 5, hy + 1, 3.4, 2.2, eye_ramp, spec=0.6, dark_rim=0.0)
    paint_shaded_ellipse(hi, hx + 5, hy + 1, 3.4, 2.2, eye_ramp, spec=0.6, dark_rim=0.0)

    if horn_charge > 0.0:
        rad = 10.0 + horn_charge * 8.0
        paint_shaded_ellipse(hi, hx, hy - 38, rad, rad, SIGNAL_HORN_RAMP[3:], spec=0.65, dark_rim=0.0)
        paint_shaded_ellipse(hi, hx, hy - 38, rad * 0.55, rad * 0.55, AMBER_RAMP[2:], spec=0.75, dark_rim=0.0)

    # ── 6. Arms & Echo-Mind Resonance Halberd / Command Staff ──
    if arm_mode == "stride":
        paint_shaded_capsule(hi, tx - 42, 112 + ty, tx - 52, 146 + ty - lstep * 4, 9.0, CHITIN_RAMP[1:5])
        paint_shaded_ellipse(hi, tx - 52, 152 + ty - lstep * 4, 10.5, 9.5, CONDUCTOR_BRASS[:5])
        paint_shaded_capsule(hi, tx + 42, 112 + ty, tx + 54, 142 + ty - rstep * 4, 9.0, CHITIN_RAMP[1:5])
        paint_shaded_ellipse(hi, tx + 54, 148 + ty - rstep * 4, 11.0, 10.0, CONDUCTOR_BRASS[:5])
        # Diagonal Echo-Mind resonance staff held in right gauntlet
        paint_shaded_capsule(hi, tx + 48, 102 + ty - rstep * 4, tx + 62, 194 + ty - rstep * 4, 3.8, CONDUCTOR_BRASS[1:])
        paint_shaded_poly(hi, [(tx + 46, 86 + ty - rstep * 4), (tx + 54, 104 + ty - rstep * 4), (tx + 40, 104 + ty - rstep * 4)], SIGNAL_HORN_RAMP[3:], bevel=0.5)
    elif arm_mode == "windup":
        for side in (-1, 1):
            paint_shaded_capsule(hi, tx + side * 40, 104 + ty, tx + side * 56, 70 + ty, 9.0, CHITIN_RAMP[1:5])
            paint_shaded_ellipse(hi, tx + side * 54, 62 + ty, 11.0, 10.5, CONDUCTOR_BRASS[1:])
            paint_shaded_ellipse(hi, tx + side * 54, 56 + ty, 7.0, 7.0, SIGNAL_HORN_RAMP[3:], spec=0.65)
        # Raised diagonal resonance staff behind right gauntlet
        paint_shaded_capsule(hi, tx + 54, 62 + ty, tx + 74, 126 + ty, 3.6, CONDUCTOR_BRASS[1:])
    elif arm_mode == "slam":
        paint_shaded_capsule(hi, tx - 40, 110 + ty, tx - 52, 160 + ty, 9.0, CHITIN_RAMP[1:5])
        paint_shaded_ellipse(hi, tx - 50, 168 + ty, 10.5, 10.0, CONDUCTOR_BRASS[:5])
        paint_shaded_capsule(hi, tx + 38, 110 + ty, tx + 34, 174 + ty, 9.5, CHITIN_RAMP[1:5])
        paint_shaded_ellipse(hi, tx + 32, 186 + ty, 12.5, 10.5, CONDUCTOR_BRASS[1:])
        paint_shaded_capsule(hi, tx + 32, 134 + ty, tx + 32, 204 + ty, 4.0, CONDUCTOR_BRASS[1:])
        paint_shaded_ellipse(hi, tx + 32, 200 + ty, 14.0, 8.0, [SC["teal_4"], SC["teal_6"], SC["white"]], spec=0.7, dark_rim=0.0)
    else:  # stagger
        paint_shaded_capsule(hi, tx - 40, 112 + ty, tx - 58, 142 + ty, 8.5, CHITIN_RAMP[1:5])
        paint_shaded_ellipse(hi, tx - 60, 148 + ty, 10.0, 9.0, CONDUCTOR_BRASS[:4])
        paint_shaded_capsule(hi, tx + 40, 112 + ty, tx + 56, 152 + ty, 8.5, CHITIN_RAMP[1:5])
        paint_shaded_ellipse(hi, tx + 56, 160 + ty, 10.0, 9.0, CONDUCTOR_BRASS[:4])


def build_signal_alpha_v3(pal_nored, pal_nored_lab):
    """Build `signal_alpha_v3.png` (384x64, 6x1 @ 64x64, footBaselineY=58, ZERO scarf red)."""
    specs = [
        # (bob_y, lean_x, lstep, rstep, arm_mode, horn_charge, pulse_ring, stagger)
        (0.0,  0.0, -1.2,  1.2, "stride", 0.0, False, False),  # 0: heavy command stride A
        (-2.0, 1.0,  1.2, -1.2, "stride", 0.0, False, False),  # 1: heavy command stride B
        (-2.0, 0.0,  0.0,  0.0, "windup", 0.5, False, False),  # 2: pulse_windup A
        (-4.0, 0.0,  0.0,  0.0, "windup", 1.1, False, False),  # 3: pulse_windup B peak flare
        (8.0,  0.0, -0.4,  0.4, "slam",   0.3, True,  False),  # 4: command_pulse downward slam + cyan/violet ring
        (4.0,  4.0, -0.8,  0.6, "stagger",0.0, False, True),   # 5: stagger/recover
    ]
    frames = []
    for fi, (bob, lx, ls, rs, amode, hchg, pring, stag) in enumerate(specs):
        hi = np.zeros((256, 256, 4), dtype=np.uint8)
        draw_signal_alpha(
            hi, cx=128.0, bob_y=bob, lean_x=lx, lstep=ls, rstep=rs,
            arm_mode=amode, horn_charge=hchg, pulse_ring=pring, stagger=stag,
        )
        q = downscale_and_outline(hi, 64, 64, pal_nored, pal_nored_lab, add_outline=True, alpha_thresh=105)
        # Crisp 1px visor & horn-crown highlights
        if fi in (2, 3):
            q[10 + (0 if fi == 3 else 1), 31:33, :3] = SC["cream"] if fi == 3 else SC["amber_2"]
        if fi == 4:
            q[54, 16:48, :3] = np.where(q[54, 16:48, 3:4] > 0, SC["teal_5"], q[54, 16:48, :3])
            q[54, 28:36, :3] = SC["white"]
        frames.append(Image.fromarray(q, mode="RGBA"))

    sheet = Image.new("RGBA", (384, 64), (0, 0, 0, 0))
    for i, fr in enumerate(frames):
        sheet.paste(fr, (i * 64, 0))
    out_path = os.path.join(OUT_DIR, "signal_alpha_v3.png")
    sheet.save(out_path, format="PNG")
    with open(os.path.join(OUT_DIR, "signal_alpha_v3.json"), "w") as f:
        json.dump({
            "frameWidth": 64, "frameHeight": 64, "columns": 6, "rows": 1, "footBaselineY": 58,
            "anims": {
                "stride":        {"start": 0, "end": 1, "frameRate": 5, "repeat": -1},
                "pulse_windup":  {"start": 2, "end": 3, "frameRate": 6, "repeat": 0},
                "command_pulse": {"start": 4, "end": 4, "frameRate": 10, "repeat": 0},
                "stagger":       {"start": 5, "end": 5, "frameRate": 5, "repeat": 0},
            },
        }, f, indent=2)
    print(f"[build_v3_m4_railyard] Saved {out_path} (384x64, 6 frames @ 64x64)")
    return sheet, frames


# ═════════════════════════════════════════════════════════════════════════════
# 5. QA FRAME EXPORT & PROOF CARDS
# ═════════════════════════════════════════════════════════════════════════════
def export_qa_frames(prop_frames, stalker_frames, alpha_frames):
    if os.path.exists(FRAMES_ROOT):
        shutil.rmtree(FRAMES_ROOT)

    def save_set(name, rows_dict):
        for rname, imgs in rows_dict.items():
            d = os.path.join(FRAMES_ROOT, name, rname)
            os.makedirs(d, exist_ok=True)
            for i, im in enumerate(imgs):
                im.save(os.path.join(d, f"frame_{i:02d}.png"), format="PNG")

    save_set("railyard_props", {"props": prop_frames})
    save_set("stitch_stalker", {"combat": stalker_frames})
    save_set("signal_alpha_v3", {"combat": alpha_frames})
    print(f"[build_v3_m4_railyard] Exported QA frames to {FRAMES_ROOT}")


def build_proof_cards(ext_tileset, prop_sheet, prop_frames, stalker_sheet, stalker_frames, alpha_sheet, alpha_frames):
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

    # ── 1. 3x Contact Sheet + Zone 2 Sunken Rail Yard Diorama @ 2x (`railyard_contact_sheet.png`) ──
    cw, ch = 1220, 1280
    contact = Image.new("RGBA", (cw, ch), SC["void"] + (255,))
    dr = ImageDraw.Draw(contact)

    def panel(x, y, w, h, title):
        dr.rectangle([x, y, x + w, y + h], fill=SC["slate_1"] + (255,), outline=SC["brass_3"] + (255,), width=2)
        dr.rectangle([x + 2, y + 2, x + w - 2, y + 22], fill=SC["slate_0"] + (255,))
        dr.text((x + 10, y + 6), title, fill=SC["cream"] + (255,))

    # Panel 1: 1px Extruded Rail Yard Tileset @ 2x (544x272)
    panel(16, 16, 580, 344, "1. world_tileset_railyard_extruded.png (272x136 @ 2x, 8x4 @ 32x32, margin=1, spacing=2)")
    contact.alpha_composite(ext_tileset.resize((544, 272), Image.Resampling.NEAREST), (34, 42))
    dr.text((34, 322), "R0: Ballast/Viaduct/Sleepers/Puddle/Grate  R1: Flooded Water/Rails/Bridge  R2: Boxcars/Gantry  R3: Barriers/Arch", fill=SC["teal_5"] + (255,))

    # Panel 2: Rail Yard Props @ 3x + Scale Cohesion vs Weaver & Zone 1 Enemies
    panel(612, 16, 592, 344, "2. railyard_props.png (128x32 @ 3x) & Scale Cohesion vs Weaver / Lunger / Brute")
    contact.alpha_composite(prop_sheet.resize((384, 96), Image.Resampling.NEAREST), (640, 48))
    dr.text((642, 152), "0:SignalOff  1:SignalOn   2:Crate      3:BlightDrum", fill=SC["amber_2"] + (255,))
    dr.line([(624, 174), (1188, 174)], fill=SC["stone_1"] + (255,), width=2)
    if weaver_im:
        contact.alpha_composite(weaver_im.resize((128, 128), Image.Resampling.NEAREST), (626, 190))
        dr.text((656, 322), "Weaver (2x)", fill=SC["cream"] + (255,))
    if lunger_im:
        contact.alpha_composite(lunger_im.resize((128, 128), Image.Resampling.NEAREST), (746, 190))
        dr.text((770, 322), "Lunger (2x)", fill=SC["teal_5"] + (255,))
    contact.alpha_composite(stalker_frames[0].resize((128, 128), Image.Resampling.NEAREST), (866, 190))
    dr.text((884, 322), "Stalker (2x)", fill=SC["amber_2"] + (255,))
    if brute_im:
        contact.alpha_composite(brute_im.resize((128, 128), Image.Resampling.NEAREST), (980, 190))
        dr.text((1008, 322), "Brute (2x)", fill=SC["teal_5"] + (255,))
    contact.alpha_composite(alpha_frames[0].resize((128, 128), Image.Resampling.NEAREST), (1080, 190))
    dr.text((1090, 322), "SigAlpha (2x)", fill=SC["amber_2"] + (255,))

    # Panel 3: Stitch-Stalker (384x64 @ 3x)
    panel(16, 376, 1188, 232, "3. stitch_stalker.png (384x64 @ 3x, 6x1 @ 64x64, y=56) - ZERO Scarf Red")
    ox, oy = 34, 404
    for c in range(6):
        cx0 = ox + c * 192
        dr.rectangle([cx0, oy, cx0 + 191, oy + 191], outline=SC["slate_3"] + (255,))
        dr.line([(cx0 + 4, oy + 56 * 3), (cx0 + 188, oy + 56 * 3)], fill=SC["teal_1"] + (255,))
    contact.alpha_composite(stalker_sheet.resize((1152, 192), Image.Resampling.NEAREST), (ox, oy))

    # Panel 4: Signal-Alpha v3 (384x64 @ 3x)
    panel(16, 624, 1188, 232, "4. signal_alpha_v3.png (384x64 @ 3x, 6x1 @ 64x64, y=58) - ZERO Scarf Red")
    oy2 = 652
    for c in range(6):
        cx0 = ox + c * 192
        dr.rectangle([cx0, oy2, cx0 + 191, oy2 + 191], outline=SC["slate_3"] + (255,))
        dr.line([(cx0 + 4, oy2 + 58 * 3), (cx0 + 188, oy2 + 58 * 3)], fill=SC["teal_1"] + (255,))
    contact.alpha_composite(alpha_sheet.resize((1152, 192), Image.Resampling.NEAREST), (ox, oy2))

    # Panel 5: Zone 2 Sunken Rail Yard Viaduct Diorama @ 2x (18x5 tiles = 1152x320)
    panel(16, 872, 1188, 390, "5. ZONE 2 SUNKEN RAIL YARD VIADUCT DIORAMA @ 2x (world_tileset_railyard_extruded + railyard_props + Zone 2 Enemies + Weaver)")
    gw, gh = 18, 5
    dio = Image.new("RGBA", (gw * 32, gh * 32), SC["void"] + (255,))
    for ty in range(gh):
        for tx in range(gw):
            if ty == 0:
                tid = 20 if tx in (4, 13) else 16
            elif ty == 1:
                if tx in (4, 13):
                    dio.alpha_composite(get_ext_tile(17), (tx * 32, ty * 32))
                    tid = 21
                elif tx == 8:
                    tid = 26  # Closed rail barrier
                elif tx == 15:
                    tid = 28  # Viaduct arch portal
                elif tx in (2, 11):
                    tid = 31  # Yard signpost plaque
                elif tx in (6, 7):
                    tid = 18  # Ochre cargo boxcar wall
                elif tx in (9, 10):
                    tid = 19  # Blighted concrete retaining wall
                else:
                    tid = 17  # Teal corrugated cargo wall
            elif ty == 2:
                if tx in (1, 16):
                    tid = 6   # Iron grate
                elif tx in (9, 10):
                    tid = 5   # Blight-veined ballast
                elif tx == 5:
                    tid = 3   # Rain puddle
                elif tx == 12:
                    tid = 25  # Electrified rail conduit strip
                elif tx in (6, 7):
                    tid = 2   # Weathered timber sleepers
                else:
                    tid = 1 if (tx % 3 == 0) else 0  # Rusted viaduct steel / ballast asphalt
            elif ty == 3:
                tid = 7 if tx not in (14, 15) else 4  # Caution viaduct edge / mossy concrete
            else:
                if tx in (7, 8):
                    tid = 14  # Extendable Rail Bridge spanning flooded trench!
                elif tx in (0, 1, 2, 15, 16, 17):
                    tid = 10  # Horizontal steel rail track
                else:
                    tid = 9 if tx in (3, 11) else 8  # Flooded green-slate rail water
            dio.alpha_composite(get_ext_tile(tid), (tx * 32, ty * 32))
            if ty == 2:
                dio.alpha_composite(get_ext_tile(22), (tx * 32, ty * 32))

    # Decals & props & actors
    dio.alpha_composite(get_ext_tile(24), (10 * 32, 3 * 32))  # Blight spore-vein decal
    dio.alpha_composite(get_ext_tile(29), (6 * 32, 2 * 32))   # Gravel cracks
    dio.alpha_composite(get_ext_tile(30), (14 * 32, 2 * 32))  # Moss weeds
    dio.alpha_composite(prop_frames[0], (3 * 32, 2 * 32 - 4))   # Crossing signal off
    dio.alpha_composite(prop_frames[1], (5 * 32, 2 * 32 - 4))   # Crossing signal on!
    dio.alpha_composite(prop_frames[2], (7 * 32, 2 * 32 + 2))   # Freight crate
    dio.alpha_composite(prop_frames[3], (12 * 32, 2 * 32 + 2))  # Blighted freight drum
    if weaver_im:
        dio.alpha_composite(weaver_im, (4 * 32 + 4, 2 * 32 - 2))
    dio.alpha_composite(stalker_frames[2], (9 * 32, 2 * 32 - 6))
    dio.alpha_composite(alpha_frames[3], (11 * 32 + 8, 2 * 32 - 12))

    contact.alpha_composite(dio.resize((gw * 64, gh * 64), Image.Resampling.NEAREST), (34, 916))
    contact.save(os.path.join(PROOF_DIR, "railyard_contact_sheet.png"), format="PNG")

    # ── 2. Live Animated 3x Showcase GIF (`zone2_enemies_showcase.gif`) ──
    pw, ph = 820, 340
    base_bg = Image.new("RGBA", (pw, ph), SC["slate_1"] + (255,))
    t0_2x = get_ext_tile(0).resize((64, 64), Image.Resampling.NEAREST)
    t5_2x = get_ext_tile(5).resize((64, 64), Image.Resampling.NEAREST)
    t7_2x = get_ext_tile(7).resize((64, 64), Image.Resampling.NEAREST)
    t10_2x = get_ext_tile(10).resize((64, 64), Image.Resampling.NEAREST)
    for ty in range(0, ph, 64):
        for tx in range(0, pw, 64):
            if ty >= 256:
                pick = t10_2x
            elif ty >= 192:
                pick = t7_2x
            else:
                pick = t5_2x if ((tx // 64) in (3, 4, 7, 8)) else t0_2x
            base_bg.alpha_composite(pick, (tx, ty))
    base_bg = Image.alpha_composite(base_bg, Image.new("RGBA", (pw, ph), (11, 10, 16, 72)))

    bd = ImageDraw.Draw(base_bg)
    bd.rectangle([0, 0, pw - 1, 24], fill=SC["void"] + (255,))
    bd.text((12, 6), "V3-ART-09 PART 1: STITCH-STALKER, SIGNAL-ALPHA V3 & RAIL YARD PROPS (3x Live Animation)", fill=SC["cream"] + (255,))
    bd.text((48, 244), "Stitch-Stalker (6f)", fill=SC["amber_2"] + (255,))
    bd.text((284, 244), "Signal-Alpha v3 (6f)", fill=SC["amber_2"] + (255,))
    bd.text((572, 244), "Rail Yard Props (3x)", fill=SC["teal_5"] + (255,))

    base_bg.alpha_composite(prop_frames[2].resize((96, 96), Image.Resampling.NEAREST), (550, 144))
    base_bg.alpha_composite(prop_frames[3].resize((96, 96), Image.Resampling.NEAREST), (674, 144))

    gif_frames = []
    for tick in range(12):
        fr = base_bg.copy()
        fd = ImageDraw.Draw(fr)
        for (sx, sy) in [(112, 218), (348, 224)]:
            fd.ellipse([sx - 40, sy - 9, sx + 40, sy + 9], fill=(11, 10, 16, 145))

        f_st = stalker_frames[tick % 6]
        f_sa = alpha_frames[tick % 6]
        sw_on = 1 if (tick % 6) >= 3 else 0

        fr.alpha_composite(f_st.resize((192, 192), Image.Resampling.NEAREST), (16, 46))
        fr.alpha_composite(f_sa.resize((192, 192), Image.Resampling.NEAREST), (252, 46))
        fr.alpha_composite(prop_frames[sw_on].resize((96, 96), Image.Resampling.NEAREST), (612, 46))
        gif_frames.append(fr.convert("P", palette=Image.Palette.ADAPTIVE))

    gif_frames[0].save(
        os.path.join(PROOF_DIR, "zone2_enemies_showcase.gif"),
        save_all=True,
        append_images=gif_frames[1:],
        duration=220,
        loop=0,
    )
    print(f"[build_v3_m4_railyard] Saved Proof Cards to {PROOF_DIR}")


def main():
    os.makedirs(OUT_DIR, exist_ok=True)
    pal_full = load_palette(PALETTE_PATH)
    pal_nored, pal_nored_lab = build_sub_palette(pal_full, SCARF_REDS)
    pal_clean, pal_clean_lab = build_sub_palette(pal_full, SCARF_REDS | BLIGHT_MAGENTAS)

    ext_tileset, _ = build_railyard_tileset(pal_clean, pal_clean_lab, pal_nored, pal_nored_lab)
    prop_sheet, prop_frames = build_railyard_props(pal_clean, pal_clean_lab, pal_nored, pal_nored_lab)
    stalker_sheet, stalker_frames = build_stitch_stalker(pal_nored, pal_nored_lab)
    alpha_sheet, alpha_frames = build_signal_alpha_v3(pal_nored, pal_nored_lab)

    export_qa_frames(prop_frames, stalker_frames, alpha_frames)
    build_proof_cards(ext_tileset, prop_sheet, prop_frames, stalker_sheet, stalker_frames, alpha_sheet, alpha_frames)

    # Strict audit on all generated outputs
    for fn in [
        "world_tileset_railyard.png",
        "world_tileset_railyard_extruded.png",
        "railyard_props.png",
        "stitch_stalker.png",
        "signal_alpha_v3.png",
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
        print(f"  [check] {fn:<38} size={arr.shape[1]}x{arr.shape[0]} colors={len(uniq):2d} semi={semi} unpal={unmatched} scarf_red={red_cnt} high_red={high_red_cnt} mag_res={mag_cnt}")
        assert semi == 0 and unmatched == 0 and red_cnt == 0 and high_red_cnt == 0 and mag_cnt == 0, f"Sanity failed on {fn}"


if __name__ == "__main__":
    main()
