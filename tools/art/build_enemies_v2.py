#!/usr/bin/env python3
"""
ART-03: Build Core Overworld Enemies (sootwalker, alpha) & Combat FX in Palette v2.

Generates (preserving 100% AssetManifest.ts keys, dimensions, and frame indices):
  - assets/sprites/enemies/sootwalker.png + .json (256x512, 64x64, 4x8)
  - assets/sprites/enemies/alpha.png + .json      (256x512, 64x64, 4x8)
  - assets/sprites/fx/damage_arrow.png              (16x16)
  - assets/sprites/fx/white_root_arrow.png          (16x16)
  - assets/sprites/fx/tracking_arrow.png            (16x16)
  - assets/sprites/fx/arrows.png + .json            (48x16, 16x16, 3x1)
  - assets/sprites/fx/tag_marker.png + .json        (64x16, 16x16, 4x1)
  - assets/sprites/fx/alert_icons.png + .json       (48x16, 16x16, 3x1)
  - assets/sprites/fx/particle_blight.png           (4x4)
  - assets/sprites/fx/particle_ash.png              (4x4)
  - assets/sprites/fx/particle_ember.png            (4x4)
  - assets/sprites/fx/particle_thread.png           (4x4)
  - assets/sprites/fx/particle_dust.png             (4x4)
  - assets/sprites/fx/shadow.png                    (24x12)

Outputs intermediate QA-checked frames under assets/_raw/art02_art03/frames/art03/
and Visual Proof Card artifacts under assets/style/proofs/art03/.
"""

import os
import sys
import shutil
import numpy as np
from PIL import Image, ImageDraw, ImageOps

sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from build_weaver_v2 import (
    PLAYER_DIRECTIONS,
    DIR_TO_CARDINAL,
    clean_raw_bg_global,
    smart_downsample,
    align_row_centroids,
)
from process_sheet import split_grid, get_alpha_bbox
from palette_quantize import load_palette, rgb_to_lab, quantize_image
from pack_sheet import pack_sheet
from qa_sheet import qa_sheet

PALETTE_PATH = "assets/palette/blightmind_v2.png"
RAW_SOOT_PATH = "assets/_raw/art02_art03/sootwalker_raw.png"
RAW_ALPHA_PATH = "assets/_raw/art02_art03/alpha_raw.png"
FRAMES_ROOT = "assets/_raw/art02_art03/frames/art03"
OUT_ENEMIES_DIR = "assets/sprites/enemies"
OUT_FX_DIR = "assets/sprites/fx"
PROOF_DIR = "assets/style/proofs/art03"


def hex_to_rgb(hex_str):
    h = hex_str.lstrip("#")
    return tuple(int(h[i : i + 2], 16) for i in (0, 2, 4))


C_SHADOW_CORE = hex_to_rgb("0b0a10")
C_OUTLINE = hex_to_rgb("120c18")
C_ASH_DEEP = hex_to_rgb("1d1a24")
C_ASH_DARK = hex_to_rgb("2c2a32")
C_ASH_MID = hex_to_rgb("444048")
C_ASH_LIGHT = hex_to_rgb("66626a")
C_ASH_PALE = hex_to_rgb("969196")
C_WHITE_ASH = hex_to_rgb("dce6ec")

C_BLIGHT_0 = hex_to_rgb("1a0f24")
C_BLIGHT_1 = hex_to_rgb("2c153e")
C_BLIGHT_2 = hex_to_rgb("481e62")
C_BLIGHT_3 = hex_to_rgb("6e2a86")
C_BLIGHT_4 = hex_to_rgb("983bb0")
C_BLIGHT_5 = hex_to_rgb("c95ad6")
C_BLIGHT_GLOW = hex_to_rgb("ff6ef2")
C_BLIGHT_HOT = hex_to_rgb("ffd0fb")

C_EMBER_DEEP = hex_to_rgb("8c3214")
C_EMBER_MID = hex_to_rgb("cc5a1c")
C_EMBER_BRIGHT = hex_to_rgb("ff9a3c")
C_EMBER_CORE = hex_to_rgb("ffd36b")
C_EMBER_WHITE = hex_to_rgb("fff0b8")

C_SCARF_DEEP = hex_to_rgb("7a1f24")
C_SCARF_MID = hex_to_rgb("c4343a")
C_SCARF_BRIGHT = hex_to_rgb("ff5a4f")

C_STEEL_DARK = hex_to_rgb("5b6c7a")
C_STEEL_LIGHT = hex_to_rgb("8ba0ad")
C_WOOD_MID = hex_to_rgb("825628")
C_WOOD_LIGHT = hex_to_rgb("a67a38")
C_BRASS_HI = hex_to_rgb("ebc86a")

C_TEAL_DEEP = hex_to_rgb("1b5e60")
C_TEAL_MID = hex_to_rgb("2c8c8a")
C_TEAL_BRIGHT = hex_to_rgb("3fb6b0")
C_CYAN_LIGHT = hex_to_rgb("6ad6cc")
C_CYAN_PALE = hex_to_rgb("9ef0e6")
C_CYAN_GLOW = hex_to_rgb("c8fbf8")
C_PURE_WHITE = hex_to_rgb("f4f8fa")

C_DUST_DARK = hex_to_rgb("6e4e34")
C_DUST_MID = hex_to_rgb("a87e44")
C_DUST_LIGHT = hex_to_rgb("dec080")


def get_enemy_palette(allow_magenta_nodes=True):
    """Strict enemy palette subset: ZERO saturated scarf red, pure ash + Blight violet + ember eyes."""
    colors = [
        C_SHADOW_CORE,
        C_OUTLINE,
        C_ASH_DEEP,
        C_ASH_DARK,
        C_ASH_MID,
        C_ASH_LIGHT,
        C_BLIGHT_0,
        C_BLIGHT_1,
        C_BLIGHT_2,
        C_BLIGHT_3,
        C_BLIGHT_4,
        C_EMBER_DEEP,
        C_EMBER_MID,
        C_EMBER_BRIGHT,
        C_EMBER_CORE,
        C_EMBER_WHITE,
    ]
    if allow_magenta_nodes:
        colors.extend([C_BLIGHT_5, C_BLIGHT_GLOW, C_BLIGHT_HOT])
    else:
        colors.append(C_BLIGHT_5)
    arr = np.array(colors, dtype=np.uint8)
    return arr, rgb_to_lab(arr)


def cleanup_enemy_outline(img):
    """Normalize outer dark edge pixels to crisp #120c18 outline."""
    arr = np.array(img.convert("RGBA"))
    a = arr[..., 3] > 0
    rgb = arr[..., :3]
    pad_a = np.pad(a, 1, mode="constant", constant_values=False)
    touches_trans = a & (
        ~(pad_a[:-2, 1:-1] & pad_a[2:, 1:-1] & pad_a[1:-1, :-2] & pad_a[1:-1, 2:])
    )
    lum = 0.299 * rgb[..., 0] + 0.587 * rgb[..., 1] + 0.114 * rgb[..., 2]
    arr[touches_trans & (lum < 52), :3] = C_OUTLINE
    return Image.fromarray(arr)


def place_in_64(cropped, target_cx=32, baseline_y=58, pad=2):
    w, h = cropped.size
    arr = np.array(cropped)
    a = arr[..., 3] > 0
    top_ys, top_xs = np.where(a[: min(18, h), :])
    body_cx = float(np.mean(top_xs)) if len(top_xs) else w / 2.0
    px = max(pad, min(64 - pad - w, int(round(target_cx - body_cx))))
    py = max(pad, min(64 - pad - h, baseline_y - h))
    frame = Image.new("RGBA", (64, 64), (0, 0, 0, 0))
    frame.paste(cropped, (px, py), cropped)
    return frame


def smart_downsample_alpha(crop_img, out_w, out_h):
    """Downsample Alpha preserving dark #120c18 outline AND bright glowing magenta/ember nodes."""
    arr = np.array(crop_img.convert("RGBA"))
    sh, sw, _ = arr.shape
    out = np.zeros((out_h, out_w, 4), dtype=np.uint8)
    for oy in range(out_h):
        y0 = int(np.floor(oy * sh / out_h))
        y1 = max(y0 + 1, int(np.ceil((oy + 1) * sh / out_h)))
        for ox in range(out_w):
            x0 = int(np.floor(ox * sw / out_w))
            x1 = max(x0 + 1, int(np.ceil((ox + 1) * sw / out_w)))
            patch = arr[y0:y1, x0:x1]
            alpha = patch[..., 3] > 0
            if np.mean(alpha) < 0.38:
                continue
            opaque_px = patch[alpha][:, :3]
            r = opaque_px[:, 0].astype(np.int16)
            g = opaque_px[:, 1].astype(np.int16)
            b = opaque_px[:, 2].astype(np.int16)
            lum = 0.299 * r + 0.587 * g + 0.114 * b
            is_bright_node = (lum > 115) & (((r > g + 30) & (b > g + 25)) | (r > b + 40))
            if np.mean(is_bright_node) >= 0.22:
                bright = opaque_px[is_bright_node]
                out[oy, ox, :3] = bright[np.argmax(lum[is_bright_node])]
                out[oy, ox, 3] = 255
            elif np.mean(lum < 40) >= 0.34:
                out[oy, ox, :3] = opaque_px[np.argmin(lum)]
                out[oy, ox, 3] = 255
            else:
                non_dark = opaque_px[lum >= 40] if np.any(lum >= 40) else opaque_px
                med = np.median(non_dark, axis=0)
                dists = np.sum((non_dark.astype(np.float32) - med) ** 2, axis=1)
                out[oy, ox, :3] = non_dark[np.argmin(dists)]
                out[oy, ox, 3] = 255
    return Image.fromarray(out)


def process_enemy_sheet(raw_path, target_h, baseline_y, allow_magenta_nodes=True):
    """Extract 4-frame S, E, N from 4x3 raw sheet and map to 8 PLAYER_DIRECTIONS."""
    sub_rgb, sub_lab = get_enemy_palette(allow_magenta_nodes=allow_magenta_nodes)
    with Image.open(raw_path) as im:
        clean = clean_raw_bg_global(im)
    grid = split_grid(clean, 4, 3)

    # Uniform scale anchored to row 0 (south) height so Alpha (52px) is taller than Soot-Walker (47px)
    south_hs = [get_alpha_bbox(grid[0][c])[3] - get_alpha_bbox(grid[0][c])[1] for c in range(4)]
    ref_h = float(np.median(south_hs))
    scale = target_h / ref_h

    # Guard against row 2 (north) exceeding 60px in 64x64
    max_raw_h = max(
        get_alpha_bbox(grid[r][c])[3] - get_alpha_bbox(grid[r][c])[1]
        for r in range(3)
        for c in range(4)
    )
    if max_raw_h * scale > 58.0:
        scale = 58.0 / max_raw_h

    cardinals = {}
    for r_idx, dname in [(0, "south"), (1, "east"), (2, "north")]:
        frames = []
        for c_idx in range(4):
            bb = get_alpha_bbox(grid[r_idx][c_idx])
            crop = grid[r_idx][c_idx].crop(bb)
            tw = max(1, int(round((bb[2] - bb[0]) * scale)))
            th = max(1, int(round((bb[3] - bb[1]) * scale)))
            if allow_magenta_nodes:
                ds = smart_downsample_alpha(crop, tw, th)
            else:
                ds = smart_downsample(crop, tw, th, cov_thresh=0.40, dark_thresh=0.34)
            q = quantize_image(ds, sub_rgb, sub_lab)
            q = cleanup_enemy_outline(q)
            f64 = place_in_64(q, target_cx=(33 if dname == "east" else 32), baseline_y=baseline_y, pad=2)
            frames.append(f64)
        cardinals[dname] = align_row_centroids(frames, max_offset=2.2)

    # Map to 8 PLAYER_DIRECTIONS via D4-rev
    dir_rows = {}
    for dname in PLAYER_DIRECTIONS:
        cdir, flip = DIR_TO_CARDINAL[dname]
        seq = cardinals[cdir]
        dir_rows[dname] = [ImageOps.mirror(f) if flip else f for f in seq]
    return dir_rows, cardinals


def make_16x16_from_grid(rows_str_list, color_map):
    """Build crisp 16x16 RGBA pixel sprite from ASCII art map."""
    arr = np.zeros((16, 16, 4), dtype=np.uint8)
    for y, row in enumerate(rows_str_list):
        for x, ch in enumerate(row):
            if ch in color_map:
                arr[y, x] = (*color_map[ch], 255)
    return Image.fromarray(arr)


def build_combat_fx():
    """Build all Combat FX sprites in Palette v2 with exact existing AssetManifest dimensions."""
    os.makedirs(OUT_FX_DIR, exist_ok=True)

    # 1. Arrows (16x16 East-pointing, >=1px margin on all 4 sides)
    # Legend: .=transparent, o=#120c18 outline, s=shaft, S=shaft highlight,
    #         f=fletching, h=head dark, H=head mid, W=head bright, g=collar/gem
    dmg_grid = [
        "................",
        "................",
        "................",
        "................",
        "..........oo....",
        "..oo.....ohHo...",
        ".ofsooo..oHWho..",
        ".osSSSSssSHWWo..",
        ".osSSSSssSHWWo..",
        ".ofsooo..oHWho..",
        "..oo.....ohHo...",
        "..........oo....",
        "................",
        "................",
        "................",
        "................",
    ]
    dmg_arrow = make_16x16_from_grid(
        dmg_grid,
        {
            "o": C_OUTLINE,
            "s": C_WOOD_MID,
            "S": C_WOOD_LIGHT,
            "f": C_WHITE_ASH,
            "h": C_STEEL_DARK,
            "H": C_STEEL_LIGHT,
            "W": C_WHITE_ASH,
        },
    )
    dmg_arrow.save(os.path.join(OUT_FX_DIR, "damage_arrow.png"))

    wr_grid = [
        "................",
        "................",
        "................",
        "................",
        ".........oo.....",
        "..oo....ocCo....",
        ".ocCoootCCWCo...",
        ".oCCtCCCCWWCHo..",
        ".oCCtCCCCWWCHo..",
        ".ocCoootCCWCo...",
        "..oo....ocCo....",
        ".........oo.....",
        "................",
        "................",
        "................",
        "................",
    ]
    wr_arrow = make_16x16_from_grid(
        wr_grid,
        {
            "o": C_OUTLINE,
            "t": C_TEAL_BRIGHT,
            "c": C_CYAN_LIGHT,
            "C": C_CYAN_GLOW,
            "W": C_PURE_WHITE,
            "H": C_PURE_WHITE,
        },
    )
    wr_arrow.save(os.path.join(OUT_FX_DIR, "white_root_arrow.png"))

    trk_grid = [
        "................",
        "................",
        "................",
        "................",
        ".........oo.....",
        "..oo....obGo....",
        ".otTooootgCCo...",
        ".oTTttttgGWWCo..",
        ".oTTttttgGWWCo..",
        ".otTooootgCCo...",
        "..oo....obGo....",
        ".........oo.....",
        "................",
        "................",
        "................",
        "................",
    ]
    trk_arrow = make_16x16_from_grid(
        trk_grid,
        {
            "o": C_OUTLINE,
            "t": C_TEAL_MID,
            "T": C_TEAL_BRIGHT,
            "b": C_WOOD_LIGHT,
            "g": C_BRASS_HI,
            "G": C_EMBER_CORE,
            "C": C_CYAN_GLOW,
            "H": C_CYAN_LIGHT,
            "W": C_PURE_WHITE,
        },
    )
    trk_arrow.save(os.path.join(OUT_FX_DIR, "tracking_arrow.png"))

    # arrows.png (48x16: 3 cols x 16x16 matching arrows.json totalCols: 3)
    arrows_dir = os.path.join(FRAMES_ROOT, "arrows", "types")
    os.makedirs(arrows_dir, exist_ok=True)
    dmg_arrow.save(os.path.join(arrows_dir, "frame_000.png"))
    wr_arrow.save(os.path.join(arrows_dir, "frame_001.png"))
    trk_arrow.save(os.path.join(arrows_dir, "frame_002.png"))
    pack_sheet(
        os.path.join(FRAMES_ROOT, "arrows"),
        os.path.join(OUT_FX_DIR, "arrows.png"),
        out_json=os.path.join(OUT_FX_DIR, "arrows.json"),
        row_order="types",
        fps=8,
    )

    # 2. tag_marker.png (64x16: 4 pulsing red-thread diamond/eye reticle frames)
    tag_cmap = {
        "o": C_OUTLINE,
        "d": C_SCARF_DEEP,
        "m": C_SCARF_MID,
        "b": C_SCARF_BRIGHT,
        "c": C_CYAN_GLOW,
        "w": C_PURE_WHITE,
    }
    tag_f0 = make_16x16_from_grid(
        [
            "................",
            "................",
            ".......oo.......",
            "......oddo......",
            ".....odmmdo.....",
            "....odmbbmdo....",
            "...odmbccbmbo...",
            "..odmbcwwcbmdo..",
            "..odmbcwwcbmdo..",
            "...odmbccbmbo...",
            "....odmbbmdo....",
            ".....odmmdo.....",
            "......oddo......",
            ".......oo.......",
            "................",
            "................",
        ],
        tag_cmap,
    )
    tag_f1 = make_16x16_from_grid(
        [
            "................",
            ".......oo.......",
            "......omma......".replace("a", "o"),
            ".....ombbmo.....",
            "....ombbbbmo....",
            "...ombbccbbmo...",
            "..ombccwwccbm...",
            ".oombcwwwwcbmoo.",
            ".oombcwwwwcbmoo.",
            "..ombccwwccbm...",
            "...ombbccbbmo...",
            "....ombbbbmo....",
            ".....ombbmo.....",
            "......ommo......",
            ".......oo.......",
            "................",
        ],
        tag_cmap,
    )
    # Fix tag_f1 edges so 1px padding stays strictly clean
    tag_f1 = make_16x16_from_grid(
        [
            "................",
            ".......oo.......",
            "......ommo......",
            ".....ombbmo.....",
            "....ombbbbmo....",
            "...ombbccbbmo...",
            "..ombccwwccbmo..",
            "..ombcwwwwcbmo..",
            "..ombcwwwwcbmo..",
            "..ombccwwccbmo..",
            "...ombbccbbmo...",
            "....ombbbbmo....",
            ".....ombbmo.....",
            "......ommo......",
            ".......oo.......",
            "................",
        ],
        tag_cmap,
    )
    tag_f2 = make_16x16_from_grid(
        [
            "................",
            ".......oo.......",
            "......obbo......",
            ".....obbbbo.....",
            "....obccccbo....",
            "...obccwwccbo...",
            "..obcwwwwwwcbo..",
            "..obcwwwwwwcbo..",
            "..obcwwwwwwcbo..",
            "..obcwwwwwwcbo..",
            "...obccwwccbo...",
            "....obccccbo....",
            ".....obbbbo.....",
            "......obbo......",
            ".......oo.......",
            "................",
        ],
        tag_cmap,
    )
    tag_frames = [tag_f0, tag_f1, tag_f2, tag_f1]
    tag_dir = os.path.join(FRAMES_ROOT, "tag_marker", "tag")
    os.makedirs(tag_dir, exist_ok=True)
    for i, tf in enumerate(tag_frames):
        tf.save(os.path.join(tag_dir, f"frame_{i:03d}.png"))
    pack_sheet(
        os.path.join(FRAMES_ROOT, "tag_marker"),
        os.path.join(OUT_FX_DIR, "tag_marker.png"),
        out_json=os.path.join(OUT_FX_DIR, "tag_marker.json"),
        row_order="tag",
        fps=6,
    )

    # 3. alert_icons.png (48x16: !, ?, zZ in Palette v2)
    alert_bang = make_16x16_from_grid(
        [
            "................",
            "......oooo......",
            ".....oCCCCo.....",
            ".....oCEECo.....",
            ".....oCEECo.....",
            "......oECo......",
            "......oECo......",
            "......oMCo......",
            "......oMMo......",
            ".......oo.......",
            "......oooo......",
            ".....oCEECo.....",
            ".....oCMMCo.....",
            "......oooo......",
            "................",
            "................",
        ],
        {"o": C_OUTLINE, "M": C_EMBER_MID, "E": C_EMBER_BRIGHT, "C": C_EMBER_CORE},
    )
    alert_q = make_16x16_from_grid(
        [
            "................",
            ".....oooooo.....",
            "....oCCCCCCo....",
            "...oCTTCCCTCo...",
            "...oCCo..oCCo...",
            "....oo...oTCo...",
            "........oTTCo...",
            ".......oTTCo....",
            "......oTTCo.....",
            "......oooo......",
            "......oooo......",
            "......oCCo......",
            "......oTTo......",
            "......oooo......",
            "................",
            "................",
        ],
        {"o": C_OUTLINE, "T": C_TEAL_BRIGHT, "C": C_CYAN_PALE},
    )
    alert_zz = make_16x16_from_grid(
        [
            "................",
            "........ooooo...",
            ".......oWWWWWo..",
            ".......oooWWo...",
            "........oWWoo...",
            ".......oWWooo...",
            "..oooo.oWWWWWo..",
            ".oAAAao.ooooo...",
            ".ooAAo..........",
            "..oAAo..........",
            ".oAAAao.........",
            ".ooooo..........",
            "................",
            "................",
            "................",
            "................",
        ],
        {"o": C_OUTLINE, "A": C_ASH_PALE, "a": C_ASH_LIGHT, "W": C_WHITE_ASH},
    )
    alert_dir = os.path.join(FRAMES_ROOT, "alert_icons", "alerts")
    os.makedirs(alert_dir, exist_ok=True)
    for i, af in enumerate([alert_bang, alert_q, alert_zz]):
        af.save(os.path.join(alert_dir, f"frame_{i:03d}.png"))
    pack_sheet(
        os.path.join(FRAMES_ROOT, "alert_icons"),
        os.path.join(OUT_FX_DIR, "alert_icons.png"),
        out_json=os.path.join(OUT_FX_DIR, "alert_icons.json"),
        row_order="alerts",
        fps=4,
    )

    # 4. Particles (4x4, 2x2 core with 1px clean border so qa_sheet passes 100%)
    particles = {
        "particle_blight.png": (C_BLIGHT_4, C_BLIGHT_GLOW),
        "particle_ash.png": (C_ASH_MID, C_ASH_PALE),
        "particle_ember.png": (C_EMBER_BRIGHT, C_EMBER_CORE),
        "particle_thread.png": (C_CYAN_PALE, C_PURE_WHITE),
        "particle_dust.png": (C_DUST_DARK, C_DUST_LIGHT),
    }
    p_dir = os.path.join(FRAMES_ROOT, "particles", "items")
    os.makedirs(p_dir, exist_ok=True)
    for idx, (fname, (c0, c1)) in enumerate(particles.items()):
        parr = np.zeros((4, 4, 4), dtype=np.uint8)
        parr[1, 1] = (*c1, 255)
        parr[1, 2] = (*c0, 255)
        parr[2, 1] = (*c0, 255)
        parr[2, 2] = (*c1, 255)
        pim = Image.fromarray(parr)
        pim.save(os.path.join(OUT_FX_DIR, fname))
        pim.save(os.path.join(p_dir, f"frame_{idx:03d}.png"))

    # 5. shadow.png (24x12, crisp Palette v2 dark grounded ellipse, 0/255 alpha, 2px pad)
    sh_arr = np.zeros((12, 24, 4), dtype=np.uint8)
    yy, xx = np.mgrid[0:12, 0:24]
    ell = ((xx - 11.5) / 9.5) ** 2 + ((yy - 5.5) / 3.8) ** 2
    inner = ell <= 0.72
    rim = (ell > 0.72) & (ell <= 1.0)
    sh_arr[rim, :3] = C_OUTLINE
    sh_arr[rim, 3] = 255
    sh_arr[inner, :3] = C_SHADOW_CORE
    sh_arr[inner, 3] = 255
    sh_im = Image.fromarray(sh_arr)
    sh_im.save(os.path.join(OUT_FX_DIR, "shadow.png"))

    sh_dir = os.path.join(FRAMES_ROOT, "shadow", "shadow")
    os.makedirs(sh_dir, exist_ok=True)
    sh_im.save(os.path.join(sh_dir, "frame_000.png"))

    return {
        "damage_arrow": dmg_arrow,
        "white_root_arrow": wr_arrow,
        "tracking_arrow": trk_arrow,
        "tag_frames": tag_frames,
        "alert_icons": [alert_bang, alert_q, alert_zz],
        "particles": {k: Image.open(os.path.join(OUT_FX_DIR, k)).convert("RGBA") for k in particles},
        "shadow": sh_im,
    }


def build_proof_artifacts(soot_cards, alpha_cards, fx):
    os.makedirs(PROOF_DIR, exist_ok=True)
    zoom = 4
    cell = 64 * zoom  # 256
    left_w = 240
    dirs = ["south", "north", "east", "west"]

    soot_cards["west"] = [ImageOps.mirror(f) for f in soot_cards["east"]]
    alpha_cards["west"] = [ImageOps.mirror(f) for f in alpha_cards["east"]]

    fx_band_h = 190
    sheet_w = left_w + 4 * cell + 20
    sheet_h = 48 + 8 * (cell + 6) + fx_band_h + 24

    contact = Image.new("RGBA", (sheet_w, sheet_h), (18, 12, 24, 255))
    draw = ImageDraw.Draw(contact)
    draw.text(
        (16, 14),
        "ART-03: SOOT-WALKER vs HORNED ALPHA (64x64 @ 4x) + COMBAT FX (Arrows, Tag Marker, Alert Icons, Particles, Shadow)",
        fill=(235, 200, 106, 255),
    )

    y_cur = 46
    for label_prefix, cards in [("SOOT-WALKER", soot_cards), ("ALPHA", alpha_cards)]:
        for dname in dirs:
            draw.text((16, y_cur + cell // 2 - 6), f"{label_prefix} · {dname.upper()}", fill=(201, 90, 214, 255))
            for c_idx, f in enumerate(cards[dname]):
                x0 = left_w + c_idx * cell
                for cy in range(0, cell, 16):
                    for cx in range(0, cell, 16):
                        col = (28, 22, 36, 255) if ((cx // 16 + cy // 16) % 2 == 0) else (38, 30, 48, 255)
                        draw.rectangle([x0 + cx, y_cur + cy, x0 + cx + 15, y_cur + cy + 15], fill=col)
                big = f.resize((cell, cell), Image.Resampling.NEAREST)
                contact.paste(big, (x0, y_cur), big)
                draw.rectangle([x0, y_cur, x0 + cell - 1, y_cur + cell - 1], outline=(50, 54, 66, 255))
                draw.text((x0 + 5, y_cur + 4), str(c_idx), fill=(150, 145, 150, 220))
            y_cur += cell + 6

    # Combat FX strip at bottom of contact sheet
    y_cur += 12
    draw.text((16, y_cur), "COMBAT FX @ 4x (Arrows · Tag Marker · Alert Icons · Particles · Shadow)", fill=(106, 214, 204, 255))
    y_cur += 26

    fx_items = [
        ("dmg", fx["damage_arrow"], 64),
        ("white", fx["white_root_arrow"], 64),
        ("track", fx["tracking_arrow"], 64),
        ("tag0", fx["tag_frames"][0], 64),
        ("tag2", fx["tag_frames"][2], 64),
        ("alert!", fx["alert_icons"][0], 64),
        ("alert?", fx["alert_icons"][1], 64),
        ("alertZ", fx["alert_icons"][2], 64),
        ("p_blt", fx["particles"]["particle_blight.png"], 32),
        ("p_ash", fx["particles"]["particle_ash.png"], 32),
        ("p_emb", fx["particles"]["particle_ember.png"], 32),
        ("p_thr", fx["particles"]["particle_thread.png"], 32),
        ("p_dst", fx["particles"]["particle_dust.png"], 32),
        ("shadow", fx["shadow"], 96),
    ]
    x_cur = 16
    for name, im, disp_w in fx_items:
        disp_h = int(round(im.height * (disp_w / im.width)))
        draw.rectangle([x_cur, y_cur, x_cur + disp_w + 8, y_cur + 80], fill=(28, 22, 36, 255), outline=(50, 54, 66, 255))
        big = im.resize((disp_w, disp_h), Image.Resampling.NEAREST)
        contact.paste(big, (x_cur + 4, y_cur + (64 - disp_h) // 2), big)
        draw.text((x_cur + 4, y_cur + 64), name, fill=(220, 230, 236, 255))
        x_cur += disp_w + 14

    contact_path = os.path.join(PROOF_DIR, "art03_contact_4x.png")
    contact.save(contact_path)
    print(f"[proof] Saved {contact_path}")

    # 2. art03_preview.gif
    shadow_img = fx["shadow"]
    panel_w, panel_h = 256, 288
    gif_w, gif_h = panel_w * 3, panel_h * 2
    panels = [
        ("SOOT-WALKER SOUTH", soot_cards["south"]),
        ("SOOT-WALKER EAST", soot_cards["east"]),
        ("SOOT-WALKER NORTH", soot_cards["north"]),
        ("ALPHA SOUTH", alpha_cards["south"]),
        ("ALPHA EAST", alpha_cards["east"]),
        ("TAGGED + ARROWS FX", None),
    ]
    gif_frames = []
    for tick in range(12):
        frame = Image.new("RGBA", (gif_w, gif_h), (24, 18, 32, 255))
        d = ImageDraw.Draw(frame)
        for p_idx, (title, seq) in enumerate(panels):
            px = (p_idx % 3) * panel_w
            py = (p_idx // 3) * panel_h
            d.rectangle([px + 2, py + 2, px + panel_w - 3, py + panel_h - 3], outline=(72, 78, 92, 255))
            d.text((px + 12, py + 10), title, fill=(235, 200, 106, 255))
            if seq is not None:
                sp = seq[tick % len(seq)]
                comp = Image.new("RGBA", (64, 64), (0, 0, 0, 0))
                sh_w, sh_h = shadow_img.size
                comp.paste(shadow_img, (32 - sh_w // 2, 57 - sh_h // 2), shadow_img)
                comp.paste(sp, (0, 0), sp)
                big = comp.resize((256, 256), Image.Resampling.NEAREST)
                frame.paste(big, (px, py + 28), big)
            else:
                # Tagged Alpha + pulsing tag_marker + alert + flying arrow
                comp = Image.new("RGBA", (64, 64), (0, 0, 0, 0))
                sh_w, sh_h = shadow_img.size
                comp.paste(shadow_img, (32 - sh_w // 2, 57 - sh_h // 2), shadow_img)
                comp.paste(alpha_cards["south"][tick % 4], (0, 0), alpha_cards["south"][tick % 4])
                tm = fx["tag_frames"][tick % 4]
                comp.paste(tm, (24, 0), tm)
                ar = fx["white_root_arrow"] if (tick % 6 < 3) else fx["tracking_arrow"]
                comp.paste(ar, (4 + (tick % 3) * 6, 28), ar)
                big = comp.resize((256, 256), Image.Resampling.NEAREST)
                frame.paste(big, (px, py + 28), big)
        gif_frames.append(frame.convert("P", palette=Image.Palette.ADAPTIVE))

    gif_path = os.path.join(PROOF_DIR, "art03_preview.gif")
    gif_frames[0].save(gif_path, save_all=True, append_images=gif_frames[1:], duration=140, loop=0, disposal=2)
    print(f"[proof] Saved {gif_path}")

    # 3. art03_map_composite_2x.png (Soot-Walker vs Horned Alpha + Arrows + Tag Marker + Weaver on map.png @ 2x)
    map_img = Image.open("assets/tiles/map.png").convert("RGBA")
    mw, mh = map_img.size
    cx, cy = mw // 2 - 20, mh // 2 - 40
    crop_w, crop_h = 420, 260
    bg = map_img.crop((cx - crop_w // 2, cy - crop_h // 2, cx + crop_w // 2, cy + crop_h // 2))
    comp_2x = bg.resize((crop_w * 2, crop_h * 2), Image.Resampling.NEAREST)

    weaver_walk = Image.open("assets/sprites/weaver/weaver_walk.png").convert("RGBA")
    weaver_e = weaver_walk.crop((0, 128, 64, 192))
    bow_sheet = Image.open("assets/sprites/weaver/bow_overlay.png").convert("RGBA")
    bow_e_full = bow_sheet.crop((64, 0, 96, 32))

    def paste_2x(canvas, sp, gx, gy, anchor_y=0.90, with_shadow=True):
        if with_shadow:
            sh2 = shadow_img.resize((shadow_img.width * 2, shadow_img.height * 2), Image.Resampling.NEAREST)
            canvas.paste(sh2, (gx - sh2.width // 2, gy - sh2.height // 2), sh2)
        sp2 = sp.resize((sp.width * 2, sp.height * 2), Image.Resampling.NEAREST)
        canvas.paste(sp2, (gx - sp2.width // 2, gy - int(sp2.height * anchor_y)), sp2)

    # Weaver aiming East with full-draw bow + flying White-Root & Tracking arrows
    paste_2x(comp_2x, weaver_e, 140, 320)
    b2 = bow_e_full.resize((64, 64), Image.Resampling.NEAREST)
    comp_2x.paste(b2, (140 + 18 - 32, 320 - 28 - 32), b2)

    wr2 = fx["white_root_arrow"].resize((32, 32), Image.Resampling.NEAREST)
    trk2 = fx["tracking_arrow"].resize((32, 32), Image.Resampling.NEAREST)
    dmg2 = fx["damage_arrow"].resize((32, 32), Image.Resampling.NEAREST)
    comp_2x.paste(wr2, (235, 266), wr2)
    comp_2x.paste(trk2, (285, 286), trk2)
    comp_2x.paste(dmg2, (245, 306), dmg2)

    # Soot-Walker S, E, N
    paste_2x(comp_2x, soot_cards["south"][0], 395, 320)
    paste_2x(comp_2x, soot_cards["east"][0], 500, 320)
    # Tagged Alpha S + tag_marker + alert icon
    paste_2x(comp_2x, alpha_cards["south"][0], 635, 320)
    tm2 = fx["tag_frames"][2].resize((32, 32), Image.Resampling.NEAREST)
    comp_2x.paste(tm2, (635 - 16, 320 - 134), tm2)
    al2 = fx["alert_icons"][0].resize((32, 32), Image.Resampling.NEAREST)
    comp_2x.paste(al2, (395 - 16, 320 - 126), al2)
    # Alpha E
    paste_2x(comp_2x, alpha_cards["east"][0], 745, 320)

    dc = ImageDraw.Draw(comp_2x)
    dc.rectangle([16, 16, comp_2x.width - 16, 48], fill=(18, 12, 24, 220), outline=(166, 122, 56, 255))
    dc.text(
        (28, 26),
        "ART-03 IN-GAME COMPOSITE · map.png @ 2x · Weaver + Arrows vs Soot-Walker (47px) vs Horned Alpha (52px) + Tag/Alert FX",
        fill=(235, 200, 106, 255),
    )
    for lx, txt, col in [
        (140, "Weaver E + Bow", (255, 90, 79, 255)),
        (270, "Arrows (WR/Trk/Dmg)", (158, 240, 230, 255)),
        (395, "Soot-Walker S (!)", (201, 90, 214, 255)),
        (500, "Soot-Walker E", (201, 90, 214, 255)),
        (635, "Alpha S (Tagged)", (255, 110, 242, 255)),
        (745, "Alpha E", (255, 110, 242, 255)),
    ]:
        tw_box = len(txt) * 6 + 10
        dc.rectangle([lx - tw_box // 2, 342, lx + tw_box // 2, 360], fill=(18, 12, 24, 225), outline=(166, 122, 56, 255))
        dc.text((lx - tw_box // 2 + 5, 346), txt, fill=col)

    comp_path = os.path.join(PROOF_DIR, "art03_map_composite_2x.png")
    comp_2x.save(comp_path)
    print(f"[proof] Saved {comp_path}")


def main():
    shutil.rmtree(FRAMES_ROOT, ignore_errors=True)
    os.makedirs(OUT_ENEMIES_DIR, exist_ok=True)
    os.makedirs(OUT_FX_DIR, exist_ok=True)

    row_order_str = ",".join(PLAYER_DIRECTIONS)

    print("[ART-03] Processing Soot-Walker (4-dir S/N/E + mirrored W, ~47px)...")
    soot_rows, soot_cards = process_enemy_sheet(RAW_SOOT_PATH, target_h=47.0, baseline_y=58, allow_magenta_nodes=False)
    soot_dir = os.path.join(FRAMES_ROOT, "sootwalker")
    for dname in PLAYER_DIRECTIONS:
        rdir = os.path.join(soot_dir, dname)
        os.makedirs(rdir, exist_ok=True)
        for idx, f in enumerate(soot_rows[dname]):
            f.save(os.path.join(rdir, f"frame_{idx:03d}.png"))
    pack_sheet(
        soot_dir,
        os.path.join(OUT_ENEMIES_DIR, "sootwalker.png"),
        out_json=os.path.join(OUT_ENEMIES_DIR, "sootwalker.json"),
        row_order=row_order_str,
        fps=6,
    )
    if not qa_sheet(soot_dir, palette_path=PALETTE_PATH, allow_fx=False):
        raise RuntimeError("qa_sheet failed for sootwalker")

    print("[ART-03] Processing Horned Alpha (4-dir S/N/E + mirrored W, ~52px)...")
    alpha_rows, alpha_cards = process_enemy_sheet(RAW_ALPHA_PATH, target_h=52.0, baseline_y=59, allow_magenta_nodes=True)
    alpha_dir = os.path.join(FRAMES_ROOT, "alpha")
    for dname in PLAYER_DIRECTIONS:
        rdir = os.path.join(alpha_dir, dname)
        os.makedirs(rdir, exist_ok=True)
        for idx, f in enumerate(alpha_rows[dname]):
            f.save(os.path.join(rdir, f"frame_{idx:03d}.png"))
    pack_sheet(
        alpha_dir,
        os.path.join(OUT_ENEMIES_DIR, "alpha.png"),
        out_json=os.path.join(OUT_ENEMIES_DIR, "alpha.json"),
        row_order=row_order_str,
        fps=6,
    )
    if not qa_sheet(alpha_dir, palette_path=PALETTE_PATH, allow_fx=False):
        raise RuntimeError("qa_sheet failed for alpha")

    print("[ART-03] Building Combat FX in Palette v2...")
    fx = build_combat_fx()
    for fx_subdir in ["arrows", "tag_marker", "alert_icons", "particles", "shadow"]:
        fdir = os.path.join(FRAMES_ROOT, fx_subdir)
        if not qa_sheet(fdir, palette_path=PALETTE_PATH, allow_fx=True):
            raise RuntimeError(f"qa_sheet failed for {fx_subdir}")

    # Verify ZERO saturated scarf red in sootwalker.png & alpha.png
    forbidden_reds = [(122, 31, 36), (196, 52, 58), (255, 90, 79)]
    for ename in ["sootwalker.png", "alpha.png"]:
        arr = np.array(Image.open(os.path.join(OUT_ENEMIES_DIR, ename)).convert("RGBA"))
        a = arr[..., 3] > 0
        for rc in forbidden_reds:
            cnt = int(np.sum(a & np.all(arr[..., :3] == rc, axis=-1)))
            if cnt > 0:
                raise RuntimeError(f"{ename} contains {cnt} forbidden red pixels {rc}")
    print("[ART-03] Verified ZERO saturated red in sootwalker.png and alpha.png.")

    print("[ART-03] Building Visual Proof Card artifacts...")
    build_proof_artifacts(soot_cards, alpha_cards, fx)
    print("[ART-03] Complete!")


if __name__ == "__main__":
    main()
