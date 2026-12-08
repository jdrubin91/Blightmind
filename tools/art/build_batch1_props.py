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
# Row 1 Darks & neutrals:
C_OUTLINE = hex_to_rgb('120c18')
C_DARK = hex_to_rgb('1f1a26')
C_ASH = hex_to_rgb('463f4f')
C_LIGHT_ASH = hex_to_rgb('9a93a0')
C_WHITE = hex_to_rgb('d8d2cf')

# Row 2 Blight:
C_BLIGHT_DARK = hex_to_rgb('2d1640')
C_BLIGHT_MID = hex_to_rgb('6e2a86')
C_BLIGHT_LIGHT = hex_to_rgb('c95ad6')
C_BLIGHT_BRIGHT = hex_to_rgb('ff6ef2')

# Row 3 Old World & nature:
C_WOOD_DARK = hex_to_rgb('3a4a2c')
C_ROOT = hex_to_rgb('56693a')
C_BARK = hex_to_rgb('5a4632')
C_WOOD = hex_to_rgb('8a6a45')

# Row 4 Life & tech:
C_SCARF_DEEP = hex_to_rgb('7a1f24')
C_SCARF_MID = hex_to_rgb('c4343a')
C_SCARF_BRIGHT = hex_to_rgb('ff5a4f')
C_EMBER = hex_to_rgb('ff9a3c')
C_GOLD = hex_to_rgb('ffd36b')
C_BRASS = hex_to_rgb('b08a4a')
C_TEAL = hex_to_rgb('3fb6b0')
C_CYAN_LIGHT = hex_to_rgb('bff7ff')

def build_batch1():
    palette_path = "assets/palette/blightmind.png"
    palette_rgb = load_palette(palette_path)
    palette_lab = rgb_to_lab(palette_rgb)

    os.makedirs("assets/sprites/fx", exist_ok=True)
    os.makedirs("assets/sprites/props", exist_ok=True)

    # ─────────────────────────────────────────────────────────────────────────
    # 1. SHADOW (assets/sprites/fx/shadow.png: 24x12)
    # ─────────────────────────────────────────────────────────────────────────
    shadow_img = Image.new("RGBA", (24, 12), (0, 0, 0, 0))
    s_draw = ImageDraw.Draw(shadow_img)
    # Outer dark rim
    s_draw.ellipse([2, 2, 21, 9], fill=C_DARK)
    # Inner dense core
    s_draw.ellipse([5, 4, 18, 7], fill=C_OUTLINE)
    q_shadow = quantize_image(shadow_img, palette_rgb, palette_lab)
    q_shadow.save("assets/sprites/fx/shadow.png")
    print("[batch1] Saved assets/sprites/fx/shadow.png")

    # ─────────────────────────────────────────────────────────────────────────
    # 2. PANIC RING (assets/sprites/fx/panic_ring.png: 128x128, 6 frames)
    # ─────────────────────────────────────────────────────────────────────────
    panic_dir = "assets/_raw/panic_ring/frames/ring"
    os.makedirs(panic_dir, exist_ok=True)
    radii = [10, 22, 34, 46, 56, 60]
    for f, r in enumerate(radii):
        frame = Image.new("RGBA", (128, 128), (0, 0, 0, 0))
        cx, cy = 64, 64
        # Draw pixel ring
        for y in range(cy - r - 4, cy + r + 5):
            for x in range(cx - r - 4, cx + r + 5):
                dist = math.hypot(x - cx, y - cy)
                diff = abs(dist - r)
                if diff <= 1.2:
                    frame.putpixel((x, y), (*C_CYAN_LIGHT, 255))
                elif diff <= 2.2:
                    frame.putpixel((x, y), (*C_TEAL, 255))
                elif diff <= 3.0 and f < 4:
                    frame.putpixel((x, y), (*C_BLIGHT_MID, 255))
        q = quantize_image(frame, palette_rgb, palette_lab)
        q.save(os.path.join(panic_dir, f"frame_{f:03d}.png"))

    pack_sheet("assets/_raw/panic_ring/frames", "assets/sprites/fx/panic_ring.png", "assets/sprites/fx/panic_ring.json")
    qa_sheet("assets/_raw/panic_ring/frames", palette_path, allow_fx=True)
    print("[batch1] Saved assets/sprites/fx/panic_ring.png")

    # ─────────────────────────────────────────────────────────────────────────
    # 3. TAG MARKER (assets/sprites/fx/tag_marker.png: 16x16, 4 frames)
    # Red-thread eye glyph pulsating above tagged enemies
    # ─────────────────────────────────────────────────────────────────────────
    tag_dir = "assets/_raw/tag_marker/frames/tag"
    os.makedirs(tag_dir, exist_ok=True)
    for f in range(4):
        frame = Image.new("RGBA", (16, 16), (0, 0, 0, 0))
        d = ImageDraw.Draw(frame)
        # Eye diamond / almond shape
        pulse_c = [C_SCARF_DEEP, C_SCARF_MID, C_SCARF_BRIGHT, C_SCARF_MID][f]
        d.polygon([(8, 4), (13, 8), (8, 12), (3, 8)], outline=C_OUTLINE, fill=pulse_c)
        # Center pupil (cyan Ancient Light thread / pupil)
        d.point([(8, 8)], fill=C_CYAN_LIGHT)
        q = quantize_image(frame, palette_rgb, palette_lab)
        q.save(os.path.join(tag_dir, f"frame_{f:03d}.png"))

    pack_sheet("assets/_raw/tag_marker/frames", "assets/sprites/fx/tag_marker.png", "assets/sprites/fx/tag_marker.json")
    qa_sheet("assets/_raw/tag_marker/frames", palette_path, max_height_variance=0.20)
    print("[batch1] Saved assets/sprites/fx/tag_marker.png")

    # ─────────────────────────────────────────────────────────────────────────
    # 4. SCARF FRAGMENT (assets/sprites/props/scarf_fragment.png: 32x32, 4 frames)
    # Torn red scarf piece floating with gentle sine flutter
    # ─────────────────────────────────────────────────────────────────────────
    frag_dir = "assets/_raw/scarf_fragment/frames/flutter"
    os.makedirs(frag_dir, exist_ok=True)
    for f in range(4):
        frame = Image.new("RGBA", (32, 32), (0, 0, 0, 0))
        d = ImageDraw.Draw(frame)
        y_bob = [0, -1, -2, -1][f]
        # Draw frayed cloth piece
        points = [
            (8, 18 + y_bob), (14, 12 + y_bob), (22, 11 + y_bob),
            (25, 14 + y_bob), (18, 21 + y_bob), (11, 22 + y_bob)
        ]
        d.polygon(points, outline=C_OUTLINE, fill=C_SCARF_MID)
        # Highlights & fray tassels
        d.line([(10, 15 + y_bob), (21, 13 + y_bob)], fill=C_SCARF_BRIGHT)
        d.line([(8, 18 + y_bob), (6, 21 + y_bob)], fill=C_SCARF_DEEP)
        d.line([(11, 22 + y_bob), (10, 25 + y_bob)], fill=C_SCARF_DEEP)
        # Ancient Light rim glow
        if f % 2 == 1:
            d.point([(23, 11 + y_bob), (25, 14 + y_bob)], fill=C_CYAN_LIGHT)
        q = quantize_image(frame, palette_rgb, palette_lab)
        q.save(os.path.join(frag_dir, f"frame_{f:03d}.png"))

    pack_sheet("assets/_raw/scarf_fragment/frames", "assets/sprites/props/scarf_fragment.png", "assets/sprites/props/scarf_fragment.json")
    qa_sheet("assets/_raw/scarf_fragment/frames", palette_path, max_height_variance=0.20)
    print("[batch1] Saved assets/sprites/props/scarf_fragment.png")

    # ─────────────────────────────────────────────────────────────────────────
    # 5. PICKUPS (assets/sprites/props/threads_pickup.png & pure_thread_pickup.png)
    # 16x16 frames, 3 frames shimmer
    # ─────────────────────────────────────────────────────────────────────────
    threads_dir = "assets/_raw/threads_pickup/frames/shimmer"
    os.makedirs(threads_dir, exist_ok=True)
    for f in range(3):
        frame = Image.new("RGBA", (16, 16), (0, 0, 0, 0))
        d = ImageDraw.Draw(frame)
        color = [C_TEAL, C_CYAN_LIGHT, C_WHITE][f]
        d.polygon([(8, 4), (12, 8), (8, 12), (4, 8)], outline=C_OUTLINE, fill=color)
        d.point([(8, 8)], fill=C_WHITE)
        q = quantize_image(frame, palette_rgb, palette_lab)
        q.save(os.path.join(threads_dir, f"frame_{f:03d}.png"))

    pack_sheet("assets/_raw/threads_pickup/frames", "assets/sprites/props/threads_pickup.png", "assets/sprites/props/threads_pickup.json")
    qa_sheet("assets/_raw/threads_pickup/frames", palette_path, max_height_variance=0.20)
    print("[batch1] Saved assets/sprites/props/threads_pickup.png")

    pure_dir = "assets/_raw/pure_thread_pickup/frames/gold"
    os.makedirs(pure_dir, exist_ok=True)
    for f in range(3):
        frame = Image.new("RGBA", (16, 16), (0, 0, 0, 0))
        d = ImageDraw.Draw(frame)
        color = [C_BRASS, C_GOLD, C_EMBER][f]
        d.polygon([(8, 3), (13, 8), (8, 13), (3, 8)], outline=C_OUTLINE, fill=color)
        d.point([(8, 8)], fill=C_WHITE)
        q = quantize_image(frame, palette_rgb, palette_lab)
        q.save(os.path.join(pure_dir, f"frame_{f:03d}.png"))

    pack_sheet("assets/_raw/pure_thread_pickup/frames", "assets/sprites/props/pure_thread_pickup.png", "assets/sprites/props/pure_thread_pickup.json")
    qa_sheet("assets/_raw/pure_thread_pickup/frames", palette_path, max_height_variance=0.20)
    print("[batch1] Saved assets/sprites/props/pure_thread_pickup.png")

    # ─────────────────────────────────────────────────────────────────────────
    # 6. TRAPS: trap_vine, trap_glass, trap_noise (32x32 frames)
    # ─────────────────────────────────────────────────────────────────────────
    # trap_vine: armed (2f), trigger (4f)
    v_dir = "assets/_raw/trap_vine/frames"
    os.makedirs(os.path.join(v_dir, "armed"), exist_ok=True)
    os.makedirs(os.path.join(v_dir, "trigger"), exist_ok=True)
    for f in range(2):
        frame = Image.new("RGBA", (32, 32), (0, 0, 0, 0))
        d = ImageDraw.Draw(frame)
        # Coiled pale root loop on ground
        col = C_ROOT if f == 0 else C_WHITE
        d.ellipse([8, 16, 24, 26], outline=C_OUTLINE, width=2)
        d.arc([9, 17, 23, 25], start=30, end=300, fill=col, width=2)
        d.point([(16, 21), (12, 19)], fill=C_BARK)
        q = quantize_image(frame, palette_rgb, palette_lab)
        q.save(os.path.join(v_dir, "armed", f"frame_{f:03d}.png"))

    for f in range(4):
        frame = Image.new("RGBA", (32, 32), (0, 0, 0, 0))
        d = ImageDraw.Draw(frame)
        h_vine = [6, 12, 16, 20][f]
        d.ellipse([8, 18, 24, 28], outline=C_OUTLINE, fill=C_DARK)
        # Whipping vines
        d.line([(10, 24), (8, 24 - h_vine)], fill=C_WHITE, width=2)
        d.line([(22, 24), (24, 24 - h_vine)], fill=C_WHITE, width=2)
        d.line([(16, 24), (16, 22 - h_vine)], fill=C_ROOT, width=2)
        q = quantize_image(frame, palette_rgb, palette_lab)
        q.save(os.path.join(v_dir, "trigger", f"frame_{f:03d}.png"))

    pack_sheet(v_dir, "assets/sprites/props/trap_vine.png", "assets/sprites/props/trap_vine.json")
    qa_sheet(v_dir, palette_path, max_height_variance=1.5)
    print("[batch1] Saved assets/sprites/props/trap_vine.png")

    # trap_glass: armed (2f glint), trigger (4f shatter)
    g_dir = "assets/_raw/trap_glass/frames"
    os.makedirs(os.path.join(g_dir, "armed"), exist_ok=True)
    os.makedirs(os.path.join(g_dir, "trigger"), exist_ok=True)
    for f in range(2):
        frame = Image.new("RGBA", (32, 32), (0, 0, 0, 0))
        d = ImageDraw.Draw(frame)
        # Teal glass shards clustered on ground
        d.polygon([(10, 24), (14, 18), (16, 25)], outline=C_OUTLINE, fill=C_TEAL)
        d.polygon([(17, 26), (20, 19), (23, 24)], outline=C_OUTLINE, fill=C_CYAN_LIGHT if f==1 else C_TEAL)
        d.polygon([(13, 27), (18, 24), (21, 28)], outline=C_OUTLINE, fill=C_DARK)
        q = quantize_image(frame, palette_rgb, palette_lab)
        q.save(os.path.join(g_dir, "armed", f"frame_{f:03d}.png"))

    for f in range(4):
        frame = Image.new("RGBA", (32, 32), (0, 0, 0, 0))
        d = ImageDraw.Draw(frame)
        spread = [2, 4, 6, 8][f]
        d.point([(16 - spread, 22 - spread), (16 + spread, 22 - spread), (16 - spread, 24 + spread), (16 + spread, 24 + spread)], fill=C_CYAN_LIGHT)
        d.point([(16, 22 - spread), (16, 24 + spread), (16 - spread, 23), (16 + spread, 23)], fill=C_TEAL)
        q = quantize_image(frame, palette_rgb, palette_lab)
        q.save(os.path.join(g_dir, "trigger", f"frame_{f:03d}.png"))

    pack_sheet(g_dir, "assets/sprites/props/trap_glass.png", "assets/sprites/props/trap_glass.json")
    qa_sheet(g_dir, palette_path, max_height_variance=1.5)
    print("[batch1] Saved assets/sprites/props/trap_glass.png")

    # trap_noise: idle (1f), ringing (4f)
    n_dir = "assets/_raw/trap_noise/frames"
    os.makedirs(os.path.join(n_dir, "idle"), exist_ok=True)
    os.makedirs(os.path.join(n_dir, "ringing"), exist_ok=True)
    f0 = Image.new("RGBA", (32, 32), (0, 0, 0, 0))
    d0 = ImageDraw.Draw(f0)
    # Brass clockwork bell on pedestal
    d0.rectangle([12, 24, 20, 27], outline=C_OUTLINE, fill=C_DARK)
    d0.ellipse([10, 16, 22, 25], outline=C_OUTLINE, fill=C_BRASS)
    d0.point([(16, 18), (15, 19)], fill=C_GOLD)
    q0 = quantize_image(f0, palette_rgb, palette_lab)
    q0.save(os.path.join(n_dir, "idle", "frame_000.png"))

    for f in range(4):
        frame = Image.new("RGBA", (32, 32), (0, 0, 0, 0))
        d = ImageDraw.Draw(frame)
        tilt = [-1, 1, -1, 1][f]
        d.rectangle([12, 24, 20, 27], outline=C_OUTLINE, fill=C_DARK)
        d.ellipse([10 + tilt, 16, 22 + tilt, 25], outline=C_OUTLINE, fill=C_GOLD if f%2==0 else C_BRASS)
        # Sound ripples
        ring_r = [3, 6, 9, 12][f]
        d.arc([16 - ring_r, 20 - ring_r, 16 + ring_r, 20 + ring_r], start=180, end=360, fill=C_CYAN_LIGHT)
        q = quantize_image(frame, palette_rgb, palette_lab)
        q.save(os.path.join(n_dir, "ringing", f"frame_{f:03d}.png"))

    pack_sheet(n_dir, "assets/sprites/props/trap_noise.png", "assets/sprites/props/trap_noise.json")
    qa_sheet(n_dir, palette_path, max_height_variance=0.75)
    print("[batch1] Saved assets/sprites/props/trap_noise.png")

    # ─────────────────────────────────────────────────────────────────────────
    # 7. ARROWS (assets/sprites/fx/damage_arrow.png, tracking_arrow.png, arrows.png)
    # Drawn pointing East (x increases rightward), centered vertically in 16x16
    # ─────────────────────────────────────────────────────────────────────────
    arrow_dir = "assets/_raw/arrows/frames/types"
    os.makedirs(arrow_dir, exist_ok=True)

    # Frame 0: Damage arrow (White-Root shaft, iron tip)
    f_dmg = Image.new("RGBA", (16, 16), (0, 0, 0, 0))
    d_dmg = ImageDraw.Draw(f_dmg)
    d_dmg.line([(2, 8), (11, 8)], fill=C_WHITE, width=1)
    d_dmg.polygon([(10, 6), (14, 8), (10, 10)], outline=C_OUTLINE, fill=C_ASH)
    d_dmg.line([(2, 6), (4, 8), (2, 10)], fill=C_BARK)
    q_dmg = quantize_image(f_dmg, palette_rgb, palette_lab)
    q_dmg.save("assets/sprites/fx/damage_arrow.png")
    q_dmg.save(os.path.join(arrow_dir, "frame_000.png"))

    # Frame 1: White-Root full draw arrow (gleaming with Ancient Light)
    f_white = Image.new("RGBA", (16, 16), (0, 0, 0, 0))
    d_white = ImageDraw.Draw(f_white)
    d_white.line([(1, 8), (11, 8)], fill=C_CYAN_LIGHT, width=2)
    d_white.polygon([(10, 5), (14, 8), (10, 11)], outline=C_OUTLINE, fill=C_WHITE)
    d_white.point([(12, 7), (12, 9)], fill=C_CYAN_LIGHT)
    q_white = quantize_image(f_white, palette_rgb, palette_lab)
    q_white.save("assets/sprites/fx/white_root_arrow.png")
    q_white.save(os.path.join(arrow_dir, "frame_001.png"))

    # Frame 2: Tracking arrow (pulsing thread of light with eye barb)
    f_track = Image.new("RGBA", (16, 16), (0, 0, 0, 0))
    d_track = ImageDraw.Draw(f_track)
    d_track.line([(1, 8), (11, 8)], fill=C_TEAL, width=2)
    d_track.polygon([(10, 6), (14, 8), (10, 10)], outline=C_OUTLINE, fill=C_CYAN_LIGHT)
    d_track.point([(12, 8)], fill=C_EMBER)
    q_track = quantize_image(f_track, palette_rgb, palette_lab)
    q_track.save("assets/sprites/fx/tracking_arrow.png")
    q_track.save(os.path.join(arrow_dir, "frame_002.png"))

    pack_sheet("assets/_raw/arrows/frames", "assets/sprites/fx/arrows.png", "assets/sprites/fx/arrows.json")
    qa_sheet("assets/_raw/arrows/frames", palette_path, max_height_variance=0.50)
    print("[batch1] Saved assets/sprites/fx/arrows.png")

    # ─────────────────────────────────────────────────────────────────────────
    # 8. PARTICLES (assets/sprites/fx/particle_*.png: 4x4)
    # ─────────────────────────────────────────────────────────────────────────
    for p_name, (c_main, c_sub) in [
        ("particle_blight", (C_BLIGHT_BRIGHT, C_BLIGHT_LIGHT)),
        ("particle_ash", (C_LIGHT_ASH, C_ASH)),
        ("particle_ember", (C_EMBER, C_GOLD)),
        ("particle_thread", (C_CYAN_LIGHT, C_TEAL)),
        ("particle_dust", (C_WOOD, C_BARK))
    ]:
        p_img = Image.new("RGBA", (4, 4), (0, 0, 0, 0))
        p_draw = ImageDraw.Draw(p_img)
        p_draw.point([(1, 1), (2, 1), (1, 2)], fill=c_main)
        p_draw.point([(2, 2)], fill=c_sub)
        q_p = quantize_image(p_img, palette_rgb, palette_lab)
        q_p.save(f"assets/sprites/fx/{p_name}.png")
        print(f"[batch1] Saved assets/sprites/fx/{p_name}.png")

if __name__ == "__main__":
    build_batch1()
