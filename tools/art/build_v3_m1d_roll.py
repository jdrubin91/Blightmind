#!/usr/bin/env python3
"""
Blightmind V3-M1D Acrobatic Somersault Dodge-Roll Pack (`V3-ART-07`)
Slices `assets/_raw/v3_anim/weaver_roll_raw.png` -> `assets/sprites/v3/weaver_roll.png`
(512x192, 64x64, 8x3 = 24 frames: Row 0 East 0..7, Row 1 South 8..15, Row 2 North 16..23) + .json.

Features:
  - Strict 0/255 binary alpha, quantized cleanly to 64c `blightmind_v2.png` (0 magenta residue).
  - Preserves crisp `#9ef0e6` / `#f4f8fa` glowing teal-white somersault motion arcs on cols 2 & 3
    with zero magenta edge bleed.
  - Uniform scale matched 1:1 to `weaver_idle.png` & `weaver_run.png` (~41.5px upright height on col 7),
    with launch/skid/recovery (cols 0, 6, 7) locked to `y = 54` and parabolic airborne lift
    (up to 5px) across mid-air somersault cols 2..4!
  - Exports QA frames and renders 3x Contact Sheet (with Idle/Run scale-match strip) + Live GIF.
"""

import os
import sys
import json
import shutil
import numpy as np
from PIL import Image, ImageDraw

ROOT = os.path.abspath(os.path.join(os.path.dirname(__file__), "..", ".."))
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from palette_quantize import load_palette
from build_v3_m1b_anims import (
    PALETTE_PATH,
    RAW_DIR,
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
)

RAW_ROLL = os.path.join(RAW_DIR, "weaver_roll_raw.png")
PROOF_DIR = os.path.join(ROOT, "assets/style/proofs/v3_m1d")
IDLE_PATH = os.path.join(OUT_DIR, "weaver_idle.png")
RUN_PATH = os.path.join(OUT_DIR, "weaver_run.png")


def despill_cyan_arc_edges(rgba):
    """
    On somersault frames with thin glowing teal-white motion arcs against #ff00ff,
    despill any lavender-tinted outer arc pixels (g > 125, b > 165, r > g) so they
    quantize to pure crisp `#9ef0e6` / `#c8fbf8` / `#f4f8fa` with zero magenta tint!
    """
    out = rgba.copy()
    op = out[..., 3] > 0
    r = out[..., 0].astype(np.int32)
    g = out[..., 1].astype(np.int32)
    b = out[..., 2].astype(np.int32)
    # Bright cyan/white glow blended slightly with magenta has high g & high b & elevated r
    cyan_bleed = op & (g > 125) & (b > 165) & (r > g)
    if np.any(cyan_bleed):
        out[cyan_bleed, 0] = np.minimum(out[cyan_bleed, 0], out[cyan_bleed, 1])
    return out


def build_weaver_roll(pal_weaver, pal_weaver_lab):
    arr = np.array(Image.open(RAW_ROLL).convert("RGB"))
    H, W, _ = arr.shape
    rbands = detect_row_bands(arr, 3)
    cell_w = W / 8.0

    # Measured col 7 upright recovery heights & row ground baselines -> exact 41.5px match to weaver_idle/run!
    row_specs = [
        # (row_idx, direction, scale, ground_raw_y)
        (0, "east",  41.5 / 173.0, 220.0),
        (1, "south", 41.5 / 180.0, 469.0),
        (2, "north", 41.5 / 180.0, 721.0),
    ]

    # Parabolic airborne lift arc per frame (cols 0, 6, 7 planted at y=54; cols 2..4 airborne 3..5px above y=54!)
    foot_y_arc = [54, 52, 49, 49, 51, 53, 54, 54]

    roll_rows = []
    for (ri, direction, scale, ground_y) in row_specs:
        y0, y1 = rbands[ri]
        pad_y0, pad_y1 = max(0, y0 - 4), min(H, y1 + 4)
        row_frames = []
        for ci in range(8):
            cx0 = max(0, int(round(ci * cell_w)) - 2)
            cx1 = min(W, int(round((ci + 1) * cell_w)) + 2)
            has_arc = ci in (2, 3)
            mc = 3 if has_arc else 8
            rgba = extract_cell_chroma(arr, (cx0, pad_y0, cx1, pad_y1), mode="weaver", min_component=mc)
            if has_arc:
                rgba = despill_cyan_arc_edges(rgba)
            q = downscale_premul(rgba, scale, pal_weaver, pal_weaver_lab, alpha_thresh=74 if has_arc else 86)
            body_cx = compute_weaver_body_cx(q)
            # For planted frames (0, 6, 7), lock bottom directly to y=54; for mid-air frames (1..5),
            # place using the smooth parabolic arc so the roll visibly vaults cleanly off the ground!
            if ci in (0, 6, 7):
                fr = place_in_64(q, scale, pad_y0, ground_y, target_foot_y=54, anchor_x=body_cx, target_cx=31.5, preserve_exact_y=True)
            else:
                fr = place_in_64(q, scale, pad_y0, ground_y, target_foot_y=foot_y_arc[ci], anchor_x=body_cx, target_cx=31.5, preserve_exact_y=False)
            row_frames.append(fr)
        roll_rows.append(row_frames)

    sheet = Image.new("RGBA", (512, 192), (0, 0, 0, 0))
    for ri, rframes in enumerate(roll_rows):
        for ci, fr in enumerate(rframes):
            sheet.paste(fr, (ci * 64, ri * 64))

    out_path = os.path.join(OUT_DIR, "weaver_roll.png")
    sheet.save(out_path, format="PNG")
    meta = {
        "frameWidth": 64,
        "frameHeight": 64,
        "columns": 8,
        "rows": 3,
        "footBaselineY": 54,
        "anims": {
            "roll_east": {"start": 0, "end": 7, "frameRate": 20, "repeat": 0},
            "roll_south": {"start": 8, "end": 15, "frameRate": 20, "repeat": 0},
            "roll_north": {"start": 16, "end": 23, "frameRate": 20, "repeat": 0},
        },
    }
    with open(os.path.join(OUT_DIR, "weaver_roll.json"), "w") as f:
        json.dump(meta, f, indent=2)
    print(f"[build_v3_m1d] Saved {out_path} (512x192, 24 frames)")
    return sheet, roll_rows


def export_qa_frames(roll_rows):
    base = os.path.join(FRAMES_ROOT, "weaver_roll")
    if os.path.exists(base):
        shutil.rmtree(base)
    for rname, imgs in zip(["east", "south", "north"], roll_rows):
        d = os.path.join(base, rname)
        os.makedirs(d, exist_ok=True)
        for i, im in enumerate(imgs):
            im.save(os.path.join(d, f"frame_{i:02d}.png"), format="PNG")
    print(f"[build_v3_m1d] Exported QA frames to {base}")


def build_proof_cards(roll_sheet, roll_rows):
    os.makedirs(PROOF_DIR, exist_ok=True)

    # Load idle & run frames for 3x scale-match proof strip!
    idle_sh = Image.open(IDLE_PATH).convert("RGBA") if os.path.exists(IDLE_PATH) else None
    run_sh = Image.open(RUN_PATH).convert("RGBA") if os.path.exists(RUN_PATH) else None

    # ── 1. Contact Sheet (v3_m1d_roll_contact_3x.png) ──
    # All 24 frames at 2x (1024x384) + Full 3x Somersault Strip (East f0..f7 @ 3x = 1536? Better: 1580px wide so ALL 3 rows are FULL 3x!)
    cw, ch = 1584, 920
    contact = Image.new("RGBA", (cw, ch), HEX_COLORS["void"] + (255,))
    dr = ImageDraw.Draw(contact)

    def panel(x, y, w, h, title):
        dr.rectangle([x, y, x + w, y + h], fill=HEX_COLORS["slate_1"] + (255,), outline=HEX_COLORS["brass_3"] + (255,), width=2)
        dr.rectangle([x + 2, y + 2, x + w - 2, y + 22], fill=HEX_COLORS["slate_0"] + (255,))
        dr.text((x + 10, y + 6), title, fill=HEX_COLORS["cream"] + (255,))

    # Panel 1: All 24 frames of weaver_roll.png @ FULL 3x (1536x576)!
    panel(16, 16, 1552, 616, "V3-ART-07: weaver_roll.png (512x192 @ FULL 3x) - Row 0: East 8f, Row 1: South 8f, Row 2: North 8f | y=54 footline")
    contact.alpha_composite(roll_sheet.resize((1536, 576), Image.Resampling.NEAREST), (24, 46))
    for ri in range(3):
        fy = 46 + (ri * 64 + 54) * 3
        for dx in range(24, 1560, 10):
            dr.line([(dx, fy), (dx + 4, fy)], fill=HEX_COLORS["teal_5"] + (255,))

    # Panel 2: Side-by-Side 3x Scale-Match Strip vs weaver_idle & weaver_run on shared y=54 footline!
    panel(16, 648, 1552, 256, "SCALE & FOOTLINE MATCH @ 3x: Idle vs Run vs Roll Launch / Peak Somersault / Recovery (shared y=54 teal line)")
    strip_items = []
    if idle_sh:
        strip_items.append(("Idle E f0", idle_sh.crop((0, 64, 64, 128))))
    if run_sh:
        strip_items.append(("Run E f0", run_sh.crop((0, 64, 64, 128))))
    strip_items.extend([
        ("Roll E f0 (crouch)", roll_rows[0][0]),
        ("Roll E f2 (arc!)", roll_rows[0][2]),
        ("Roll E f3 (peak!)", roll_rows[0][3]),
        ("Roll E f7 (recover)", roll_rows[0][7]),
        ("Roll S f3 (peak!)", roll_rows[1][3]),
        ("Roll N f3 (peak!)", roll_rows[2][3]),
    ])
    for idx_s, (lbl, im_s) in enumerate(strip_items):
        sx = 24 + idx_s * 192
        sy = 678
        contact.alpha_composite(im_s.resize((192, 192), Image.Resampling.NEAREST), (sx, sy))
        fy = sy + 54 * 3
        for dx in range(sx + 8, sx + 184, 8):
            dr.line([(dx, fy), (dx + 3, fy)], fill=HEX_COLORS["teal_5"] + (255,))
        dr.text((sx + 28, sy + 196), lbl, fill=HEX_COLORS["amber_2"] + (255,))

    contact.save(os.path.join(PROOF_DIR, "v3_m1d_roll_contact_3x.png"), format="PNG")

    # ── 2. Live Animated 3x Showcase GIF on Overgrown Avenue Cobblestones (v3_m1d_roll_preview.gif) ──
    gw, gh = 600, 270
    base_bg = Image.new("RGBA", (gw, gh), HEX_COLORS["slate_1"] + (255,))
    if os.path.exists(TILESET_PATH):
        ts = Image.open(TILESET_PATH).convert("RGBA")
        t0 = ts.crop((0, 0, 32, 32)).resize((64, 64), Image.Resampling.NEAREST)
        t1 = ts.crop((32, 0, 64, 32)).resize((64, 64), Image.Resampling.NEAREST)
        for ty in range(0, gh, 64):
            for tx in range(0, gw, 64):
                base_bg.alpha_composite(t1 if ((tx // 64 + ty // 64) % 3 == 0) else t0, (tx, ty))
        shade = Image.new("RGBA", (gw, gh), (11, 10, 16, 70))
        base_bg = Image.alpha_composite(base_bg, shade)

    bd = ImageDraw.Draw(base_bg)
    bd.rectangle([0, 0, gw - 1, 24], fill=HEX_COLORS["void"] + (255,))
    bd.text((12, 6), "V3-ART-07 ACROBATIC DODGE-ROLL SHOWCASE (3x on Overgrown Avenue Cobble)", fill=HEX_COLORS["cream"] + (255,))

    slots = [
        ("Roll East (8f)", 12, 32),
        ("Roll South (8f)", 204, 32),
        ("Roll North (8f)", 396, 32),
    ]
    for (lbl, sx, sy) in slots:
        bd.rectangle([sx + 8, sy + 200, sx + 184, sy + 222], fill=HEX_COLORS["slate_0"] + (255,), outline=HEX_COLORS["brass_3"] + (255,))
        bd.text((sx + 38, sy + 206), lbl, fill=HEX_COLORS["cream"] + (255,))

    # Ground shadow ellipse under each rolling Weaver (shrinks slightly during airborne peak!)
    gif_frames = []
    # 12 ticks: 8 roll frames + 4 brief idle recovery ticks so the viewer clearly sees Run/Idle -> Roll -> Recovery!
    for tick in range(12):
        fr = base_bg.copy()
        fd = ImageDraw.Draw(fr)
        for ri, (_, sx, sy) in enumerate(slots):
            if tick < 8:
                im_cell = roll_rows[ri][tick]
                is_air = tick in (2, 3, 4)
            else:
                # Show Idle f0 for 4 beats between rolls!
                if idle_sh:
                    # idle rows: 0=S, 1=E, 2=N; roll rows: 0=E, 1=S, 2=N
                    idle_r = [1, 0, 2][ri]
                    im_cell = idle_sh.crop((0, idle_r * 64, 64, (idle_r + 1) * 64))
                else:
                    im_cell = roll_rows[ri][7]
                is_air = False

            # Subtle pixel shadow ellipse at y=54*3
            sh_rx = 22 if is_air else 30
            sh_ry = 7 if is_air else 10
            scx, scy = sx + 96, sy + 54 * 3 + 2
            fd.ellipse([scx - sh_rx, scy - sh_ry, scx + sh_rx, scy + sh_ry], fill=(11, 10, 16, 130))
            fr.alpha_composite(im_cell.resize((192, 192), Image.Resampling.NEAREST), (sx, sy))
        gif_frames.append(fr.convert("P", palette=Image.Palette.ADAPTIVE))

    gif_frames[0].save(
        os.path.join(PROOF_DIR, "v3_m1d_roll_preview.gif"),
        save_all=True,
        append_images=gif_frames[1:],
        duration=85,
        loop=0,
    )
    print(f"[build_v3_m1d] Saved Proof Cards to {PROOF_DIR}")


def main():
    os.makedirs(OUT_DIR, exist_ok=True)
    pal_full = load_palette(PALETTE_PATH)
    pal_weaver, pal_weaver_lab = build_sub_palette(pal_full, BLIGHT_MAGENTAS)

    roll_sheet, roll_rows = build_weaver_roll(pal_weaver, pal_weaver_lab)
    export_qa_frames(roll_rows)
    build_proof_cards(roll_sheet, roll_rows)

    fp = os.path.join(OUT_DIR, "weaver_roll.png")
    arr = np.array(Image.open(fp).convert("RGBA"))
    op = arr[..., 3] > 0
    semi = int(np.sum((arr[..., 3] > 0) & (arr[..., 3] < 255)))
    uniq = np.unique(arr[op, :3], axis=0)
    matches = np.all(uniq[:, None, :] == pal_full[None, :, :], axis=-1)
    unmatched = int(np.sum(~np.any(matches, axis=1)))
    mag_cnt = int(np.sum(op & (arr[..., 0] > 200) & (arr[..., 1] < 80) & (arr[..., 2] > 200)))
    print(f"  [check] weaver_roll.png      size={arr.shape[1]}x{arr.shape[0]} colors={len(uniq):2d} semi={semi} unpal={unmatched} mag_res={mag_cnt}")
    assert semi == 0 and unmatched == 0 and mag_cnt == 0, "Sanity failed on weaver_roll.png!"


if __name__ == "__main__":
    main()
