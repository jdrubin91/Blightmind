#!/usr/bin/env python3
"""
Blightmind V3-M1C Weaver Idle & Collar-Clean Animation Pack (`V3-ART-06`)
Prepares the complete Weaver animation suite for `ScarfCloth.ts` (live 14-node
Verlet wind-ribbon scarf) + `WindField.ts`:
  1. Slices `assets/_raw/v3_anim/weaver_idle_raw.png` -> `assets/sprites/v3/weaver_idle.png`
     (384x192, 64x64, 6x3 = 18 frames: S/E/N, ~41-42px height, boots locked y=54,
     preserving frame 3 eye blink, frame 2 breathing lift, and East cloak flutter) + .json.
  2. Rebuilds & surgically collar-cleans `weaver_run.png`, `weaver_bow.png`, and
     `weaver_dash.png` from their raw plates — removing ONLY detached flying static
     red scarf tails outside the wrapped crimson neck-collar, inpainting any cloak
     overlap, and restoring crisp 1px #120c18 dark outlines on trimmed edges.
  3. Exports QA frames for all 4 sheets and renders Visual Proof Cards under
     `assets/style/proofs/v3_m1c/`.
"""

import os
import sys
import json
import shutil
from collections import deque
import numpy as np
from PIL import Image, ImageDraw

ROOT = os.path.abspath(os.path.join(os.path.dirname(__file__), "..", ".."))
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from palette_quantize import load_palette, rgb_to_lab
from build_v3_m1b_anims import (
    PALETTE_PATH,
    RAW_DIR,
    RAW_RUN,
    RAW_BOW_DASH,
    OUT_DIR,
    FRAMES_ROOT,
    TILESET_PATH,
    HEX_COLORS,
    BLIGHT_MAGENTAS,
    build_sub_palette,
    detect_row_bands,
    extract_cell_chroma,
    downscale_premul,
    compute_weaver_body_cx,
    place_in_64,
    clean_small_components,
)

RAW_IDLE = os.path.join(RAW_DIR, "weaver_idle_raw.png")
PROOF_DIR = os.path.join(ROOT, "assets/style/proofs/v3_m1c")

SCARF_REDS = {(122, 31, 36), (196, 52, 58), (255, 90, 79)}
# Anti-aliased reddish-brown/rust scarf-tail fringe colors (only trimmed when attached to a trimmed red tail, never bow wood/skin!)
TAIL_FRINGE_WARM = {
    (140, 50, 20), (90, 61, 52), (94, 56, 28), (60, 40, 34),
    (60, 44, 34), (61, 36, 20), (84, 60, 44), (110, 78, 52),
    (143, 92, 76), (40, 30, 24),
}
CYAN_SPEEDLINE_COLS = {
    (63, 182, 176), (106, 214, 204), (158, 240, 230), (200, 251, 248),
    (220, 230, 236), (244, 248, 250), (44, 140, 138),
}
DARK_OUTLINES = {(11, 10, 16), (18, 12, 24), (26, 15, 36), (29, 26, 36)}
HOOD_SLATES = {
    (35, 38, 46), (44, 42, 50), (50, 54, 66), (68, 64, 72),
    (72, 78, 92), (102, 98, 106), (91, 108, 122),
    # Face/skin tones inside hood
    (143, 92, 76), (190, 137, 114), (227, 181, 156), (90, 61, 52),
}
CLOAK_FILL = (44, 42, 50)  # #2c2a32 mid-dark cloak fill for inpainting cloak-overlap tails
OUTLINE_RGB = (18, 12, 24)  # #120c18 crisp pixel outline


def color_mask(arr, color_set):
    op = arr[..., 3] > 0
    m = np.zeros(arr.shape[:2], dtype=bool)
    for (r, g, b) in color_set:
        m |= op & (arr[..., 0] == r) & (arr[..., 1] == g) & (arr[..., 2] == b)
    return m


def dilate4(mask):
    d = mask.copy()
    d[:-1, :] |= mask[1:, :]
    d[1:, :] |= mask[:-1, :]
    d[:, :-1] |= mask[:, 1:]
    d[:, 1:] |= mask[:, :-1]
    return d


def dilate8(mask):
    d = dilate4(mask)
    d[:-1, :-1] |= mask[1:, 1:]
    d[:-1, 1:] |= mask[1:, :-1]
    d[1:, :-1] |= mask[:-1, 1:]
    d[1:, 1:] |= mask[:-1, :-1]
    return d


def find_hood_bbox(cell_arr, expected_cx=31.5):
    """
    Find the exact (hx0, hy0, hx1, hy1) bounding box of the Weaver's hood + face
    in a 64x64 quantized cell, completely immune to bow wood, cyan arrows, and scarf tails.
    """
    hood_cand = color_mask(cell_arr, HOOD_SLATES)
    # Ignore lower boots/legs area (y >= 38)
    hood_cand[38:, :] = False
    ys, xs = np.where(hood_cand)
    if len(ys) == 0:
        return (24, 14, 39, 28)
    y_top = int(ys.min())
    # Restrict strictly to upper head/hood band (top 14 rows of head!)
    upper = hood_cand.copy()
    upper[y_top + 14:, :] = False

    # Pick the largest connected component near expected_cx (excludes detached bow parts or cloak tips)
    h, w = upper.shape
    vis = np.zeros((h, w), dtype=bool)
    best_comp = None
    best_score = -1e9
    for y in range(h):
        for x in range(w):
            if upper[y, x] and not vis[y, x]:
                comp = []
                q = deque([(y, x)])
                vis[y, x] = True
                while q:
                    cy, cx = q.popleft()
                    comp.append((cy, cx))
                    for dy in (-1, 0, 1):
                        for dx in (-1, 0, 1):
                            if dy == 0 and dx == 0:
                                continue
                            ny, nx = cy + dy, cx + dx
                            if 0 <= ny < h and 0 <= nx < w and upper[ny, nx] and not vis[ny, nx]:
                                vis[ny, nx] = True
                                q.append((ny, nx))
                c_xs = [p[1] for p in comp]
                c_ys = [p[0] for p in comp]
                cx_m = float(np.mean(c_xs))
                score = len(comp) - abs(cx_m - expected_cx) * 4.0
                if score > best_score:
                    best_score = score
                    best_comp = (min(c_xs), min(c_ys), max(c_xs), max(c_ys))
    if best_comp is None:
        return (24, y_top, 39, y_top + 13)
    return best_comp


def trim_static_scarf_tails(cell_img, facing="east", expected_cx=31.5, is_dash=False, is_north_settle=False):
    """
    Surgically trim detached flying static red scarf tails extending outside the
    Weaver's wrapped crimson neck-collar, keeping the neck-collar 100% intact,
    inpainting any tail overlapping the dark cloak, erasing orphaned tail outlines,
    and restoring crisp 1px #120c18 outlines along trimmed edges.
    """
    arr = np.array(cell_img.convert("RGBA")).copy()
    op = arr[..., 3] > 0
    if not np.any(op):
        return cell_img

    hx0, hy0, hx1, hy1 = find_hood_bbox(arr, expected_cx=expected_cx)
    # Identify scarf red pixels strictly above boots (y < 44)
    is_red = color_mask(arr, SCARF_REDS)
    # Boots sit at y >= 43 (or y >= 41 on crouch); restrict scarf detection strictly to upper torso y <= 43
    # (and on dash, red scarf is always y <= 41)
    scarf_red = is_red.copy()
    scarf_red[43:, :] = False
    if not np.any(scarf_red):
        return cell_img

    # Define the exact WRAPPED NECK-COLLAR keep-box relative to the hood/head bbox!
    if facing == "south":
        # Cozy full symmetric collar directly under chin/hood rim (matches weaver_idle S!)
        col_x0 = hx0
        col_x1 = hx1
        col_y0 = hy1 - 1
        col_y1 = hy1 + 5
    elif facing == "east":
        if is_dash:
            # Tilted forward dash hood: collar sits tightly under the chin/neck (right half of hood)
            col_x0 = hx0 + 3
            col_x1 = hx1 + 1
            col_y0 = hy1 - 3
            col_y1 = hy1 + 5
        else:
            # Upright East Run / East Bow: wrapped neck sits under chin/hood, never sticking out behind hood left edge
            col_x0 = hx0 + 2
            col_x1 = hx1 + 1
            col_y0 = hy1 - 2
            col_y1 = hy1 + 5
    else:  # north
        col_x0 = hx0 + 1
        col_x1 = hx1 - 1
        col_y0 = hy1 - 1
        col_y1 = hy1 + 4 if is_north_settle else hy1 + 5

    yy, xx = np.mgrid[0:64, 0:64]
    in_collar = (xx >= col_x0) & (xx <= col_x1) & (yy >= col_y0) & (yy <= col_y1)

    keep_collar = scarf_red & in_collar
    tail_red = scarf_red & (~in_collar)

    # Also expand tail_red into directly 8-connected warm reddish-brown anti-alias fringe pixels
    # strictly OUTSIDE the collar, strictly above boots (y < 42), and strictly OUTSIDE the hood/face!
    in_hood = (xx >= hx0) & (xx <= hx1) & (yy >= hy0) & (yy <= hy1)
    warm_fringe = color_mask(arr, TAIL_FRINGE_WARM) & (~in_collar) & (~in_hood) & (yy < 42)
    # On East Bow, protect the bow/hand area strictly to the right of the hood (x > hx1)
    if facing == "east" and not is_dash:
        warm_fringe &= (xx <= hx0 + 3)
    # Flood-expand from tail_red through warm_fringe (up to 3px) so anti-aliased rust scarf tips are 100% caught!
    if np.any(tail_red):
        extra = tail_red.copy()
        for _ in range(3):
            nxt = dilate8(extra) & warm_fringe
            if not np.any(nxt & (~extra)):
                break
            extra |= nxt
        tail_red = extra

    # Also catch any detached red island inside the collar box that's actually disconnected? No, keep_collar is solid.
    # Catch any subtle dark-rust / brownish-red transitional pixels directly attached to tail_red outside the collar!
    if not np.any(tail_red):
        return cell_img

    # Classify each tail_red pixel:
    # (A) Cloak-overlap tail pixel (surrounded closely by dark cloak interior -> INPAINT with dark cloak color!)
    # (B) Detached air tail pixel (sticking out into transparent air -> ERASE!)
    is_dark = color_mask(arr, DARK_OUTLINES)
    cloak_body = op & (~scarf_red) & (~is_dark)

    inpaint_mask = np.zeros((64, 64), dtype=bool)
    erase_red = np.zeros((64, 64), dtype=bool)

    tys, txs = np.where(tail_red)
    for (ty, tx) in zip(tys, txs):
        # Check if cloak body exists on BOTH left and right (within 4px), OR below AND beside (overlaps cloak!)
        left_cloak = np.any(cloak_body[max(0, ty - 1):min(64, ty + 2), max(0, tx - 5):tx])
        right_cloak = np.any(cloak_body[max(0, ty - 1):min(64, ty + 2), tx + 1:min(64, tx + 6)])
        above_cloak = np.any(cloak_body[max(0, ty - 4):ty, max(0, tx - 1):min(64, tx + 2)])
        below_cloak = np.any(cloak_body[ty + 1:min(64, ty + 6), max(0, tx - 1):min(64, tx + 2)])
        if (left_cloak and right_cloak) or (is_north_settle and (left_cloak or right_cloak) and (above_cloak or below_cloak)):
            inpaint_mask[ty, tx] = True
        else:
            erase_red[ty, tx] = True

    # Apply cloak inpainting (sample nearest cloak color so shading matches!)
    iys, ixs = np.where(inpaint_mask)
    for (iy, ix) in zip(iys, ixs):
        # Look in small window for nearest cloak_body pixel
        best_col = CLOAK_FILL
        best_d = 999
        for dy in range(-4, 5):
            for dx in range(-4, 5):
                ny, nx = iy + dy, ix + dx
                if 0 <= ny < 64 and 0 <= nx < 64 and cloak_body[ny, nx]:
                    d = dy * dy + dx * dx
                    if d < best_d:
                        best_d = d
                        best_col = tuple(int(v) for v in arr[ny, nx, :3])
        arr[iy, ix, :3] = best_col
        arr[iy, ix, 3] = 255

    # Erase detached flying red tail pixels
    arr[erase_red] = 0

    # Now erase orphaned dark outline pixels (and 1px warm-dark rust anti-alias pixels) that ONLY belonged
    # to the erased flying scarf tail and do NOT border any kept non-outline body/collar/bow/arrow pixel!
    kept_non_outline = (arr[..., 3] > 0) & (~color_mask(arr, DARK_OUTLINES))
    # Also treat tiny reddish-brown rust pixels strictly adjacent to erase_red and far from body as tail remnants
    tail_zone = dilate8(erase_red)
    tail_zone = dilate8(tail_zone)  # 2px radius around erased tail

    for _pass in range(3):
        cur_op = arr[..., 3] > 0
        cur_dark = color_mask(arr, DARK_OUTLINES)
        # Keep any dark pixel that is 8-connected to a kept non-outline body/collar/bow/arrow pixel!
        near_body = dilate8(kept_non_outline)
        orphan_dark = cur_dark & tail_zone & (~near_body)
        if not np.any(orphan_dark):
            break
        arr[orphan_dark] = 0
        tail_zone = tail_zone | dilate4(orphan_dark)

    # Clean any tiny disconnected floating flecks detached from the main Weaver body!
    # On weaver_dash, preserve crisp cyan/white speed-lines while deleting any detached brown/dark scarf-tail specks!
    cur_op = arr[..., 3] > 0
    if not is_dash:
        cleaned = clean_small_components(cur_op, min_pixels=12)
        arr[~cleaned] = 0
    else:
        cyan_m = color_mask(arr, CYAN_SPEEDLINE_COLS)
        vis = np.zeros((64, 64), dtype=bool)
        for py in range(64):
            for px in range(64):
                if cur_op[py, px] and not vis[py, px]:
                    comp = []
                    q = deque([(py, px)])
                    vis[py, px] = True
                    has_cyan = False
                    while q:
                        cy, cx = q.popleft()
                        comp.append((cy, cx))
                        if cyan_m[cy, cx]:
                            has_cyan = True
                        for dy in (-1, 0, 1):
                            for dx in (-1, 0, 1):
                                ny, nx = cy + dy, cx + dx
                                if 0 <= ny < 64 and 0 <= nx < 64 and cur_op[ny, nx] and not vis[ny, nx]:
                                    vis[ny, nx] = True
                                    q.append((ny, nx))
                    # Erase small disconnected non-cyan debris islands (tail tip remnants!)
                    if len(comp) < 28 and not has_cyan:
                        for (cy, cx) in comp:
                            arr[cy, cx] = 0

    # Outline Restoration Pass:
    # Anywhere a kept non-outline pixel (cloak/collar/hood) touches newly erased transparent air,
    # ensure a crisp 1px #120c18 dark outline seals the silhouette cleanly!
    cur_op = arr[..., 3] > 0
    cur_non_outline = cur_op & (~color_mask(arr, DARK_OUTLINES))
    erased_air = (erase_red | tail_zone) & (~cur_op)
    need_outline = dilate4(cur_non_outline) & erased_air
    # Stay strictly inside 1..62 cell margin (never touch cell edge!)
    need_outline[0, :] = False
    need_outline[63, :] = False
    need_outline[:, 0] = False
    need_outline[:, 63] = False
    arr[need_outline, :3] = OUTLINE_RGB
    arr[need_outline, 3] = 255

    return Image.fromarray(arr, mode="RGBA")


def build_weaver_idle(pal_weaver, pal_weaver_lab):
    """
    Build assets/sprites/v3/weaver_idle.png (384x192, 64x64, 6x3 = 18 frames) + .json
    Exact ~41-42px height & y=54 boots baseline matching weaver_run / weaver_bow / weaver_dash!
    Preserves frame 3 eye blink, frame 2 inhale lift, and East cloak wind-flutter.
    """
    arr = np.array(Image.open(RAW_IDLE).convert("RGB"))
    H, W, _ = arr.shape
    rbands = detect_row_bands(arr, 3)
    cell_w = W / 6.0

    # All 3 rows have exact 212px standing height (frame 2 inhale = 222px -> 43px!).
    # Scale 41.0 / 212.0 matches weaver_run & weaver_bow (~41px standing) TO THE SINGLE PIXEL!
    scale = 41.0 / 212.0
    row_specs = [
        # (row_idx, ground_raw_y, target_cx)
        (0, 237.0, 31.5),  # South 6f (blink on f3, breath lift on f2)
        (1, 489.0, 31.5),  # East  6f (blink on f3, wind-flutter cloak hem on f2)
        (2, 741.0, 31.5),  # North 6f (breath lift on f2)
    ]

    idle_rows = []
    for (ri, ground_y, target_cx) in row_specs:
        y0, y1 = rbands[ri]
        pad_y0 = max(0, y0 - 4)
        pad_y1 = min(H, y1 + 4)
        row_frames = []
        for ci in range(6):
            cx0 = max(0, int(round(ci * cell_w)) - 2)
            cx1 = min(W, int(round((ci + 1) * cell_w)) + 2)
            rgba = extract_cell_chroma(arr, (cx0, pad_y0, cx1, pad_y1), mode="weaver", min_component=10)
            q = downscale_premul(rgba, scale, pal_weaver, pal_weaver_lab, alpha_thresh=86)
            body_cx = compute_weaver_body_cx(q)
            fr = place_in_64(q, scale, pad_y0, ground_y, target_foot_y=54, anchor_x=body_cx, target_cx=target_cx)
            row_frames.append(fr)
        idle_rows.append(row_frames)

    sheet = Image.new("RGBA", (384, 192), (0, 0, 0, 0))
    for ri, rframes in enumerate(idle_rows):
        for ci, fr in enumerate(rframes):
            sheet.paste(fr, (ci * 64, ri * 64))

    out_path = os.path.join(OUT_DIR, "weaver_idle.png")
    sheet.save(out_path, format="PNG")
    meta = {
        "frameWidth": 64,
        "frameHeight": 64,
        "columns": 6,
        "rows": 3,
        "footBaselineY": 54,
        "anims": {
            "idle_south": {"start": 0, "end": 5, "frameRate": 5, "repeat": -1},
            "idle_east": {"start": 6, "end": 11, "frameRate": 5, "repeat": -1},
            "idle_north": {"start": 12, "end": 17, "frameRate": 5, "repeat": -1},
        },
    }
    with open(os.path.join(OUT_DIR, "weaver_idle.json"), "w") as f:
        json.dump(meta, f, indent=2)
    print(f"[build_v3_m1c] Saved {out_path} (384x192, 18 frames)")
    return sheet, idle_rows


def rebuild_collar_clean_weaver_sheets(pal_weaver, pal_weaver_lab):
    """
    Rebuild weaver_run.png, weaver_bow.png, and weaver_dash.png from raw plates with
    surgical flying-scarf-tail trimming so ONLY the wrapped crimson neck-collar remains
    (zero double-scarf clash with ScarfCloth.ts!).
    """
    # ── 1. weaver_run.png (512x192, 8x3 = 24f) ──
    arr_run = np.array(Image.open(RAW_RUN).convert("RGB"))
    H, W, _ = arr_run.shape
    rbands = detect_row_bands(arr_run, 3)
    cell_w = W / 8.0

    # Notice: now that static East scarf tail is trimmed, East centers right at x=31.5 matching weaver_idle!
    run_specs = [
        (0, 42.0 / 177.0, 226.0, 31.5, "south", True),
        (1, 42.0 / 176.0, 476.0, 31.5, "east", False),
        (2, 42.0 / 184.0, 728.0, 31.5, "north", False),
    ]
    run_rows = []
    for (ri, scale, ground_y, target_cx, facing, mirror_half) in run_specs:
        y0, y1 = rbands[ri]
        pad_y0, pad_y1 = max(0, y0 - 4), min(H, y1 + 4)
        row_frames = []
        n_ext = 4 if mirror_half else 8
        for ci in range(n_ext):
            cx0 = max(0, int(round(ci * cell_w)) - 2)
            cx1 = min(W, int(round((ci + 1) * cell_w)) + 2)
            rgba = extract_cell_chroma(arr_run, (cx0, pad_y0, cx1, pad_y1), mode="weaver", min_component=10)
            q = downscale_premul(rgba, scale, pal_weaver, pal_weaver_lab, alpha_thresh=84)
            body_cx = compute_weaver_body_cx(q)
            fr = place_in_64(q, scale, pad_y0, ground_y, target_foot_y=54, anchor_x=body_cx, target_cx=target_cx)
            fr = trim_static_scarf_tails(fr, facing=facing, expected_cx=target_cx, is_dash=False)
            row_frames.append(fr)
        if mirror_half:
            for ci in range(4):
                row_frames.append(row_frames[ci].transpose(Image.Transpose.FLIP_LEFT_RIGHT))
        run_rows.append(row_frames)

    run_sheet = Image.new("RGBA", (512, 192), (0, 0, 0, 0))
    for ri, rframes in enumerate(run_rows):
        for ci, fr in enumerate(rframes):
            run_sheet.paste(fr, (ci * 64, ri * 64))
    run_sheet.save(os.path.join(OUT_DIR, "weaver_run.png"), format="PNG")
    print("[build_v3_m1c] Saved collar-clean weaver_run.png (512x192, 24 frames)")

    # ── 2. weaver_bow.png (384x192, 6x3 = 18f) & weaver_dash.png (384x64, 6x1 = 6f) ──
    arr_bd = np.array(Image.open(RAW_BOW_DASH).convert("RGB"))
    Hb, Wb, _ = arr_bd.shape
    rbands_b = detect_row_bands(arr_bd, 4)
    cell_wb = Wb / 6.0
    scale_bd = 41.5 / 145.0

    bow_specs = [
        (0, 191.0, 27.5, "east"),
        (1, 399.0, 31.5, "south"),
        (2, 606.0, 31.5, "north"),
    ]
    bow_rows = []
    for (ri, ground_y, target_cx, facing) in bow_specs:
        y0, y1 = rbands_b[ri]
        pad_y0, pad_y1 = max(0, y0 - 4), min(Hb, y1 + 4)
        row_frames = []
        for ci in range(6):
            cx0 = max(0, int(round(ci * cell_wb)) - 2)
            cx1 = min(Wb, int(round((ci + 1) * cell_wb)) + 2)
            rgba = extract_cell_chroma(arr_bd, (cx0, pad_y0, cx1, pad_y1), mode="weaver", min_component=8)
            q = downscale_premul(rgba, scale_bd, pal_weaver, pal_weaver_lab, alpha_thresh=84)
            body_cx = compute_weaver_body_cx(q)
            adj_cx = target_cx + (2.5 if (ri == 0 and ci == 5) else 0.0)
            fr = place_in_64(q, scale_bd, pad_y0, ground_y, target_foot_y=54, anchor_x=body_cx, target_cx=adj_cx)
            fr = trim_static_scarf_tails(
                fr, facing=facing, expected_cx=adj_cx, is_dash=False,
                is_north_settle=(ri == 2 and ci == 5)
            )
            row_frames.append(fr)
        bow_rows.append(row_frames)

    bow_sheet = Image.new("RGBA", (384, 192), (0, 0, 0, 0))
    for ri, rframes in enumerate(bow_rows):
        for ci, fr in enumerate(rframes):
            bow_sheet.paste(fr, (ci * 64, ri * 64))
    bow_sheet.save(os.path.join(OUT_DIR, "weaver_bow.png"), format="PNG")
    print("[build_v3_m1c] Saved collar-clean weaver_bow.png (384x192, 18 frames)")

    # Dash (Row 3)
    y0, y1 = rbands_b[3]
    pad_y0, pad_y1 = max(0, y0 - 4), min(Hb, y1 + 4)
    dash_frames = []
    for ci in range(6):
        cx0 = max(0, int(round(ci * cell_wb)) - 2)
        cx1 = min(Wb, int(round((ci + 1) * cell_wb)) + 2)
        mc = 3 if ci in (2, 3) else 8
        rgba = extract_cell_chroma(arr_bd, (cx0, pad_y0, cx1, pad_y1), mode="weaver", min_component=mc)
        q = downscale_premul(rgba, scale_bd, pal_weaver, pal_weaver_lab, alpha_thresh=80)
        body_cx = compute_weaver_body_cx(q)
        # Keep dash centered cleanly; slightly shift glide f2 so long front wind-cone stays inside cell
        tcx = 29.0 if ci == 2 else 31.5
        fr = place_in_64(q, scale_bd, pad_y0, ground_raw_y=813.0, target_foot_y=54, anchor_x=body_cx, target_cx=tcx)
        fr = trim_static_scarf_tails(fr, facing="east", expected_cx=tcx + (4.0 if ci in (1, 2, 3) else 0.0), is_dash=True)
        dash_frames.append(fr)

    dash_sheet = Image.new("RGBA", (384, 64), (0, 0, 0, 0))
    for ci, fr in enumerate(dash_frames):
        dash_sheet.paste(fr, (ci * 64, 0))
    dash_sheet.save(os.path.join(OUT_DIR, "weaver_dash.png"), format="PNG")
    print("[build_v3_m1c] Saved collar-clean weaver_dash.png (384x64, 6 frames)")

    return run_sheet, run_rows, bow_sheet, bow_rows, dash_sheet, dash_frames


def export_qa_frames(idle_rows, run_rows, bow_rows, dash_frames):
    def save_set(set_name, rows_dict):
        base = os.path.join(FRAMES_ROOT, set_name)
        if os.path.exists(base):
            shutil.rmtree(base)
        for rname, imgs in rows_dict.items():
            d = os.path.join(base, rname)
            os.makedirs(d, exist_ok=True)
            for i, im in enumerate(imgs):
                im.save(os.path.join(d, f"frame_{i:02d}.png"), format="PNG")

    save_set("weaver_idle", {"south": idle_rows[0], "east": idle_rows[1], "north": idle_rows[2]})
    save_set("weaver_run", {"south": run_rows[0], "east": run_rows[1], "north": run_rows[2]})
    save_set("weaver_bow", {"east": bow_rows[0], "south": bow_rows[1], "north": bow_rows[2]})
    save_set("weaver_dash", {"dash": dash_frames})
    print(f"[build_v3_m1c] Exported QA frames for idle/run/bow/dash to {FRAMES_ROOT}")


def build_proof_cards(idle_sheet, idle_rows, run_sheet, run_rows, bow_sheet, bow_rows, dash_sheet, dash_frames):
    os.makedirs(PROOF_DIR, exist_ok=True)

    # ── 1. Contact Sheet (v3_m1c_weaver_idle_collar_3x.png) ──
    cw, ch = 1220, 1520
    contact = Image.new("RGBA", (cw, ch), HEX_COLORS["void"] + (255,))
    dr = ImageDraw.Draw(contact)

    def panel(x, y, w, h, title):
        dr.rectangle([x, y, x + w, y + h], fill=HEX_COLORS["slate_1"] + (255,), outline=HEX_COLORS["brass_3"] + (255,), width=2)
        dr.rectangle([x + 2, y + 2, x + w - 2, y + 22], fill=HEX_COLORS["slate_0"] + (255,))
        dr.text((x + 10, y + 6), title, fill=HEX_COLORS["cream"] + (255,))

    # Panel 1: weaver_idle.png @ 2x (768x384) + 4-Way Scale & Collar Match @ 3x on right!
    panel(16, 16, 804, 424, "1. weaver_idle.png (384x192 @ 2x) - Row 0: S, Row 1: E, Row 2: N | Blink f3, Breath f2 | foot y=54")
    contact.alpha_composite(idle_sheet.resize((768, 384), Image.Resampling.NEAREST), (32, 46))
    for ri in range(3):
        fy = 46 + (ri * 64 + 54) * 2
        for dx in range(32, 800, 8):
            dr.line([(dx, fy), (dx + 3, fy)], fill=HEX_COLORS["teal_5"] + (255,))

    # Right side of top row: 4-WAY SCALE & COLLAR ALIGNMENT PROOF @ 3x!
    panel(836, 16, 368, 424, "4-WAY SCALE & COLLAR MATCH @ 3x (y=54 foot)")
    compare = [
        ("Idle E f3 (blink)", idle_rows[1][3], 848, 52),
        ("Run E f0 (clean)", run_rows[1][0], 1018, 52),
        ("Bow E f3 (clean)", bow_rows[0][3], 848, 246),
        ("Dash f2 (clean)", dash_frames[2], 1018, 246),
    ]
    for (lbl, im_s, sx, sy) in compare:
        contact.alpha_composite(im_s.resize((192, 192), Image.Resampling.NEAREST), (sx - 12, sy - 10))
        fy = sy - 10 + 54 * 3
        cy = sy - 10 + 29 * 3
        for dx in range(sx, sx + 162, 6):
            dr.line([(dx, fy), (dx + 2, fy)], fill=HEX_COLORS["teal_5"] + (255,))
            dr.line([(dx, cy), (dx + 2, cy)], fill=HEX_COLORS["amber_1"] + (255,))
        dr.text((sx + 26, sy + 168), lbl, fill=HEX_COLORS["amber_2"] + (255,))

    # Panel 2: Collar-Clean weaver_run.png @ 2x (1024x384)
    panel(16, 456, 1188, 424, "2. COLLAR-CLEAN weaver_run.png (512x192 @ 2x) - Static tails trimmed, wrapped collar intact | foot y=54")
    contact.alpha_composite(run_sheet.resize((1024, 384), Image.Resampling.NEAREST), (32, 486))
    for ri in range(3):
        fy = 486 + (ri * 64 + 54) * 2
        for dx in range(32, 1056, 8):
            dr.line([(dx, fy), (dx + 3, fy)], fill=HEX_COLORS["teal_5"] + (255,))

    # Panel 3: Collar-Clean weaver_bow.png @ 2x (768x384) + North/South Idle vs Run 3x on right!
    panel(16, 896, 804, 424, "3. COLLAR-CLEAN weaver_bow.png (384x192 @ 2x) - E / S / N Full-Body Draw (zero frozen double-scarf)")
    contact.alpha_composite(bow_sheet.resize((768, 384), Image.Resampling.NEAREST), (32, 926))
    for ri in range(3):
        fy = 926 + (ri * 64 + 54) * 2
        for dx in range(32, 800, 8):
            dr.line([(dx, fy), (dx + 3, fy)], fill=HEX_COLORS["teal_5"] + (255,))

    panel(836, 896, 368, 424, "SOUTH & NORTH COLLAR PROOF @ 3x")
    compare_sn = [
        ("Idle S f3 (blink)", idle_rows[0][3], 848, 932),
        ("Run S f0 (clean)", run_rows[0][0], 1018, 932),
        ("Idle N f2", idle_rows[2][2], 848, 1126),
        ("Bow N f5 (clean)", bow_rows[2][5], 1018, 1126),
    ]
    for (lbl, im_s, sx, sy) in compare_sn:
        contact.alpha_composite(im_s.resize((192, 192), Image.Resampling.NEAREST), (sx - 12, sy - 10))
        fy = sy - 10 + 54 * 3
        for dx in range(sx, sx + 162, 6):
            dr.line([(dx, fy), (dx + 2, fy)], fill=HEX_COLORS["teal_5"] + (255,))
        dr.text((sx + 26, sy + 168), lbl, fill=HEX_COLORS["amber_2"] + (255,))

    # Panel 4: Collar-Clean weaver_dash.png @ 2.5x -> 3x (1152x192) -> resize height to 1560!
    contact_full = Image.new("RGBA", (1220, 1560), HEX_COLORS["void"] + (255,))
    contact_full.alpha_composite(contact, (0, 0))
    dr2 = ImageDraw.Draw(contact_full)
    dr2.rectangle([16, 1336, 1204, 1548], fill=HEX_COLORS["slate_1"] + (255,), outline=HEX_COLORS["brass_3"] + (255,), width=2)
    dr2.rectangle([18, 1338, 1202, 1358], fill=HEX_COLORS["slate_0"] + (255,))
    dr2.text((26, 1342), "4. COLLAR-CLEAN weaver_dash.png (384x64 @ 3x) - Zero flying static red tail, ready for live Verlet ScarfCloth.ts!", fill=HEX_COLORS["cream"] + (255,))
    contact_full.alpha_composite(dash_sheet.resize((1152, 192), Image.Resampling.NEAREST), (34, 1356))
    fy = 1356 + 54 * 3
    for dx in range(34, 1186, 10):
        dr2.line([(dx, fy), (dx + 4, fy)], fill=HEX_COLORS["teal_5"] + (255,))

    contact_full.save(os.path.join(PROOF_DIR, "v3_m1c_weaver_idle_collar_3x.png"), format="PNG")

    # ── 2. Live Animated Showcase GIF (v3_m1c_idle_preview.gif) ──
    gw, gh = 768, 464
    base_bg = Image.new("RGBA", (gw, gh), HEX_COLORS["slate_1"] + (255,))
    if os.path.exists(TILESET_PATH):
        ts = Image.open(TILESET_PATH).convert("RGBA")
        t0 = ts.crop((0, 0, 32, 32)).resize((64, 64), Image.Resampling.NEAREST)
        t1 = ts.crop((32, 0, 64, 32)).resize((64, 64), Image.Resampling.NEAREST)
        for ty in range(0, gh, 64):
            for tx in range(0, gw, 64):
                base_bg.alpha_composite(t1 if ((tx // 64 + ty // 64) % 3 == 0) else t0, (tx, ty))
        shade = Image.new("RGBA", (gw, gh), (11, 10, 16, 75))
        base_bg = Image.alpha_composite(base_bg, shade)

    bd = ImageDraw.Draw(base_bg)
    bd.rectangle([0, 0, gw - 1, 24], fill=HEX_COLORS["void"] + (255,))
    bd.text((12, 6), "V3-ART-06 WEAVER IDLE (BLINK/BREATH) & COLLAR-CLEAN SUITE (3x)", fill=HEX_COLORS["cream"] + (255,))

    slots = [
        ("Idle South (6f)", 0, 26),
        ("Idle East (6f)", 192, 26),
        ("Idle North (6f)", 384, 26),
        ("Dash Clean (6f)", 576, 26),
        ("Run South Clean", 0, 246),
        ("Run East Clean", 192, 246),
        ("Bow East Clean", 384, 246),
        ("Bow South Clean", 576, 246),
    ]
    for (lbl, sx, sy) in slots:
        bd.rectangle([sx + 4, sy + 194, sx + 188, sy + 214], fill=HEX_COLORS["slate_0"] + (255,), outline=HEX_COLORS["brass_3"] + (255,))
        bd.text((sx + 14, sy + 199), lbl, fill=HEX_COLORS["cream"] + (255,))

    gif_frames = []
    for tick in range(24):
        fr = base_bg.copy()
        i_idx = (tick // 2) % 6  # gentle 5-6 fps idle cadence!
        r_idx = tick % 8
        a_idx = tick % 6
        ims = [
            idle_rows[0][i_idx],
            idle_rows[1][i_idx],
            idle_rows[2][i_idx],
            dash_frames[a_idx],
            run_rows[0][r_idx],
            run_rows[1][r_idx],
            bow_rows[0][a_idx],
            bow_rows[1][a_idx],
        ]
        for ((_, sx, sy), im_cell) in zip(slots, ims):
            fr.alpha_composite(im_cell.resize((192, 192), Image.Resampling.NEAREST), (sx, sy))
        gif_frames.append(fr.convert("P", palette=Image.Palette.ADAPTIVE))

    gif_frames[0].save(
        os.path.join(PROOF_DIR, "v3_m1c_idle_preview.gif"),
        save_all=True,
        append_images=gif_frames[1:],
        duration=110,
        loop=0,
    )
    print(f"[build_v3_m1c] Saved Proof Cards to {PROOF_DIR}")


def main():
    os.makedirs(OUT_DIR, exist_ok=True)
    pal_full = load_palette(PALETTE_PATH)
    pal_weaver, pal_weaver_lab = build_sub_palette(pal_full, BLIGHT_MAGENTAS)

    idle_sheet, idle_rows = build_weaver_idle(pal_weaver, pal_weaver_lab)
    run_sheet, run_rows, bow_sheet, bow_rows, dash_sheet, dash_frames = rebuild_collar_clean_weaver_sheets(
        pal_weaver, pal_weaver_lab
    )
    export_qa_frames(idle_rows, run_rows, bow_rows, dash_frames)
    build_proof_cards(idle_sheet, idle_rows, run_sheet, run_rows, bow_sheet, bow_rows, dash_sheet, dash_frames)

    for fn in ["weaver_idle.png", "weaver_run.png", "weaver_bow.png", "weaver_dash.png"]:
        fp = os.path.join(OUT_DIR, fn)
        arr = np.array(Image.open(fp).convert("RGBA"))
        op = arr[..., 3] > 0
        semi = int(np.sum((arr[..., 3] > 0) & (arr[..., 3] < 255)))
        uniq = np.unique(arr[op, :3], axis=0) if np.any(op) else np.zeros((0, 3), dtype=np.uint8)
        matches = np.all(uniq[:, None, :] == pal_full[None, :, :], axis=-1) if len(uniq) else np.ones((0, 1), dtype=bool)
        unmatched = int(np.sum(~np.any(matches, axis=1))) if len(uniq) else 0
        red_cnt = sum(int(np.sum(op & (arr[..., 0] == r) & (arr[..., 1] == g) & (arr[..., 2] == b))) for (r, g, b) in SCARF_REDS)
        mag_cnt = int(np.sum(op & (arr[..., 0] > 200) & (arr[..., 1] < 80) & (arr[..., 2] > 200)))
        print(f"  [check] {fn:<20} size={arr.shape[1]}x{arr.shape[0]} colors={len(uniq):2d} semi={semi} unpal={unmatched} collar_red={red_cnt:4d} mag_res={mag_cnt}")
        assert semi == 0 and unmatched == 0 and mag_cnt == 0, f"Sanity failed on {fn}"


if __name__ == "__main__":
    main()
