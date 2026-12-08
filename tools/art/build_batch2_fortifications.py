#!/usr/bin/env python3
import os
import sys
import math
import numpy as np
from PIL import Image, ImageDraw

sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from palette_quantize import quantize_image, load_palette, rgb_to_lab
from pack_sheet import pack_sheet
from qa_sheet import qa_sheet

def hex_to_rgb(hex_str):
    h = hex_str.lstrip('#')
    return tuple(int(h[i:i+2], 16) for i in (0, 2, 4))

# 32-color Blightmind Palette colors
C_OUTLINE = hex_to_rgb('120c18')
C_DARK = hex_to_rgb('1f1a26')
C_ASH = hex_to_rgb('463f4f')
C_LIGHT_ASH = hex_to_rgb('9a93a0')
C_WHITE = hex_to_rgb('d8d2cf')

C_BLIGHT_DARK = hex_to_rgb('2d1640')
C_BLIGHT_MID = hex_to_rgb('6e2a86')
C_BLIGHT_LIGHT = hex_to_rgb('c95ad6')
C_BLIGHT_BRIGHT = hex_to_rgb('ff6ef2')

C_WOOD_DARK = hex_to_rgb('3a4a2c')
C_ROOT = hex_to_rgb('56693a')
C_BARK = hex_to_rgb('5a4632')
C_WOOD = hex_to_rgb('8a6a45')

C_SCARF_DEEP = hex_to_rgb('7a1f24')
C_SCARF_MID = hex_to_rgb('c4343a')
C_SCARF_BRIGHT = hex_to_rgb('ff5a4f')
C_EMBER = hex_to_rgb('ff9a3c')
C_GOLD = hex_to_rgb('ffd36b')
C_BRASS = hex_to_rgb('b08a4a')
C_TEAL = hex_to_rgb('3fb6b0')
C_CYAN_LIGHT = hex_to_rgb('bff7ff')

def build_batch2():
    palette_path = "assets/palette/blightmind.png"
    palette_rgb = load_palette(palette_path)
    palette_lab = rgb_to_lab(palette_rgb)

    os.makedirs("assets/sprites/props", exist_ok=True)
    os.makedirs("assets/sprites/fx", exist_ok=True)

    # ─────────────────────────────────────────────────────────────────────────
    # 1. HEART-STONE (48x48)
    # 3 damage states: full (100%), cracked (66%), fractured (33%)
    # ─────────────────────────────────────────────────────────────────────────
    hs_dir = "assets/_raw/heart_stone/frames"
    os.makedirs(os.path.join(hs_dir, "states"), exist_ok=True)

    # State 0: Pristine Heart-Stone (Old Engineer monolith, cyan core gleaming)
    f0 = Image.new("RGBA", (48, 48), (0, 0, 0, 0))
    d0 = ImageDraw.Draw(f0)
    # Base plinth
    d0.rectangle([10, 36, 38, 44], outline=C_OUTLINE, fill=C_DARK)
    d0.rectangle([12, 34, 36, 36], outline=C_OUTLINE, fill=C_ASH)
    # Monolith body (chiseled octagonal stone)
    d0.polygon([(24, 6), (36, 14), (36, 34), (12, 34), (12, 14)], outline=C_OUTLINE, fill=C_LIGHT_ASH)
    d0.polygon([(24, 9), (33, 16), (33, 32), (24, 32)], fill=C_WHITE) # Light facet
    # Ancient Light core embedded
    d0.ellipse([20, 16, 28, 26], outline=C_TEAL, fill=C_CYAN_LIGHT)
    d0.point([(23, 20), (24, 20), (23, 21), (24, 21)], fill=C_WHITE)
    q0 = quantize_image(f0, palette_rgb, palette_lab)
    q0.save(os.path.join(hs_dir, "states", "frame_000.png"))

    # State 1: Cracked Heart-Stone (66% HP)
    f1 = Image.new("RGBA", (48, 48), (0, 0, 0, 0))
    d1 = ImageDraw.Draw(f1)
    d1.rectangle([10, 36, 38, 44], outline=C_OUTLINE, fill=C_DARK)
    d1.rectangle([12, 34, 36, 36], outline=C_OUTLINE, fill=C_ASH)
    d1.polygon([(24, 6), (36, 14), (36, 34), (12, 34), (12, 14)], outline=C_OUTLINE, fill=C_LIGHT_ASH)
    d1.polygon([(24, 9), (33, 16), (33, 32), (24, 32)], fill=C_WHITE)
    # Cracks across right side
    d1.line([(32, 14), (28, 22), (34, 28)], fill=C_OUTLINE, width=1)
    d1.line([(28, 22), (25, 23)], fill=C_DARK, width=1)
    # Dimmed core
    d1.ellipse([20, 16, 28, 26], outline=C_TEAL, fill=C_TEAL)
    d1.point([(23, 20), (24, 20)], fill=C_CYAN_LIGHT)
    q1 = quantize_image(f1, palette_rgb, palette_lab)
    q1.save(os.path.join(hs_dir, "states", "frame_001.png"))

    # State 2: Fractured Heart-Stone (33% HP)
    f2 = Image.new("RGBA", (48, 48), (0, 0, 0, 0))
    d2 = ImageDraw.Draw(f2)
    d2.rectangle([10, 36, 38, 44], outline=C_OUTLINE, fill=C_DARK)
    d2.rectangle([12, 34, 36, 36], outline=C_OUTLINE, fill=C_ASH)
    # Missing top-right chunk
    d2.polygon([(24, 10), (30, 18), (35, 34), (12, 34), (12, 14)], outline=C_OUTLINE, fill=C_LIGHT_ASH)
    d2.polygon([(24, 12), (28, 19), (32, 32), (24, 32)], fill=C_ASH)
    # Heavy fractures & embers
    d2.line([(16, 18), (22, 24), (14, 32)], fill=C_OUTLINE, width=1)
    d2.line([(22, 24), (26, 28)], fill=C_OUTLINE, width=1)
    # Dying amber/cyan spark core
    d2.ellipse([20, 18, 27, 26], outline=C_OUTLINE, fill=C_EMBER)
    d2.point([(23, 21), (24, 21)], fill=C_GOLD)
    q2 = quantize_image(f2, palette_rgb, palette_lab)
    q2.save(os.path.join(hs_dir, "states", "frame_002.png"))

    pack_sheet(hs_dir, "assets/sprites/props/heart_stone.png", "assets/sprites/props/heart_stone.json")
    qa_sheet(hs_dir, palette_path, max_height_variance=0.50)
    print("[batch2] Saved assets/sprites/props/heart_stone.png")

    # Additive Glow Sprite (48x48)
    glow = Image.new("RGBA", (48, 48), (0, 0, 0, 0))
    gd = ImageDraw.Draw(glow)
    for r, alpha in [(18, 30), (14, 60), (10, 110), (6, 190), (3, 255)]:
        gd.ellipse([24 - r, 22 - r, 24 + r, 22 + r], fill=(C_CYAN_LIGHT[0], C_CYAN_LIGHT[1], C_CYAN_LIGHT[2], alpha))
    glow.save("assets/sprites/props/heart_stone_glow.png")
    print("[batch2] Saved assets/sprites/props/heart_stone_glow.png")

    # ─────────────────────────────────────────────────────────────────────────
    # 2. FORTIFICATIONS (40x40 cells)
    # Rows: wall (3 states), sentry_base (3 states), spike_pit (3 states), pit (2 states)
    # ─────────────────────────────────────────────────────────────────────────
    fort_dir = "assets/_raw/fortifications/frames"
    os.makedirs(os.path.join(fort_dir, "wall"), exist_ok=True)
    os.makedirs(os.path.join(fort_dir, "sentry_base"), exist_ok=True)
    os.makedirs(os.path.join(fort_dir, "spike_pit"), exist_ok=True)
    os.makedirs(os.path.join(fort_dir, "pit"), exist_ok=True)

    # --- Wall (Scrap-metal & timber barricade) ---
    # Frame 0: Intact
    w0 = Image.new("RGBA", (40, 40), (0, 0, 0, 0))
    wd0 = ImageDraw.Draw(w0)
    wd0.rectangle([4, 8, 36, 34], outline=C_OUTLINE, fill=C_DARK)
    wd0.rectangle([6, 10, 34, 32], fill=C_ASH)
    wd0.line([(8, 12), (32, 30)], fill=C_LIGHT_ASH, width=2) # Cross brace
    wd0.line([(8, 30), (32, 12)], fill=C_LIGHT_ASH, width=2)
    wd0.line([(4, 18), (36, 18)], fill=C_OUTLINE, width=1) # Plating seams
    wd0.line([(4, 26), (36, 26)], fill=C_OUTLINE, width=1)
    quantize_image(w0, palette_rgb, palette_lab).save(os.path.join(fort_dir, "wall", "frame_000.png"))

    # Frame 1: Damaged (66%)
    w1 = Image.new("RGBA", (40, 40), (0, 0, 0, 0))
    wd1 = ImageDraw.Draw(w1)
    wd1.rectangle([4, 10, 36, 34], outline=C_OUTLINE, fill=C_DARK)
    wd1.rectangle([6, 12, 34, 32], fill=C_ASH)
    wd1.line([(8, 14), (24, 26)], fill=C_LIGHT_ASH, width=2)
    wd1.polygon([(26, 10), (34, 10), (30, 24)], fill=C_OUTLINE) # Dent/breach notch
    quantize_image(w1, palette_rgb, palette_lab).save(os.path.join(fort_dir, "wall", "frame_001.png"))

    # Frame 2: Ruined/Crumbled (33%)
    w2 = Image.new("RGBA", (40, 40), (0, 0, 0, 0))
    wd2 = ImageDraw.Draw(w2)
    wd2.polygon([(4, 22), (18, 16), (28, 24), (36, 34), (4, 34)], outline=C_OUTLINE, fill=C_DARK)
    wd2.polygon([(6, 24), (18, 18), (26, 26), (34, 32), (6, 32)], fill=C_ASH)
    wd2.line([(10, 26), (24, 22)], fill=C_LIGHT_ASH, width=1)
    quantize_image(w2, palette_rgb, palette_lab).save(os.path.join(fort_dir, "wall", "frame_002.png"))

    # --- Sentry Base (Brass/steel pedestal) ---
    for f in range(3):
        sb = Image.new("RGBA", (40, 40), (0, 0, 0, 0))
        sbd = ImageDraw.Draw(sb)
        # Mounting ring
        sbd.ellipse([8, 14, 32, 34], outline=C_OUTLINE, fill=C_DARK)
        sbd.ellipse([10, 16, 30, 32], outline=C_OUTLINE, fill=C_BRASS if f < 2 else C_BARK)
        sbd.ellipse([14, 19, 26, 29], outline=C_OUTLINE, fill=C_GOLD if f == 0 else C_ASH)
        if f > 0:
            sbd.line([(12, 18), (18, 28)], fill=C_OUTLINE, width=1) # Crack
        quantize_image(sb, palette_rgb, palette_lab).save(os.path.join(fort_dir, "sentry_base", f"frame_{f:03d}.png"))

    # --- Spike Pit (Sharpened rebar stakes) ---
    for f in range(3):
        sp = Image.new("RGBA", (40, 40), (0, 0, 0, 0))
        spd = ImageDraw.Draw(sp)
        # Pit bed
        spd.rectangle([6, 8, 34, 32], outline=C_OUTLINE, fill=C_DARK)
        # Stakes
        stakes = [(10, 26, 12, 12), (18, 28, 20, 10), (26, 28, 24, 14), (30, 26, 28, 16)]
        for x1, y1, x2, y2 in stakes:
            if f == 2 and x1 > 20: continue # Broken stakes in ruined state
            spd.line([(x1, y1), (x2, y2 if f < 1 else y2 + 4)], fill=C_LIGHT_ASH, width=2)
            spd.point([(x2, y2 if f < 1 else y2 + 4)], fill=C_WHITE)
        quantize_image(sp, palette_rgb, palette_lab).save(os.path.join(fort_dir, "spike_pit", f"frame_{f:03d}.png"))

    # --- Pit (Deep trap ditch with loose boards) ---
    for f in range(2):
        pt = Image.new("RGBA", (40, 40), (0, 0, 0, 0))
        ptd = ImageDraw.Draw(pt)
        ptd.ellipse([4, 6, 36, 34], outline=C_OUTLINE, fill=C_OUTLINE)
        ptd.ellipse([7, 9, 33, 31], fill=(10, 6, 14, 255))
        if f == 0:
            # Concealing boards
            ptd.line([(10, 14), (30, 18)], fill=C_WOOD, width=2)
            ptd.line([(8, 22), (28, 24)], fill=C_BARK, width=2)
        quantize_image(pt, palette_rgb, palette_lab).save(os.path.join(fort_dir, "pit", f"frame_{f:03d}.png"))

    pack_sheet(fort_dir, "assets/sprites/props/fortifications.png", "assets/sprites/props/fortifications.json")
    qa_sheet(fort_dir, palette_path, max_height_variance=0.50)
    print("[batch2] Saved assets/sprites/props/fortifications.png")

    # ─────────────────────────────────────────────────────────────────────────
    # 3. TURRET HEAD (32x32)
    # 8 snapped directions: E, NE, N, NW, W, SW, S, SE
    # ─────────────────────────────────────────────────────────────────────────
    th_dir = "assets/_raw/turret_head/frames"
    os.makedirs(os.path.join(th_dir, "aim"), exist_ok=True)

    dirs = ['east', 'north-east', 'north', 'north-west', 'west', 'south-west', 'south', 'south-east']
    angles = [0, 45, 90, 135, 180, 225, 270, 315]

    for i, (d_name, ang) in enumerate(zip(dirs, angles)):
        t_img = Image.new("RGBA", (32, 32), (0, 0, 0, 0))
        td = ImageDraw.Draw(t_img)
        # Turret dome
        td.ellipse([9, 9, 23, 23], outline=C_OUTLINE, fill=C_BRASS)
        td.ellipse([11, 11, 21, 21], outline=C_OUTLINE, fill=C_GOLD)
        # Barrel pointing in direction ang (math angle: 0 = East, 90 = North)
        rad = math.radians(ang)
        bx = 16 + math.cos(rad) * 9
        by = 16 - math.sin(rad) * 9 # Invert Y for screen coords
        td.line([(16, 16), (int(bx), int(by))], fill=C_DARK, width=3)
        td.line([(16, 16), (int(bx), int(by))], fill=C_ASH, width=1)
        # Lens at tip
        td.point([(int(bx), int(by))], fill=C_TEAL)
        quantize_image(t_img, palette_rgb, palette_lab).save(os.path.join(th_dir, "aim", f"frame_{i:03d}.png"))

    pack_sheet(th_dir, "assets/sprites/props/turret_head.png", "assets/sprites/props/turret_head.json")
    qa_sheet(th_dir, palette_path, max_height_variance=0.50)
    print("[batch2] Saved assets/sprites/props/turret_head.png")

    # ─────────────────────────────────────────────────────────────────────────
    # 4. TURRET BOLT (8x8 projectile)
    # ─────────────────────────────────────────────────────────────────────────
    tb = Image.new("RGBA", (8, 8), (0, 0, 0, 0))
    tbd = ImageDraw.Draw(tb)
    tbd.ellipse([1, 1, 6, 6], outline=C_OUTLINE, fill=C_EMBER)
    tbd.point([(3, 3), (4, 3), (3, 4), (4, 4)], fill=C_GOLD)
    quantize_image(tb, palette_rgb, palette_lab).save("assets/sprites/fx/turret_bolt.png")
    print("[batch2] Saved assets/sprites/fx/turret_bolt.png")

if __name__ == "__main__":
    build_batch2()
