#!/usr/bin/env python3
"""
ART-02: Build Sparky v2 (4-dir S, E, N + mirrored W), sparky_perched, and panic_ring.

Generates (preserving 100% AssetManifest.ts keys, dimensions, and frame indices):
  - assets/sprites/sparky/sparky.png + .json         (128x320, 32x32, 4x10)
  - assets/sprites/sparky/sparky_perched.png + .json (48x24, 24x24, 2x1)
  - assets/sprites/fx/panic_ring.png + .json         (768x128, 128x128, 6x1)

Outputs intermediate QA-checked frames under assets/_raw/art02_art03/frames/
and Visual Proof Card artifacts under assets/style/proofs/art02/.
"""

import os
import sys
import shutil
import numpy as np
from PIL import Image, ImageDraw, ImageOps

sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from build_weaver_v2 import clean_raw_bg_global, smart_downsample
from process_sheet import split_grid, get_alpha_bbox
from palette_quantize import load_palette, rgb_to_lab, quantize_image
from pack_sheet import pack_sheet
from qa_sheet import qa_sheet

PALETTE_PATH = "assets/palette/blightmind_v2.png"
RAW_SPARKY_PATH = "assets/_raw/art02_art03/sparky_raw.png"
FRAMES_ROOT = "assets/_raw/art02_art03/frames/art02"
OUT_SPARKY_DIR = "assets/sprites/sparky"
OUT_FX_DIR = "assets/sprites/fx"
PROOF_DIR = "assets/style/proofs/art02"


def hex_to_rgb(hex_str):
    h = hex_str.lstrip("#")
    return tuple(int(h[i : i + 2], 16) for i in (0, 2, 4))


C_OUTLINE = hex_to_rgb("120c18")
C_BRASS_DEEP = hex_to_rgb("3d2414")
C_BRASS_DARK = hex_to_rgb("5e381c")
C_BRASS_MID = hex_to_rgb("a67a38")
C_BRASS_LIGHT = hex_to_rgb("c99e4c")
C_BRASS_HI = hex_to_rgb("ebc86a")

C_TEAL_DEEP = hex_to_rgb("1b5e60")
C_TEAL_MID = hex_to_rgb("2c8c8a")
C_TEAL_BRIGHT = hex_to_rgb("3fb6b0")
C_CYAN_LIGHT = hex_to_rgb("6ad6cc")
C_CYAN_PALE = hex_to_rgb("9ef0e6")
C_CYAN_GLOW = hex_to_rgb("c8fbf8")
C_WHITE = hex_to_rgb("f4f8fa")
C_WARM_GOLD = hex_to_rgb("ffd36b")

# Strictly exclude Weaver scarf reds + ember oranges from Sparky so brass stays pure Old Engineer brass/steel
FORBIDDEN_SPARKY_COLORS = {
    (122, 31, 36), (196, 52, 58), (255, 90, 79),   # scarf reds
    (140, 50, 20), (204, 90, 28), (255, 154, 60),  # ember oranges
}


def get_sparky_palette(palette_rgb):
    keep = [tuple(c) not in FORBIDDEN_SPARKY_COLORS for c in palette_rgb]
    sub_rgb = palette_rgb[keep]
    return sub_rgb, rgb_to_lab(sub_rgb)


def cleanup_sparky_outline(img):
    """Ensure crisp #120c18 dark outline on border pixels touching transparency and strip stray violet."""
    arr = np.array(img.convert("RGBA"))
    a = arr[..., 3] > 0
    rgb = arr[..., :3]

    # Remap accidental magenta/violet artifact pixels to dark brass or outline
    for vcol in [(26, 15, 36), (44, 21, 62), (72, 30, 98), (110, 42, 134), (152, 59, 176)]:
        mask = a & np.all(rgb == vcol, axis=-1)
        if np.any(mask):
            arr[mask, :3] = C_OUTLINE if sum(vcol) < 110 else C_BRASS_DEEP

    pad_a = np.pad(a, 1, mode="constant", constant_values=False)
    touches_trans = a & (
        ~(pad_a[:-2, 1:-1] & pad_a[2:, 1:-1] & pad_a[1:-1, :-2] & pad_a[1:-1, 2:])
    )
    lum = 0.299 * rgb[..., 0] + 0.587 * rgb[..., 1] + 0.114 * rgb[..., 2]
    arr[touches_trans & (lum < 58), :3] = C_OUTLINE
    return Image.fromarray(arr)


def place_in_frame(cropped, fw, fh, baseline_y, target_cx=None, pad=2):
    w, h = cropped.size
    if target_cx is None:
        target_cx = fw // 2
    px = max(pad, min(fw - pad - w, int(round(target_cx - w / 2.0))))
    py = max(pad, min(fh - pad - h, baseline_y - h))
    frame = Image.new("RGBA", (fw, fh), (0, 0, 0, 0))
    frame.paste(cropped, (px, py), cropped)
    return frame


def shift_in_frame(frame, dx=0, dy=0):
    fw, fh = frame.size
    out = Image.new("RGBA", (fw, fh), (0, 0, 0, 0))
    out.paste(frame, (dx, dy), frame)
    return out


def pulse_teal_core(frame, boost=1):
    """Brighten the inner teal core & eyes on Sparky while keeping glass dome rim dimensional."""
    arr = np.array(frame.convert("RGBA"))
    a = arr[..., 3] > 0
    rgb = arr[..., :3]
    if boost == 1:
        mapping = {
            C_TEAL_BRIGHT: C_CYAN_LIGHT,
            C_CYAN_LIGHT: C_CYAN_PALE,
            C_CYAN_PALE: C_CYAN_GLOW,
            C_CYAN_GLOW: C_WHITE,
        }
    else:  # boost == 2 (zap discharge / blink peak: rim stays #3fb6b0/#6ad6cc, core blazes white)
        mapping = {
            C_TEAL_MID: C_TEAL_BRIGHT,
            C_TEAL_BRIGHT: C_CYAN_LIGHT,
            C_CYAN_LIGHT: C_CYAN_GLOW,
            C_CYAN_PALE: C_WHITE,
            C_CYAN_GLOW: C_WHITE,
        }
    for src, dst in mapping.items():
        mask = a & np.all(rgb == src, axis=-1)
        arr[mask, :3] = dst
    return Image.fromarray(arr)


def extract_sparky_scuttle_rows(sub_rgb, sub_lab):
    """Extract 4-frame S, E, N scuttle cycles from 4x3 sparky_raw.png into 32x32 frames."""
    with Image.open(RAW_SPARKY_PATH) as im:
        clean = clean_raw_bg_global(im)
    grid = split_grid(clean, 4, 3)

    # Compute uniform scale across all 12 cells so Sparky width ~26-27px inside 32x32 (>=2px margin)
    max_w = 0
    max_h = 0
    for r in range(3):
        for c in range(4):
            bb = get_alpha_bbox(grid[r][c])
            max_w = max(max_w, bb[2] - bb[0])
            max_h = max(max_h, bb[3] - bb[1])

    scale = min(26.5 / max_w, 24.0 / max_h)

    dir_map = {0: "south", 1: "east", 2: "north"}
    scuttle = {}
    for r_idx, dname in dir_map.items():
        frames = []
        for c_idx in range(4):
            bb = get_alpha_bbox(grid[r_idx][c_idx])
            crop = grid[r_idx][c_idx].crop(bb)
            tw = max(1, int(round((bb[2] - bb[0]) * scale)))
            th = max(1, int(round((bb[3] - bb[1]) * scale)))
            ds = smart_downsample(crop, tw, th, cov_thresh=0.35, dark_thresh=0.30)
            q = quantize_image(ds, sub_rgb, sub_lab)
            q = cleanup_sparky_outline(q)
            f32 = place_in_frame(q, 32, 32, baseline_y=28, pad=2)
            frames.append(f32)
        scuttle[dname] = frames
    scuttle["west"] = [ImageOps.mirror(f) for f in scuttle["east"]]
    return scuttle


def build_sparky_idle_and_actions(scuttle):
    """Build all 10 rows of sparky.png (32x32 frames, 4 cols)."""
    rows = {}
    for dname in ["south", "east", "north", "west"]:
        base = scuttle[dname][0]
        rows[f"scuttle_{dname}"] = scuttle[dname]
        # Idle: 2 primary frames (cols 0-1 used by AssetManifest.ts) + 2 subtle cycle frames
        f0 = base
        f1 = pulse_teal_core(base, boost=1)
        # Subtle 1px upper-dome breathe on frame 2 without moving legs off ground
        arr2 = np.array(base)
        top = Image.fromarray(arr2[:18, :])
        f2_arr = np.zeros_like(arr2)
        f2_arr[18:, :] = arr2[18:, :]
        f2_tmp = Image.new("RGBA", (32, 32), (0, 0, 0, 0))
        f2_tmp.paste(top, (0, 1), top)
        t_arr = np.array(f2_tmp)
        mask = (t_arr[..., 3] > 0) & (f2_arr[..., 3] == 0)
        f2_arr[mask] = t_arr[mask]
        f2 = Image.fromarray(f2_arr)
        f3 = pulse_teal_core(f2, boost=1)
        rows[f"idle_{dname}"] = [f0, f1, f2, f3]

    # Row 8: zap (cols 0-2, AssetManifest start: 32, end: 34)
    south0 = scuttle["south"][0]
    south1 = scuttle["south"][1]

    # Zap 0: brace down 1px + core charging
    z0 = shift_in_frame(pulse_teal_core(south1, boost=1), dx=0, dy=1)
    d0 = ImageDraw.Draw(z0)
    d0.point((15, 7), fill=(*C_CYAN_GLOW, 255))
    d0.point((16, 7), fill=(*C_WHITE, 255))

    # Zap 1: peak Ancient Light arc discharge
    z1 = pulse_teal_core(south0, boost=2)
    d1 = ImageDraw.Draw(z1)
    # Crisp cyan-white arc sparks from dome & antennae
    for px, py, col in [
        (15, 5, C_WHITE), (16, 5, C_WHITE), (14, 6, C_CYAN_GLOW), (17, 6, C_CYAN_GLOW),
        (5, 11, C_CYAN_GLOW), (6, 10, C_CYAN_LIGHT), (26, 11, C_CYAN_GLOW), (25, 10, C_CYAN_LIGHT),
        (8, 7, C_WHITE), (23, 7, C_WHITE), (11, 4, C_CYAN_LIGHT), (20, 4, C_CYAN_LIGHT),
    ]:
        d1.point((px, py), fill=(*col, 255))

    # Zap 2: electric recoil dissipate
    z2 = pulse_teal_core(south0, boost=1)
    d2 = ImageDraw.Draw(z2)
    for px, py, col in [
        (4, 13, C_CYAN_LIGHT), (27, 13, C_CYAN_LIGHT), (9, 5, C_CYAN_GLOW), (22, 5, C_CYAN_GLOW),
    ]:
        d2.point((px, py), fill=(*col, 255))

    rows["zap"] = [z0, z1, z2]

    # Row 9: loot (cols 0-3, AssetManifest start: 36, end: 39)
    # Sparky pitching forward + brass/teal salvage beam pulse
    loot_frames = []
    for idx in range(4):
        src = scuttle["south"][idx % 2]
        lf = shift_in_frame(src, dx=0, dy=(1 if idx in (1, 2) else 0))
        if idx in (1, 2):
            lf = pulse_teal_core(lf, boost=1)
        dl = ImageDraw.Draw(lf)
        # Brass claw/beam salvage pulse downward-front (keeping >=2px margin from y=31)
        if idx == 0:
            dl.point((15, 27), fill=(*C_BRASS_HI, 255))
            dl.point((16, 27), fill=(*C_WARM_GOLD, 255))
        elif idx == 1:
            dl.line([(15, 26), (15, 29)], fill=(*C_CYAN_LIGHT, 255))
            dl.line([(16, 26), (16, 29)], fill=(*C_CYAN_GLOW, 255))
            dl.point((13, 28), fill=(*C_BRASS_HI, 255))
            dl.point((18, 28), fill=(*C_BRASS_HI, 255))
        elif idx == 2:
            dl.line([(14, 27), (17, 27)], fill=(*C_WHITE, 255))
            dl.line([(15, 28), (16, 29)], fill=(*C_CYAN_GLOW, 255))
            dl.point((12, 29), fill=(*C_WARM_GOLD, 255))
            dl.point((19, 29), fill=(*C_WARM_GOLD, 255))
        else:
            dl.point((15, 28), fill=(*C_CYAN_LIGHT, 255))
            dl.point((16, 28), fill=(*C_WARM_GOLD, 255))
        loot_frames.append(lf)
    rows["loot"] = loot_frames
    return rows


def build_sparky_perched(sub_rgb, sub_lab):
    """Build 48x24 (24x24 x 2 cols) perched Sparky derived from sparky_raw south frame."""
    with Image.open(RAW_SPARKY_PATH) as im:
        clean = clean_raw_bg_global(im)
    grid = split_grid(clean, 4, 3)
    bb = get_alpha_bbox(grid[0][0])
    crop = grid[0][0].crop(bb)

    # Compact scale (~18x14) with folded/tucked legs inside 24x24 (>=2px pad)
    ds = smart_downsample(crop, 18, 14, cov_thresh=0.38, dark_thresh=0.30)
    q = quantize_image(ds, sub_rgb, sub_lab)
    q = cleanup_sparky_outline(q)

    # Tuck outer leg tips on bottom corners so perched silhouette hugs Weaver's shoulder/back
    arr = np.array(q)
    # Trim far-left/far-right bottom leg pixels (x in 0..1 or 16..17 at y >= 10)
    arr[10:, 0:2] = [0, 0, 0, 0]
    arr[10:, 16:18] = [0, 0, 0, 0]
    q_tucked = cleanup_sparky_outline(Image.fromarray(arr))

    f0 = place_in_frame(q_tucked, 24, 24, baseline_y=20, pad=2)
    f1 = pulse_teal_core(f0, boost=2)
    # Add crisp 1px glint on dome top on blink frame
    d1 = ImageDraw.Draw(f1)
    d1.point((11, 7), fill=(*C_WHITE, 255))
    d1.point((12, 7), fill=(*C_WHITE, 255))
    return [f0, f1]


def build_panic_ring():
    """Build 768x128 (128x128 x 6 cols) zero-fringe Ancient Light shockwave."""
    frames = []
    cx, cy = 63.5, 63.5
    yy, xx = np.mgrid[0:128, 0:128]
    dist = np.sqrt((xx - cx) ** 2 + (yy - cy) ** 2)
    angle = np.arctan2(yy - cy, xx - cx)

    radii = [12.0, 22.0, 33.0, 44.0, 53.0, 60.0]
    thicknesses = [4.5, 5.0, 5.0, 4.5, 3.8, 2.8]

    for idx, (r, thick) in enumerate(zip(radii, thicknesses)):
        arr = np.zeros((128, 128, 4), dtype=np.uint8)
        inner = r - thick
        outer = r

        # Primary shockwave band
        band = (dist >= inner) & (dist <= outer)
        # Keep strict 2px margin from 128x128 boundary
        margin = (xx >= 2) & (xx <= 125) & (yy >= 2) & (yy <= 125)
        band = band & margin

        if idx <= 1:
            # Hot Ancient Light core burst
            arr[band, :3] = C_CYAN_LIGHT
            arr[band & (dist >= r - 2.2) & (dist <= r - 0.6), :3] = C_WHITE
            arr[band & (dist > r - 0.6), :3] = C_CYAN_GLOW
            arr[band, 3] = 255
        elif idx <= 3:
            # Crisp faceted glass-dome wave with secondary inner echo ring
            arr[band, :3] = C_TEAL_BRIGHT
            arr[band & (dist >= r - 2.4) & (dist <= r - 0.8), :3] = C_CYAN_GLOW
            arr[band & (dist >= r - 1.6) & (dist <= r - 1.0), :3] = C_WHITE
            arr[band, 3] = 255
            # Inner echo ring (crisp 1px dashed/dotted)
            echo_r = r - 7.5
            echo = margin & (np.abs(dist - echo_r) <= 0.7) & (((xx + yy) % 2) == 0)
            arr[echo, :3] = C_CYAN_PALE
            arr[echo, 3] = 255
        else:
            # Wide dissipating shockwave: crisp continuous thin rim + dithered inner trail
            checker = ((xx + yy) % 2) == 0
            rim = band & (dist >= r - 1.2)
            trail = band & (dist < r - 1.2) & checker
            arr[trail, :3] = C_TEAL_MID if idx == 4 else C_TEAL_DEEP
            arr[trail, 3] = 255
            arr[rim, :3] = C_CYAN_GLOW if idx == 4 else C_CYAN_LIGHT
            arr[rim, 3] = 255

        # Add crisp 4-way / 8-way Ancient Light shard ticks on crest
        if idx < 5:
            num_spokes = 8
            for s in range(num_spokes):
                ang = s * (np.pi / 4.0) + (idx * 0.12)
                sx = int(round(cx + np.cos(ang) * (r + 1.2)))
                sy = int(round(cy + np.sin(ang) * (r + 1.2)))
                if 2 <= sx <= 125 and 2 <= sy <= 125:
                    arr[sy, sx] = (*C_WHITE, 255)
                    ix = int(round(cx + np.cos(ang) * (r - 2.0)))
                    iy = int(round(cy + np.sin(ang) * (r - 2.0)))
                    if 2 <= ix <= 125 and 2 <= iy <= 125:
                        arr[iy, ix] = (*C_CYAN_GLOW, 255)

        frames.append(Image.fromarray(arr))
    return frames


def build_proof_artifacts(sparky_rows, perched_frames, panic_frames):
    os.makedirs(PROOF_DIR, exist_ok=True)
    zoom = 4

    # 1. art02_contact_4x.png
    row_order = [
        ("idle_south", "IDLE SOUTH (0-1 used)"),
        ("idle_east", "IDLE EAST (0-1 used)"),
        ("idle_north", "IDLE NORTH (0-1 used)"),
        ("idle_west", "IDLE WEST (mirror)"),
        ("scuttle_south", "SCUTTLE SOUTH (4f)"),
        ("scuttle_east", "SCUTTLE EAST (4f)"),
        ("scuttle_north", "SCUTTLE NORTH (4f)"),
        ("scuttle_west", "SCUTTLE WEST (mirror)"),
        ("zap", "ZAP DISCHARGE (3f)"),
        ("loot", "LOOT / SALVAGE (4f)"),
    ]
    cell = 32 * zoom  # 128
    left_w = 230
    perch_h = 24 * zoom + 36
    panic_cell = 128 * 2  # 2x for 128px frames so contact sheet stays crisp and readable
    panic_h = panic_cell + 40

    sheet_w = max(left_w + 4 * cell + 24, 32 + 6 * panic_cell + 16)
    sheet_h = 48 + len(row_order) * (cell + 8) + perch_h + panic_h + 32

    contact = Image.new("RGBA", (sheet_w, sheet_h), (18, 12, 24, 255))
    draw = ImageDraw.Draw(contact)
    draw.text(
        (16, 14),
        "ART-02: SPARKY v2 (32x32 @ 4x) + PERCHED (24x24 @ 4x) + PANIC_RING (128x128 @ 2x)",
        fill=(235, 200, 106, 255),
    )

    y_cur = 46
    for rkey, label in row_order:
        draw.text((16, y_cur + cell // 2 - 6), label, fill=(220, 230, 236, 255))
        for c_idx, f in enumerate(sparky_rows[rkey]):
            x0 = left_w + c_idx * cell
            for cy in range(0, cell, 16):
                for cx in range(0, cell, 16):
                    col = (28, 22, 36, 255) if ((cx // 16 + cy // 16) % 2 == 0) else (38, 30, 48, 255)
                    draw.rectangle([x0 + cx, y_cur + cy, x0 + cx + 15, y_cur + cy + 15], fill=col)
            big = f.resize((cell, cell), Image.Resampling.NEAREST)
            contact.paste(big, (x0, y_cur), big)
            draw.rectangle([x0, y_cur, x0 + cell - 1, y_cur + cell - 1], outline=(50, 54, 66, 255))
            draw.text((x0 + 5, y_cur + 4), str(c_idx), fill=(150, 145, 150, 220))
        y_cur += cell + 8

    # Perched row
    y_cur += 6
    draw.text((16, y_cur + 38), "SPARKY PERCHED (24x24 @ 4x)", fill=(106, 214, 204, 255))
    p_cell = 24 * zoom
    for c_idx, pf in enumerate(perched_frames):
        x0 = left_w + c_idx * (p_cell + 8)
        for cy in range(0, p_cell, 16):
            for cx in range(0, p_cell, 16):
                col = (28, 22, 36, 255) if ((cx // 16 + cy // 16) % 2 == 0) else (38, 30, 48, 255)
                draw.rectangle([x0 + cx, y_cur + cy, x0 + cx + 15, y_cur + cy + 15], fill=col)
        big = pf.resize((p_cell, p_cell), Image.Resampling.NEAREST)
        contact.paste(big, (x0, y_cur), big)
        draw.rectangle([x0, y_cur, x0 + p_cell - 1, y_cur + p_cell - 1], outline=(50, 54, 66, 255))
    y_cur += p_cell + 22

    # Panic ring row
    draw.text((16, y_cur), "PANIC_RING (128x128 x 6f @ 2x — Zero-Fringe Ancient Light Dome)", fill=(106, 214, 204, 255))
    y_cur += 22
    for c_idx, rf in enumerate(panic_frames):
        x0 = 16 + c_idx * (panic_cell + 6)
        draw.rectangle([x0, y_cur, x0 + panic_cell - 1, y_cur + panic_cell - 1], fill=(22, 18, 28, 255), outline=(50, 54, 66, 255))
        big = rf.resize((panic_cell, panic_cell), Image.Resampling.NEAREST)
        contact.paste(big, (x0, y_cur), big)
        draw.text((x0 + 5, y_cur + 4), f"f{c_idx}", fill=(158, 240, 230, 220))

    contact_path = os.path.join(PROOF_DIR, "art02_contact_4x.png")
    contact.save(contact_path)
    print(f"[proof] Saved {contact_path}")

    # 2. art02_preview.gif
    shadow_img = Image.open("assets/sprites/fx/shadow.png").convert("RGBA")
    panel_w, panel_h = 192, 224
    gif_w, gif_h = panel_w * 3, panel_h * 2
    panels = [
        ("SCUTTLE SOUTH", sparky_rows["scuttle_south"], 32),
        ("SCUTTLE EAST", sparky_rows["scuttle_east"], 32),
        ("SCUTTLE NORTH", sparky_rows["scuttle_north"], 32),
        ("ZAP DISCHARGE", sparky_rows["zap"], 32),
        ("LOOT SALVAGE", sparky_rows["loot"], 32),
        ("PANIC RING", panic_frames, 128),
    ]
    gif_frames = []
    for tick in range(12):
        frame = Image.new("RGBA", (gif_w, gif_h), (24, 18, 32, 255))
        d = ImageDraw.Draw(frame)
        for p_idx, (title, seq, fsize) in enumerate(panels):
            px = (p_idx % 3) * panel_w
            py = (p_idx // 3) * panel_h
            d.rectangle([px + 2, py + 2, px + panel_w - 3, py + panel_h - 3], outline=(72, 78, 92, 255))
            d.text((px + 12, py + 10), title, fill=(235, 200, 106, 255))
            sp = seq[tick % len(seq)]
            if fsize == 32:
                comp = Image.new("RGBA", (32, 32), (0, 0, 0, 0))
                sh_s = shadow_img.resize((18, 8), Image.Resampling.NEAREST)
                comp.paste(sh_s, (16 - 9, 27 - 4), sh_s)
                comp.paste(sp, (0, 0), sp)
                big = comp.resize((160, 160), Image.Resampling.NEAREST)
                frame.paste(big, (px + 16, py + 38), big)
            else:
                big = sp.resize((160, 160), Image.Resampling.NEAREST)
                frame.paste(big, (px + 16, py + 38), big)
        gif_frames.append(frame.convert("P", palette=Image.Palette.ADAPTIVE))

    gif_path = os.path.join(PROOF_DIR, "art02_preview.gif")
    gif_frames[0].save(gif_path, save_all=True, append_images=gif_frames[1:], duration=130, loop=0, disposal=2)
    print(f"[proof] Saved {gif_path}")

    # 3. art02_map_composite_2x.png (Sparky S/E/N + Zap + Perched on Weaver + Panic Ring next to ART-01 Weaver on map.png @ 2x)
    map_img = Image.open("assets/tiles/map.png").convert("RGBA")
    mw, mh = map_img.size
    cx, cy = mw // 2 - 20, mh // 2 - 40
    crop_w, crop_h = 400, 260
    bg = map_img.crop((cx - crop_w // 2, cy - crop_h // 2, cx + crop_w // 2, cy + crop_h // 2))
    comp_2x = bg.resize((crop_w * 2, crop_h * 2), Image.Resampling.NEAREST)

    weaver_walk = Image.open("assets/sprites/weaver/weaver_walk.png").convert("RGBA")
    weaver_s = weaver_walk.crop((0, 0, 64, 64))
    weaver_e = weaver_walk.crop((0, 128, 64, 192))

    def paste_2x(canvas, sp, gx, gy, anchor_y=0.88, with_shadow=True, sh_scale=1.0):
        if with_shadow:
            sw = max(8, int(round(shadow_img.width * 2 * sh_scale)))
            sh = max(4, int(round(shadow_img.height * 2 * sh_scale)))
            sh_im = shadow_img.resize((sw, sh), Image.Resampling.NEAREST)
            canvas.paste(sh_im, (gx - sw // 2, gy - sh // 2), sh_im)
        sp2 = sp.resize((sp.width * 2, sp.height * 2), Image.Resampling.NEAREST)
        canvas.paste(sp2, (gx - sp2.width // 2, gy - int(sp2.height * anchor_y)), sp2)

    # Sparky S, E, N
    paste_2x(comp_2x, sparky_rows["scuttle_south"][0], 110, 320, sh_scale=0.8)
    paste_2x(comp_2x, sparky_rows["scuttle_east"][0], 200, 320, sh_scale=0.8)
    paste_2x(comp_2x, sparky_rows["scuttle_north"][0], 290, 320, sh_scale=0.8)

    # Weaver E with Perched Sparky behind shoulder/backpack (matches SpiderBot.ts behind=true depth)
    perch2 = perched_frames[1].resize((48, 48), Image.Resampling.NEAREST)
    comp_2x.paste(perch2, (410 - 38, 320 - 82), perch2)
    paste_2x(comp_2x, weaver_e, 410, 320, anchor_y=0.90)

    # Weaver S + Sparky Zap + Panic Ring frame 3
    paste_2x(comp_2x, weaver_s, 530, 320, anchor_y=0.90)
    pr2 = panic_frames[3].resize((256, 256), Image.Resampling.NEAREST)
    comp_2x.paste(pr2, (660 - 128, 300 - 128), pr2)
    paste_2x(comp_2x, sparky_rows["zap"][1], 660, 316, sh_scale=0.8)

    dc = ImageDraw.Draw(comp_2x)
    dc.rectangle([16, 16, comp_2x.width - 16, 48], fill=(18, 12, 24, 220), outline=(166, 122, 56, 255))
    dc.text(
        (28, 26),
        "ART-02 IN-GAME COMPOSITE · map.png @ 2x · Sparky v2 (S/E/N) + Perched on Weaver + Zap + Panic Ring",
        fill=(235, 200, 106, 255),
    )
    for lx, txt, col in [
        (110, "Sparky S", (106, 214, 204, 255)),
        (200, "Sparky E", (106, 214, 204, 255)),
        (290, "Sparky N", (106, 214, 204, 255)),
        (410, "Weaver E + Perched", (255, 90, 79, 255)),
        (530, "Weaver S", (255, 90, 79, 255)),
        (660, "Zap + Panic Ring", (200, 251, 248, 255)),
    ]:
        tw_box = len(txt) * 6 + 12
        dc.rectangle([lx - tw_box // 2, 342, lx + tw_box // 2, 360], fill=(18, 12, 24, 225), outline=(166, 122, 56, 255))
        dc.text((lx - tw_box // 2 + 6, 346), txt, fill=col)

    comp_path = os.path.join(PROOF_DIR, "art02_map_composite_2x.png")
    comp_2x.save(comp_path)
    print(f"[proof] Saved {comp_path}")


def main():
    palette_rgb = load_palette(PALETTE_PATH)
    sub_rgb, sub_lab = get_sparky_palette(palette_rgb)

    shutil.rmtree(FRAMES_ROOT, ignore_errors=True)
    os.makedirs(OUT_SPARKY_DIR, exist_ok=True)
    os.makedirs(OUT_FX_DIR, exist_ok=True)

    print("[ART-02] Processing Sparky S/E/N + mirrored W...")
    scuttle = extract_sparky_scuttle_rows(sub_rgb, sub_lab)
    sparky_rows = build_sparky_idle_and_actions(scuttle)

    sparky_row_order = [
        "idle_south",
        "idle_east",
        "idle_north",
        "idle_west",
        "scuttle_south",
        "scuttle_east",
        "scuttle_north",
        "scuttle_west",
        "zap",
        "loot",
    ]
    sparky_dir = os.path.join(FRAMES_ROOT, "sparky")
    for rname in sparky_row_order:
        rdir = os.path.join(sparky_dir, rname)
        os.makedirs(rdir, exist_ok=True)
        for c_idx, f in enumerate(sparky_rows[rname]):
            f.save(os.path.join(rdir, f"frame_{c_idx:03d}.png"))

    pack_sheet(
        sparky_dir,
        os.path.join(OUT_SPARKY_DIR, "sparky.png"),
        out_json=os.path.join(OUT_SPARKY_DIR, "sparky.json"),
        row_order=",".join(sparky_row_order),
        fps=8,
    )
    if not qa_sheet(sparky_dir, palette_path=PALETTE_PATH, allow_fx=False):
        raise RuntimeError("qa_sheet failed for sparky")

    print("[ART-02] Building sparky_perched...")
    perched_frames = build_sparky_perched(sub_rgb, sub_lab)
    perched_dir = os.path.join(FRAMES_ROOT, "sparky_perched", "perched")
    os.makedirs(perched_dir, exist_ok=True)
    for c_idx, f in enumerate(perched_frames):
        f.save(os.path.join(perched_dir, f"frame_{c_idx:03d}.png"))
    pack_sheet(
        os.path.join(FRAMES_ROOT, "sparky_perched"),
        os.path.join(OUT_SPARKY_DIR, "sparky_perched.png"),
        out_json=os.path.join(OUT_SPARKY_DIR, "sparky_perched.json"),
        row_order="perched",
        fps=2,
    )
    if not qa_sheet(os.path.join(FRAMES_ROOT, "sparky_perched"), palette_path=PALETTE_PATH, allow_fx=False):
        raise RuntimeError("qa_sheet failed for sparky_perched")

    print("[ART-02] Building panic_ring...")
    panic_frames = build_panic_ring()
    panic_dir = os.path.join(FRAMES_ROOT, "panic_ring", "ring")
    os.makedirs(panic_dir, exist_ok=True)
    for c_idx, f in enumerate(panic_frames):
        f.save(os.path.join(panic_dir, f"frame_{c_idx:03d}.png"))
    pack_sheet(
        os.path.join(FRAMES_ROOT, "panic_ring"),
        os.path.join(OUT_FX_DIR, "panic_ring.png"),
        out_json=os.path.join(OUT_FX_DIR, "panic_ring.json"),
        row_order="ring",
        fps=20,
    )
    if not qa_sheet(os.path.join(FRAMES_ROOT, "panic_ring"), palette_path=PALETTE_PATH, allow_fx=True):
        raise RuntimeError("qa_sheet failed for panic_ring")

    print("[ART-02] Building Visual Proof Card artifacts...")
    build_proof_artifacts(sparky_rows, perched_frames, panic_frames)
    print("[ART-02] Complete!")


if __name__ == "__main__":
    main()
