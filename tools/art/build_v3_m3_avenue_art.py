#!/usr/bin/env python3
"""
Blightmind V3-M3.1 Overgrown Avenue Props & Subway Sump Descent (`V3-ART-09a`)
Hand-sculpted 4x-supersampled directional-lit pixel art quantized cleanly to
64-color Master Palette v2 (`assets/palette/blightmind_v2.png`, strict 0/255 alpha,
0 magenta residue, 0 saturated Weaver scarf red) + crisp #120c18 1px outlines.

Outputs:
  - assets/sprites/v3/subway_entrance.png  (128x64, 64x64 x 2f: quiet / spore-breath pulse) + .json
  - assets/sprites/v3/avenue_props.png     (128x32, 32x32 x 4f: barrier, bus_kiosk, conduit_pylon, signpost) + .json
  - assets/_raw/v3_m3/frames/<set>/...     (per-frame PNGs for qa_sheet.py)
  - assets/style/proofs/v3_m3/v3_m3_avenue_contact_3x.png
  - assets/style/proofs/v3_m3/v3_m3_avenue_preview.gif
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
    downscale_and_outline,
    shade_ramp,
    paint_shaded_ellipse,
    paint_shaded_capsule,
    paint_shaded_poly,
)

FRAMES_ROOT = os.path.join(ROOT, "assets/_raw/v3_m3/frames")
PROOF_DIR = os.path.join(ROOT, "assets/style/proofs/v3_m3")
TILESET_EXTRUDED = os.path.join(OUT_DIR, "world_tileset_avenue_extruded.png")
TILESET_SRC = os.path.join(OUT_DIR, "world_tileset_avenue.png")
PROP_CAR = os.path.join(OUT_DIR, "prop_car.png")
BEACON_REF = os.path.join(ROOT, "assets/sprites/props/beacon.png")
WEAVER_REF = os.path.join(OUT_DIR, "weaver_idle.png")

MOSS_RAMP = [
    (28, 36, 24),    # #1c2418
    (43, 52, 30),    # #2b341e
    (62, 70, 36),    # #3e4624
    (84, 92, 44),    # #545c2c
    (109, 118, 58),  # #6d763a
    (138, 148, 76),  # #8a944c
]


def paint_shaded_rect(canvas, x0, y0, x1, y1, ramp, light_dir=(-0.55, -0.70), bevel=0.38):
    paint_shaded_poly(canvas, [(x0, y0), (x1, y0), (x1, y1), (x0, y1)], ramp, light_dir=light_dir, bevel=bevel)


# ═════════════════════════════════════════════════════════════════════════════
# 1. SUBWAY SUMP ENTRANCE (128x64, 64x64 x 2 frames)
# ═════════════════════════════════════════════════════════════════════════════
def build_subway_entrance(pal_nored, pal_nored_lab):
    """
    Handcrafted 3/4 sunken metro stairwell descending into the Subway Sump:
      f0: quiet sunken stairwell + deep purple Blight haze + brass metro arch + glowing amber lantern
      f1: soft pulsing violet-magenta Artery spore-breath + rising glowing spores + brighter teal metro crest
    """
    frames = []
    for fi in range(2):
        # 4x supersampled canvas (256x256 -> 64x64)
        hi = np.zeros((256, 256, 4), dtype=np.uint8)

        # ── 1. Outer sunken concrete stairwell deck & dark descending tunnel shaft ──
        # Exterior stepped stone foundation skirt (grounded y=236 -> 64x64 y=59!)
        paint_shaded_rect(hi, 22, 66, 234, 234, STONE_RAMP[:4], bevel=0.32)

        # Inner dark stairwell pit (recessed deep violet-black tunnel void)
        pit_ramp = [C["void"], C["outline"], C["plum_0"], C["plum_1"]]
        paint_shaded_rect(hi, 48, 80, 208, 226, pit_ramp, light_dir=(0.0, 0.9), bevel=0.45)

        # ── 2. Deep descending concrete stairs receding into subterranean tunnel shadow ──
        step_specs = [
            (204, 224, STONE_RAMP[1:5]),
            (184, 204, STONE_RAMP[0:4]),
            (166, 184, [C["slate_1"], C["slate_3"], C["stone_0"], C["stone_1"]]),
            (148, 166, [C["slate_0"], C["slate_1"], C["slate_2"], C["stone_0"]]),
            (132, 148, [C["plum_0"], C["slate_0"], C["slate_1"], C["slate_2"]]),
            (116, 132, [C["void"], C["outline"], C["plum_0"], C["plum_1"]]),
        ]
        for (sy0, sy1, sramp) in step_specs:
            paint_shaded_rect(hi, 52, sy0, 204, sy1 - 5, sramp, light_dir=(-0.3, -0.7), bevel=0.30)
            paint_shaded_rect(hi, 52, sy1 - 5, 204, sy1, [C["void"], C["outline"], C["plum_0"]], bevel=0.18)

        # Deep ominous subterranean tunnel opening arch recessed under north concrete deck (y=84..124)
        paint_shaded_rect(hi, 52, 84, 204, 120, [C["void"], C["outline"]], bevel=0.15)
        # Subtle curved ceiling lintel shadow inside tunnel mouth
        paint_shaded_rect(hi, 52, 84, 204, 96, [C["slate_0"], C["slate_1"], C["stone_0"]], bevel=0.25)

        # Organic curved Blight roots clinging to concrete cheek walls & spilling down the steps
        vine_chains = [
            [(52, 102), (66, 122), (60, 146), (76, 168), (68, 192)],
            [(204, 104), (190, 128), (196, 152), (180, 174), (188, 196)],
            [(54, 132), (82, 140), (96, 156)],
            [(202, 136), (174, 144), (162, 160)],
        ]
        for pts in vine_chains:
            for i in range(len(pts) - 1):
                paint_shaded_capsule(hi, pts[i][0], pts[i][1], pts[i + 1][0], pts[i + 1][1], 4.2 - i * 0.4, BLIGHT_RAMP[:4])

        # ── 3. U-Shaped Weathered Concrete Parapet Walls (Left, Back-North, Right) ──
        # North back parapet wall
        paint_shaded_rect(hi, 24, 56, 232, 86, STONE_RAMP, bevel=0.42)
        # Left parapet wall (top cap + inner cheek drop)
        paint_shaded_rect(hi, 24, 62, 52, 230, STONE_RAMP, bevel=0.42)
        paint_shaded_rect(hi, 24, 224, 52, 236, STONE_RAMP[:3], bevel=0.3)
        # Right parapet wall (top cap + inner cheek drop)
        paint_shaded_rect(hi, 204, 62, 232, 230, STONE_RAMP, bevel=0.42)
        paint_shaded_rect(hi, 204, 224, 232, 236, STONE_RAMP[:3], bevel=0.3)

        # Cracked stone coping seams & beveled concrete blocks along walls
        for by in (104, 146, 188):
            paint_shaded_capsule(hi, 26, by, 50, by, 1.8, [C["slate_0"], C["slate_1"]])
            paint_shaded_capsule(hi, 206, by, 230, by, 1.8, [C["slate_0"], C["slate_1"]])

        # Broken dark-iron safety handrails mounted along left & right parapets
        paint_shaded_capsule(hi, 38, 96, 38, 214, 3.5, SLATE_RAMP[1:6])
        paint_shaded_capsule(hi, 218, 96, 218, 214, 3.5, SLATE_RAMP[1:6])
        # Support stanchions
        for sy in (110, 162, 208):
            paint_shaded_ellipse(hi, 38, sy, 5.5, 4.5, BRASS_RAMP[:5])
            paint_shaded_ellipse(hi, 218, sy, 5.5, 4.5, BRASS_RAMP[:5])

        # Lush overgrown moss drapes spilling over concrete walls
        moss_blobs = [
            (32, 82, 16, 12), (46, 94, 11, 9), (28, 174, 14, 14),
            (222, 92, 15, 13), (212, 158, 13, 12), (224, 216, 12, 9),
        ]
        for (mx, my, rx, ry) in moss_blobs:
            paint_shaded_ellipse(hi, mx, my, rx, ry, MOSS_RAMP, spec=0.12, dark_rim=0.25)

        # ── 4. Ornate Old Engineer Brass Metro Arch Sign spanning North Parapet! ──
        # Twin heavy riveted brass arch pillars at north-left & north-right
        paint_shaded_capsule(hi, 38, 30, 38, 72, 8.5, BRASS_RAMP[:6])
        paint_shaded_capsule(hi, 218, 30, 218, 72, 8.5, BRASS_RAMP[:6])
        # Sweeping arched brass transit header beam
        arch_pts = []
        for i in range(13):
            t = i / 12.0
            ax = 34 + t * 188
            ay = 34 - math.sin(t * math.pi) * 20
            arch_pts.append((ax, ay))
        for i in range(len(arch_pts) - 1):
            paint_shaded_capsule(hi, arch_pts[i][0], arch_pts[i][1], arch_pts[i + 1][0], arch_pts[i + 1][1], 8.5, BRASS_RAMP)
        # Central ornate brass Old Engineer Metro Crest plaque
        paint_shaded_ellipse(hi, 128, 28, 34, 18, BRASS_RAMP, patina=0.2, spec=0.35)
        paint_shaded_ellipse(hi, 128, 28, 24, 11, [C["void"], C["slate_0"], C["teal_0"]], spec=0.0, dark_rim=0.0)
        # Glowing teal Old Engineer metro chevron / transit glyph inside crest!
        crest_ramp = TEAL_RAMP[2:] if fi == 0 else TEAL_RAMP[3:]
        paint_shaded_ellipse(hi, 128, 28, 16 if fi == 0 else 18, 7.5, crest_ramp, spec=0.55 if fi == 0 else 0.72)

        # Hanging weathered station lantern on left parapet post (warm amber glow!)
        paint_shaded_capsule(hi, 42, 48, 60, 48, 2.8, BRASS_RAMP[:5])
        paint_shaded_poly(hi, [(53, 52), (67, 52), (64, 72), (56, 72)], AMBER_RAMP[1:] if fi == 1 else AMBER_RAMP[:5], bevel=0.4)
        paint_shaded_ellipse(hi, 60, 50, 9.0, 4.0, BRASS_RAMP)
        paint_shaded_ellipse(hi, 60, 74, 7.0, 3.5, BRASS_RAMP[:5])

        q = downscale_and_outline(hi, 64, 64, pal_nored, pal_nored_lab, add_outline=True, alpha_thresh=105)

        # ── 5. Hand-pixeled crisp accents: Bayer-dithered subterranean Blight mist, crest sparkle, lantern & spores! ──
        bayer = np.array([
            [0,  8,  2, 10],
            [12, 4, 14,  6],
            [3, 11,  1,  9],
            [15, 7, 13,  5],
        ], dtype=np.float32) / 16.0

        # Subtle wispy Bayer-dithered subterranean mist inside stairwell cavern (x=15..49, y=24..42)
        for py in range(24, 43):
            for px in range(15, 49):
                nx = (px - 31.5) / 17.0
                ny = (py - 30.5) / 10.5
                # Wavy organic mist plumes (NOT a solid oval!)
                wave = 0.25 * math.sin(px * 0.42 + (1.2 if fi == 1 else 0.0))
                d = math.hypot(nx, ny + wave)
                if fi == 0:
                    strength = max(0.0, 0.55 - d * 0.62)
                    if strength > bayer[py % 4, px % 4]:
                        q[py, px, :3] = C["violet_0"] if strength > 0.36 else C["plum_1"]
                else:
                    strength = max(0.0, 0.78 - d * 0.68)
                    if strength > bayer[py % 4, px % 4]:
                        if strength > 0.56:
                            q[py, px, :3] = C["mag_1"]
                        elif strength > 0.36:
                            q[py, px, :3] = C["violet_2"]
                        else:
                            q[py, px, :3] = C["violet_0"]

        # Metro crest sparkle
        q[7, 30:35, :3] = C["teal_5"]
        q[7, 32, :3] = C["white"] if fi == 1 else C["teal_6"]
        # Warm amber lantern flame core
        q[15, 15, :3] = C["white"] if fi == 1 else C["cream"]
        q[16, 15, :3] = C["amber_2"]

        # Floating Blight Artery spore motes rising from the sunken stairwell
        if fi == 0:
            spores = [(24, 31, C["violet_2"]), (38, 28, C["mag_1"]), (31, 35, C["violet_1"])]
        else:
            spores = [
                (23, 27, C["mag_2"]), (39, 24, C["mag_2"]), (31, 30, C["cream"]),
                (27, 22, C["mag_1"]), (35, 34, C["mag_2"]), (20, 38, C["violet_2"]),
                (42, 32, C["amber_2"]),
            ]
        for (sx, sy, scol) in spores:
            q[sy, sx, :3] = scol
            q[sy, sx, 3] = 255

        frames.append(Image.fromarray(q, mode="RGBA"))

    sheet = Image.new("RGBA", (128, 64), (0, 0, 0, 0))
    sheet.paste(frames[0], (0, 0))
    sheet.paste(frames[1], (64, 0))
    out_path = os.path.join(OUT_DIR, "subway_entrance.png")
    sheet.save(out_path, format="PNG")
    with open(os.path.join(OUT_DIR, "subway_entrance.json"), "w") as f:
        json.dump({
            "frameWidth": 64, "frameHeight": 64, "columns": 2, "rows": 1,
            "anims": {"pulse": {"start": 0, "end": 1, "frameRate": 2, "repeat": -1}},
        }, f, indent=2)
    print(f"[build_v3_m3] Saved {out_path} (128x64, 2 frames @ 64x64)")
    return sheet, frames


# ═════════════════════════════════════════════════════════════════════════════
# 2. OVERGROWN AVENUE BOULEVARD PROPS (128x32, 32x32 x 4 frames)
# ═════════════════════════════════════════════════════════════════════════════
def build_avenue_props(pal_clean, pal_clean_lab):
    """
    4 Overgrown Avenue multi-screen boulevard props (all grounded y=29, cx~15.5, 0 scarf red):
      0: Concrete Jersey Barrier (cracked sloped cover + amber hazard stripes + moss + rebar tip)
      1: Shattered Bus-Stop / Boulevard Kiosk (brass roof, bent steel posts, cracked teal glass panel)
      2: White-Root Conduit Pylon (brass induction coil pylon wrapped in glowing #9ef0e6 root filaments)
      3: Overgrown Avenue Street Signpost / Rusted Mail Pillar (directional blades + ivy vines)
    """
    props = []

    # ── Frame 0: Concrete Jersey Barrier (crisp sloped highway cover!) ──
    hi0 = np.zeros((128, 128, 4), dtype=np.uint8)
    # Bent iron rebar rod sticking slightly from chipped top-right crack
    paint_shaded_capsule(hi0, 88, 52, 98, 38, 2.6, SLATE_RAMP[:4])
    paint_shaded_capsule(hi0, 82, 54, 86, 40, 2.4, SLATE_RAMP[:4])
    # Sloped Jersey barrier base & lower flared skirt (grounded y=114 -> y=29)
    paint_shaded_poly(hi0, [(14, 92), (114, 92), (118, 114), (10, 114)], STONE_RAMP[:5], bevel=0.4)
    # Main sloped concrete face
    paint_shaded_poly(hi0, [(20, 56), (108, 56), (114, 96), (14, 96)], STONE_RAMP, bevel=0.42)
    # Lit top concrete ridge cap (chipped notch on right!)
    paint_shaded_poly(hi0, [(24, 46), (82, 46), (92, 54), (106, 54), (108, 60), (20, 60)], STONE_RAMP[2:], bevel=0.38)
    # Diagonal weathered amber-gold hazard warning stripes across front concrete face!
    for sx in (30, 58, 86):
        stripe = [(sx, 64), (sx + 13, 64), (sx + 5, 92), (sx - 8, 92)]
        paint_shaded_poly(hi0, stripe, AMBER_RAMP[:5], bevel=0.35)
    # Dark vertical hairline crack through center
    paint_shaded_capsule(hi0, 64, 52, 60, 74, 2.0, [C["slate_0"], C["slate_1"]])
    paint_shaded_capsule(hi0, 60, 74, 66, 94, 1.8, [C["slate_0"], C["slate_1"]])
    # Moss patches clinging to base & top-left corner
    paint_shaded_ellipse(hi0, 26, 108, 14, 7, MOSS_RAMP)
    paint_shaded_ellipse(hi0, 96, 108, 12, 7, MOSS_RAMP)
    paint_shaded_ellipse(hi0, 32, 52, 10, 6, MOSS_RAMP[1:])

    q0 = downscale_and_outline(hi0, 32, 32, pal_clean, pal_clean_lab, add_outline=True, alpha_thresh=105)
    # Crisp bright amber highlight dots & top concrete bevel glint
    q0[12, 7:19, :3] = C["stone_3"]
    props.append(Image.fromarray(q0, mode="RGBA"))

    # ── Frame 1: Shattered Bus-Stop / Boulevard Kiosk ──
    hi1 = np.zeros((128, 128, 4), dtype=np.uint8)
    # Grounded concrete curb plinth & fallen teal glass shards (y=108..114)
    paint_shaded_rect(hi1, 18, 104, 110, 114, STONE_RAMP[:4], bevel=0.35)
    # Rear dark-steel shelter frame posts (left straight, right slightly bent!)
    paint_shaded_capsule(hi1, 28, 34, 28, 108, 5.2, SLATE_RAMP[1:6])
    paint_shaded_capsule(hi1, 98, 34, 102, 70, 5.2, SLATE_RAMP[1:6])
    paint_shaded_capsule(hi1, 102, 70, 96, 108, 5.2, SLATE_RAMP[1:6])
    # Crossbar & tattered transit bench rail
    paint_shaded_capsule(hi1, 28, 86, 98, 86, 4.0, WOOD_RAMP[:5])
    # Half-shattered cracked teal-glass timetable panel (jagged diagonal break!)
    glass_pts = [(34, 38), (92, 38), (92, 58), (74, 72), (62, 62), (48, 80), (34, 82)]
    paint_shaded_poly(hi1, glass_pts, TEAL_RAMP[1:6], bevel=0.42)
    # Brass frame trim around timetable panel
    paint_shaded_capsule(hi1, 34, 38, 92, 38, 3.0, BRASS_RAMP[:5])
    paint_shaded_capsule(hi1, 34, 38, 34, 82, 3.0, BRASS_RAMP[:5])
    # Slanted weathered brass-and-slate canopy roof on top!
    roof_pts = [(12, 26), (114, 20), (118, 36), (16, 40)]
    paint_shaded_poly(hi1, roof_pts, SLATE_RAMP[1:], bevel=0.45)
    paint_shaded_poly(hi1, [(14, 32), (116, 28), (116, 38), (14, 42)], BRASS_RAMP, bevel=0.38)
    # Moss tuft on top-left corner of roof
    paint_shaded_ellipse(hi1, 28, 26, 14, 7, MOSS_RAMP)
    # Glittering broken teal glass shards on ground right!
    paint_shaded_poly(hi1, [(64, 102), (74, 96), (78, 108)], TEAL_RAMP[3:7])
    paint_shaded_poly(hi1, [(82, 104), (90, 99), (92, 109)], TEAL_RAMP[2:6])

    q1 = downscale_and_outline(hi1, 32, 32, pal_clean, pal_clean_lab, add_outline=True, alpha_thresh=105)
    # Crisp glowing timetable lines & glass crack specular glints!
    q1[12, 11:19, :3] = C["teal_6"]
    q1[14, 11:16, :3] = C["white"]
    q1[16, 11:14, :3] = C["teal_5"]
    q1[26, 18, :3] = C["teal_6"]
    props.append(Image.fromarray(q1, mode="RGBA"))

    # ── Frame 2: White-Root Conduit Pylon (Brass Coil + Glowing Pale Root Filaments!) ──
    hi2 = np.zeros((128, 128, 4), dtype=np.uint8)
    # Stepped octagonal basalt anchor pedestal (grounded y=114)
    paint_shaded_poly(hi2, [(26, 98), (102, 98), (108, 114), (20, 114)], STONE_RAMP[:5], bevel=0.42)
    paint_shaded_poly(hi2, [(34, 88), (94, 88), (98, 100), (30, 100)], BRASS_RAMP[:6], bevel=0.4)
    # Central steel-and-brass induction coil column
    paint_shaded_poly(hi2, [(48, 36), (80, 36), (84, 90), (44, 90)], SLATE_RAMP[1:6], bevel=0.4)
    # Three stacked horizontal weathered-brass induction coil rings!
    for cy in (52, 68, 82):
        paint_shaded_ellipse(hi2, 64, cy, 24, 6.5, BRASS_RAMP, spec=0.35)
    # Spiraling pale glowing White-Root filaments wrapping tightly up the brass coil!
    filaments = [
        (36, 100, 82, 76, 3.6),
        (82, 76, 44, 58, 3.4),
        (44, 58, 80, 42, 3.2),
        (80, 42, 64, 24, 3.2),
        (92, 100, 48, 80, 3.0),
    ]
    for (x0, y0, x1, y1, rad) in filaments:
        paint_shaded_capsule(hi2, x0, y0, x1, y1, rad, TEAL_RAMP[3:])
    # Luminous resonant White-Root top conductor orb & brass crown prongs
    paint_shaded_capsule(hi2, 46, 40, 40, 22, 3.8, BRASS_RAMP)
    paint_shaded_capsule(hi2, 82, 40, 88, 22, 3.8, BRASS_RAMP)
    paint_shaded_ellipse(hi2, 64, 26, 13.5, 13.5, TEAL_RAMP[2:], spec=0.68, dark_rim=0.05)

    q2 = downscale_and_outline(hi2, 32, 32, pal_clean, pal_clean_lab, add_outline=True, alpha_thresh=105)
    # Crisp luminous top orb core & White-Root filament sparkles!
    q2[6, 15, :3] = C["white"]
    q2[6, 16, :3] = C["teal_6"]
    q2[7, 16, :3] = C["teal_5"]
    props.append(Image.fromarray(q2, mode="RGBA"))

    # ── Frame 3: Overgrown Avenue Street Signpost / Rusted Mail Pillar ──
    hi3 = np.zeros((128, 128, 4), dtype=np.uint8)
    # Stone curb footing (y=106..114)
    paint_shaded_ellipse(hi3, 64, 110, 30, 7.5, STONE_RAMP[:4])
    # Tall weathered dark-steel boulevard signpost pole
    paint_shaded_capsule(hi3, 62, 18, 62, 108, 5.2, SLATE_RAMP[1:6])
    # Brass finial cap at top of pole
    paint_shaded_ellipse(hi3, 62, 16, 7.5, 6.5, BRASS_RAMP, spec=0.35)
    # Twin tilted weathered brass-and-slate directional street blades!
    # Upper blade pointing right (slightly drooped)
    paint_shaded_poly(hi3, [(56, 26), (104, 24), (114, 34), (102, 42), (56, 42)], BRASS_RAMP[:6], bevel=0.4)
    paint_shaded_poly(hi3, [(60, 30), (100, 28), (100, 38), (60, 38)], SLATE_RAMP[1:5], bevel=0.3)
    # Lower blade pointing left (slightly angled)
    paint_shaded_poly(hi3, [(22, 46), (70, 48), (70, 62), (24, 62), (14, 54)], BRASS_RAMP[:6], bevel=0.4)
    paint_shaded_poly(hi3, [(26, 50), (66, 52), (66, 58), (26, 58)], SLATE_RAMP[1:5], bevel=0.3)
    # Weathered cylindrical Old-World rusted brass mail/dispatch pillar hugging lower right of post!
    paint_shaded_poly(hi3, [(66, 70), (98, 70), (98, 108), (66, 108)], BRASS_RAMP[:5], bevel=0.42)
    paint_shaded_ellipse(hi3, 82, 70, 17, 7.5, BRASS_RAMP, patina=0.35, spec=0.32)
    # Dark recessed mail dispatch slot
    paint_shaded_rect(hi3, 73, 80, 91, 86, [C["void"], C["outline"]], bevel=0.1)
    # Creeping emerald-moss ivy vines coiling up pole & draping off sign blades!
    ivy_pts = [
        (48, 104, 60, 86, 4.2), (60, 86, 54, 64, 3.8), (54, 64, 68, 44, 3.5),
        (94, 38, 98, 56, 3.2), (32, 60, 28, 76, 3.2),
    ]
    for (x0, y0, x1, y1, rad) in ivy_pts:
        paint_shaded_capsule(hi3, x0, y0, x1, y1, rad, MOSS_RAMP[1:])
    for (mx, my, rx, ry) in [(48, 102, 11, 8), (52, 76, 9, 7), (96, 42, 8, 6), (34, 60, 8, 6), (76, 104, 9, 6)]:
        paint_shaded_ellipse(hi3, mx, my, rx, ry, MOSS_RAMP, spec=0.15)

    q3 = downscale_and_outline(hi3, 32, 32, pal_clean, pal_clean_lab, add_outline=True, alpha_thresh=105)
    # Tiny crisp pale lettering dashes on sign blades
    q3[8, 17:24, :3] = C["parch"]
    q3[13, 8:15, :3] = C["parch"]
    props.append(Image.fromarray(q3, mode="RGBA"))

    sheet = Image.new("RGBA", (128, 32), (0, 0, 0, 0))
    for i, p in enumerate(props):
        sheet.paste(p, (i * 32, 0))
    out_path = os.path.join(OUT_DIR, "avenue_props.png")
    sheet.save(out_path, format="PNG")
    with open(os.path.join(OUT_DIR, "avenue_props.json"), "w") as f:
        json.dump({
            "frameWidth": 32, "frameHeight": 32, "columns": 4, "rows": 1,
            "frames": {
                "jersey_barrier": 0,
                "bus_kiosk": 1,
                "conduit_pylon": 2,
                "street_signpost": 3,
            },
        }, f, indent=2)
    print(f"[build_v3_m3] Saved {out_path} (128x32, 4 props @ 32x32)")
    return sheet, props


def export_qa_frames(subway_frames, prop_frames):
    if os.path.exists(FRAMES_ROOT):
        shutil.rmtree(FRAMES_ROOT)

    def save_set(name, rows_dict):
        for rname, imgs in rows_dict.items():
            d = os.path.join(FRAMES_ROOT, name, rname)
            os.makedirs(d, exist_ok=True)
            for i, im in enumerate(imgs):
                im.save(os.path.join(d, f"frame_{i:02d}.png"), format="PNG")

    save_set("subway_entrance", {"pulse": subway_frames})
    save_set("avenue_props", {"props": prop_frames})
    print(f"[build_v3_m3] Exported QA frames to {FRAMES_ROOT}")


def build_proof_cards(subway_sheet, subway_frames, prop_sheet, prop_frames):
    os.makedirs(PROOF_DIR, exist_ok=True)
    # Extract clean 32x32 tiles directly from world_tileset_avenue_extruded.png (margin=1, spacing=2 -> stride=34!)
    ext_ts = Image.open(TILESET_EXTRUDED).convert("RGBA")
    def get_ext_tile(idx):
        c = idx % 8
        r = idx // 8
        x0 = 1 + c * 34
        y0 = 1 + r * 34
        return ext_ts.crop((x0, y0, x0 + 32, y0 + 32))

    car_im = Image.open(PROP_CAR).convert("RGBA") if os.path.exists(PROP_CAR) else None
    beacon_im = Image.open(BEACON_REF).convert("RGBA").crop((0, 0, 32, 64)) if os.path.exists(BEACON_REF) else None
    weaver_im = Image.open(WEAVER_REF).convert("RGBA").crop((0, 0, 64, 64)) if os.path.exists(WEAVER_REF) else None

    # ── 1. Contact Sheet at 3x + Boulevard Diorama at 2x (v3_m3_avenue_contact_3x.png) ──
    cw, ch = 1040, 860
    contact = Image.new("RGBA", (cw, ch), C["void"] + (255,))
    dr = ImageDraw.Draw(contact)

    def panel(x, y, w, h, title):
        dr.rectangle([x, y, x + w, y + h], fill=C["slate_1"] + (255,), outline=C["brass_3"] + (255,), width=2)
        dr.rectangle([x + 2, y + 2, x + w - 2, y + 22], fill=C["slate_0"] + (255,))
        dr.text((x + 10, y + 6), title, fill=C["cream"] + (255,))

    # Panel 1: Subway Sump Entrance @ 3x (384x192)
    panel(16, 16, 460, 260, "1. subway_entrance.png (128x64 @ 3x, 2x 64x64)")
    contact.alpha_composite(subway_sheet.resize((384, 192), Image.Resampling.NEAREST), (54, 48))
    dr.text((64, 246), "f0: Quiet Sunken Descent           f1: Artery Spore-Breath", fill=C["amber_2"] + (255,))

    # Panel 2: Overgrown Avenue Props @ 3x (384x96)
    panel(492, 16, 532, 260, "2. avenue_props.png (128x32 @ 3x, 4x 32x32)")
    contact.alpha_composite(prop_sheet.resize((384, 96), Image.Resampling.NEAREST), (72 + 492, 94))
    dr.text((572, 204), "Barrier       Bus Kiosk     Conduit Pylon  Signpost", fill=C["amber_2"] + (255,))

    # Panel 3: Overgrown Avenue Multi-Screen Boulevard Diorama @ 2x (using world_tileset_avenue_extruded.png!)
    panel(16, 292, 1008, 552, "3. OVERGROWN AVENUE BOULEVARD DIORAMA @ 2x (on world_tileset_avenue_extruded.png + prop_car + beacon + weaver)")
    gw, gh = 14, 7  # 448x224 -> 896x448 @ 2x!
    dio = Image.new("RGBA", (gw * 32, gh * 32), C["void"] + (255,))
    for ty in range(gh):
        for tx in range(gw):
            if ty <= 1:
                tid = 8 if ty == 0 else (10 if tx in (1, 5, 11) else 9)
            elif ty == 2:
                tid = 1 if tx <= 3 else (7 if tx >= 10 else 2)
            elif ty == 6:
                tid = 5 if tx % 2 == 0 else 1
            else:
                if tx == 6:
                    tid = 3  # boulevard road dashes
                elif tx >= 10 and ty <= 4:
                    tid = 7 if (tx + ty) % 2 == 0 else 2  # blight creep around Subway Sump!
                elif (tx, ty) == (4, 5):
                    tid = 6  # puddle
                else:
                    tid = 2 if tx >= 4 else 1
            dio.alpha_composite(get_ext_tile(tid), (tx * 32, ty * 32))
            if ty == 2:
                dio.alpha_composite(get_ext_tile(16), (tx * 32, ty * 32))  # north wall shadow!

    # Ground decals
    dio.alpha_composite(get_ext_tile(24), (5 * 32, 3 * 32))
    dio.alpha_composite(get_ext_tile(26), (10 * 32, 4 * 32))
    dio.alpha_composite(get_ext_tile(26), (12 * 32, 4 * 32))
    dio.alpha_composite(get_ext_tile(30), (2 * 32, 4 * 32))

    # Place Subway Sump Entrance prominently in upper-right Blight boulevard!
    dio.alpha_composite(subway_frames[1], (10 * 32 + 12, 2 * 32 - 8))
    # Place our 4 new Avenue Props + existing Car, Beacon, and Weaver!
    dio.alpha_composite(prop_frames[1], (1 * 32 + 6, 2 * 32 + 2))    # Bus Kiosk near sidewalk
    dio.alpha_composite(prop_frames[3], (3 * 32 + 10, 2 * 32 + 4))   # Street Signpost
    dio.alpha_composite(prop_frames[2], (8 * 32 + 4, 2 * 32 + 4))    # White-Root Conduit Pylon
    dio.alpha_composite(prop_frames[0], (5 * 32 + 2, 4 * 32 + 6))    # Concrete Jersey Barrier cover!
    dio.alpha_composite(prop_frames[0], (7 * 32 + 8, 4 * 32 + 16))   # Second Jersey Barrier cover!
    if car_im:
        dio.alpha_composite(car_im, (6 * 32 + 8, 2 * 32 + 12))
    if beacon_im:
        dio.alpha_composite(beacon_im, (2 * 32 + 2, 2 * 32 - 16))
    if weaver_im:
        dio.alpha_composite(weaver_im, (4 * 32 + 2, 3 * 32 - 8))

    contact.alpha_composite(dio.resize((gw * 64, gh * 64), Image.Resampling.NEAREST), (72, 342))
    dr.text((76, 804), "Cohesion Check: Subway Sump Entrance (f1 pulse) + Jersey Barriers + Bus Kiosk + Conduit Pylon + Signpost + Car + Beacon + Weaver", fill=C["teal_5"] + (255,))
    contact.save(os.path.join(PROOF_DIR, "v3_m3_avenue_contact_3x.png"), format="PNG")

    # ── 2. Live Animated 3x Showcase GIF (v3_m3_avenue_preview.gif) ──
    pw, ph = 660, 286
    base_bg = Image.new("RGBA", (pw, ph), C["slate_1"] + (255,))
    t2_2x = get_ext_tile(2).resize((64, 64), Image.Resampling.NEAREST)
    t3_2x = get_ext_tile(3).resize((64, 64), Image.Resampling.NEAREST)
    t7_2x = get_ext_tile(7).resize((64, 64), Image.Resampling.NEAREST)
    for ty in range(0, ph, 64):
        for tx in range(0, pw, 64):
            pick = t7_2x if tx < 256 else (t3_2x if tx == 384 else t2_2x)
            base_bg.alpha_composite(pick, (tx, ty))
    base_bg = Image.alpha_composite(base_bg, Image.new("RGBA", (pw, ph), (11, 10, 16, 65)))

    bd = ImageDraw.Draw(base_bg)
    bd.rectangle([0, 0, pw - 1, 24], fill=C["void"] + (255,))
    bd.text((12, 6), "V3-ART-09a OVERGROWN AVENUE & SUBWAY SUMP SHOWCASE (3x Live Pulse)", fill=C["cream"] + (255,))

    # Place 4 static boulevard props at 3x on right half
    for i, pr in enumerate(prop_frames):
        px = 252 + i * 98
        base_bg.alpha_composite(pr.resize((96, 96), Image.Resampling.NEAREST), (px, 118))
    bd.text((48, 250), "Subway Sump (3x Pulse)            Barrier       Kiosk        Pylon       Signpost", fill=C["amber_2"] + (255,))

    gif_frames = []
    for tick in range(6):
        fr = base_bg.copy()
        fi = 1 if (tick % 4) in (2, 3) else 0
        fr.alpha_composite(subway_frames[fi].resize((192, 192), Image.Resampling.NEAREST), (30, 44))
        gif_frames.append(fr.convert("P", palette=Image.Palette.ADAPTIVE))

    gif_frames[0].save(
        os.path.join(PROOF_DIR, "v3_m3_avenue_preview.gif"),
        save_all=True,
        append_images=gif_frames[1:],
        duration=260,
        loop=0,
    )
    print(f"[build_v3_m3] Saved Proof Cards to {PROOF_DIR}")


def main():
    os.makedirs(OUT_DIR, exist_ok=True)
    pal_full = load_palette(PALETTE_PATH)
    pal_nored, pal_nored_lab = build_sub_palette(pal_full, SCARF_REDS)
    pal_clean, pal_clean_lab = build_sub_palette(pal_full, SCARF_REDS | BLIGHT_MAGENTAS)

    subway_sheet, subway_frames = build_subway_entrance(pal_nored, pal_nored_lab)
    prop_sheet, prop_frames = build_avenue_props(pal_clean, pal_clean_lab)

    export_qa_frames(subway_frames, prop_frames)
    build_proof_cards(subway_sheet, subway_frames, prop_sheet, prop_frames)

    for fn in ["subway_entrance.png", "avenue_props.png"]:
        fp = os.path.join(OUT_DIR, fn)
        arr = np.array(Image.open(fp).convert("RGBA"))
        op = arr[..., 3] > 0
        semi = int(np.sum((arr[..., 3] > 0) & (arr[..., 3] < 255)))
        uniq = np.unique(arr[op, :3], axis=0)
        matches = np.all(uniq[:, None, :] == pal_full[None, :, :], axis=-1)
        unmatched = int(np.sum(~np.any(matches, axis=1)))
        red_cnt = sum(int(np.sum(op & (arr[..., 0] == r) & (arr[..., 1] == g) & (arr[..., 2] == b))) for (r, g, b) in SCARF_REDS)
        mag_cnt = int(np.sum(op & (arr[..., 0] > 200) & (arr[..., 1] < 80) & (arr[..., 2] > 200)))
        print(f"  [check] {fn:<24} size={arr.shape[1]}x{arr.shape[0]} colors={len(uniq):2d} semi={semi} unpal={unmatched} scarf_red={red_cnt} mag_res={mag_cnt}")
        assert semi == 0 and unmatched == 0 and red_cnt == 0 and mag_cnt == 0, f"Sanity failed on {fn}"


if __name__ == "__main__":
    main()
