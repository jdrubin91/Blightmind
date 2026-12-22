#!/usr/bin/env python3
"""
ART-01: Build Weaver v2 (4 crisp directions S, N, E + mirrored W) & bow_overlay.

Generates:
  - assets/sprites/weaver/weaver_idle.png + .json    (64x64, 8x4, 4 fps)
  - assets/sprites/weaver/weaver_walk.png + .json    (64x64, 8x6, 8 fps)
  - assets/sprites/weaver/weaver_dodge.png + .json   (64x64, 8x6, 18 fps)
  - assets/sprites/weaver/weaver_hurt.png + .json    (64x64, 8x2, 10 fps)
  - assets/sprites/weaver/weaver_stumble.png + .json (64x64, 8x4, 8 fps)
  - assets/sprites/weaver/weaver_death.png + .json   (64x64, 8x6, 8 fps)
  - assets/sprites/weaver/bow_overlay.png + .json    (32x32, 3x3)

Outputs intermediate QA-checked frame folders under assets/_raw/weaver_v2/frames/
and Visual Proof Card artifacts under assets/style/proofs/art01/.
"""

import os
import sys
import shutil
import numpy as np
from PIL import Image, ImageDraw, ImageOps

sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from remove_background import remove_background
from process_sheet import split_grid, get_alpha_bbox
from palette_quantize import load_palette, rgb_to_lab, quantize_image
from pack_sheet import pack_sheet
from qa_sheet import qa_sheet

PALETTE_PATH = "assets/palette/blightmind_v2.png"
RAW_DIR = "assets/_raw/weaver_v2"
FRAMES_ROOT = os.path.join(RAW_DIR, "frames")
OUT_WEAVER_DIR = "assets/sprites/weaver"
PROOF_DIR = "assets/style/proofs/art01"

PLAYER_DIRECTIONS = [
    "south",
    "south-east",
    "east",
    "north-east",
    "north",
    "north-west",
    "west",
    "south-west",
]

# D4-rev 4-direction mapping (horizontal-primary for sharpest BowOverlay readability):
#   S -> S, N -> N, E/SE/NE -> E, W/SW/NW -> mirror(E)
DIR_TO_CARDINAL = {
    "south": ("south", False),
    "south-east": ("east", False),
    "east": ("east", False),
    "north-east": ("east", False),
    "north": ("north", False),
    "north-west": ("east", True),
    "west": ("east", True),
    "south-west": ("east", True),
}


def hex_to_rgb(hex_str):
    h = hex_str.lstrip("#")
    return tuple(int(h[i : i + 2], 16) for i in (0, 2, 4))


C_OUTLINE = hex_to_rgb("120c18")
C_CLOAK_DARK = hex_to_rgb("23262e")
C_CLOAK_MID = hex_to_rgb("323642")
C_CLOAK_LIGHT = hex_to_rgb("484e5c")
C_ASH_DARK = hex_to_rgb("1d1a24")
C_ASH_MID = hex_to_rgb("444048")
C_ASH_LIGHT = hex_to_rgb("66626a")
C_SCARF_DEEP = hex_to_rgb("7a1f24")
C_SCARF_MID = hex_to_rgb("c4343a")
C_SCARF_BRIGHT = hex_to_rgb("ff5a4f")
C_CYAN_LIGHT = hex_to_rgb("9ef0e6")
C_CYAN_BRIGHT = hex_to_rgb("c8fbf8")
C_STRING_WHITE = hex_to_rgb("dce6ec")
C_SPARK_WARM = hex_to_rgb("ffd36b")


def clean_raw_bg_global(img):
    """Remove #FF00FF globally (including inside enclosed loops) + multi-pass halo despill."""
    rgba = img.convert("RGBA")
    clean, _, _ = remove_background(
        rgba, tolerance=95.0, bg_color=(255, 0, 255), use_flood_fill=False, margin=0, do_despill=True
    )
    arr = np.array(clean)
    for _ in range(3):
        a = arr[..., 3] > 0
        r = arr[..., 0].astype(np.int16)
        g = arr[..., 1].astype(np.int16)
        b = arr[..., 2].astype(np.int16)
        pad_a = np.pad(a, 1, mode="constant", constant_values=False)
        touches_trans = a & (
            ~(pad_a[:-2, 1:-1] & pad_a[2:, 1:-1] & pad_a[1:-1, :-2] & pad_a[1:-1, 2:])
        )
        is_halo = touches_trans & (r > g + 25) & (b > g + 25) & (b > 80)
        arr[is_halo] = [0, 0, 0, 0]

    r = arr[..., 0].astype(np.int16)
    g = arr[..., 1].astype(np.int16)
    b = arr[..., 2].astype(np.int16)
    pure_mag = (arr[..., 3] > 0) & (r > g + 45) & (b > g + 45)
    arr[pure_mag] = [0, 0, 0, 0]
    return Image.fromarray(arr)


def smart_downsample(crop_img, out_w, out_h, cov_thresh=0.42, dark_thresh=0.34):
    """Outline-preserving pixel-art downsample without averaging blur."""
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
            if np.mean(alpha) < cov_thresh:
                continue
            opaque_px = patch[alpha][:, :3]
            lum = 0.299 * opaque_px[:, 0] + 0.587 * opaque_px[:, 1] + 0.114 * opaque_px[:, 2]
            if np.mean(lum < 42) >= dark_thresh:
                idx = np.argmin(lum)
                out[oy, ox, :3] = opaque_px[idx]
                out[oy, ox, 3] = 255
            else:
                non_dark = opaque_px[lum >= 42] if np.any(lum >= 42) else opaque_px
                med = np.median(non_dark, axis=0)
                dists = np.sum((non_dark.astype(np.float32) - med) ** 2, axis=1)
                out[oy, ox, :3] = non_dark[np.argmin(dists)]
                out[oy, ox, 3] = 255
    return Image.fromarray(out)


def smart_downsample_bow(crop_img, out_w, out_h):
    """Bow-specific downsample preserving thin bright string & arrow shaft."""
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
            cov = np.mean(alpha)
            if cov < 0.20:
                continue
            opaque_px = patch[alpha][:, :3]
            lum = 0.299 * opaque_px[:, 0] + 0.587 * opaque_px[:, 1] + 0.114 * opaque_px[:, 2]
            if np.mean(lum > 180) >= 0.22:
                bright = opaque_px[lum > 180]
                med = np.median(bright, axis=0)
                dists = np.sum((bright.astype(np.float32) - med) ** 2, axis=1)
                out[oy, ox, :3] = bright[np.argmin(dists)]
                out[oy, ox, 3] = 255
            elif cov < 0.35 and np.mean(lum < 45) < 0.25:
                continue
            elif np.mean(lum < 45) >= 0.30:
                idx = np.argmin(lum)
                out[oy, ox, :3] = opaque_px[idx]
                out[oy, ox, 3] = 255
            else:
                non_dark = opaque_px[lum >= 45] if np.any(lum >= 45) else opaque_px
                med = np.median(non_dark, axis=0)
                dists = np.sum((non_dark.astype(np.float32) - med) ** 2, axis=1)
                out[oy, ox, :3] = non_dark[np.argmin(dists)]
                out[oy, ox, 3] = 255
    return Image.fromarray(out)


def cleanup_weaver_palette(img):
    """Normalize dark border outlines to #120c18 and purge stray Blight-violet tint."""
    arr = np.array(img.convert("RGBA"))
    a = arr[..., 3] > 0
    rgb = arr[..., :3]

    # Replace any accidental Blight violet (#1a0f24, #2c153e, #481e62, #6e2a86, #983bb0)
    blight_violets = [
        (26, 15, 36),
        (44, 21, 62),
        (72, 30, 98),
        (110, 42, 134),
        (152, 59, 176),
    ]
    for bv in blight_violets:
        mask = a & np.all(rgb == bv, axis=-1)
        if np.any(mask):
            replacement = C_OUTLINE if sum(bv) < 120 else C_CLOAK_DARK
            arr[mask, :3] = replacement

    # Normalize dark edge pixels touching transparency to crisp #120c18 outline
    pad_a = np.pad(a, 1, mode="constant", constant_values=False)
    touches_trans = a & (
        ~(pad_a[:-2, 1:-1] & pad_a[2:, 1:-1] & pad_a[1:-1, :-2] & pad_a[1:-1, 2:])
    )
    lum = 0.299 * rgb[..., 0] + 0.587 * rgb[..., 1] + 0.114 * rgb[..., 2]
    dark_edge = touches_trans & (lum < 48)
    arr[dark_edge, :3] = C_OUTLINE
    return Image.fromarray(arr)


def place_in_64(cropped_img, target_cx=32, baseline_y=58, body_cx=None):
    """Place cropped sprite into 64x64 frame with >= 2px padding and body centered."""
    w, h = cropped_img.size
    if body_cx is None:
        arr = np.array(cropped_img)
        a = arr[..., 3] > 0
        # Use top 18 rows (hood) to find true body center ignoring asymmetric scarf
        top_ys, top_xs = np.where(a[: min(18, h), :])
        body_cx = float(np.mean(top_xs)) if len(top_xs) else w / 2.0

    px = int(round(target_cx - body_cx))
    px = max(2, min(62 - w, px))
    py = max(2, min(62 - h, baseline_y - h))

    frame = Image.new("RGBA", (64, 64), (0, 0, 0, 0))
    frame.paste(cropped_img, (px, py), cropped_img)
    return frame


def extract_base_walk_frames(palette_rgb, palette_lab):
    """Extract and normalize 4 crisp walk frames for S, N, E."""
    sources = {
        "south": "weaver_walk_south_raw.png",
        "north": "weaver_walk_north_raw.png",
        "east": "weaver_walk_east_raw.png",
    }
    base = {}
    for dname, fname in sources.items():
        path = os.path.join(RAW_DIR, fname)
        with Image.open(path) as im:
            clean = clean_raw_bg_global(im)
        grid = split_grid(clean, 4, 1)
        hs = [get_alpha_bbox(grid[0][c])[3] - get_alpha_bbox(grid[0][c])[1] for c in range(4)]
        ref_h = sorted(hs)[1]  # ignores scarf crest outlier
        scale = 48.0 / ref_h

        frames = []
        # Compute stable body_cx from frame 0
        for c in range(4):
            bb = get_alpha_bbox(grid[0][c])
            crop = grid[0][c].crop(bb)
            tw = max(1, int(round((bb[2] - bb[0]) * scale)))
            th = max(1, int(round((bb[3] - bb[1]) * scale)))
            ds = smart_downsample(crop, tw, th)
            q = quantize_image(ds, palette_rgb, palette_lab)
            q = cleanup_weaver_palette(q)
            target_cx = 34 if dname == "east" else 32
            f64 = place_in_64(q, target_cx=target_cx, baseline_y=58)
            frames.append(f64)
        base[dname] = frames
    return base


def add_outline_to_red(frame):
    """Ensure any red scarf pixels drawn procedurally have crisp #120c18 outer outline."""
    arr = np.array(frame)
    a = arr[..., 3] > 0
    rgb = arr[..., :3]
    is_scarf = a & (
        np.all(rgb == C_SCARF_DEEP, axis=-1)
        | np.all(rgb == C_SCARF_MID, axis=-1)
        | np.all(rgb == C_SCARF_BRIGHT, axis=-1)
    )
    h, w = a.shape
    to_outline = []
    for y in range(2, h - 2):
        for x in range(2, w - 2):
            if not a[y, x]:
                for nx, ny in [(x - 1, y), (x + 1, y), (x, y - 1), (x, y + 1)]:
                    if is_scarf[ny, nx]:
                        to_outline.append((x, y))
                        break
    for x, y in to_outline:
        arr[y, x] = (*C_OUTLINE, 255)
    return Image.fromarray(arr)


def is_scarf_mask(arr):
    rgb = arr[..., :3]
    a = arr[..., 3] > 0
    return a & (
        np.all(rgb == C_SCARF_DEEP, axis=-1)
        | np.all(rgb == C_SCARF_MID, axis=-1)
        | np.all(rgb == C_SCARF_BRIGHT, axis=-1)
    )


def wave_scarf_tail(frame, dname, dy=0, dx=0):
    """Subtly wave the detached/trailing scarf tail pixels by (dx, dy) without disturbing the body."""
    arr = np.array(frame)
    a = arr[..., 3] > 0
    scarf = is_scarf_mask(arr)
    ys, xs = np.where(scarf)
    if len(xs) == 0:
        return frame

    # Identify tail portion of scarf (away from neck center)
    if dname == "south":
        tail_mask = scarf & (np.arange(64)[None, :] >= 38)
    elif dname == "east":
        tail_mask = scarf & (np.arange(64)[None, :] <= 26)
    else:  # north: lower scarf tail y >= 32
        tail_mask = scarf & (np.arange(64)[:, None] >= 33)

    if not np.any(tail_mask):
        return frame

    # Also grab outline pixels adjacent ONLY to tail_mask
    pad_tail = np.pad(tail_mask, 1, mode="constant", constant_values=False)
    adj_tail = (
        pad_tail[:-2, 1:-1] | pad_tail[2:, 1:-1] | pad_tail[1:-1, :-2] | pad_tail[1:-1, 2:]
    )
    outline_mask = a & np.all(arr[..., :3] == C_OUTLINE, axis=-1) & adj_tail

    # Avoid stealing body outlines by checking if an outline pixel touches non-scarf non-outline body
    body_mask = a & (~scarf) & (~np.all(arr[..., :3] == C_OUTLINE, axis=-1))
    pad_body = np.pad(body_mask, 1, mode="constant", constant_values=False)
    touches_body = (
        pad_body[:-2, 1:-1] | pad_body[2:, 1:-1] | pad_body[1:-1, :-2] | pad_body[1:-1, 2:]
    )
    move_mask = tail_mask | (outline_mask & (~touches_body))

    out = arr.copy()
    moved_layer = np.zeros_like(arr)
    my, mx = np.where(move_mask)

    if dname == "north":
        # On north-facing view, the scarf drapes over the slate cloak; fill vacated cloak pixels instead of punching holes
        for y, x in zip(my, mx):
            # Check if within cloak silhouette (non-scarf opaque pixels nearby left/right/above)
            has_left = np.any(body_mask[y, max(0, x - 6) : x])
            has_right = np.any(body_mask[y, x + 1 : min(64, x + 7)])
            if has_left and has_right:
                # Sample nearest cloak color on same scanline
                lx = np.where(body_mask[y, max(0, x - 6) : x])[0]
                sx_c = max(0, x - 6) + lx[-1]
                out[y, x] = arr[y, sx_c]
            else:
                out[y, x] = [0, 0, 0, 0]
    else:
        out[my, mx] = [0, 0, 0, 0]

    for y, x in zip(my, mx):
        # Progressive wave: further from shoulder -> larger shift
        if dname == "south":
            t = min(1.0, max(0.0, (x - 38) / 14.0))
        elif dname == "east":
            t = min(1.0, max(0.0, (26 - x) / 16.0))
        else:
            t = min(1.0, max(0.0, (y - 33) / 14.0))
        nx = int(round(x + dx * t))
        ny = int(round(y + dy * (0.4 + 0.6 * t)))
        if 2 <= nx < 62 and 2 <= ny < 62:
            moved_layer[ny, nx] = arr[y, x]
            # Bridge 1px stretch gaps when dx or dy is large
            if abs(dx) >= 2:
                bx = nx - int(np.sign(dx))
                if 2 <= bx < 62 and moved_layer[ny, bx, 3] == 0:
                    moved_layer[ny, bx] = arr[y, x]
            if abs(dy) >= 2:
                by = ny - int(np.sign(dy))
                if 2 <= by < 62 and moved_layer[by, nx, 3] == 0:
                    moved_layer[by, nx] = arr[y, x]

    # Composite moved_layer over base; on north, scarf drapes over cloak; on S/E, keep body intact
    m_a = moved_layer[..., 3] > 0
    if dname == "north":
        # Keep hood/head intact (y < 28), allow scarf to drape cleanly over cloak (y >= 28)
        paste_here = m_a & ((out[..., 3] == 0) | (np.arange(64)[:, None] >= 28))
    else:
        paste_here = m_a & (out[..., 3] == 0)
    out[paste_here] = moved_layer[paste_here]

    res = add_outline_to_red(Image.fromarray(out))
    if dname == "north":
        # Final guard: fill any 1-2px transparent pocket inside the cloak silhouette (y=24..49, x=22..42)
        r_arr = np.array(res)
        for _ in range(3):
            ra = r_arr[..., 3] > 0
            ys_h, xs_h = np.where(~ra)
            changed = False
            for y, x in zip(ys_h, xs_h):
                if 24 <= y <= 49 and 22 <= x <= 42:
                    # Enclosed horizontally AND vertically within 4px
                    l_ok = np.any(ra[y, max(0, x - 4) : x])
                    r_ok = np.any(ra[y, x + 1 : min(64, x + 5)])
                    t_ok = np.any(ra[max(0, y - 4) : y, x])
                    b_ok = np.any(ra[y + 1 : min(64, y + 5), x])
                    if l_ok and r_ok and t_ok and b_ok:
                        r_arr[y, x] = (*C_CLOAK_DARK, 255)
                        changed = True
            if not changed:
                break
        res = Image.fromarray(r_arr)
    return res


def shift_frame(frame, dx=0, dy=0):
    out = Image.new("RGBA", (64, 64), (0, 0, 0, 0))
    out.paste(frame, (dx, dy), frame)
    return out


def breathe_frame(frame, dname, upper_dy=1, scarf_dy=-1):
    """Dip upper body 1px for breathing while keeping boots planted on baseline."""
    arr = np.array(frame)
    out = np.zeros_like(arr)
    split_y = 48
    out[split_y:, :] = arr[split_y:, :]
    upper = Image.fromarray(arr[:split_y, :])
    upper_full = Image.new("RGBA", (64, 64), (0, 0, 0, 0))
    upper_full.paste(upper, (0, upper_dy), upper)
    u_arr = np.array(upper_full)
    mask = (u_arr[..., 3] > 0) & (out[..., 3] == 0)
    out[mask] = u_arr[mask]
    return wave_scarf_tail(Image.fromarray(out), dname, dy=scarf_dy, dx=0)


def shear_squash_frame(frame, scale_x=1.0, scale_y=1.0, shear_top_x=0.0, baseline_y=58):
    """Crisp pixel-art squash/stretch + directional lean anchored to baseline_y."""
    bb = frame.getbbox()
    if not bb:
        return frame
    crop = frame.crop(bb)
    cw, ch = crop.size
    nw = max(4, min(58, int(round(cw * scale_x))))
    nh = max(4, min(58, int(round(ch * scale_y))))
    resized = crop.resize((nw, nh), Image.Resampling.NEAREST)
    arr = np.array(resized)

    # Apply horizontal shear per scanline (top moves by shear_top_x, bottom stays 0)
    out = Image.new("RGBA", (64, 64), (0, 0, 0, 0))
    cx_orig = (bb[0] + bb[2]) / 2.0
    base_x = int(round(cx_orig - nw / 2.0))
    base_y = baseline_y - nh
    o_arr = np.array(out)

    for sy in range(nh):
        t = 1.0 - (sy / max(1, nh - 1))  # 1 at top, 0 at bottom
        sx_off = int(round(shear_top_x * t))
        dest_y = base_y + sy
        if not (2 <= dest_y < 62):
            continue
        for sx in range(nw):
            if arr[sy, sx, 3] == 0:
                continue
            dest_x = base_x + sx + sx_off
            if 2 <= dest_x < 62:
                o_arr[dest_y, dest_x] = arr[sy, sx]

    return Image.fromarray(o_arr)


def draw_scarf_ribbon(draw, pts, width=3, mid=C_SCARF_MID, hi=C_SCARF_BRIGHT, deep=C_SCARF_DEEP):
    if len(pts) < 2:
        return
    for i in range(len(pts) - 1):
        t = i / max(1, len(pts) - 1)
        w = max(1, int(round(width * (1.0 - t * 0.35))))
        col = hi if t > 0.55 else (mid if t > 0.2 else deep)
        draw.line([pts[i], pts[i + 1]], fill=(*col, 255), width=w)


def align_row_centroids(frames, max_offset=2.5):
    """Ensure all frames in a row have centroid_x within <= 2.5px of row mean."""
    cxs = []
    for f in frames:
        arr = np.array(f)
        ys, xs = np.where(arr[..., 3] > 0)
        cxs.append(float(np.mean(xs)) if len(xs) else 32.0)
    target = float(np.mean(cxs))
    aligned = []
    for f, cx in zip(frames, cxs):
        diff = cx - target
        if abs(diff) > max_offset:
            shift = int(round(-np.sign(diff) * (abs(diff) - max_offset + 0.5)))
            arr = np.array(f)
            ys, xs = np.where(arr[..., 3] > 0)
            if len(xs) and xs.min() + shift >= 1 and xs.max() + shift <= 62:
                f = shift_frame(f, dx=shift, dy=0)
        aligned.append(f)
    return aligned


def build_cardinal_animations(base):
    """Build S, N, E animations for idle, walk, dodge, hurt, stumble, death."""
    anims = {k: {} for k in ["idle", "walk", "dodge", "hurt", "stumble", "death"]}

    for dname in ["south", "north", "east"]:
        w0, w1, w2, w3 = base[dname]
        planted = w1 if dname in ("south", "north") else w3

        # 1. IDLE (4 frames)
        idle_frames = [
            planted,
            wave_scarf_tail(planted, dname, dy=-1, dx=(1 if dname == "south" else -1 if dname == "east" else 0)),
            breathe_frame(planted, dname, upper_dy=1, scarf_dy=-1),
            wave_scarf_tail(planted, dname, dy=1, dx=(-1 if dname == "south" else 1 if dname == "east" else 0)),
        ]
        anims["idle"][dname] = align_row_centroids(idle_frames)

        # 2. WALK (6 frames)
        walk_frames = [
            w0,
            shift_frame(wave_scarf_tail(w1, dname, dy=-1), 0, -1),
            wave_scarf_tail(w1, dname, dy=1),
            w2,
            shift_frame(wave_scarf_tail(w3, dname, dy=-1), 0, -1),
            wave_scarf_tail(w3, dname, dy=1),
        ]
        anims["walk"][dname] = align_row_centroids(walk_frames)

        # 3. DODGE (6 frames, sleek HLD dash-lunge, height kept 42..48px <= 15% variance)
        vx = 1 if dname == "east" else 0
        vy = 1 if dname == "south" else (-1 if dname == "north" else 0)
        dodge_frames = []
        dodge_specs = [
            # (sx, sy, shear, scarf_dx, scarf_dy, smear)
            (1.06, 0.88, -1.0 * vx, -2 * vx, 1, False),
            (1.04, 0.90, 3.0 * vx + (1.0 if vx == 0 else 0), -3 * vx, -2, True),
            (1.02, 0.89, 4.0 * vx + (-1.0 if vx == 0 else 0), -4 * vx, -1, True),
            (1.03, 0.92, 3.0 * vx, -3 * vx, 1, True),
            (1.02, 0.96, 1.5 * vx, -1 * vx, -1, False),
            (1.00, 1.00, 0.0, 1 * vx, 1, False),
        ]
        for f_idx, (sx, sy, shx, sdx, sdy, smear) in enumerate(dodge_specs):
            src = w0 if f_idx in (1, 2) else (w2 if f_idx in (3, 4) else planted)
            df = shear_squash_frame(src, scale_x=sx, scale_y=sy, shear_top_x=shx, baseline_y=58)
            df = wave_scarf_tail(df, dname, dx=sdx, dy=sdy)
            if smear:
                d = ImageDraw.Draw(df)
                # Subtle cyan/ash speed smear trailing behind (no detached red sticks)
                if dname == "east":
                    for sy_line in (29, 37, 45):
                        x_end = 9 + f_idx * 2
                        d.line([(x_end, sy_line), (x_end + 5, sy_line)], fill=(*C_CYAN_LIGHT, 255), width=1)
                    d.line([(7, 33), (12, 33)], fill=(*C_ASH_LIGHT, 255), width=1)
                elif dname == "south":
                    for sx_line in (24, 32, 39):
                        d.line([(sx_line, 11), (sx_line, 15)], fill=(*C_CYAN_LIGHT, 255), width=1)
                else:  # north
                    for sx_line in (26, 36):
                        d.line([(sx_line, 53), (sx_line, 57)], fill=(*C_CYAN_LIGHT, 255), width=1)
                df = add_outline_to_red(df)
            elif f_idx == 5:
                d = ImageDraw.Draw(df)
                d.point((25, 57), fill=(*C_ASH_LIGHT, 255))
                d.point((39, 57), fill=(*C_ASH_LIGHT, 255))
            dodge_frames.append(df)
        anims["dodge"][dname] = align_row_centroids(dodge_frames)

        # 4. HURT (2 frames, crisp knockback recoil, height 44..48px <= 9%)
        hurt_src = w0 if dname == "north" else planted
        hurt0 = shear_squash_frame(
            hurt_src, scale_x=1.03, scale_y=0.92, shear_top_x=(-3.0 if dname == "east" else 2.0), baseline_y=58
        )
        if dname != "north":
            hurt0 = wave_scarf_tail(hurt0, dname, dx=(3 if dname == "east" else -2), dy=-3)
        dh = ImageDraw.Draw(hurt0)
        dh.point((38 if dname != "east" else 42, 24), fill=(*C_SPARK_WARM, 255))
        dh.point((40 if dname != "east" else 44, 22), fill=(*C_SPARK_WARM, 255))
        hurt1 = shear_squash_frame(
            planted, scale_x=1.0, scale_y=0.98, shear_top_x=(-1.0 if dname == "east" else 0.0), baseline_y=58
        )
        anims["hurt"][dname] = align_row_centroids([hurt0, hurt1])

        # 5. STUMBLE (4 frames, height 43..48px <= 12%)
        stumble_specs = [
            (1.02, 0.94, -2.5, 2, 2),
            (1.05, 0.90, 2.5, -2, -1),
            (1.02, 0.96, -1.5, 1, 2),
            (1.00, 1.00, 0.5, 0, 1),
        ]
        stumble_frames = []
        for idx, (sx, sy, shx, sdx, sdy) in enumerate(stumble_specs):
            src = w0 if idx % 2 == 0 else w2
            sf = shear_squash_frame(src, scale_x=sx, scale_y=sy, shear_top_x=shx, baseline_y=58)
            sf = wave_scarf_tail(sf, dname, dx=sdx, dy=sdy)
            stumble_frames.append(sf)
        anims["stumble"][dname] = align_row_centroids(stumble_frames)

        # 6. DEATH (6 frames, collapse to ash + unfurled red scarf on ground)
        death_frames = []
        # f0: kneeling drop (78%)
        f0 = shear_squash_frame(planted, scale_x=1.08, scale_y=0.78, shear_top_x=(1.5 if dname == "east" else 0), baseline_y=58)
        f0 = wave_scarf_tail(f0, dname, dy=2)
        death_frames.append(f0)

        # f1: falling onto hands & knees (56%)
        f1 = shear_squash_frame(planted, scale_x=1.18, scale_y=0.56, shear_top_x=(2.0 if dname == "east" else 0), baseline_y=58)
        d1 = ImageDraw.Draw(f1)
        draw_scarf_ribbon(d1, [(26, 44), (34, 46), (44, 52), (50, 55)], width=3)
        f1 = add_outline_to_red(f1)
        death_frames.append(f1)

        # f2: crumpled cloak flat (38%)
        f2 = shear_squash_frame(planted, scale_x=1.25, scale_y=0.38, shear_top_x=0, baseline_y=58)
        d2 = ImageDraw.Draw(f2)
        draw_scarf_ribbon(d2, [(20, 49), (30, 47), (42, 52), (52, 56)], width=3)
        f2 = add_outline_to_red(f2)
        death_frames.append(f2)

        # f3: ash dissolution + scarf unfurling
        f3 = Image.new("RGBA", (64, 64), (0, 0, 0, 0))
        d3 = ImageDraw.Draw(f3)
        rng = np.random.default_rng(101 + (0 if dname == "south" else 1 if dname == "north" else 2))
        for _ in range(55):
            ax = int(rng.integers(16, 48))
            ay = int(rng.integers(42, 58))
            col = [C_OUTLINE, C_ASH_DARK, C_CLOAK_DARK, C_ASH_MID][int(rng.integers(0, 4))]
            d3.rectangle([ax, ay, ax + 1, ay + 1], fill=(*col, 255))
        draw_scarf_ribbon(d3, [(16, 52), (26, 49), (38, 52), (49, 55)], width=4)
        f3 = add_outline_to_red(f3)
        death_frames.append(f3)

        # f4: fading ash wisps + bright red scarf resting
        f4 = Image.new("RGBA", (64, 64), (0, 0, 0, 0))
        d4 = ImageDraw.Draw(f4)
        for _ in range(24):
            ax = int(rng.integers(18, 46))
            ay = int(rng.integers(40, 58))
            col = [C_ASH_MID, C_ASH_LIGHT, C_CLOAK_DARK][int(rng.integers(0, 3))]
            d4.point((ax, ay), fill=(*col, 255))
        draw_scarf_ribbon(d4, [(14, 54), (24, 50), (35, 51), (45, 54), (52, 55)], width=4)
        draw_scarf_ribbon(d4, [(26, 51), (32, 55), (41, 56)], width=3, mid=C_SCARF_DEEP, hi=C_SCARF_MID)
        f4 = add_outline_to_red(f4)
        death_frames.append(f4)

        # f5: fallen flowy crimson scarf alone on ground + glowing thread ember
        f5 = Image.new("RGBA", (64, 64), (0, 0, 0, 0))
        d5 = ImageDraw.Draw(f5)
        draw_scarf_ribbon(d5, [(14, 54), (24, 50), (35, 51), (46, 54), (53, 55)], width=4)
        draw_scarf_ribbon(d5, [(25, 51), (31, 55), (42, 56)], width=3, mid=C_SCARF_DEEP, hi=C_SCARF_MID)
        f5 = add_outline_to_red(f5)
        d5 = ImageDraw.Draw(f5)
        d5.point((55, 55), fill=(*C_SCARF_BRIGHT, 255))
        d5.point((56, 53), fill=(*C_CYAN_LIGHT, 255))
        d5.point((12, 53), fill=(*C_SCARF_BRIGHT, 255))
        death_frames.append(f5)

        anims["death"][dname] = align_row_centroids(death_frames)

    return anims


def build_bow_overlay(palette_rgb, palette_lab):
    """Build 96x96 (3x3 of 32x32) bow_overlay.png + .json."""
    bow_raw_path = os.path.join(RAW_DIR, "bow_overlay_raw.png")
    with Image.open(bow_raw_path) as im:
        clean = clean_raw_bg_global(im)
    grid = split_grid(clean, 3, 3)

    bow_frames_dir = os.path.join(FRAMES_ROOT, "bow_overlay")
    shutil.rmtree(bow_frames_dir, ignore_errors=True)
    row_names = ["east", "northeast", "north"]
    scale = 26.0 / 300.0

    for r_idx, r_name in enumerate(row_names):
        r_dir = os.path.join(bow_frames_dir, r_name)
        os.makedirs(r_dir, exist_ok=True)
        row_frames = []
        for c_idx in range(3):
            bb = get_alpha_bbox(grid[r_idx][c_idx])
            crop = grid[r_idx][c_idx].crop(bb)
            tw = max(1, int(round((bb[2] - bb[0]) * scale)))
            th = max(1, int(round((bb[3] - bb[1]) * scale)))
            ds = smart_downsample_bow(crop, tw, th)
            q = quantize_image(ds, palette_rgb, palette_lab)

            # Fix any accidental pink/magenta tint on white bowstring -> snow white #dce6ec
            arr = np.array(q)
            a = arr[..., 3] > 0
            for pink in [(255, 208, 251), (255, 110, 242), (201, 90, 214)]:
                pmask = a & np.all(arr[..., :3] == pink, axis=-1)
                arr[pmask, :3] = C_STRING_WHITE
            q = Image.fromarray(arr)

            f32 = Image.new("RGBA", (32, 32), (0, 0, 0, 0))
            px = max(2, min(30 - tw, (32 - tw) // 2))
            py = max(2, min(30 - th, (32 - th) // 2))
            f32.paste(q, (px, py), q)
            row_frames.append(f32)

        # Ensure centroid_x variance <= 3.0px per row
        cxs = [float(np.mean(np.where(np.array(f)[..., 3] > 0)[1])) for f in row_frames]
        mean_cx = float(np.mean(cxs))
        for c_idx, (f, cx) in enumerate(zip(row_frames, cxs)):
            if abs(cx - mean_cx) > 2.4:
                shift = int(round(-(cx - mean_cx) * 0.7))
                xs = np.where(np.array(f)[..., 3] > 0)[1]
                if xs.min() + shift >= 1 and xs.max() + shift <= 30:
                    nf = Image.new("RGBA", (32, 32), (0, 0, 0, 0))
                    nf.paste(f, (shift, 0), f)
                    f = nf
            f.save(os.path.join(r_dir, f"frame_{c_idx:03d}.png"))

    out_png = os.path.join(OUT_WEAVER_DIR, "bow_overlay.png")
    out_json = os.path.join(OUT_WEAVER_DIR, "bow_overlay.json")
    pack_sheet(bow_frames_dir, out_png, out_json=out_json, row_order="east,northeast,north", fps=8)
    return bow_frames_dir


def build_proof_artifacts(anims):
    """Create art01_contact_4x.png, art01_preview.gif, and art01_map_composite_2x.png."""
    os.makedirs(PROOF_DIR, exist_ok=True)
    zoom = 4

    # 1. art01_contact_4x.png (show S, N, E, W across all 6 animations + bow_overlay)
    # 6 cols max width for Weaver rows
    display_dirs = ["south", "north", "east", "west"]
    anim_order = [
        ("idle", 4),
        ("walk", 6),
        ("dodge", 6),
        ("hurt", 2),
        ("stumble", 4),
        ("death", 6),
    ]
    cell = 64 * zoom  # 256
    label_h = 26
    left_label_w = 210
    total_rows = len(anim_order) * len(display_dirs)
    bow_section_h = label_h + 3 * (32 * zoom) + 24

    sheet_w = left_label_w + 6 * cell + 16
    sheet_h = 48 + total_rows * (cell + 6) + bow_section_h + 24
    contact = Image.new("RGBA", (sheet_w, sheet_h), (18, 12, 24, 255))
    draw = ImageDraw.Draw(contact)

    draw.text((16, 14), "ART-01: THE WEAVER v2 (4-dir S, N, E + mirrored W) + BOW OVERLAY @ 4x", fill=(235, 200, 106, 255))

    y_cur = 44
    for anim_name, num_cols in anim_order:
        for d_name in display_dirs:
            cardinal, flip = DIR_TO_CARDINAL[d_name]
            frames = anims[anim_name][cardinal]
            if flip:
                frames = [ImageOps.mirror(f) for f in frames]
            draw.text((16, y_cur + cell // 2 - 8), f"{anim_name.upper()} · {d_name}", fill=(220, 230, 236, 255))
            for c_idx, f in enumerate(frames):
                x0 = left_label_w + c_idx * cell
                # Checkerboard
                for cy in range(0, cell, 16):
                    for cx in range(0, cell, 16):
                        col = (28, 22, 36, 255) if ((cx // 16 + cy // 16) % 2 == 0) else (38, 30, 48, 255)
                        draw.rectangle([x0 + cx, y_cur + cy, x0 + cx + 15, y_cur + cy + 15], fill=col)
                big = f.resize((cell, cell), Image.Resampling.NEAREST)
                contact.paste(big, (x0, y_cur), big)
                draw.rectangle([x0, y_cur, x0 + cell - 1, y_cur + cell - 1], outline=(50, 54, 66, 255))
                draw.text((x0 + 5, y_cur + 4), str(c_idx), fill=(150, 145, 150, 220))
            y_cur += cell + 6

    # Bow overlay section at bottom of contact sheet
    y_cur += 12
    draw.text((16, y_cur), "BOW_OVERLAY (32x32 @ 4x · Row 0=East, Row 1=NE, Row 2=North · Cols: Rest / Half / Full)", fill=(106, 214, 204, 255))
    y_cur += label_h
    bow_sheet = Image.open(os.path.join(OUT_WEAVER_DIR, "bow_overlay.png")).convert("RGBA")
    bow_cell = 32 * zoom
    for r in range(3):
        for c in range(3):
            x0 = left_label_w + c * bow_cell
            y0 = y_cur + r * bow_cell
            for cy in range(0, bow_cell, 16):
                for cx in range(0, bow_cell, 16):
                    col = (28, 22, 36, 255) if ((cx // 16 + cy // 16) % 2 == 0) else (38, 30, 48, 255)
                    draw.rectangle([x0 + cx, y0 + cy, x0 + cx + 15, y0 + cy + 15], fill=col)
            crop = bow_sheet.crop((c * 32, r * 32, (c + 1) * 32, (r + 1) * 32)).resize((bow_cell, bow_cell), Image.Resampling.NEAREST)
            contact.paste(crop, (x0, y0), crop)
            draw.rectangle([x0, y0, x0 + bow_cell - 1, y0 + bow_cell - 1], outline=(50, 54, 66, 255))

    contact_path = os.path.join(PROOF_DIR, "art01_contact_4x.png")
    contact.save(contact_path)
    print(f"[proof] Saved {contact_path}")

    # 2. art01_preview.gif (4x animated showcase: Walk S/N/E/W + Dodge S/N/E/W + Bow Rest/Half/Full)
    gif_frames = []
    shadow_img = Image.open("assets/sprites/fx/shadow.png").convert("RGBA")
    # Build 6-frame showcase panels side by side: S walk, N walk, E walk, W walk, E dodge, Bow E
    panel_w = 64 * 4
    panel_h = 64 * 4 + 34
    gif_w = panel_w * 3
    gif_h = panel_h * 2

    panels = [
        ("WALK SOUTH", anims["walk"]["south"]),
        ("WALK NORTH", anims["walk"]["north"]),
        ("WALK EAST", anims["walk"]["east"]),
        ("WALK WEST (MIRROR)", [ImageOps.mirror(f) for f in anims["walk"]["east"]]),
        ("DODGE EAST", anims["dodge"]["east"]),
        ("BOW E / NE / N", None),
    ]
    bow_cells = [
        bow_sheet.crop((c * 32, r * 32, (c + 1) * 32, (r + 1) * 32))
        for r in range(3)
        for c in range(3)
    ]

    for tick in range(12):
        frame = Image.new("RGBA", (gif_w, gif_h), (24, 18, 32, 255))
        d = ImageDraw.Draw(frame)
        for p_idx, (title, seq) in enumerate(panels):
            px = (p_idx % 3) * panel_w
            py = (p_idx // 3) * panel_h
            d.rectangle([px + 2, py + 2, px + panel_w - 3, py + panel_h - 3], outline=(72, 78, 92, 255))
            d.text((px + 12, py + 10), title, fill=(235, 200, 106, 255))
            if seq is not None:
                sprite = seq[tick % len(seq)]
                # Composite subtle shadow at feet
                comp = Image.new("RGBA", (64, 64), (0, 0, 0, 0))
                sh_w, sh_h = shadow_img.size
                comp.paste(shadow_img, (32 - sh_w // 2, 57 - sh_h // 2), shadow_img)
                comp.paste(sprite, (0, 0), sprite)
                big = comp.resize((64 * 4, 64 * 4), Image.Resampling.NEAREST)
                frame.paste(big, (px, py + 28), big)
            else:
                # Cycle bow E, NE, N across ticks
                b_idx = (tick // 2) % 3 + ((tick // 4) % 3) * 3
                b_idx = min(8, (tick % 3) + ((tick // 4) % 3) * 3)
                b_big = bow_cells[b_idx].resize((32 * 5, 32 * 5), Image.Resampling.NEAREST)
                frame.paste(b_big, (px + (panel_w - 160) // 2, py + 66), b_big)
        gif_frames.append(frame.convert("P", palette=Image.Palette.ADAPTIVE))

    gif_path = os.path.join(PROOF_DIR, "art01_preview.gif")
    gif_frames[0].save(
        gif_path, save_all=True, append_images=gif_frames[1:], duration=130, loop=0, disposal=2
    )
    print(f"[proof] Saved {gif_path}")

    # 3. art01_map_composite_2x.png (in-game map.png @ 2x with Weaver S/N/E + Bow + ART-00 Sparky & Soot-Walker)
    map_img = Image.open("assets/tiles/map.png").convert("RGBA")
    # Crop same ruined crossroads area as art00_map_composite_2x.png
    mw, mh = map_img.size
    cx, cy = mw // 2 - 20, mh // 2 - 40
    crop_w, crop_h = 380, 250
    bg = map_img.crop((cx - crop_w // 2, cy - crop_h // 2, cx + crop_w // 2, cy + crop_h // 2))
    comp_2x = bg.resize((crop_w * 2, crop_h * 2), Image.Resampling.NEAREST)

    def paste_entity_2x(canvas, sprite_img, gx, gy, with_shadow=True, bow_img=None, bow_off=(0, 0)):
        if with_shadow:
            sh = shadow_img.resize((shadow_img.width * 2, shadow_img.height * 2), Image.Resampling.NEAREST)
            canvas.paste(sh, (gx - sh.width // 2, gy - sh.height // 2), sh)
        sp2 = sprite_img.resize((sprite_img.width * 2, sprite_img.height * 2), Image.Resampling.NEAREST)
        # Origin (0.5, 0.85) -> feet at y=55..58 -> anchor at (0.5, 0.90)
        canvas.paste(sp2, (gx - sp2.width // 2, gy - int(sp2.height * 0.90)), sp2)
        if bow_img is not None:
            b2 = bow_img.resize((bow_img.width * 2, bow_img.height * 2), Image.Resampling.NEAREST)
            canvas.paste(b2, (gx + bow_off[0] * 2 - b2.width // 2, gy + bow_off[1] * 2 - b2.height // 2), b2)

    # Load ART-00 Sparky & Soot-Walker for scale/palette comparison
    sparky_f = Image.open("assets/style/proofs/art00_samples/sparky/frame_000.png").convert("RGBA")
    soot_f = Image.open("assets/style/proofs/art00_samples/sootwalker/frame_000.png").convert("RGBA")
    bow_e_full = bow_sheet.crop((64, 0, 96, 32))

    # Place entities on crossroads (spaced cleanly with zero scarf overlap)
    paste_entity_2x(comp_2x, sparky_f, 105, 310)
    paste_entity_2x(comp_2x, anims["walk"]["south"][0], 205, 310)
    paste_entity_2x(comp_2x, anims["walk"]["east"][0], 335, 310, bow_img=bow_e_full, bow_off=(9, -14))
    paste_entity_2x(comp_2x, anims["walk"]["north"][0], 435, 310)
    paste_entity_2x(comp_2x, soot_f, 570, 310)

    d_comp = ImageDraw.Draw(comp_2x)
    d_comp.rectangle([16, 16, comp_2x.width - 16, 48], fill=(18, 12, 24, 220), outline=(166, 122, 56, 255))
    d_comp.text(
        (28, 26),
        "ART-01 IN-GAME COMPOSITE · map.png @ 2x · Weaver v2 (S / E+Bow / N) vs ART-00 Sparky & Soot-Walker",
        fill=(235, 200, 106, 255),
    )
    labels = [
        (105, "Sparky (ART-00)", (106, 214, 204, 255)),
        (205, "Weaver S", (255, 90, 79, 255)),
        (335, "Weaver E + Bow", (255, 90, 79, 255)),
        (435, "Weaver N", (255, 90, 79, 255)),
        (570, "Soot-Walker (ART-00)", (201, 90, 214, 255)),
    ]
    for lx, txt, col in labels:
        tw_box = len(txt) * 6 + 12
        d_comp.rectangle([lx - tw_box // 2, 326, lx + tw_box // 2, 344], fill=(18, 12, 24, 225), outline=(166, 122, 56, 255))
        d_comp.text((lx - tw_box // 2 + 6, 330), txt, fill=col)

    comp_path = os.path.join(PROOF_DIR, "art01_map_composite_2x.png")
    comp_2x.save(comp_path)
    print(f"[proof] Saved {comp_path}")


def main():
    palette_rgb = load_palette(PALETTE_PATH)
    palette_lab = rgb_to_lab(palette_rgb)

    print("[ART-01] Extracting & normalizing S/N/E base walk frames...")
    base = extract_base_walk_frames(palette_rgb, palette_lab)

    print("[ART-01] Deriving 6 animations (idle, walk, dodge, hurt, stumble, death)...")
    anims = build_cardinal_animations(base)

    row_order_str = ",".join(PLAYER_DIRECTIONS)
    fps_map = {
        "idle": 4,
        "walk": 8,
        "dodge": 18,
        "hurt": 10,
        "stumble": 8,
        "death": 8,
    }

    shutil.rmtree(FRAMES_ROOT, ignore_errors=True)
    os.makedirs(OUT_WEAVER_DIR, exist_ok=True)

    qa_results = {}
    for anim_name, fps in fps_map.items():
        anim_dir = os.path.join(FRAMES_ROOT, anim_name)
        for d_name in PLAYER_DIRECTIONS:
            r_dir = os.path.join(anim_dir, d_name)
            os.makedirs(r_dir, exist_ok=True)
            cardinal, flip = DIR_TO_CARDINAL[d_name]
            frames = anims[anim_name][cardinal]
            for c_idx, f in enumerate(frames):
                out_f = ImageOps.mirror(f) if flip else f
                out_f.save(os.path.join(r_dir, f"frame_{c_idx:03d}.png"))

        out_png = os.path.join(OUT_WEAVER_DIR, f"weaver_{anim_name}.png")
        out_json = os.path.join(OUT_WEAVER_DIR, f"weaver_{anim_name}.json")
        pack_sheet(anim_dir, out_png, out_json=out_json, row_order=row_order_str, fps=fps)

        allow_fx = anim_name == "death"
        passed = qa_sheet(anim_dir, palette_path=PALETTE_PATH, allow_fx=allow_fx)
        qa_results[anim_name] = passed
        if not passed:
            raise RuntimeError(f"qa_sheet failed for weaver_{anim_name}")

    print("[ART-01] Building bow_overlay...")
    bow_dir = build_bow_overlay(palette_rgb, palette_lab)
    bow_passed = qa_sheet(bow_dir, palette_path=PALETTE_PATH, allow_fx=True)
    qa_results["bow_overlay"] = bow_passed
    if not bow_passed:
        raise RuntimeError("qa_sheet failed for bow_overlay")

    print("[ART-01] Building Visual Proof Card artifacts...")
    build_proof_artifacts(anims)
    print("[ART-01] Complete! QA Summary:", qa_results)


if __name__ == "__main__":
    main()
