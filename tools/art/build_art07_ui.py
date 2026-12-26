#!/usr/bin/env python3
"""
ART-07: Build Phase 7 Brass UI, Key Art Pack & Storefront Cover/Banner in Palette v2.

Generates:
  UI Assets (assets/ui/):
    - assets/ui/title_bg.png       (1280x720 twilight ruined city key art + top-center vignette)
    - assets/ui/ending_bg.png      (1280x720 golden-teal dawn victory key art + soft center vignette)
    - assets/ui/logo.png           (640x160 transparent RGBA Pixelify Sans weathered brass wordmark + vines)
    - assets/ui/watch_frame.png    (800x600 transparent RGBA weathered-brass pocket-watch casing)
    - assets/ui/panel_9slice.png   (48x48, 16px corners, Palette v2, 0/255 alpha)
    - assets/ui/buttons.png + .json (48x64, 48x16 x 4 stacked rows: normal/hover/pressed/disabled)
    - assets/ui/icons.png + .json  (128x48, 16x16 x 8x3 = 24 slots, heart_stone recolored cream-teal)
    - assets/ui/reticle.png + .json (128x32, 32x32 x 4x1 charge stages: idle -> full White-Root flare)
    - assets/ui/joystick_base.png  (96x96 ornate brass outer ring, 0/255 alpha)
    - assets/ui/joystick_knob.png  (48x48 domed brass+teal thumb knob, 0/255 alpha)
    - assets/ui/joystick.png       (144x96 combined reference sheet)

  Storefront Cover & Banner (docs/marketing/):
    - docs/marketing/cover_630x500.png   (630x500 itch.io cover)
    - docs/marketing/banner_1280x720.png (1280x720 press/itch banner + subtitle)

  QA Frames & Visual Proof Card:
    - assets/_raw/art07/frames/<set>/...
    - assets/style/proofs/art07/art07_contact_4x.png
    - assets/style/proofs/art07/art07_preview.gif
    - assets/style/proofs/art07/art07_map_composite_2x.png
"""

import json
import math
import os
import shutil
import sys
from collections import deque

import numpy as np
from PIL import Image, ImageDraw, ImageEnhance, ImageFilter, ImageFont

sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from build_art04_world import (
    C_ASH_DARK,
    C_ASH_DEEP,
    C_ASH_LIGHT,
    C_ASH_MID,
    C_ASH_PALE,
    C_BLIGHT_0,
    C_BLIGHT_1,
    C_BLIGHT_2,
    C_BLIGHT_3,
    C_BLIGHT_4,
    C_BLIGHT_5,
    C_BLIGHT_GLOW,
    C_BRASS_0,
    C_BRASS_1,
    C_BRASS_2,
    C_BRASS_3,
    C_BRASS_4,
    C_BRASS_5,
    C_CYAN_0,
    C_CYAN_1,
    C_CYAN_2,
    C_EMBER_BRIGHT,
    C_EMBER_CORE,
    C_EMBER_DEEP,
    C_EMBER_MID,
    C_EMBER_WHITE,
    C_MOSS_0,
    C_MOSS_1,
    C_MOSS_2,
    C_MOSS_3,
    C_MOSS_4,
    C_MOSS_5,
    C_OUTLINE,
    C_PURE_WHITE,
    C_SAND_0,
    C_SAND_1,
    C_SAND_2,
    C_SCARF_BRIGHT,
    C_SCARF_DEEP,
    C_SCARF_MID,
    C_SHADOW_CORE,
    C_STEEL_0,
    C_STEEL_1,
    C_TEAL_0,
    C_TEAL_1,
    C_TEAL_2,
    C_TEAL_3,
    C_WHITE_ASH,
    C_WOOD_0,
    C_WOOD_1,
    C_WOOD_2,
    C_WOOD_3,
    C_WOOD_4,
    checker_bg,
    cleanup_outline,
    find_bands_1d,
    make_palette_subset,
    save_frames_dir,
)
from build_weaver_v2 import smart_downsample
from palette_quantize import load_palette, quantize_image, rgb_to_lab
from process_sheet import get_alpha_bbox
from qa_sheet import qa_sheet

PALETTE_PATH = "assets/palette/blightmind_v2.png"
RAW_UI_PATH = "assets/_raw/art07/ui_sheet_raw.png"
RAW_TITLE_PATH = "assets/_raw/art07/title_bg_raw.png"
RAW_ENDING_PATH = "assets/_raw/art07/ending_bg_raw.png"
FONT_BOLD_PATH = "public/fonts/pixelify-sans-latin-700-normal.woff2"
FONT_SEMI_PATH = "public/fonts/pixelify-sans-latin-600-normal.woff2"
FONT_REG_PATH = "public/fonts/pixelify-sans-latin-400-normal.woff2"

FRAMES_ROOT = "assets/_raw/art07/frames"
OUT_UI_DIR = "assets/ui"
OUT_MARKETING_DIR = "docs/marketing"
PROOF_DIR = "assets/style/proofs/art07"

FORBIDDEN_SCARF_REDS = [C_SCARF_DEEP, C_SCARF_MID, C_SCARF_BRIGHT]

# Cloak / water / slate additions from Palette v2
C_CLOAK_0 = (35, 38, 46)
C_CLOAK_1 = (50, 54, 66)
C_CLOAK_2 = (72, 78, 92)
C_WATER_0 = (14, 44, 68)
C_WATER_1 = (29, 72, 98)


def verify_no_forbidden_colors(img, forbidden_rgbs, label):
    """Fail loudly if any opaque pixel matches a forbidden color (e.g., Weaver scarf reds)."""
    arr = np.array(img.convert("RGBA"))
    a = arr[..., 3] > 0
    rgb = arr[..., :3]
    for fcol in forbidden_rgbs:
        matches = a & (rgb[..., 0] == fcol[0]) & (rgb[..., 1] == fcol[1]) & (rgb[..., 2] == fcol[2])
        cnt = int(np.sum(matches))
        if cnt > 0:
            raise AssertionError(f"[{label}] Found {cnt} forbidden color pixels {fcol}")


def non_red_palette_subset():
    """All Palette v2 colors EXCEPT the 3 Weaver scarf reds."""
    full_rgb = load_palette(PALETTE_PATH)
    keep = []
    for c in full_rgb:
        t = (int(c[0]), int(c[1]), int(c[2]))
        if t not in FORBIDDEN_SCARF_REDS:
            keep.append(t)
    return make_palette_subset(keep)


def brass_teal_ui_palette():
    """Clean brass + steel + ash + teal + cyan + cream subset (no reds/magentas)."""
    colors = [
        C_SHADOW_CORE, C_OUTLINE, C_ASH_DEEP, C_ASH_DARK, C_ASH_MID, C_ASH_LIGHT, C_ASH_PALE, C_WHITE_ASH,
        C_CLOAK_0, C_CLOAK_1, C_CLOAK_2,
        C_WOOD_0, C_WOOD_1, C_WOOD_2, C_WOOD_3, C_WOOD_4, C_SAND_0, C_SAND_1, C_SAND_2,
        C_BRASS_0, C_BRASS_1, C_BRASS_2, C_BRASS_3, C_BRASS_4, C_BRASS_5, C_STEEL_0, C_STEEL_1,
        C_TEAL_0, C_TEAL_1, C_TEAL_2, C_TEAL_3, C_CYAN_0, C_CYAN_1, C_CYAN_2, C_PURE_WHITE,
        C_WATER_0, C_WATER_1,
        C_EMBER_CORE, C_EMBER_WHITE,
    ]
    return make_palette_subset(colors)


def remove_magenta_ui(cell_img):
    """Strict magenta removal for UI sprites (handles enclosed gaps inside rings/frames)."""
    arr = np.array(cell_img.convert("RGBA"))
    h, w, _ = arr.shape
    rgb = arr[..., :3].astype(np.float32)
    r, g, b = rgb[..., 0], rgb[..., 1], rgb[..., 2]
    dist_mag = np.sqrt((r - 255.0) ** 2 + (g - 0.0) ** 2 + (b - 255.0) ** 2)

    is_bg_flood = (dist_mag < 110.0) | ((r > 185) & (b > 185) & (g < 85))
    visited = np.zeros((h, w), dtype=bool)
    q = deque()
    for x in range(w):
        for y in (0, h - 1):
            if is_bg_flood[y, x] and not visited[y, x]:
                visited[y, x] = True
                q.append((y, x))
    for y in range(h):
        for x in (0, w - 1):
            if is_bg_flood[y, x] and not visited[y, x]:
                visited[y, x] = True
                q.append((y, x))

    while q:
        cy, cx = q.popleft()
        for ny, nx in ((cy - 1, cx), (cy + 1, cx), (cy, cx - 1), (cy, cx + 1)):
            if 0 <= ny < h and 0 <= nx < w and not visited[ny, nx] and is_bg_flood[ny, nx]:
                visited[ny, nx] = True
                q.append((ny, nx))

    # Enclosed magenta holes (e.g. inside reticle ring, bell handle, gear holes, ladder wall)
    enclosed_mag = (dist_mag < 95.0) | ((r > 195) & (b > 195) & (g < 80))
    arr[visited | enclosed_mag] = [0, 0, 0, 0]

    # 5-pass magenta despill on pixels touching transparency
    for _ in range(5):
        a = arr[..., 3] > 0
        ri = arr[..., 0].astype(np.int16)
        gi = arr[..., 1].astype(np.int16)
        bi = arr[..., 2].astype(np.int16)
        pad_a = np.pad(a, 1, mode="constant", constant_values=False)
        touches_trans = a & (
            ~(pad_a[:-2, 1:-1] & pad_a[2:, 1:-1] & pad_a[1:-1, :-2] & pad_a[1:-1, 2:])
        )
        is_halo = touches_trans & (ri > gi + 18) & (bi > gi + 18) & (ri > 82) & (bi > 82)
        arr[is_halo] = [0, 0, 0, 0]

    return Image.fromarray(arr)


def slice_ui_sheet():
    """Slice ui_sheet_raw.png into 4 rows: reticles(4), controls(4), icons_r0(8), icons_r1(8)."""
    raw = Image.open(RAW_UI_PATH).convert("RGB")
    arr = np.array(raw)
    sub = arr.astype(np.int32)
    fg = ~((sub[..., 0] > 180) & (sub[..., 2] > 180) & (sub[..., 1] < 90))
    ybands = find_bands_1d(np.any(fg, axis=1), min_gap=10)
    assert len(ybands) == 4, f"Expected 4 rows in ui_sheet_raw.png, got {len(ybands)}"

    rows = []
    h, w, _ = arr.shape
    pad = 4
    for y0, y1 in ybands:
        xbands = find_bands_1d(np.any(fg[y0:y1], axis=0), min_gap=8)
        items = []
        cy0, cy1 = max(0, y0 - pad), min(h, y1 + pad)
        for x0, x1 in xbands:
            cx0, cx1 = max(0, x0 - pad), min(w, x1 + pad)
            cell = Image.fromarray(arr[cy0:cy1, cx0:cx1]).convert("RGBA")
            items.append(remove_magenta_ui(cell))
        rows.append(items)

    assert len(rows[0]) == 4, f"Row 0 expected 4 reticles, got {len(rows[0])}"
    assert len(rows[1]) == 4, f"Row 1 expected 4 UI controls, got {len(rows[1])}"
    assert len(rows[2]) == 8, f"Row 2 expected 8 icons, got {len(rows[2])}"
    assert len(rows[3]) == 8, f"Row 3 expected 8 icons, got {len(rows[3])}"
    return rows


def trim_rgba(img):
    bbox = get_alpha_bbox(img)
    if bbox is None:
        return img
    return img.crop(bbox)


def center_in_frame(cropped, fw, fh, pad=1):
    w, h = cropped.size
    px = max(pad, min(fw - pad - w, (fw - w) // 2))
    py = max(pad, min(fh - pad - h, (fh - h) // 2))
    frame = Image.new("RGBA", (fw, fh), (0, 0, 0, 0))
    frame.paste(cropped, (px, py), cropped)
    return frame


def add_crisp_outline(img, outline_rgb=C_OUTLINE):
    """Ensure 1px dark outline around opaque pixels when there is space inside the frame."""
    arr = np.array(img.convert("RGBA"))
    a = arr[..., 3] > 0
    pad_a = np.pad(a, 1, mode="constant", constant_values=False)
    adj = pad_a[:-2, 1:-1] | pad_a[2:, 1:-1] | pad_a[1:-1, :-2] | pad_a[1:-1, 2:]
    border = (~a) & adj
    # Never draw on frame edge pixels (x=0, x=w-1, y=0, y=h-1)
    border[0, :] = False
    border[-1, :] = False
    border[:, 0] = False
    border[:, -1] = False
    arr[border, :3] = outline_rgb
    arr[border, 3] = 255
    return Image.fromarray(arr)


def build_reticle(raw_reticles):
    """Build 128x32 (32x32 x 4x1) reticle spritesheet + reticle.json."""
    pal_rgb, pal_lab = brass_teal_ui_palette()
    trimmed = [trim_rgba(im) for im in raw_reticles]
    max_dim = max(max(im.width, im.height) for im in trimmed)
    scale = 30.0 / float(max_dim)  # Uniform scale across all 4 stages (inner ring rock-solid!)

    frames = []
    for idx, im in enumerate(trimmed):
        tw = max(8, int(round(im.width * scale)))
        th = max(8, int(round(im.height * scale)))
        # Keep even dimensions so the ring stays dead-center at (16, 16)
        tw = min(30, tw + (tw % 2))
        th = min(30, th + (th % 2))
        ds = smart_downsample(im, tw, th)
        q = quantize_image(ds, pal_rgb, pal_lab)
        q = cleanup_outline(q, lum_thresh=55)
        frame = center_in_frame(q, 32, 32, pad=1)

        # Clean up any isolated 1px stray noise and enforce crisp 4-way center symmetry on frame 0 & 3
        arr = np.array(frame)
        # On frame 3 (full flare), boost diamond tips to luminous White-Root cream-cyan
        if idx == 3:
            a = arr[..., 3] > 0
            # Ensure outermost diamond tip centers shine bright C_PURE_WHITE / C_CYAN_2
            for tx, ty in [(15, 2), (16, 2), (15, 29), (16, 29), (2, 15), (2, 16), (29, 15), (29, 16)]:
                if a[ty, tx]:
                    arr[ty, tx, :3] = C_PURE_WHITE
        frame = Image.fromarray(arr)
        verify_no_forbidden_colors(frame, FORBIDDEN_SCARF_REDS, f"reticle_{idx}")
        frames.append(frame)

    save_frames_dir({"stages": frames}, os.path.join(FRAMES_ROOT, "reticle"))

    sheet = Image.new("RGBA", (128, 32), (0, 0, 0, 0))
    for i, f in enumerate(frames):
        sheet.paste(f, (i * 32, 0), f)
    sheet.save(os.path.join(OUT_UI_DIR, "reticle.png"))

    meta = {
        "frameWidth": 32,
        "frameHeight": 32,
        "totalCols": 4,
        "totalRows": 1,
        "stages": {
            "idle": 0,
            "half": 1,
            "near_full": 2,
            "full": 3,
        },
    }
    with open(os.path.join(OUT_UI_DIR, "reticle.json"), "w") as fp:
        json.dump(meta, fp, indent=2)
    return frames


def build_panel_9slice(raw_panel):
    """Build 48x48 (16px corners, 1px transparent outer pad -> 46x46 brass frame) panel_9slice.png."""
    pal_rgb, pal_lab = brass_teal_ui_palette()
    trimmed = trim_rgba(raw_panel)
    ds = smart_downsample(trimmed, 46, 46)
    q = quantize_image(ds, pal_rgb, pal_lab)
    q = cleanup_outline(q, lum_thresh=55)
    frame = center_in_frame(q, 48, 48, pad=1)

    arr = np.array(frame)
    # Enforce exact 9-slice stretchability on middle 16..31 edges & clean dark-glass interior
    # Sample clean top/bottom rail from x=23 and left/right rail from y=23
    top_profile = arr[1:12, 23].copy()
    bot_profile = arr[36:47, 23].copy()
    left_profile = arr[23, 1:12].copy()
    right_profile = arr[23, 36:47].copy()

    # Apply uniform stretchable rails across x=16..31 and y=16..31
    for x in range(16, 32):
        arr[1:12, x] = top_profile
        arr[36:47, x] = bot_profile
    for y in range(16, 32):
        arr[y, 1:12] = left_profile
        arr[y, 36:47] = right_profile

    # Uniform clean dark-glass interior in center 10..37 (preserving recessed inner bevel)
    arr[11:37, 11:37, :3] = C_ASH_DEEP
    arr[11:37, 11:37, 3] = 255
    # Crisp 1px top-left inner shadow inside glass recess
    arr[11, 11:37, :3] = C_SHADOW_CORE
    arr[11:37, 11, :3] = C_SHADOW_CORE
    # Subtle bottom-right inner catchlight
    arr[36, 12:37, :3] = C_ASH_DARK
    arr[12:37, 36, :3] = C_ASH_DARK

    # Ensure crisp outer outline at frame boundary (1..46)
    for x in range(3, 45):
        arr[1, x, :3] = C_OUTLINE
        arr[46, x, :3] = C_OUTLINE
    for y in range(3, 45):
        arr[y, 1, :3] = C_OUTLINE
        arr[y, 46, :3] = C_OUTLINE

    panel = Image.fromarray(arr)
    verify_no_forbidden_colors(panel, FORBIDDEN_SCARF_REDS, "panel_9slice")
    save_frames_dir({"panel": [panel]}, os.path.join(FRAMES_ROOT, "panel_9slice"))
    panel.save(os.path.join(OUT_UI_DIR, "panel_9slice.png"))
    return panel


def remap_colors(img, mapping):
    arr = np.array(img.convert("RGBA"))
    out = arr.copy()
    for src, dst in mapping.items():
        mask = (arr[..., 3] > 0) & (arr[..., 0] == src[0]) & (arr[..., 1] == src[1]) & (arr[..., 2] == src[2])
        out[mask, :3] = dst
    return Image.fromarray(out)


def build_buttons(raw_button):
    """Build 48x64 (48x16 x 4 stacked rows: normal, hover, pressed, disabled) + buttons.json."""
    pal_rgb, pal_lab = brass_teal_ui_palette()
    trimmed = trim_rgba(raw_button)
    ds = smart_downsample(trimmed, 46, 14)
    q = quantize_image(ds, pal_rgb, pal_lab)
    q = cleanup_outline(q, lum_thresh=55)
    base = center_in_frame(q, 48, 16, pad=1)

    # Craft razor-sharp, 9-slice symmetric normal button anchored to the extracted brass bar
    arr = np.zeros((16, 48, 4), dtype=np.uint8)
    # Chamfered outer silhouette (x=1..46, y=1..14; cut 1px outer corners)
    for y in range(1, 15):
        for x in range(1, 47):
            if (x in (1, 46)) and (y in (1, 14)):
                continue
            arr[y, x, 3] = 255
            # Outer 1px outline
            if y in (1, 14) or x in (1, 46) or (x in (2, 45) and y in (2, 13)):
                arr[y, x, :3] = C_OUTLINE
            # Top brass highlight bevel
            elif y == 2:
                arr[y, x, :3] = C_BRASS_4 if 4 <= x <= 43 else C_BRASS_3
            # Upper brass body
            elif y == 3:
                arr[y, x, :3] = C_BRASS_3 if 4 <= x <= 43 else C_BRASS_2
            # Bottom dark bronze bevel
            elif y == 13:
                arr[y, x, :3] = C_BRASS_1
            elif y == 12:
                arr[y, x, :3] = C_BRASS_2
            # Left/Right brass endcaps
            elif x in (2, 3):
                arr[y, x, :3] = C_BRASS_3 if y < 8 else C_BRASS_2
            elif x in (44, 45):
                arr[y, x, :3] = C_BRASS_2 if y < 8 else C_BRASS_1
            elif x in (4, 43):
                arr[y, x, :3] = C_BRASS_1
            # Inner recessed dark-glass field (x=5..42, y=4..11)
            else:
                if y == 4 or x == 5:
                    arr[y, x, :3] = C_SHADOW_CORE
                elif y == 11 or x == 42:
                    arr[y, x, :3] = C_ASH_DARK
                else:
                    arr[y, x, :3] = C_ASH_DEEP

    # Teal corner studs matching Row 2 Sprite 4
    for sx, sy in [(3, 3), (44, 3), (3, 12), (44, 12)]:
        arr[sy, sx, :3] = C_TEAL_3 if sy == 3 else C_TEAL_2
    # Subtle brass collar brackets flanking the glass (x=6, 41)
    for bx in (6, 41):
        arr[4, bx, :3] = C_BRASS_2
        arr[11, bx, :3] = C_BRASS_1

    normal = Image.fromarray(arr)

    # Row 1: Hover (brightened antique gold brass + glowing cyan studs + subtly lit glass)
    hover = remap_colors(
        normal,
        {
            C_BRASS_4: C_BRASS_5,
            C_BRASS_3: C_BRASS_4,
            C_BRASS_2: C_BRASS_3,
            C_BRASS_1: C_BRASS_2,
            C_TEAL_3: C_CYAN_1,
            C_TEAL_2: C_CYAN_0,
            C_ASH_DEEP: C_CLOAK_0,
            C_ASH_DARK: C_CLOAK_1,
        },
    )
    h_arr = np.array(hover)
    h_arr[2, 8:40, :3] = C_EMBER_WHITE  # Crisp top specular gleam on hover
    hover = Image.fromarray(h_arr)

    # Row 2: Pressed (recessed dark bronze + inverted bevel + deepened glass + muted teal studs)
    pressed = remap_colors(
        normal,
        {
            C_BRASS_4: C_BRASS_1,
            C_BRASS_3: C_BRASS_1,
            C_BRASS_2: C_BRASS_0,
            C_BRASS_1: C_BRASS_2,  # Bottom inner catchlight inverted
            C_TEAL_3: C_TEAL_1,
            C_TEAL_2: C_TEAL_1,
            C_ASH_DEEP: C_SHADOW_CORE,
            C_ASH_DARK: C_ASH_DEEP,
        },
    )
    p_arr = np.array(pressed)
    p_arr[4:6, 5:43, :3] = C_SHADOW_CORE  # Deep top inset shadow when pressed
    p_arr[12, 4:44, :3] = C_BRASS_2
    p_arr[13, 4:44, :3] = C_BRASS_1
    pressed = Image.fromarray(p_arr)

    # Row 3: Disabled (desaturated weathered slate/ash)
    disabled = remap_colors(
        normal,
        {
            C_BRASS_4: C_ASH_LIGHT,
            C_BRASS_3: C_ASH_MID,
            C_BRASS_2: C_ASH_DARK,
            C_BRASS_1: C_ASH_DEEP,
            C_TEAL_3: C_ASH_MID,
            C_TEAL_2: C_ASH_DARK,
            C_ASH_DEEP: C_OUTLINE,
            C_ASH_DARK: C_ASH_DEEP,
        },
    )

    states = [normal, hover, pressed, disabled]
    for name, img in zip(["normal", "hover", "pressed", "disabled"], states):
        verify_no_forbidden_colors(img, FORBIDDEN_SCARF_REDS, f"button_{name}")

    save_frames_dir({"states": states}, os.path.join(FRAMES_ROOT, "buttons"))

    sheet = Image.new("RGBA", (48, 64), (0, 0, 0, 0))
    for i, f in enumerate(states):
        sheet.paste(f, (0, i * 16), f)
    sheet.save(os.path.join(OUT_UI_DIR, "buttons.png"))

    meta = {
        "frameWidth": 48,
        "frameHeight": 16,
        "totalCols": 1,
        "totalRows": 4,
        "slice": {"left": 12, "right": 12, "top": 4, "bottom": 4},
        "states": {
            "normal": 0,
            "hover": 1,
            "pressed": 2,
            "disabled": 3,
        },
    }
    with open(os.path.join(OUT_UI_DIR, "buttons.json"), "w") as fp:
        json.dump(meta, fp, indent=2)
    return states


def recolor_crystal_to_cream_teal(img):
    """Recolor red crystal Heart-Stone raw sprite into luminous cream-teal matching heart_stone.png."""
    arr = np.array(img.convert("RGBA"))
    a = arr[..., 3] > 0
    rgb = arr[..., :3].astype(np.float32)
    r, g, b = rgb[..., 0], rgb[..., 1], rgb[..., 2]

    # Luminance of original crystal
    lum = (0.35 * r + 0.45 * g + 0.20 * b) / 255.0
    # Detect crystal body vs very dark outline
    is_dark_outline = a & (r < 55) & (g < 45) & (b < 55)
    is_crystal = a & (~is_dark_outline)

    # Map luminance smoothly to cream-teal Heart-Stone ramp
    out = arr.copy()
    out[is_dark_outline, :3] = C_OUTLINE
    ys, xs = np.where(is_crystal)
    for y, x in zip(ys, xs):
        l = float(lum[y, x])
        if l < 0.24:
            col = C_TEAL_0
        elif l < 0.36:
            col = C_TEAL_1
        elif l < 0.48:
            col = C_TEAL_2
        elif l < 0.60:
            col = C_TEAL_3
        elif l < 0.72:
            col = C_CYAN_0
        elif l < 0.83:
            col = C_CYAN_1
        elif l < 0.92:
            col = C_CYAN_2
        else:
            col = C_PURE_WHITE
        out[y, x, :3] = col
    return Image.fromarray(out)


def build_mini_turret_icon():
    """Craft crisp 16x16 mini brass sentry turret icon (index 16) in Palette v2 (strict 1px pad)."""
    arr = np.zeros((16, 16, 4), dtype=np.uint8)
    # 14x13 pixel art grid strictly inside x=1..14, y=1..13
    grid = [
        "................",
        ".....oooo.......",
        "....ocwwco......",
        "...oTccTTTo.....",
        "..o34tTTt32o....",
        ".o23344332o3oo..",
        ".o1233322osSS4o.",
        ".o1222211osss3o.",
        ".o0122110ooooo..",
        "..oo1111oo......",
        ".o23333332o.....",
        ".o124322421o....",
        ".o012211210o....",
        ".ooooooooooo....",
        "................",
        "................",
    ]
    cmap = {
        "o": C_OUTLINE,
        "0": C_BRASS_0,
        "1": C_BRASS_1,
        "2": C_BRASS_2,
        "3": C_BRASS_3,
        "4": C_BRASS_4,
        "5": C_BRASS_5,
        "s": C_STEEL_0,
        "S": C_STEEL_1,
        "t": C_TEAL_2,
        "T": C_TEAL_3,
        "c": C_CYAN_1,
        "w": C_PURE_WHITE,
    }
    for y, row in enumerate(grid):
        for x, ch in enumerate(row):
            if ch in cmap:
                arr[y, x, :3] = cmap[ch]
                arr[y, x, 3] = 255
    return Image.fromarray(arr)


def build_mini_spike_pit_icon():
    """Craft crisp 16x16 mini spike-pit icon (index 17) in Palette v2."""
    arr = np.zeros((16, 16, 4), dtype=np.uint8)
    grid = [
        "................",
        "....o..o..o.....",
        "...oWo.Wo.Wo....",
        "..ooSooSooSoo...",
        ".o34sS3sS3sS3o..",
        ".o2oWosWosWo2o..",
        ".o2oSooSooSo2o..",
        ".o23sSdsSdsS2o..",
        ".o1oWodWodWo1o..",
        ".o1oSodoSodS1o..",
        ".o12dsddsdd21o..",
        ".o12322222321o..",
        ".o01221111210o..",
        "..ooooooooooo...",
        "................",
        "................",
    ]
    cmap = {
        "o": C_OUTLINE,
        "0": C_WOOD_0,
        "1": C_WOOD_1,
        "2": C_WOOD_2,
        "3": C_WOOD_3,
        "4": C_WOOD_4,
        "d": C_SHADOW_CORE,
        "s": C_STEEL_0,
        "S": C_STEEL_1,
        "W": C_WHITE_ASH,
    }
    for y, row in enumerate(grid):
        for x, ch in enumerate(row):
            if ch in cmap:
                arr[y, x, :3] = cmap[ch]
                arr[y, x, 3] = 255
    return Image.fromarray(arr)


def build_mini_pit_icon():
    """Craft crisp 16x16 mini plank trap-pit icon (index 18) in Palette v2."""
    arr = np.zeros((16, 16, 4), dtype=np.uint8)
    grid = [
        "................",
        "................",
        "..oooooooooooo..",
        ".o344334433432o.",
        ".o232222222221o.",
        ".o22oooooooo21o.",
        ".o22o10dd01o21o.",
        ".o21o0dddd0o11o.",
        ".o21o0dddd0o11o.",
        ".o11o0dddd0o10o.",
        ".o11oooooooo10o.",
        ".o123223322320o.",
        ".o012112211210o.",
        "..oooooooooooo..",
        "................",
        "................",
    ]
    cmap = {
        "o": C_OUTLINE,
        "0": C_WOOD_0,
        "1": C_WOOD_1,
        "2": C_WOOD_2,
        "3": C_WOOD_3,
        "4": C_WOOD_4,
        "d": C_SHADOW_CORE,
    }
    for y, row in enumerate(grid):
        for x, ch in enumerate(row):
            if ch in cmap:
                arr[y, x, :3] = cmap[ch]
                arr[y, x, 3] = 255
    return Image.fromarray(arr)


def build_icons(raw_r2, raw_r3):
    """Build 128x48 (16x16 x 8x3 = 24 slots) icons.png + icons.json."""
    full_rgb = load_palette(PALETTE_PATH)
    full_lab = rgb_to_lab(full_rgb)
    nored_rgb, nored_lab = non_red_palette_subset()

    icon_names = [
        # Row 0 (0..7)
        "vine_snare", "glass_spikes", "noisemaker", "damage_arrow",
        "tracking_arrow", "threads", "pure_thread", "sparky",
        # Row 1 (8..15)
        "leg_servos", "capacitor", "deep_scan", "momentum",
        "silent_thread", "heart_stone", "beacon", "wall",
        # Row 2 (16..18)
        "turret", "spike_pit", "pit",
    ]

    raw_16 = raw_r2 + raw_r3
    icons = []
    for idx, raw_im in enumerate(raw_16):
        name = icon_names[idx]
        trimmed = trim_rgba(raw_im)
        if name == "heart_stone":
            # Recolor red crystal to cream-teal BEFORE downsampling for silky facet transitions
            trimmed = recolor_crystal_to_cream_teal(trimmed)

        # Fit neatly into 14x14 (pad=1 inside 16x16) preserving aspect ratio
        scale = min(14.0 / trimmed.width, 14.0 / trimmed.height)
        tw = max(4, min(14, int(round(trimmed.width * scale))))
        th = max(4, min(14, int(round(trimmed.height * scale))))
        ds = smart_downsample(trimmed, tw, th)

        if name == "threads":
            # ONLY icon allowed to use Weaver crimson thread ramp
            q = quantize_image(ds, full_rgb, full_lab)
        else:
            q = quantize_image(ds, nored_rgb, nored_lab)

        q = cleanup_outline(q, lum_thresh=55)
        frame = center_in_frame(q, 16, 16, pad=1)

        # For heart_stone, guarantee bright specular highlight & crisp outline
        if name == "heart_stone":
            f_arr = np.array(frame)
            # Clean any stray dark specks inside crystal
            a = f_arr[..., 3] > 0
            ys, xs = np.where(a)
            if len(ys):
                cy, cx = int(np.mean(ys)), int(np.mean(xs))
                if a[max(1, cy - 2), max(1, cx - 1)]:
                    f_arr[max(1, cy - 2), max(1, cx - 1), :3] = C_PURE_WHITE
                if a[max(1, cy - 1), max(1, cx - 1)]:
                    f_arr[max(1, cy - 1), max(1, cx - 1), :3] = C_CYAN_2
            frame = Image.fromarray(f_arr)

        if name != "threads":
            verify_no_forbidden_colors(frame, FORBIDDEN_SCARF_REDS, f"icon_{name}")
        icons.append(frame)

    # Row 2 crafted fortification icons (16..18)
    for name, fn in [
        ("turret", build_mini_turret_icon),
        ("spike_pit", build_mini_spike_pit_icon),
        ("pit", build_mini_pit_icon),
    ]:
        ic = fn()
        verify_no_forbidden_colors(ic, FORBIDDEN_SCARF_REDS, f"icon_{name}")
        icons.append(ic)

    # Save QA frame dirs (only non-empty icons 0..18)
    save_frames_dir(
        {
            "row0": icons[0:8],
            "row1": icons[8:16],
            "row2": icons[16:19],
        },
        os.path.join(FRAMES_ROOT, "icons"),
    )

    sheet = Image.new("RGBA", (128, 48), (0, 0, 0, 0))
    for i, ic in enumerate(icons):
        col = i % 8
        row = i // 8
        sheet.paste(ic, (col * 16, row * 16), ic)
    sheet.save(os.path.join(OUT_UI_DIR, "icons.png"))

    meta = {
        "frameWidth": 16,
        "frameHeight": 16,
        "totalCols": 8,
        "totalRows": 3,
        "icons": {name: i for i, name in enumerate(icon_names)},
    }
    with open(os.path.join(OUT_UI_DIR, "icons.json"), "w") as fp:
        json.dump(meta, fp, indent=2)
    return icons, icon_names


def build_joystick(raw_base, raw_knob):
    """Build joystick_base.png (96x96), joystick_knob.png (48x48), and joystick.png (144x96)."""
    pal_rgb, pal_lab = brass_teal_ui_palette()

    # 1. joystick_base.png (96x96 ornate brass outer ring, hollow center w/ compass ticks, 0/255 alpha)
    b_trim = trim_rgba(raw_base)
    b_ds = smart_downsample(b_trim, 92, 92)
    b_q = quantize_image(b_ds, pal_rgb, pal_lab)
    b_q = cleanup_outline(b_q, lum_thresh=55)
    base_frame = center_in_frame(b_q, 96, 96, pad=2)

    # Carve clean hollow center inside inner brass bevel (r < 22) + crisp dark inner rim & subtle compass ticks
    b_arr = np.array(base_frame)
    yy, xx = np.mgrid[0:96, 0:96]
    dist = np.sqrt((xx - 47.5) ** 2 + (yy - 47.5) ** 2)
    inner_hollow = dist < 21.0
    b_arr[inner_hollow] = [0, 0, 0, 0]
    # Crisp 1px #120c18 inner ring rim at r in [20.5, 22.0)
    inner_rim = (dist >= 20.5) & (dist < 22.2)
    b_arr[inner_rim, :3] = C_OUTLINE
    b_arr[inner_rim, 3] = 255
    # Subtle 4-way inward brass + teal compass pointer ticks (N, S, E, W)
    for tx, ty, col in [
        # North tick
        (47, 22, C_BRASS_4), (48, 22, C_BRASS_4), (47, 23, C_TEAL_3), (48, 23, C_TEAL_3), (47, 24, C_OUTLINE), (48, 24, C_OUTLINE),
        # South tick
        (47, 73, C_BRASS_3), (48, 73, C_BRASS_3), (47, 72, C_TEAL_3), (48, 72, C_TEAL_3), (47, 71, C_OUTLINE), (48, 71, C_OUTLINE),
        # West tick
        (22, 47, C_BRASS_4), (22, 48, C_BRASS_4), (23, 47, C_TEAL_3), (23, 48, C_TEAL_3), (24, 47, C_OUTLINE), (24, 48, C_OUTLINE),
        # East tick
        (73, 47, C_BRASS_3), (73, 48, C_BRASS_3), (72, 47, C_TEAL_3), (72, 48, C_TEAL_3), (71, 47, C_OUTLINE), (71, 48, C_OUTLINE),
    ]:
        b_arr[ty, tx, :3] = col
        b_arr[ty, tx, 3] = 255

    base_frame = Image.fromarray(b_arr)
    verify_no_forbidden_colors(base_frame, FORBIDDEN_SCARF_REDS, "joystick_base")
    save_frames_dir({"base": [base_frame]}, os.path.join(FRAMES_ROOT, "joystick_base"))
    base_frame.save(os.path.join(OUT_UI_DIR, "joystick_base.png"))

    # 2. joystick_knob.png (48x48 domed brass + teal thumb knob)
    k_trim = trim_rgba(raw_knob)
    k_ds = smart_downsample(k_trim, 44, 44)
    k_q = quantize_image(k_ds, pal_rgb, pal_lab)
    k_q = cleanup_outline(k_q, lum_thresh=55)
    knob_frame = center_in_frame(k_q, 48, 48, pad=2)
    verify_no_forbidden_colors(knob_frame, FORBIDDEN_SCARF_REDS, "joystick_knob")
    save_frames_dir({"knob": [knob_frame]}, os.path.join(FRAMES_ROOT, "joystick_knob"))
    knob_frame.save(os.path.join(OUT_UI_DIR, "joystick_knob.png"))

    # 3. Combined reference sheet joystick.png (144x96)
    combined = Image.new("RGBA", (144, 96), (0, 0, 0, 0))
    combined.paste(base_frame, (0, 0), base_frame)
    combined.paste(knob_frame, (96, 24), knob_frame)
    combined.save(os.path.join(OUT_UI_DIR, "joystick.png"))
    return base_frame, knob_frame, combined


def build_logo():
    """
    Build 640x160 transparent RGBA pixel wordmark 'BLIGHTMIND' using local Pixelify Sans
    rendered natively at 320x80 and scaled 2x nearest-neighbor for authentic 2x pixel craft.
    """
    w, h = 320, 80
    font = ImageFont.truetype(FONT_BOLD_PATH, 46)

    # Render each letter cleanly with slight custom spacing (+1px) for iconic monumental wordmark
    text = "BLIGHTMIND"
    spacing = 2
    tmp_draw = ImageDraw.Draw(Image.new("L", (1, 1), 0))
    tmp_draw.fontmode = "1"

    glyphs = []
    total_w = 0
    for ch in text:
        bb = tmp_draw.textbbox((0, 0), ch, font=font)
        gw = bb[2] - bb[0]
        gh = bb[3] - bb[1]
        glyphs.append((ch, bb, gw, gh))
        total_w += gw
    total_w += spacing * (len(text) - 1)

    mask_img = Image.new("L", (w, h), 0)
    md = ImageDraw.Draw(mask_img)
    md.fontmode = "1"
    start_x = (w - total_w) // 2
    baseline_y = 14
    cx = start_x
    glyph_boxes = []
    for ch, bb, gw, gh in glyphs:
        md.text((cx - bb[0], baseline_y), ch, fill=255, font=font)
        glyph_boxes.append((cx, baseline_y + bb[1], cx + gw, baseline_y + bb[3]))
        cx += gw + spacing

    mask = np.array(mask_img) > 127
    ys, xs = np.where(mask)
    y_min, y_max = int(ys.min()), int(ys.max())
    span_y = max(1, y_max - y_min)

    canvas = np.zeros((h, w, 4), dtype=np.uint8)

    # 1. Drop shadow (+2px down, +1px right in native 320x80 = +4/+2 at 640x160)
    pad_m = np.pad(mask, 3, mode="constant", constant_values=False)
    # 1px solid outline around letters (8-connected for chunky pixel corners)
    dil1 = (
        pad_m[2:-4, 3:-3] | pad_m[4:-2, 3:-3] | pad_m[3:-3, 2:-4] | pad_m[3:-3, 4:-2]
        | pad_m[2:-4, 2:-4] | pad_m[2:-4, 4:-2] | pad_m[4:-2, 2:-4] | pad_m[4:-2, 4:-2]
    )
    # Shadow shifted down-right by (1, 2)
    shadow_m = np.zeros_like(mask)
    shadow_m[2:, 1:] = dil1[:-2, :-1]
    canvas[shadow_m, :3] = C_SHADOW_CORE
    canvas[shadow_m, 3] = 255

    # Faint violet Blight creep tendrils BEHIND lower letters (subtle atmospheric accent)
    blight_bg = Image.fromarray(canvas)
    bd = ImageDraw.Draw(blight_bg)
    # Organic curved pixel vines under 'G', 'H', 'T', 'M', 'I'
    blight_paths = [
        [(98, 52), (104, 57), (112, 60), (122, 61), (132, 58), (138, 63), (147, 65)],
        [(132, 58), (137, 54), (144, 52)],
        [(178, 52), (185, 58), (194, 62), (205, 60), (214, 64), (224, 63)],
        [(194, 62), (199, 67), (207, 68)],
        [(52, 52), (57, 58), (66, 61), (74, 59)],
    ]
    for path in blight_paths:
        for i in range(len(path) - 1):
            x0, y0 = path[i]
            x1, y1 = path[i + 1]
            bd.line([(x0, y0 + 1), (x1, y1 + 1)], fill=(*C_OUTLINE, 255), width=2)
            bd.line([(x0, y0), (x1, y1)], fill=(*C_BLIGHT_2, 255), width=1)
    # Tiny glowing violet Blight spore flecks on creep tendrils
    for sx, sy, col in [
        (113, 60, C_BLIGHT_4), (146, 65, C_BLIGHT_5), (195, 62, C_BLIGHT_4),
        (215, 64, C_BLIGHT_5), (67, 61, C_BLIGHT_3), (207, 68, C_BLIGHT_4),
    ]:
        bd.point((sx, sy), fill=(*col, 255))
    canvas = np.array(blight_bg)

    # 2. Crisp 1px #120c18 outline (becomes crisp 2px outline at 640x160!)
    canvas[dil1, :3] = C_OUTLINE
    canvas[dil1, 3] = 255

    # 3. Weathered antique gold / brass vertical gradient fill (#fff0b8 -> #e6c884 -> #c99e4c -> #b6894a -> #825628)
    # Use rich custom antique gold ramp harmonized with Palette v2 brass
    brass_top_hl = (245, 224, 152)     # Top bevel catchlight
    brass_upper = (230, 200, 132)      # #e6c884 weathered antique gold
    brass_mid = (205, 162, 86)         # Mid antique brass
    brass_lower = (182, 137, 74)       # #b6894a aged brass
    brass_bot = (130, 86, 40)          # #825628 dark bronze rim

    # Find top-edge pixels of each letter for 1px bevel highlight and bottom-edge pixels for bronze rim
    is_top_edge = mask & (~pad_m[2:-4, 3:-3])
    is_bot_edge = mask & (~pad_m[4:-2, 3:-3])
    is_left_edge = mask & (~pad_m[3:-3, 2:-4])

    for y, x in zip(ys, xs):
        t = (y - y_min) / float(span_y)
        if is_top_edge[y, x]:
            col = brass_top_hl
        elif is_bot_edge[y, x]:
            col = brass_bot
        elif t < 0.28:
            col = brass_upper
        elif t < 0.56:
            col = brass_mid
        elif t < 0.80:
            col = brass_lower
        else:
            col = brass_bot

        # Subtle weathered antique patina texture (deterministic micro-notches / rivets)
        if not is_top_edge[y, x] and not is_bot_edge[y, x]:
            if is_left_edge[y, x] and t < 0.5:
                col = brass_upper
            elif ((x * 7 + y * 13) % 29 == 0) and t > 0.45:
                col = brass_bot
            elif ((x * 11 + y * 5) % 37 == 0) and t < 0.35:
                col = brass_top_hl
        canvas[y, x, :3] = col
        canvas[y, x, 3] = 255

    # 4. Subtle Pale Cream / Teal White-Root vines weaving delicately around letter edges
    logo_img = Image.fromarray(canvas)
    ld = ImageDraw.Draw(logo_img)

    # Ornate subtle brass-and-teal anchor underline beneath wordmark
    ul_y = y_max + 7
    ld.rectangle([start_x + 4, ul_y - 1, start_x + total_w - 5, ul_y + 2], fill=(*C_OUTLINE, 255))
    ld.line([(start_x + 6, ul_y), (start_x + total_w - 7, ul_y)], fill=(*C_BRASS_3, 255), width=1)
    ld.line([(start_x + 28, ul_y + 1), (start_x + total_w - 29, ul_y + 1)], fill=(*C_BRASS_1, 255), width=1)
    # Center teal White-Root diamond emblem on the underline
    mid_x = w // 2
    for dx, dy, col in [
        (0, -2, C_OUTLINE), (-1, -1, C_OUTLINE), (1, -1, C_OUTLINE), (-2, 0, C_OUTLINE), (2, 0, C_OUTLINE),
        (-1, 1, C_OUTLINE), (1, 1, C_OUTLINE), (0, 2, C_OUTLINE),
        (0, -1, C_CYAN_2), (-1, 0, C_TEAL_3), (0, 0, C_PURE_WHITE), (1, 0, C_CYAN_1), (0, 1, C_TEAL_2),
    ]:
        ld.point((mid_x + dx, ul_y + dy), fill=(*col, 255))

    # Pale Cream White-Root vines anchored organically to letterforms & underline (never floating!)
    # Carefully woven around outer shoulders and gaps so every single letter stays 100% legible.
    white_root_vines = [
        # Left tendril sprouting out from bottom-left of 'B' and curling gracefully around its flank
        [(start_x + 1, y_max - 2), (start_x - 3, y_max - 6), (start_x - 5, y_max - 14), (start_x - 3, y_min + 6), (start_x + 2, y_min + 1), (start_x + 9, y_min - 1)],
        [(start_x - 5, y_max - 14), (start_x - 9, y_max - 18), (start_x - 11, y_min + 7)],
        # Center tendril emerging from top-right of 'G' & gently arching into top-left of 'H'
        [(112, y_min + 1), (116, y_min - 3), (123, y_min - 4), (129, y_min - 1), (134, y_min + 1)],
        [(123, y_min - 4), (126, y_min - 7), (132, y_min - 8)],
        # Right tendril sprouting from lower-right curve of 'D' and blooming upward
        [(start_x + total_w - 2, y_max - 5), (start_x + total_w + 3, y_max - 10), (start_x + total_w + 5, y_min + 12), (start_x + total_w + 2, y_min + 4), (start_x + total_w + 6, y_min - 1)],
        [(start_x + total_w + 5, y_min + 12), (start_x + total_w + 10, y_min + 9), (start_x + total_w + 13, y_min + 5)],
    ]
    for path in white_root_vines:
        for i in range(len(path) - 1):
            x0, y0 = path[i]
            x1, y1 = path[i + 1]
            # 1px dark outline backing
            ld.line([(x0, y0 + 1), (x1, y1 + 1)], fill=(*C_OUTLINE, 255), width=2)
            ld.line([(x0, y0 - 1), (x1, y1 - 1)], fill=(*C_OUTLINE, 255), width=1)
        for i in range(len(path) - 1):
            x0, y0 = path[i]
            x1, y1 = path[i + 1]
            ld.line([(x0, y0), (x1, y1)], fill=(*C_TEAL_3, 255), width=1)
        # Cream-white luminous highlights along tips
        tx, ty = path[-1]
        ld.point((tx, ty), fill=(*C_PURE_WHITE, 255))
        mx, my = path[len(path) // 2]
        ld.point((mx, my), fill=(*C_CYAN_2, 255))

    # Tiny glowing White-Root 3-pixel star buds near vine tips
    for bx, by in [
        (start_x - 11, y_min + 7), (start_x + 9, y_min - 1), (132, y_min - 8),
        (start_x + total_w + 6, y_min - 1), (start_x + total_w + 13, y_min + 5),
    ]:
        for dx, dy in [(-1, 0), (1, 0), (0, -1), (0, 1)]:
            if 0 <= bx + dx < w and 0 <= by + dy < h:
                ld.point((bx + dx, by + dy), fill=(*C_CYAN_1, 255))
        ld.point((bx, by), fill=(*C_PURE_WHITE, 255))

    # Scale 2x nearest-neighbor to exact 640x160!
    logo_640 = logo_img.resize((640, 160), Image.Resampling.NEAREST)
    logo_640.save(os.path.join(OUT_UI_DIR, "logo.png"))
    return logo_640


def build_watch_frame():
    """
    Build 800x600 transparent RGBA weathered-brass pocket-watch casing & dark-glass bezel
    aligned with WeaversWatch.ts (800x600 logical box centered on 1280x720).
    Built natively at 400x300 in Palette v2 and scaled 2x nearest-neighbor for authentic pixel density.
    """
    w, h = 400, 300
    img = Image.new("RGBA", (w, h), (0, 0, 0, 0))
    d = ImageDraw.Draw(img)

    # 1. Top pocket-watch ornate brass crown stem & winder bow (x=176..224, y=1..14)
    # Semicircular winder bow ring
    d.arc([182, 1, 218, 22], start=180, end=360, fill=(*C_OUTLINE, 255), width=4)
    d.arc([183, 2, 217, 21], start=180, end=360, fill=(*C_BRASS_3, 255), width=2)
    d.arc([184, 2, 216, 20], start=195, end=345, fill=(*C_BRASS_5, 255), width=1)
    # Knurled crown dial pedestal
    d.rectangle([188, 7, 212, 15], fill=(*C_OUTLINE, 255))
    d.rectangle([189, 8, 211, 14], fill=(*C_BRASS_3, 255))
    d.line([(190, 8), (210, 8)], fill=(*C_BRASS_5, 255))
    for kx in range(191, 210, 3):
        d.line([(kx, 9), (kx, 13)], fill=(*C_BRASS_1, 255))
        d.line([(kx + 1, 9), (kx + 1, 13)], fill=(*C_BRASS_4, 255))
    # Central teal cabochon gem on crown base
    d.rectangle([196, 9, 204, 14], fill=(*C_OUTLINE, 255))
    d.rectangle([197, 10, 203, 13], fill=(*C_TEAL_3, 255))
    d.point((199, 10), fill=(*C_CYAN_2, 255))
    d.point((200, 10), fill=(*C_PURE_WHITE, 255))

    # 2. Left & Right side brass hinge clasps (opened pocket watch silhouette)
    for hx0, hx1 in [(1, 6), (394, 399)]:
        d.rectangle([hx0, 128, hx1, 176], fill=(*C_OUTLINE, 255))
        d.rectangle([hx0 + 1, 129, hx1 - 1, 175], fill=(*C_BRASS_2, 255))
        d.line([(hx0 + 1, 129), (hx1 - 1, 129)], fill=(*C_BRASS_4, 255))
        for ry in (134, 152, 170):
            d.rectangle([hx0 + 1, ry, hx1 - 1, ry + 1], fill=(*C_BRASS_0, 255))
            d.point((hx0 + 2, ry - 1), fill=(*C_BRASS_4, 255))

    # 3. Main weathered-brass pocket-watch casing (x=4..395, y=13..295 -> 800x600: x=8..790, y=26..590)
    x0, y0, x1, y1 = 4, 13, 395, 294
    # Outer dark outline chamfered rectangle
    d.polygon(
        [
            (x0 + 4, y0), (x1 - 4, y0), (x1, y0 + 4), (x1, y1 - 4),
            (x1 - 4, y1), (x0 + 4, y1), (x0, y1 - 4), (x0, y0 + 4),
        ],
        fill=(*C_OUTLINE, 255),
    )
    # Outer brass bevel body
    d.polygon(
        [
            (x0 + 4, y0 + 1), (x1 - 4, y0 + 1), (x1 - 1, y0 + 4), (x1 - 1, y1 - 4),
            (x1 - 4, y1 - 1), (x0 + 4, y1 - 1), (x0 + 1, y1 - 4), (x0 + 1, y0 + 4),
        ],
        fill=(*C_BRASS_2, 255),
    )
    # Top & Left sunlit brass highlight rim (top-left lighting!)
    d.line([(x0 + 4, y0 + 1), (x1 - 4, y0 + 1)], fill=(*C_BRASS_5, 255))
    d.line([(x0 + 4, y0 + 2), (x1 - 4, y0 + 2)], fill=(*C_BRASS_4, 255))
    d.line([(x0 + 4, y0 + 3), (x1 - 4, y0 + 3)], fill=(*C_BRASS_3, 255))
    d.line([(x0 + 1, y0 + 4), (x0 + 1, y1 - 4)], fill=(*C_BRASS_4, 255))
    d.line([(x0 + 2, y0 + 4), (x0 + 2, y1 - 4)], fill=(*C_BRASS_3, 255))
    # Bottom & Right shaded bronze rim
    d.line([(x0 + 4, y1 - 1), (x1 - 4, y1 - 1)], fill=(*C_BRASS_0, 255))
    d.line([(x0 + 4, y1 - 2), (x1 - 4, y1 - 2)], fill=(*C_BRASS_1, 255))
    d.line([(x1 - 1, y0 + 4), (x1 - 1, y1 - 4)], fill=(*C_BRASS_1, 255))
    d.line([(x1 - 2, y0 + 4), (x1 - 2, y1 - 4)], fill=(*C_BRASS_2, 255))

    # Inner stepped brass trim line
    d.rectangle([x0 + 5, y0 + 5, x1 - 5, y1 - 5], outline=(*C_BRASS_0, 255), width=1)
    d.rectangle([x0 + 6, y0 + 6, x1 - 6, y1 - 6], outline=(*C_OUTLINE, 255), width=1)

    # 4. Dark-glass interior viewport (x=11..388, y=20..287 -> 800x600: x=22..776, y=40..574)
    gx0, gy0, gx1, gy1 = x0 + 7, y0 + 7, x1 - 7, y1 - 7
    d.rectangle([gx0, gy0, gx1, gy1], fill=(11, 10, 16, 242))
    # Subtle inner recessed top/left shadow and faint diagonal glass reflection bands
    d.line([(gx0, gy0), (gx1, gy0)], fill=(*C_SHADOW_CORE, 255))
    d.line([(gx0, gy0), (gx0, gy1)], fill=(*C_SHADOW_CORE, 255))
    # Very subtle diagonal glass sheen strips (low contrast so text/map remain ultra crisp)
    for offset in (34, 42, 165):
        for s in range(0, 60):
            px = gx0 + offset + s
            py = gy0 + 4 + s
            if gx0 + 2 <= px <= gx1 - 2 and gy0 + 2 <= py <= gy1 - 2:
                img.putpixel((px, py), (29, 26, 36, 244))

    # 5. Engraved horizontal brass molding separating header/tabs (y=50..52 -> 800x600: y=100..104)
    div_y = 50
    d.rectangle([gx0, div_y, gx1, div_y + 2], fill=(*C_OUTLINE, 255))
    d.line([(gx0 + 2, div_y + 1), (gx1 - 2, div_y + 1)], fill=(*C_BRASS_2, 255))
    # Small teal accent pips along divider
    for tx in (gx0 + 10, w // 2, gx1 - 10):
        d.rectangle([tx - 2, div_y, tx + 2, div_y + 2], fill=(*C_BRASS_4, 255))
        d.point((tx, div_y + 1), fill=(*C_TEAL_3, 255))

    # 6. Reinforced riveted corner brackets + compass corner studs (derived from panel_9slice style!)
    corners = [
        (x0, y0, 1, 1),
        (x1, y0, -1, 1),
        (x0, y1, 1, -1),
        (x1, y1, -1, -1),
    ]
    for cx, cy, sx, sy in corners:
        # L-shaped riveted brass corner guard
        bx0 = min(cx, cx + sx * 16)
        bx1 = max(cx, cx + sx * 16)
        by0 = min(cy, cy + sy * 6)
        by1 = max(cy, cy + sy * 6)
        d.rectangle([bx0, by0, bx1, by1], fill=(*C_BRASS_3, 255), outline=(*C_OUTLINE, 255))

        vx0 = min(cx, cx + sx * 6)
        vx1 = max(cx, cx + sx * 6)
        vy0 = min(cy, cy + sy * 16)
        vy1 = max(cy, cy + sy * 16)
        d.rectangle([vx0, vy0, vx1, vy1], fill=(*C_BRASS_3, 255), outline=(*C_OUTLINE, 255))

        # Corner square cap with glowing teal compass stud
        sx0 = min(cx + sx * 1, cx + sx * 6)
        sx1 = max(cx + sx * 1, cx + sx * 6)
        sy0 = min(cy + sy * 1, cy + sy * 6)
        sy1 = max(cy + sy * 1, cy + sy * 6)
        d.rectangle([sx0, sy0, sx1, sy1], fill=(*C_BRASS_4, 255))
        stud_x = cx + sx * 3
        stud_y = cy + sy * 3
        d.rectangle([stud_x - 1, stud_y - 1, stud_x + 1, stud_y + 1], fill=(*C_OUTLINE, 255))
        d.point((stud_x, stud_y), fill=(*C_CYAN_1, 255))
        # Outer brass rivets along arms
        for rx, ry in [(cx + sx * 12, cy + sy * 3), (cx + sx * 3, cy + sy * 12)]:
            d.point((rx, ry), fill=(*C_BRASS_5, 255))
            d.point((rx + (1 if sx > 0 else -1), ry + (1 if sy > 0 else -1)), fill=(*C_BRASS_0, 255))

    # 7. Subtle brass edge rivets along top/bottom rails
    for rx in range(56, 360, 48):
        if abs(rx - 200) < 28:
            continue
        d.point((rx, y0 + 2), fill=(*C_BRASS_5, 255))
        d.point((rx, y0 + 3), fill=(*C_BRASS_0, 255))
        d.point((rx, y1 - 3), fill=(*C_BRASS_4, 255))
        d.point((rx, y1 - 2), fill=(*C_BRASS_0, 255))

    watch_800 = img.resize((800, 600), Image.Resampling.NEAREST)
    watch_800.save(os.path.join(OUT_UI_DIR, "watch_frame.png"))
    return watch_800


def build_key_art():
    """Build 1280x720 title_bg.png and ending_bg.png with subtle atmospheric harmony & vignette."""
    # 1. title_bg.png (1280x720)
    raw_title = Image.open(RAW_TITLE_PATH).convert("RGB")
    title = raw_title.resize((1280, 720), Image.Resampling.LANCZOS)
    # Gentle unsharp mask to preserve crisp painterly pixel edges
    title = title.filter(ImageFilter.UnsharpMask(radius=0.8, percent=55, threshold=2))
    # Subtle twilight harmony with Palette v2 (deepen shadows slightly toward #120c18)
    arr = np.array(title).astype(np.float32)
    lum = (0.299 * arr[..., 0] + 0.587 * arr[..., 1] + 0.114 * arr[..., 2]) / 255.0
    shadow_w = np.clip((0.35 - lum) / 0.35, 0.0, 1.0)[..., None]
    arr = arr * (1.0 - 0.12 * shadow_w) + np.array([18.0, 12.0, 24.0]) * (0.12 * shadow_w)

    # Smooth top-center dark vignette band so "BLIGHTMIND" logo & menu buttons read effortlessly
    yy, xx = np.mgrid[0:720, 0:1280].astype(np.float32)
    # Top band vignette (strongest at y=0..220, x centered around 640)
    top_y = np.clip(1.0 - yy / 290.0, 0.0, 1.0) ** 1.35
    top_x = np.exp(-((xx - 640.0) / 560.0) ** 2)
    top_vig = 0.42 * top_y * (0.55 + 0.45 * top_x)

    # Gentle menu-column scrim (y=310..620, x=410..870) — avoids Weaver/Sparky on left cliff!
    menu_scrim = 0.24 * np.exp(-((xx - 640.0) / 260.0) ** 2 - ((yy - 445.0) / 170.0) ** 2)

    # Subtle outer frame edge vignette
    edge_r = np.sqrt(((xx - 640.0) / 720.0) ** 2 + ((yy - 360.0) / 440.0) ** 2)
    edge_vig = 0.22 * np.clip((edge_r - 0.72) / 0.55, 0.0, 1.0) ** 1.6

    dark = np.clip(top_vig + menu_scrim + edge_vig, 0.0, 0.58)[..., None]
    arr = arr * (1.0 - dark) + np.array([11.0, 10.0, 16.0]) * dark

    title_final = Image.fromarray(np.clip(arr, 0, 255).astype(np.uint8), mode="RGB")
    title_final.save(os.path.join(OUT_UI_DIR, "title_bg.png"))

    # 2. ending_bg.png (1280x720)
    raw_ending = Image.open(RAW_ENDING_PATH).convert("RGB")
    ending = raw_ending.resize((1280, 720), Image.Resampling.LANCZOS)
    ending = ending.filter(ImageFilter.UnsharpMask(radius=0.8, percent=50, threshold=2))
    e_arr = np.array(ending).astype(np.float32)

    # Subtle soft dark center-vignette behind Victory title + stats box (cx=640, cy=340)
    # Keeps Weaver + Sparky (bottom-left) and glowing dawn sky & White-Root blooms luminous!
    center_scrim = 0.42 * np.exp(-((xx - 640.0) / 340.0) ** 2 - ((yy - 335.0) / 225.0) ** 2)
    edge_e = 0.20 * np.clip((edge_r - 0.76) / 0.55, 0.0, 1.0) ** 1.6
    e_dark = np.clip(center_scrim + edge_e, 0.0, 0.54)[..., None]
    e_arr = e_arr * (1.0 - e_dark) + np.array([11.0, 14.0, 20.0]) * e_dark

    ending_final = Image.fromarray(np.clip(e_arr, 0, 255).astype(np.uint8), mode="RGB")
    ending_final.save(os.path.join(OUT_UI_DIR, "ending_bg.png"))

    return title_final, ending_final


def render_crisp_pixel_text(text, font_path, size, fill_rgb, outline_rgb=C_OUTLINE, scale=1):
    """Render 100% crisp Pixelify Sans text with sharp 0/255 alpha (no glyph closure) & dark outline."""
    # Render at target display pixel size (e.g. 22-26px) with antialiased glyph mask thresholded cleanly
    # so Pixelify Sans counters ('C', 'B', 'N', 'R', 'W') stay razor-sharp and unmistakable!
    render_size = size * max(1, scale)
    font = ImageFont.truetype(font_path, render_size)
    probe = ImageDraw.Draw(Image.new("L", (1, 1), 0))
    bb = probe.textbbox((0, 0), text, font=font)
    tw, th = bb[2] - bb[0], bb[3] - bb[1]
    pad = 4
    w, h = tw + pad * 2, th + pad * 2

    mask_img = Image.new("L", (w, h), 0)
    md = ImageDraw.Draw(mask_img)
    md.text((pad - bb[0], pad - bb[1]), text, fill=255, font=font)
    mask = np.array(mask_img) >= 120

    # 2px solid outline around crisp pixel text
    r_out = 2 if render_size >= 18 else 1
    dil = mask.copy()
    for _ in range(r_out):
        p = np.pad(dil, 1, mode="constant", constant_values=False)
        dil = (
            p[:-2, 1:-1] | p[2:, 1:-1] | p[1:-1, :-2] | p[1:-1, 2:]
            | p[:-2, :-2] | p[:-2, 2:] | p[2:, :-2] | p[2:, 2:]
        )

    out = np.zeros((h, w, 4), dtype=np.uint8)
    out[dil, :3] = outline_rgb
    out[dil, 3] = 255
    out[mask, :3] = fill_rgb
    out[mask, 3] = 255
    return Image.fromarray(out)


def build_marketing_art(title_bg, logo_640):
    """Build docs/marketing/cover_630x500.png and docs/marketing/banner_1280x720.png."""
    os.makedirs(OUT_MARKETING_DIR, exist_ok=True)

    # 1. cover_630x500.png (itch.io 630x500 hero crop of title_bg_raw + logo in upper third)
    raw_title = Image.open(RAW_TITLE_PATH).convert("RGB")
    rw, rh = raw_title.size  # 1344 x 756
    crop_w = int(round(rh * (630.0 / 500.0)))  # 953px
    # Frame Weaver + flowing crimson scarf + Sparky on left cliff AND distant glowing teal beacon on right!
    crop_x0 = 42
    crop = raw_title.crop((crop_x0, 0, crop_x0 + crop_w, rh))
    cover = crop.resize((630, 500), Image.Resampling.LANCZOS)
    cover = cover.filter(ImageFilter.UnsharpMask(radius=0.8, percent=55, threshold=2))

    # Subtle top-third atmospheric darkening for maximum logo punch
    c_arr = np.array(cover).astype(np.float32)
    yy, xx = np.mgrid[0:500, 0:630].astype(np.float32)
    top_vig = 0.48 * np.clip(1.0 - yy / 210.0, 0.0, 1.0) ** 1.3
    bot_vig = 0.18 * np.clip((yy - 410.0) / 90.0, 0.0, 1.0) ** 1.4
    dk = np.clip(top_vig + bot_vig, 0.0, 0.56)[..., None]
    c_arr = c_arr * (1.0 - dk) + np.array([11.0, 10.0, 16.0]) * dk
    cover_rgba = Image.fromarray(np.clip(c_arr, 0, 255).astype(np.uint8), mode="RGB").convert("RGBA")

    # Composite crisp logo scaled cleanly to 528x132 centered in upper third
    # (Using LANCZOS on 640x160? Better: scale native 320x80 logo by 1.65 or keep crisp 512x128?
    # Let's render logo crisp at 480x120 = 1.5x or keep 560x140? At 512x128, 320*1.6 -> slight blur if LANCZOS;
    # 560x140 vs 600x150: actually 600x150 fits 630px width with 15px side margins, or 560x140 with 35px margins!
    # Best: build cover logo from 320x80 at crisp NEAREST? 1x=320 is slightly small, 2x=640 is 10px too wide ->
    # Wait: the actual text width in 640x160 is ~568px (x=36..604)! So centering 640x160 trimmed to 600x150 or
    # cropping 16px empty margin from each side of 640x160 gives 608x160 at 100% 1:1 native pixel sharpness!!)
    logo_bbox = get_alpha_bbox(logo_640)
    logo_tight = logo_640.crop(logo_bbox)
    if logo_tight.width > 580:
        scale_r = 576.0 / logo_tight.width
        logo_for_cover = logo_tight.resize(
            (int(round(logo_tight.width * scale_r)), int(round(logo_tight.height * scale_r))),
            Image.Resampling.NEAREST,
        )
    else:
        logo_for_cover = logo_tight
    lx = (630 - logo_for_cover.width) // 2
    ly = 24
    cover_rgba.alpha_composite(logo_for_cover, (lx, ly))

    # Crisp 2px antique brass hairline border inset 6px on cover? Actually keep clean borderless key art
    # (itch.io covers look cleanest borderless with full-bleed key art!).
    cover_final = cover_rgba.convert("RGB")
    cover_final.save(os.path.join(OUT_MARKETING_DIR, "cover_630x500.png"))

    # 2. banner_1280x720.png (1280x720 press/itch banner + logo + crisp subtitle)
    banner = title_bg.convert("RGBA")
    # Center logo.png (640x160) in upper sky (y=46)
    banner.alpha_composite(logo_640, ((1280 - 640) // 2, 46))

    # Crisp pixel subtitle: "THE LOOM IS BROKEN. THE BLIGHT REMEMBERS."
    sub_img = render_crisp_pixel_text(
        "THE LOOM IS BROKEN. THE BLIGHT REMEMBERS.",
        FONT_SEMI_PATH,
        size=13,
        fill_rgb=C_CYAN_1,
        outline_rgb=C_OUTLINE,
        scale=2,
    )
    sx = (1280 - sub_img.width) // 2
    sy = 212
    # Subtle translucent dark-glass backing strip behind subtitle for crisp contrast
    scrim = Image.new("RGBA", (1280, 720), (0, 0, 0, 0))
    sd = ImageDraw.Draw(scrim)
    sd.rectangle([sx - 18, sy - 6, sx + sub_img.width + 18, sy + sub_img.height + 6], fill=(11, 10, 16, 155))
    sd.line([(sx - 18, sy - 6), (sx + sub_img.width + 18, sy - 6)], fill=(*C_BRASS_3, 180))
    sd.line([(sx - 18, sy + sub_img.height + 6), (sx + sub_img.width + 18, sy + sub_img.height + 6)], fill=(*C_BRASS_2, 180))
    banner.alpha_composite(scrim)
    banner.alpha_composite(sub_img, (sx, sy))

    banner_final = banner.convert("RGB")
    banner_final.save(os.path.join(OUT_MARKETING_DIR, "banner_1280x720.png"))
    return cover_final, banner_final


def build_proof_artifacts(
    reticles, panel, buttons, icons, icon_names,
    joy_base, joy_knob, logo, watch_frame, title_bg, ending_bg, cover_img
):
    """Create Visual Proof Card artifacts in assets/style/proofs/art07/."""
    os.makedirs(PROOF_DIR, exist_ok=True)

    # ── 1. art07_contact_4x.png ──
    W = 1360
    H = 1920
    contact = Image.new("RGBA", (W, H), (22, 18, 30, 255))
    d = ImageDraw.Draw(contact)

    # Header
    d.rectangle([0, 0, W, 42], fill=(18, 12, 24, 255))
    d.line([(0, 41), (W, 41)], fill=(*C_BRASS_3, 255), width=2)
    d.text(
        (16, 14),
        "ART-07 VISUAL PROOF · Phase 7 Brass UI & Key Art Pack (Palette v2 64c · 0/255 Alpha · Pixelify Sans · Storefront Cover/Banner)",
        fill=(*C_BRASS_5, 255),
    )

    # Section 1: Reticle 4x (128x128) + Panel 9-Slice 4x (192x192) + Buttons 4x (192x64 x 4)
    y = 56
    d.text((16, y), "RETICLE (32x32 @ 4x: idle -> full White-Root flare) · PANEL 9-SLICE (48x48 @ 4x) · BUTTONS (48x16 @ 4x: normal/hover/pressed/disabled)", fill=(*C_CYAN_1, 255))
    y += 20
    r_labels = ["0: idle", "1: half", "2: near_full", "3: full"]
    for i, rf in enumerate(reticles):
        x0 = 16 + i * 140
        checker_bg(d, x0, y, 128, 128, cell=16)
        big = rf.resize((128, 128), Image.Resampling.NEAREST)
        contact.paste(big, (x0, y), big)
        d.rectangle([x0, y, x0 + 127, y + 127], outline=(72, 78, 92, 255))
        d.text((x0 + 4, y + 132), r_labels[i], fill=(220, 230, 236, 255))

    # Panel 9-slice 4x
    px0 = 16 + 4 * 140 + 24
    checker_bg(d, px0, y, 192, 192, cell=16)
    big_p = panel.resize((192, 192), Image.Resampling.NEAREST)
    contact.paste(big_p, (px0, y), big_p)
    d.rectangle([px0, y, px0 + 191, y + 191], outline=(*C_BRASS_3, 255))
    d.text((px0 + 4, y + 196), "panel_9slice 48x48 @4x (16px)", fill=(*C_BRASS_5, 255))

    # Buttons 4x stacked
    bx0 = px0 + 216
    b_labels = ["0: normal", "1: hover", "2: pressed", "3: disabled"]
    for i, bf in enumerate(buttons):
        by0 = y + i * 74
        checker_bg(d, bx0, by0, 192, 64, cell=16)
        big_b = bf.resize((192, 64), Image.Resampling.NEAREST)
        contact.paste(big_b, (bx0, by0), big_b)
        d.rectangle([bx0, by0, bx0 + 191, by0 + 63], outline=(72, 78, 92, 255))
        d.text((bx0 + 200, by0 + 24), b_labels[i], fill=(220, 230, 236, 255))

    # Joystick 2x (192x192 base + 96x96 knob) on right
    jx0 = bx0 + 290
    checker_bg(d, jx0, y, 192, 192, cell=16)
    jb_2x = joy_base.resize((192, 192), Image.Resampling.NEAREST)
    contact.paste(jb_2x, (jx0, y), jb_2x)
    d.rectangle([jx0, y, jx0 + 191, y + 191], outline=(*C_TEAL_3, 255))
    d.text((jx0 + 4, y + 196), "joystick_base 96x96 @2x", fill=(*C_CYAN_1, 255))

    jkx = jx0 + 48
    jky = y + 218
    checker_bg(d, jkx, jky, 96, 96, cell=16)
    jk_2x = joy_knob.resize((96, 96), Image.Resampling.NEAREST)
    contact.paste(jk_2x, (jkx, jky), jk_2x)
    d.rectangle([jkx, jky, jkx + 95, jky + 95], outline=(*C_TEAL_3, 255))
    d.text((jx0 + 26, jky + 100), "joystick_knob 48x48 @2x", fill=(*C_CYAN_1, 255))

    # Section 2: Icons (16x16 @ 4x = 64x64, 19 icons in 8x3 layout)
    y += 336
    d.text((16, y), "UI ICONS (16x16 @ 4x · 8x3 sheet = 19 active slots · heart_stone recolored cream-teal · ZERO red except crimson threads spool)", fill=(*C_BRASS_5, 255))
    y += 20
    for idx, (ic, name) in enumerate(zip(icons, icon_names)):
        col = idx % 8
        row = idx // 8
        ix0 = 16 + col * 114
        iy0 = y + row * 88
        checker_bg(d, ix0, iy0, 64, 64, cell=8)
        big_ic = ic.resize((64, 64), Image.Resampling.NEAREST)
        contact.paste(big_ic, (ix0, iy0), big_ic)
        outline_c = (*C_CYAN_1, 255) if name == "heart_stone" else (72, 78, 92, 255)
        d.rectangle([ix0, iy0, ix0 + 63, iy0 + 63], outline=outline_c)
        d.text((ix0, iy0 + 68), f"{idx}:{name}", fill=(220, 230, 236, 255))

    # Logo thumbnail cleanly positioned below Row 1 labels with zero overlap
    lx0 = 16 + 3 * 114 + 24
    ly0 = y + 2 * 88 + 14
    checker_bg(d, lx0, ly0, 480, 120, cell=16)
    logo_thumb = logo.resize((480, 120), Image.Resampling.LANCZOS)
    contact.paste(logo_thumb, (lx0, ly0), logo_thumb)
    d.rectangle([lx0, ly0, lx0 + 479, ly0 + 119], outline=(*C_BRASS_4, 255))
    d.text((lx0 + 4, ly0 - 15), "logo.png (640x160 @ 0.75x · Pixelify Sans + White-Root/Blight accents)", fill=(*C_BRASS_5, 255))

    # Section 3: Scaled Key Art, Watch Frame & Cover Thumbnails
    y += 3 * 88 + 64
    d.text((16, y), "KEY ART, POCKET-WATCH FRAME & STOREFRONT COVER THUMBNAILS", fill=(*C_CYAN_1, 255))
    y += 20

    # title_bg (384x216)
    tb_t = title_bg.resize((384, 216), Image.Resampling.LANCZOS).convert("RGBA")
    contact.paste(tb_t, (16, y))
    d.rectangle([16, y, 16 + 383, y + 215], outline=(*C_BRASS_3, 255))
    d.text((16, y + 220), "title_bg.png (1280x720)", fill=(220, 230, 236, 255))

    # ending_bg (384x216)
    eb_t = ending_bg.resize((384, 216), Image.Resampling.LANCZOS).convert("RGBA")
    contact.paste(eb_t, (416, y))
    d.rectangle([416, y, 416 + 383, y + 215], outline=(*C_TEAL_3, 255))
    d.text((416, y + 220), "ending_bg.png (1280x720)", fill=(220, 230, 236, 255))

    # watch_frame (288x216)
    checker_bg(d, 816, y, 288, 216, cell=16)
    wf_t = watch_frame.resize((288, 216), Image.Resampling.LANCZOS)
    contact.paste(wf_t, (816, y), wf_t)
    d.rectangle([816, y, 816 + 287, y + 215], outline=(*C_BRASS_4, 255))
    d.text((816, y + 220), "watch_frame.png (800x600)", fill=(*C_BRASS_5, 255))

    # cover_630x500 (220x175)
    cv_t = cover_img.resize((220, 175), Image.Resampling.LANCZOS).convert("RGBA")
    contact.paste(cv_t, (1120, y + 20))
    d.rectangle([1120, y + 20, 1120 + 219, y + 20 + 174], outline=(*C_CYAN_0, 255))
    d.text((1120, y + 200), "cover_630x500.png", fill=(*C_CYAN_1, 255))

    y += 248
    contact = contact.crop((0, 0, W, y))
    contact_path = os.path.join(PROOF_DIR, "art07_contact_4x.png")
    contact.save(contact_path)
    print(f"[proof] Saved {contact_path}")

    # ── 2. art07_preview.gif (Animated reticle draw cycle + button states + title/ending showcase) ──
    gw, gh = 768, 432
    gif_frames = []
    tb_small = title_bg.resize((360, 202), Image.Resampling.LANCZOS).convert("RGBA")
    eb_small = ending_bg.resize((360, 202), Image.Resampling.LANCZOS).convert("RGBA")
    logo_sm = logo.resize((280, 70), Image.Resampling.LANCZOS)
    b_state_names = ["NORMAL", "HOVER", "PRESSED", "DISABLED"]

    for tick in range(16):
        fr = Image.new("RGBA", (gw, gh), (18, 12, 24, 255))
        gd = ImageDraw.Draw(fr)
        gd.rectangle([0, 0, gw, 28], fill=(11, 10, 16, 255))
        gd.text((12, 8), "ART-07 ANIMATED UI SHOWCASE · Reticle Draw Cycle · Button States · Title/Ending Key Art", fill=(*C_BRASS_5, 255))

        # Top-Left panel: Reticle draw cycle (4x = 128x128)
        gd.rectangle([12, 36, 224, 212], fill=(24, 20, 32, 255), outline=(*C_BRASS_3, 255))
        r_idx = [0, 0, 1, 1, 2, 2, 3, 3, 3, 3, 2, 1, 0, 0, 1, 2][tick]
        gd.text((20, 44), f"BOW RETICLE: STAGE {r_idx}", fill=(*C_CYAN_1, 255))
        r_big = reticles[r_idx].resize((128, 128), Image.Resampling.NEAREST)
        fr.paste(r_big, (54, 68), r_big)

        # Top-Middle panel: Button state cycle (3x = 144x48) + icons carousel
        gd.rectangle([236, 36, 488, 212], fill=(24, 20, 32, 255), outline=(*C_BRASS_3, 255))
        b_idx = (tick // 4) % 4
        gd.text((246, 44), f"BUTTON STATE: {b_state_names[b_idx]}", fill=(*C_BRASS_5, 255))
        b_big = buttons[b_idx].resize((192, 64), Image.Resampling.NEAREST)
        fr.paste(b_big, (266, 70), b_big)
        # Animated icon strip underneath
        for k in range(5):
            ic_i = (tick + k) % len(icons)
            ic_b = icons[ic_i].resize((32, 32), Image.Resampling.NEAREST)
            fr.paste(ic_b, (254 + k * 44, 156), ic_b)

        # Top-Right panel: Joystick interactive tilt demo
        gd.rectangle([500, 36, 756, 212], fill=(24, 20, 32, 255), outline=(*C_TEAL_3, 255))
        gd.text((512, 44), "MOBILE TWIN-STICK", fill=(*C_CYAN_1, 255))
        ang = tick * (2.0 * math.pi / 16.0)
        ox = int(round(math.cos(ang) * 20))
        oy = int(round(math.sin(ang) * 20))
        fr.paste(joy_base, (580, 82), joy_base)
        fr.paste(joy_knob, (580 + 24 + ox, 82 + 24 + oy), joy_knob)

        # Bottom Half: Alternating Title Key Art (+ Logo) & Ending Key Art showcase
        show_ending = (tick // 8) == 1
        left_art = tb_small.copy()
        left_art.alpha_composite(logo_sm, (40, 14))
        fr.paste(left_art, (16, 222))
        gd.rectangle([16, 222, 375, 423], outline=(*C_BRASS_5, 255) if not show_ending else (72, 78, 92, 255), width=2)
        gd.text((24, 404), "TITLE KEY ART + LOGO", fill=(*C_BRASS_5, 255))

        fr.paste(eb_small, (392, 222))
        gd.rectangle([392, 222, 751, 423], outline=(*C_CYAN_1, 255) if show_ending else (72, 78, 92, 255), width=2)
        gd.text((400, 404), "VICTORY DAWN KEY ART", fill=(*C_CYAN_1, 255))

        gif_frames.append(fr.convert("P", palette=Image.Palette.ADAPTIVE))

    gif_path = os.path.join(PROOF_DIR, "art07_preview.gif")
    gif_frames[0].save(gif_path, save_all=True, append_images=gif_frames[1:], duration=180, loop=0, disposal=2)
    print(f"[proof] Saved {gif_path}")

    # ── 3. art07_map_composite_2x.png (Live Mockup: Title Screen + In-Game Watch/HUD/Reticle/Joystick over map.png) ──
    # Side-by-side / stacked showcase: Top = Title Screen Mockup (960x540), Bottom = In-Game HUD + Watch Mockup over map.png (960x540)
    CW, CH = 960, 1120
    comp = Image.new("RGBA", (CW, CH), (14, 10, 20, 255))
    cd = ImageDraw.Draw(comp)

    # Top banner
    cd.rectangle([0, 0, CW, 30], fill=(18, 12, 24, 255))
    cd.text((14, 9), "ART-07 LIVE MOCKUP (1/2): TITLE SCREEN · title_bg.png + logo.png + Brass 9-Slice Buttons", fill=(*C_BRASS_5, 255))

    # Top: Title Screen live mockup (960x540 = 0.75x of 1280x720)
    title_mock = title_bg.convert("RGBA")
    title_mock.alpha_composite(logo, ((1280 - 640) // 2, 78))
    sub_t = render_crisp_pixel_text("THE LOOM IS BROKEN. THE BLIGHT REMEMBERS.", FONT_REG_PATH, 12, C_ASH_PALE, C_OUTLINE, scale=2)
    title_mock.alpha_composite(sub_t, ((1280 - sub_t.width) // 2, 252))
    # Draw 3 brass buttons from buttons.png (hover on Continue, normal on New/Controls)
    for bi, (lbl, state_i) in enumerate([("CONTINUE VOYAGE", 1), ("NEW VOYAGE", 0), ("CONTROLS & HOW TO SURVIVE", 0)]):
        btn_src = buttons[state_i]
        # 9-slice expand 48x16 -> 320x44
        left_cap = btn_src.crop((0, 0, 12, 16)).resize((24, 32), Image.Resampling.NEAREST)
        mid_seg = btn_src.crop((12, 0, 36, 16)).resize((272, 32), Image.Resampling.NEAREST)
        right_cap = btn_src.crop((36, 0, 48, 16)).resize((24, 32), Image.Resampling.NEAREST)
        btn_w = Image.new("RGBA", (320, 32), (0, 0, 0, 0))
        btn_w.paste(left_cap, (0, 0), left_cap)
        btn_w.paste(mid_seg, (24, 0), mid_seg)
        btn_w.paste(right_cap, (296, 0), right_cap)
        bx = (1280 - 320) // 2
        by = 344 + bi * 54
        title_mock.alpha_composite(btn_w, (bx, by))
        lbl_col = C_BRASS_5 if state_i == 1 else C_WHITE_ASH
        lt = render_crisp_pixel_text(lbl, FONT_SEMI_PATH, 10, lbl_col, C_OUTLINE, scale=2)
        title_mock.alpha_composite(lt, (bx + (320 - lt.width) // 2, by + (32 - lt.height) // 2))

    title_mock_960 = title_mock.resize((960, 540), Image.Resampling.LANCZOS)
    comp.paste(title_mock_960, (0, 30))

    # Divider header for bottom in-game map.png composite
    by_off = 574
    cd.rectangle([0, by_off, CW, by_off + 30], fill=(18, 12, 24, 255))
    cd.text((14, by_off + 9), "ART-07 LIVE MOCKUP (2/2): IN-GAME map.png @ 2x · Brass HUD Badges + Reticle + Joystick + Weaver's Watch Inset", fill=(*C_CYAN_1, 255))

    # Crop a scenic 480x258 slice of map.png and scale 2x nearest -> 960x516
    map_img = Image.open("assets/tiles/map.png").convert("RGBA")
    mw, mh = map_img.size
    crop_x = max(0, mw // 2 - 240)
    crop_y = max(0, mh // 2 - 129)
    world_1x = map_img.crop((crop_x, crop_y, crop_x + 480, crop_y + 258))

    # Drop Weaver + Sparky + Soot-Walker on the map at 1x
    shadow = Image.open("assets/sprites/fx/shadow.png").convert("RGBA")
    weaver = Image.open("assets/sprites/weaver/weaver_walk.png").convert("RGBA").crop((0, 128, 64, 192))
    sparky = Image.open("assets/sprites/sparky/sparky.png").convert("RGBA").crop((0, 32, 32, 64))
    world_1x.paste(shadow, (112, 134), shadow)
    world_1x.paste(weaver, (92, 86), weaver)
    world_1x.paste(shadow, (78, 146), shadow)
    world_1x.paste(sparky, (74, 122), sparky)

    world_2x = world_1x.resize((960, 516), Image.Resampling.NEAREST)

    # Composite Reticle (Stage 3 full flare, 2x = 64x64) ahead of Weaver
    ret_2x = reticles[3].resize((64, 64), Image.Resampling.NEAREST)
    world_2x.alpha_composite(ret_2x, (338, 178))

    # Composite compact brass HUD badge strip (top-left) using panel_9slice & icons (2x = 32x32)
    hud_bar = Image.new("RGBA", (352, 56), (0, 0, 0, 0))
    # Build 352x56 brass HUD badge using panel_9slice corners
    p_tl = panel.crop((0, 0, 16, 16))
    p_tr = panel.crop((32, 0, 48, 16))
    p_bl = panel.crop((0, 32, 16, 48))
    p_br = panel.crop((32, 32, 48, 48))
    p_t = panel.crop((16, 0, 32, 16)).resize((320, 16), Image.Resampling.NEAREST)
    p_b = panel.crop((16, 32, 32, 48)).resize((320, 16), Image.Resampling.NEAREST)
    p_l = panel.crop((0, 16, 16, 32)).resize((16, 24), Image.Resampling.NEAREST)
    p_r = panel.crop((32, 16, 48, 32)).resize((16, 24), Image.Resampling.NEAREST)
    p_c = panel.crop((16, 16, 32, 32)).resize((320, 24), Image.Resampling.NEAREST)
    hud_bar.paste(p_tl, (0, 0), p_tl)
    hud_bar.paste(p_t, (16, 0), p_t)
    hud_bar.paste(p_tr, (336, 0), p_tr)
    hud_bar.paste(p_l, (0, 16), p_l)
    hud_bar.paste(p_c, (16, 16), p_c)
    hud_bar.paste(p_r, (336, 16), p_r)
    hud_bar.paste(p_bl, (0, 40), p_bl)
    hud_bar.paste(p_b, (16, 40), p_b)
    hud_bar.paste(p_br, (336, 40), p_br)
    # Place 8 key HUD icons inside brass bar
    for k, ic_idx in enumerate([5, 6, 7, 0, 1, 2, 4, 13]):
        ic_2x = icons[ic_idx].resize((32, 32), Image.Resampling.NEAREST)
        hud_bar.alpha_composite(ic_2x, (16 + k * 40, 12))
    world_2x.alpha_composite(hud_bar, (16, 16))

    # Composite Mobile Twin-Stick Joystick (bottom-left of world_2x)
    world_2x.alpha_composite(joy_base, (28, 396))
    world_2x.alpha_composite(joy_knob, (28 + 36, 396 + 18))

    # Composite scaled Weaver's Watch pocket-watch frame inset on right half (480x360)
    wf_inset = watch_frame.resize((480, 360), Image.Resampling.NEAREST)
    world_2x.alpha_composite(wf_inset, (460, 74))
    # Populate inset with crisp sample Watch title + icons
    w_hdr = render_crisp_pixel_text("WEAVER'S WATCH", FONT_BOLD_PATH, 11, C_BRASS_5, C_OUTLINE, scale=2)
    world_2x.alpha_composite(w_hdr, (460 + (480 - w_hdr.width) // 2, 92))
    # Sample icon row inside Watch inset
    for k, ic_idx in enumerate([8, 9, 10, 11, 12, 13, 14, 15, 16, 17]):
        ic_2x = icons[ic_idx].resize((32, 32), Image.Resampling.NEAREST)
        col = k % 5
        row = k // 5
        world_2x.alpha_composite(ic_2x, (504 + col * 84, 172 + row * 72))

    comp.paste(world_2x, (0, by_off + 30))
    comp_path = os.path.join(PROOF_DIR, "art07_map_composite_2x.png")
    comp.save(comp_path)
    print(f"[proof] Saved {comp_path}")


def main():
    shutil.rmtree(FRAMES_ROOT, ignore_errors=True)
    os.makedirs(FRAMES_ROOT, exist_ok=True)
    os.makedirs(OUT_UI_DIR, exist_ok=True)
    os.makedirs(OUT_MARKETING_DIR, exist_ok=True)
    os.makedirs(PROOF_DIR, exist_ok=True)

    print("[ART-07] Slicing ui_sheet_raw.png...")
    raw_reticles, raw_controls, raw_r2, raw_r3 = slice_ui_sheet()

    print("[ART-07] Building reticle.png + reticle.json (128x32)...")
    reticles = build_reticle(raw_reticles)

    print("[ART-07] Building panel_9slice.png (48x48, 16px corners)...")
    panel = build_panel_9slice(raw_controls[2])

    print("[ART-07] Building buttons.png + buttons.json (48x64, 48x16 x 4)...")
    buttons = build_buttons(raw_controls[3])

    print("[ART-07] Building icons.png + icons.json (128x48, 16x16 x 8x3)...")
    icons, icon_names = build_icons(raw_r2, raw_r3)

    print("[ART-07] Building joystick_base.png (96x96), joystick_knob.png (48x48), joystick.png (144x96)...")
    joy_base, joy_knob, _ = build_joystick(raw_controls[0], raw_controls[1])

    print("[ART-07] Building logo.png (640x160)...")
    logo = build_logo()

    print("[ART-07] Building watch_frame.png (800x600)...")
    watch_frame = build_watch_frame()

    print("[ART-07] Building title_bg.png & ending_bg.png (1280x720)...")
    title_bg, ending_bg = build_key_art()

    print("[ART-07] Building storefront cover_630x500.png & banner_1280x720.png...")
    cover_img, _ = build_marketing_art(title_bg, logo)

    print("[ART-07] Building Visual Proof Card artifacts...")
    build_proof_artifacts(
        reticles, panel, buttons, icons, icon_names,
        joy_base, joy_knob, logo, watch_frame, title_bg, ending_bg, cover_img,
    )

    # Run qa_sheet.py checks across all 6 quantized UI sprite sets
    sets = ["reticle", "icons", "buttons", "panel_9slice", "joystick_base", "joystick_knob"]
    all_ok = True
    for s in sets:
        ok = qa_sheet(os.path.join(FRAMES_ROOT, s), palette_path=PALETTE_PATH, allow_fx=True)
        if not ok:
            all_ok = False
    if not all_ok:
        raise SystemExit("QA failed on one or more ART-07 sprite sets!")
    print("[ART-07] Complete! All 6 quantized UI sprite sets PASSED qa_sheet.py with 0 errors.")


if __name__ == "__main__":
    main()
