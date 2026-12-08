#!/usr/bin/env python3
import os
import sys
import math
import json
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

def build_batch3():
    palette_path = "assets/palette/blightmind.png"
    palette_rgb = load_palette(palette_path)
    palette_lab = rgb_to_lab(palette_rgb)

    os.makedirs("assets/sprites/boss", exist_ok=True)
    os.makedirs("assets/sprites/tiles", exist_ok=True)
    os.makedirs("assets/sprites/fx", exist_ok=True)

    # ─────────────────────────────────────────────────────────────────────────
    # 1. STRAIN HEART (192x192)
    # Rows:
    #   0: idle pulse (6 frames)
    #   1: telegraph attack (4 frames)
    #   2: hurt (2 frames)
    #   3: mutate / rage (4 frames)
    #   4: death collapse (8 frames)
    # ─────────────────────────────────────────────────────────────────────────
    sh_dir = "assets/_raw/strain_heart/frames"
    os.makedirs(os.path.join(sh_dir, "idle"), exist_ok=True)
    os.makedirs(os.path.join(sh_dir, "telegraph"), exist_ok=True)
    os.makedirs(os.path.join(sh_dir, "hurt"), exist_ok=True)
    os.makedirs(os.path.join(sh_dir, "mutate"), exist_ok=True)
    os.makedirs(os.path.join(sh_dir, "death"), exist_ok=True)

    heart_sheet = Image.new("RGBA", (192 * 8, 192 * 5), (0, 0, 0, 0))

    def draw_heart_frame(f_idx, mode, total_f):
        img = Image.new("RGBA", (192, 192), (0, 0, 0, 0))
        d = ImageDraw.Draw(img)
        cx, cy = 96, 96

        # Calculate pulse scale and offsets
        if mode == 'idle':
            pulse = math.sin((f_idx / total_f) * 2 * math.pi)
            scale = 1.0 + pulse * 0.05
            glow_intensity = 0.5 + pulse * 0.3
            core_col = C_BLIGHT_BRIGHT
        elif mode == 'telegraph':
            # Swelling ready to burst spores
            scale = 1.05 + (f_idx / total_f) * 0.12
            glow_intensity = 0.7 + (f_idx / total_f) * 0.3
            core_col = C_EMBER
        elif mode == 'hurt':
            scale = 0.95 - (f_idx * 0.05)
            glow_intensity = 0.9
            core_col = C_WHITE
        elif mode == 'mutate':
            scale = 1.1 + math.sin(f_idx * 1.5) * 0.08
            glow_intensity = 0.95
            core_col = C_SCARF_BRIGHT
        elif mode == 'death':
            # Collapsing and withering
            collapse = f_idx / total_f
            scale = max(0.1, 1.0 - collapse * 0.7)
            cy = int(cy + collapse * 25)
            glow_intensity = max(0.0, 1.0 - collapse * 1.2)
            core_col = C_ASH

        rw = int(58 * scale)
        rh = int(68 * scale)

        # Roots/tendrils spreading to floor
        num_roots = 8
        for r_i in range(num_roots):
            angle = math.pi * 0.2 + (r_i / (num_roots - 1)) * (math.pi * 0.6)
            rx = cx + math.cos(angle) * (rw * 0.8)
            ry = cy + math.sin(angle) * (rh * 0.8)
            end_x = cx + math.cos(angle) * 88
            end_y = min(184, cy + math.sin(angle) * 85 + 10)
            d.line([(rx, ry), (end_x, end_y)], fill=C_OUTLINE, width=6)
            d.line([(rx, ry), (end_x, end_y)], fill=C_BLIGHT_DARK, width=4)

        # Outer heart mass outline & body
        d.ellipse([cx - rw - 3, cy - rh - 3, cx + rw + 3, cy + rh + 3], fill=C_OUTLINE)
        d.ellipse([cx - rw, cy - rh, cx + rw, cy + rh], fill=C_BLIGHT_DARK)

        # Mid fleshy lobes
        d.ellipse([cx - int(rw*0.8), cy - int(rh*0.7), cx + int(rw*0.2), cy + int(rh*0.8)], fill=C_BLIGHT_MID)
        d.ellipse([cx - int(rw*0.2), cy - int(rh*0.7), cx + int(rw*0.8), cy + int(rh*0.8)], fill=C_BLIGHT_MID)

        # Pulsing inner chamber
        cw = int(rw * 0.5)
        ch = int(rh * 0.5)
        d.ellipse([cx - cw, cy - ch, cx + cw, cy + ch], fill=C_BLIGHT_LIGHT)

        # Core glowing ventricle
        if glow_intensity > 0.05:
            gw = int(cw * 0.6 * glow_intensity)
            gh = int(ch * 0.6 * glow_intensity)
            d.ellipse([cx - gw, cy - gh, cx + gw, cy + gh], fill=core_col)
            # Center bright dot
            d.ellipse([cx - int(gw*0.4), cy - int(gh*0.4), cx + int(gw*0.4), cy + int(gh*0.4)], fill=C_CYAN_LIGHT if mode != 'telegraph' else C_GOLD)

        # Veins branching across flesh
        for v in [(-25, -20, -10, 25), (20, -25, 15, 30), (-15, -40, 0, -15)]:
            d.line([(cx + v[0], cy + v[1]), (cx + v[2], cy + v[3])], fill=C_BLIGHT_BRIGHT if mode != 'death' else C_DARK, width=2)

        return img

    row_configs = [
        (0, 'idle', 6),
        (1, 'telegraph', 4),
        (2, 'hurt', 2),
        (3, 'mutate', 4),
        (4, 'death', 8)
    ]

    for row_idx, mode, frame_count in row_configs:
        for f_idx in range(frame_count):
            frame = draw_heart_frame(f_idx, mode, frame_count)
            quant_f = quantize_image(frame, palette_rgb, palette_lab)
            quant_f.save(os.path.join(sh_dir, mode, f"frame_{f_idx:03d}.png"))
            heart_sheet.paste(quant_f, (f_idx * 192, row_idx * 192))

    quant_heart = quantize_image(heart_sheet, palette_rgb, palette_lab)
    quant_heart.save("assets/sprites/boss/strain_heart.png")

    # Write strain_heart.json frame metadata
    sh_meta = {
        "frameWidth": 192,
        "frameHeight": 192,
        "animations": {
            "idle": {"row": 0, "frames": 6, "frameRate": 8, "repeat": -1},
            "telegraph": {"row": 1, "frames": 4, "frameRate": 8, "repeat": 0},
            "hurt": {"row": 2, "frames": 2, "frameRate": 8, "repeat": 0},
            "mutate": {"row": 3, "frames": 4, "frameRate": 8, "repeat": 0},
            "death": {"row": 4, "frames": 8, "frameRate": 6, "repeat": 0}
        }
    }
    with open("assets/sprites/boss/strain_heart.json", "w") as f:
        json.dump(sh_meta, f, indent=2)

    # ─────────────────────────────────────────────────────────────────────────
    # 2. BLIGHT VESSELS (64x64, 4 states: dormant, active, cracked, broken)
    # ─────────────────────────────────────────────────────────────────────────
    vessel_sheet = Image.new("RGBA", (64 * 4, 64), (0, 0, 0, 0))

    for state_idx, state_name in enumerate(["dormant", "active", "cracked", "broken"]):
        vf = Image.new("RGBA", (64, 64), (0, 0, 0, 0))
        vd = ImageDraw.Draw(vf)
        cx, cy = 32, 34

        # Pedestal / connecting roots
        vd.polygon([(20, 56), (44, 56), (36, 44), (28, 44)], fill=C_OUTLINE)
        vd.polygon([(22, 54), (42, 54), (35, 45), (29, 45)], fill=C_BLIGHT_DARK)

        if state_name == 'broken':
            # Deflated withered husk
            vd.ellipse([18, 32, 46, 50], fill=C_OUTLINE)
            vd.ellipse([20, 34, 44, 48], fill=C_DARK)
            vd.line([(24, 38), (38, 44)], fill=C_ASH, width=2)
            vd.line([(30, 36), (34, 46)], fill=C_ASH, width=1)
        else:
            # Bulbous fleshy sac
            vd.ellipse([14, 12, 50, 48], fill=C_OUTLINE)
            vd.ellipse([16, 14, 48, 46], fill=C_BLIGHT_DARK)

            if state_name == 'dormant':
                # Dim interior
                vd.ellipse([22, 20, 42, 40], fill=C_BLIGHT_MID)
                vd.ellipse([26, 24, 38, 36], fill=C_BLIGHT_LIGHT)
            elif state_name == 'active':
                # Blazing glowing core with bright pulses
                vd.ellipse([20, 18, 44, 42], fill=C_BLIGHT_LIGHT)
                vd.ellipse([24, 22, 40, 38], fill=C_BLIGHT_BRIGHT)
                vd.ellipse([28, 26, 36, 34], fill=C_CYAN_LIGHT)
                # Outer glow rim
                vd.arc([15, 13, 49, 47], 0, 360, fill=C_BLIGHT_BRIGHT, width=1)
            elif state_name == 'cracked':
                # Active but fissures
                vd.ellipse([20, 18, 44, 42], fill=C_BLIGHT_LIGHT)
                vd.ellipse([25, 23, 39, 37], fill=C_EMBER)
                vd.line([(18, 20), (32, 32), (28, 44)], fill=C_WHITE, width=2)
                vd.line([(42, 18), (34, 28), (40, 40)], fill=C_WHITE, width=2)

        vessel_sheet.paste(vf, (state_idx * 64, 0))

    quant_vessel = quantize_image(vessel_sheet, palette_rgb, palette_lab)
    quant_vessel.save("assets/sprites/boss/vessel.png")

    with open("assets/sprites/boss/vessel.json", "w") as f:
        json.dump({
            "frameWidth": 64,
            "frameHeight": 64,
            "states": {"dormant": 0, "active": 1, "cracked": 2, "broken": 3}
        }, f, indent=2)

    # ─────────────────────────────────────────────────────────────────────────
    # 3. BOSS PROJECTILES & TELEGRAPHS
    # spore: 16x16 (3 frames)
    # slam telegraph: 32x32 (1 frame)
    # ─────────────────────────────────────────────────────────────────────────
    proj_sheet = Image.new("RGBA", (16 * 4, 16), (0, 0, 0, 0))
    for f_i in range(3):
        sf = Image.new("RGBA", (16, 16), (0, 0, 0, 0))
        sd = ImageDraw.Draw(sf)
        r = 3 + f_i
        sd.ellipse([8 - r - 1, 8 - r - 1, 8 + r + 1, 8 + r + 1], fill=C_OUTLINE)
        sd.ellipse([8 - r, 8 - r, 8 + r, 8 + r], fill=C_BLIGHT_MID)
        sd.ellipse([8 - (r-1), 8 - (r-1), 8 + (r-1), 8 + (r-1)], fill=C_BLIGHT_BRIGHT)
        sd.ellipse([7, 7, 9, 9], fill=C_CYAN_LIGHT)
        proj_sheet.paste(sf, (f_i * 16, 0))

    quant_proj = quantize_image(proj_sheet, palette_rgb, palette_lab)
    quant_proj.save("assets/sprites/boss/boss_spore.png")

    # 32x32 Ground Slam Telegraph Decal
    slam_decal = Image.new("RGBA", (32, 32), (0, 0, 0, 0))
    slam_draw = ImageDraw.Draw(slam_decal)
    slam_draw.ellipse([2, 2, 29, 29], outline=C_SCARF_BRIGHT, width=2)
    slam_draw.ellipse([6, 6, 25, 25], outline=C_EMBER, width=1)
    slam_draw.line([(8, 16), (24, 16)], fill=C_EMBER, width=1)
    slam_draw.line([(16, 8), (16, 24)], fill=C_EMBER, width=1)
    quant_slam = quantize_image(slam_decal, palette_rgb, palette_lab)
    quant_slam.save("assets/sprites/boss/slam_telegraph.png")

    # ─────────────────────────────────────────────────────────────────────────
    # 4. BLIGHT FOG (256x256 seamless looping soft texture)
    # ─────────────────────────────────────────────────────────────────────────
    fog_img = Image.new("RGBA", (256, 256), (0, 0, 0, 0))
    fog_arr = np.zeros((256, 256, 4), dtype=np.uint8)

    for y in range(256):
        for x in range(256):
            # 2D noise / sin blend
            v1 = math.sin(x * 0.05) + math.cos(y * 0.05)
            v2 = math.sin((x + y) * 0.03) + math.cos((x - y) * 0.03)
            val = (v1 + v2 + 4.0) / 8.0 # 0.0 to 1.0

            if val > 0.4:
                alpha = int((val - 0.4) * 1.66 * 140)
                fog_arr[y, x] = [C_BLIGHT_DARK[0], C_BLIGHT_DARK[1], C_BLIGHT_DARK[2], min(140, alpha)]
            else:
                fog_arr[y, x] = [0, 0, 0, 0]

    fog_img = Image.fromarray(fog_arr, "RGBA")
    quant_fog = quantize_image(fog_img, palette_rgb, palette_lab)
    quant_fog.save("assets/sprites/fx/blight_fog.png")

    # ─────────────────────────────────────────────────────────────────────────
    # 5. DUNGEON TILESET (32x32 tiles, 8 cols x 4 rows = 256x128)
    # ─────────────────────────────────────────────────────────────────────────
    tileset_img = Image.new("RGBA", (256, 128), (0, 0, 0, 0))

    def make_tile(col, row):
        tile = Image.new("RGBA", (32, 32), (0, 0, 0, 0))
        d = ImageDraw.Draw(tile)
        idx = row * 8 + col

        if row == 0:
            # Floors
            if col < 4:
                # Flesh-stone floor variants
                d.rectangle([0, 0, 31, 31], fill=C_DARK)
                d.rectangle([1, 1, 30, 30], fill=C_ASH)
                # Stone cracks & sinew
                if col == 0:
                    d.line([(4, 6), (14, 18), (28, 22)], fill=C_BLIGHT_DARK, width=2)
                    d.line([(5, 7), (13, 17)], fill=C_BLIGHT_MID, width=1)
                elif col == 1:
                    d.line([(26, 4), (16, 16), (8, 28)], fill=C_BLIGHT_DARK, width=2)
                elif col == 2:
                    d.ellipse([10, 10, 22, 22], fill=C_BLIGHT_DARK)
                    d.ellipse([12, 12, 20, 20], fill=C_BLIGHT_MID)
                elif col == 3:
                    d.line([(0, 16), (31, 16)], fill=C_BLIGHT_MID, width=3)
                    d.line([(0, 16), (31, 16)], fill=C_BLIGHT_BRIGHT, width=1)
            elif col == 4:
                # Liquid puddle
                d.rectangle([0, 0, 31, 31], fill=C_ASH)
                d.ellipse([4, 6, 27, 25], fill=C_BLIGHT_DARK)
                d.ellipse([6, 8, 25, 23], fill=C_BLIGHT_MID)
                d.ellipse([10, 12, 21, 19], fill=C_BLIGHT_LIGHT)
            elif col == 5:
                # Corrupted estate parquet / stone
                d.rectangle([0, 0, 31, 31], fill=C_DARK)
                d.rectangle([2, 2, 14, 14], fill=C_BARK)
                d.rectangle([17, 2, 29, 14], fill=C_WOOD)
                d.rectangle([2, 17, 14, 29], fill=C_WOOD)
                d.rectangle([17, 17, 29, 29], fill=C_BARK)
                # Grime
                d.line([(8, 4), (24, 28)], fill=C_BLIGHT_DARK, width=1)
            elif col == 6:
                # Void / Pit tile
                d.rectangle([0, 0, 31, 31], fill=C_OUTLINE)
            elif col == 7:
                # Altar / Boss center tile
                d.rectangle([0, 0, 31, 31], fill=C_BLIGHT_DARK)
                d.ellipse([4, 4, 27, 27], fill=C_BLIGHT_MID)
                d.ellipse([8, 8, 23, 23], fill=C_BLIGHT_LIGHT)

        elif row == 1:
            # Walls
            if col == 0:
                # Wall Top-Face (solid stone boundary with organic fleshy rim)
                d.rectangle([0, 0, 31, 31], fill=C_OUTLINE)
                d.rectangle([2, 2, 29, 29], fill=C_BLIGHT_DARK)
                d.rectangle([4, 4, 27, 27], fill=C_DARK)
            elif col == 1:
                # Wall Front-Face (depth view with ribbed texture)
                d.rectangle([0, 0, 31, 31], fill=C_OUTLINE)
                d.rectangle([1, 0, 30, 31], fill=C_BLIGHT_DARK)
                for y in range(4, 28, 6):
                    d.line([(2, y), (29, y)], fill=C_BLIGHT_MID, width=2)
                    d.line([(2, y+2), (29, y+2)], fill=C_DARK, width=1)
            elif col == 2:
                # Wall Front-Face variant with conduit cable
                d.rectangle([0, 0, 31, 31], fill=C_BLIGHT_DARK)
                d.line([(16, 0), (16, 31)], fill=C_BRASS, width=3)
                d.line([(16, 0), (16, 31)], fill=C_GOLD, width=1)
                d.line([(2, 12), (29, 12)], fill=C_DARK, width=1)
            elif col == 3:
                # Corrupted Estate wall (brick masonry)
                d.rectangle([0, 0, 31, 31], fill=C_OUTLINE)
                d.rectangle([1, 1, 30, 30], fill=C_BARK)
                for y in [8, 16, 24]:
                    d.line([(1, y), (30, y)], fill=C_DARK, width=1)
                d.line([(10, 1), (10, 8)], fill=C_DARK, width=1)
                d.line([(20, 8), (20, 16)], fill=C_DARK, width=1)
                d.line([(12, 16), (12, 24)], fill=C_DARK, width=1)
            elif col == 4:
                # Wall corner pillar
                d.rectangle([0, 0, 31, 31], fill=C_OUTLINE)
                d.rectangle([3, 3, 28, 28], fill=C_BLIGHT_MID)
                d.rectangle([6, 6, 25, 25], fill=C_BLIGHT_LIGHT)
            elif col == 5:
                # Wall fissure with glowing eye
                d.rectangle([0, 0, 31, 31], fill=C_BLIGHT_DARK)
                d.line([(8, 4), (16, 28)], fill=C_OUTLINE, width=4)
                d.ellipse([14, 14, 18, 18], fill=C_BLIGHT_BRIGHT)
            elif col == 6:
                # Archway top
                d.rectangle([0, 0, 31, 12], fill=C_OUTLINE)
                d.arc([0, -10, 31, 24], 0, 180, fill=C_BLIGHT_MID, width=3)
            elif col == 7:
                # Pipe junction
                d.rectangle([0, 0, 31, 31], fill=C_BLIGHT_DARK)
                d.ellipse([8, 8, 23, 23], fill=C_BRASS)
                d.ellipse([12, 12, 19, 19], fill=C_DARK)

        elif row == 2:
            # Interactive Mechanisms & Doors
            if col == 0:
                # Pressure plate UP (brass ring, unpressed)
                d.rectangle([0, 0, 31, 31], fill=C_ASH)
                d.ellipse([4, 4, 27, 27], fill=C_OUTLINE)
                d.ellipse([6, 6, 25, 25], fill=C_BRASS)
                d.ellipse([10, 10, 21, 21], fill=C_TEAL)
            elif col == 1:
                # Pressure plate DOWN (pressed, blazing cyan)
                d.rectangle([0, 0, 31, 31], fill=C_ASH)
                d.ellipse([6, 6, 25, 25], fill=C_OUTLINE)
                d.ellipse([7, 7, 24, 24], fill=C_TEAL)
                d.ellipse([10, 10, 21, 21], fill=C_CYAN_LIGHT)
            elif col == 2:
                # Membrane door CLOSED (clenched fleshy sphincter)
                d.rectangle([0, 0, 31, 31], fill=C_OUTLINE)
                d.rectangle([2, 2, 29, 29], fill=C_BLIGHT_DARK)
                for r in range(4):
                    d.line([(16, 16), (int(16 + math.cos(r*1.5)*14), int(16 + math.sin(r*1.5)*14))], fill=C_BLIGHT_MID, width=3)
                d.ellipse([12, 12, 19, 19], fill=C_BLIGHT_BRIGHT)
            elif col == 3:
                # Membrane door PARTING / OPENING
                d.rectangle([0, 0, 31, 31], fill=C_OUTLINE)
                d.ellipse([6, 6, 25, 25], fill=C_BLIGHT_DARK)
                d.ellipse([10, 10, 21, 21], fill=C_DARK)
            elif col == 4:
                # Membrane door OPEN (passable hole)
                d.rectangle([0, 0, 31, 31], fill=C_DARK)
                d.ellipse([2, 2, 29, 29], fill=C_BLIGHT_DARK)
                d.ellipse([6, 6, 25, 25], fill=C_ASH)
            elif col == 5:
                # Crawlspace vent CLOSED (brass grate)
                d.rectangle([0, 0, 31, 31], fill=C_BLIGHT_DARK)
                d.rectangle([4, 6, 27, 25], fill=C_OUTLINE)
                d.rectangle([6, 8, 25, 23], fill=C_DARK)
                for x in range(9, 24, 4):
                    d.line([(x, 8), (x, 23)], fill=C_BRASS, width=2)
            elif col == 6:
                # Crawlspace vent OPEN (dark passage)
                d.rectangle([0, 0, 31, 31], fill=C_BLIGHT_DARK)
                d.rectangle([4, 6, 27, 25], fill=C_OUTLINE)
                d.rectangle([6, 8, 25, 23], fill=C_OUTLINE)
                d.rectangle([8, 10, 23, 21], fill=C_DARK)
            elif col == 7:
                # Pustule light (wall bio-luminescence)
                d.rectangle([0, 0, 31, 31], fill=C_BLIGHT_DARK)
                d.ellipse([8, 8, 23, 23], fill=C_BLIGHT_MID)
                d.ellipse([11, 11, 20, 20], fill=C_BLIGHT_BRIGHT)
                d.ellipse([14, 14, 17, 17], fill=C_CYAN_LIGHT)

        elif row == 3:
            # Shrines & Special
            if col == 0:
                # Rest-shrine UNLIT (brass basin with dormant White-Root sapling)
                d.rectangle([0, 0, 31, 31], fill=C_ASH)
                d.ellipse([4, 16, 27, 28], fill=C_BRASS)
                d.line([(16, 18), (16, 6)], fill=C_BARK, width=2)
                d.line([(16, 12), (12, 8)], fill=C_ROOT, width=1)
                d.line([(16, 10), (20, 6)], fill=C_ROOT, width=1)
            elif col == 1:
                # Rest-shrine LIT (White-Root blooming with calm white/teal light)
                d.rectangle([0, 0, 31, 31], fill=C_ASH)
                d.ellipse([4, 16, 27, 28], fill=C_BRASS)
                d.ellipse([8, 4, 23, 19], fill=C_TEAL)
                d.ellipse([11, 7, 20, 16], fill=C_CYAN_LIGHT)
                d.line([(16, 18), (16, 8)], fill=C_WHITE, width=2)
            elif col == 2:
                # Arena floor rune (concentric teal/violet circle)
                d.rectangle([0, 0, 31, 31], fill=C_DARK)
                d.ellipse([2, 2, 29, 29], outline=C_BLIGHT_MID, width=1)
                d.ellipse([8, 8, 23, 23], outline=C_TEAL, width=1)
            elif col == 3:
                # Bone / rubble scatter
                d.rectangle([0, 0, 31, 31], fill=C_ASH)
                d.line([(8, 10), (14, 22)], fill=C_WHITE, width=2)
                d.line([(18, 14), (24, 18)], fill=C_LIGHT_ASH, width=2)
            else:
                # Additional decorative accents
                d.rectangle([0, 0, 31, 31], fill=C_DARK)
                d.line([(0, 0), (31, 31)], fill=C_BLIGHT_DARK, width=2)

        return tile

    for r in range(4):
        for c in range(8):
            tile = make_tile(c, r)
            tileset_img.paste(tile, (c * 32, r * 32))

    quant_tileset = quantize_image(tileset_img, palette_rgb, palette_lab)
    quant_tileset.save("assets/sprites/tiles/dungeon_tiles.png")

    with open("assets/sprites/tiles/dungeon_tiles.json", "w") as f:
        json.dump({
            "tileWidth": 32,
            "tileHeight": 32,
            "columns": 8,
            "rows": 4,
            "tileMapping": {
                "floor_plain": 0,
                "floor_crack1": 1,
                "floor_crack2": 2,
                "floor_vein": 3,
                "floor_puddle": 4,
                "floor_estate": 5,
                "void": 6,
                "floor_altar": 7,
                "wall_top": 8,
                "wall_front": 9,
                "wall_conduit": 10,
                "wall_estate": 11,
                "wall_pillar": 12,
                "wall_eye": 13,
                "archway": 14,
                "pipe": 15,
                "pressure_plate_up": 16,
                "pressure_plate_down": 17,
                "membrane_door_closed": 18,
                "membrane_door_opening": 19,
                "membrane_door_open": 20,
                "vent_closed": 21,
                "vent_open": 22,
                "pustule_light": 23,
                "rest_shrine_dormant": 24,
                "rest_shrine_lit": 25,
                "arena_rune": 26,
                "rubble": 27
            }
        }, f, indent=2)

    print("[build_batch3] Finished generating Batch 3: Strain Heart, Vessels, Projectiles, Fog, and Dungeon Tileset.")

    # Run QA check on Strain Heart frames
    qa_sheet(sh_dir, palette_path, max_height_variance=0.80)

if __name__ == "__main__":
    build_batch3()
