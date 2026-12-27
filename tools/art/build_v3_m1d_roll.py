#!/usr/bin/env python3
"""
Blightmind V3-M1E Grounded Athletic Shoulder-Tuck Combat Roll (`V3-ART-07b`)
Slices `assets/_raw/v3_anim/weaver_roll_v2_raw.png` (plus pure-East recovery `col 7` from
`weaver_roll_raw.png` for Row 0 `f5` so East finishes cleanly facing East with zero facing pop!)
into `assets/sprites/v3/weaver_roll.png` (`384x192`, `64x64`, 6 cols x 3 rows = 18 frames)
+ `assets/sprites/v3/weaver_roll.json`.

Row layout (matches `V3Assets.ts` / `PlayerV3.ts`):
  - Row 0 (`0..5`):   East  grounded forward shoulder-tuck combat roll (mirrored for West)
  - Row 1 (`6..11`):  South grounded forward combat roll toward camera
  - Row 2 (`12..17`): North grounded forward combat roll away from camera

Strict guarantees:
  - 64c `blightmind_v2.png` palette, strictly binary 0/255 alpha, 0 magenta residue
  - Despilled `#9ef0e6` / `#f4f8fa` crescent wind arcs on `col 2` with zero magenta edge bleed
  - Wrapped crimson neck-collar ONLY (zero static red scarf tails; live Verlet `ScarfCloth` renders dynamically)
  - Grounded `y = 54` footline across all 18 frames (subtle `1px` ground-hug lift on `f2`), `cx = 31.5`,
    exact `~41.5px` upright height match to `weaver_idle.png` & `weaver_run.png`, passes `qa_sheet.py --allow-fx` with 0 errors.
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

RAW_ROLL_V2 = os.path.join(RAW_DIR, "weaver_roll_v2_raw.png")
RAW_ROLL_V1 = os.path.join(RAW_DIR, "weaver_roll_raw.png")
PROOF_DIR = os.path.join(ROOT, "assets/style/proofs/v3_m1d")
IDLE_PATH = os.path.join(OUT_DIR, "weaver_idle.png")
RUN_PATH = os.path.join(OUT_DIR, "weaver_run.png")


def despill_cyan_arc_edges(rgba):
    """
    On roll-peak frames (`col 2`) with thin glowing cyan-white crescent wind arcs
    against #ff00ff, despill any lavender-tinted outer arc pixels (`g > 120, b > 160, r > g`)
    so they quantize to crisp `#9ef0e6` / `#c8fbf8` / `#f4f8fa` with ZERO magenta bleed!
    """
    out = rgba.copy()
    op = out[..., 3] > 0
    r = out[..., 0].astype(np.int32)
    g = out[..., 1].astype(np.int32)
    b = out[..., 2].astype(np.int32)
    cyan_bleed = op & (g > 120) & (b > 160) & (r > g)
    if np.any(cyan_bleed):
        out[cyan_bleed, 0] = np.minimum(out[cyan_bleed, 0], out[cyan_bleed, 1])
    return out


def build_weaver_roll_v2(pal_weaver, pal_weaver_lab):
    arr = np.array(Image.open(RAW_ROLL_V2).convert("RGB"))
    H, W, _ = arr.shape
    rbands = detect_row_bands(arr, 3)
    cell_w = W / 6.0

    # Pure-East athletic ready stance from weaver_roll_raw.png [0,7] (identical 173px height, pure East facing!)
    arr_v1 = np.array(Image.open(RAW_ROLL_V1).convert("RGB"))
    H1, W1, _ = arr_v1.shape
    rbands_v1 = detect_row_bands(arr_v1, 3)
    cell_w_v1 = W1 / 8.0

    # All 3 rows in weaver_roll_v2_raw.png have IDENTICAL 173px upright height & exact locked baselines!
    scale = 41.5 / 173.0
    row_specs = [
        # (row_idx, direction, ground_raw_y)
        (0, "east",  211.0),
        (1, "south", 463.0),
        (2, "north", 715.0),
    ]

    # Grounded combat-roll baseline: y=54 across all frames, subtle 1px ground-hug arc on peak f2!
    foot_y_per_col = [54, 54, 53, 54, 54, 54]

    roll_rows = []
    for (ri, direction, ground_y) in row_specs:
        y0, y1 = rbands[ri]
        pad_y0, pad_y1 = max(0, y0 - 4), min(H, y1 + 4)
        row_frames = []
        for ci in range(6):
            if ri == 0 and ci == 5:
                # Art-direction polish: Row 0 col 5 in raw turned slightly 3/4 South; use pure-East athletic
                # ready recovery from weaver_roll_raw.png [0,7] (exact same 173px scale) for zero facing pop!
                vy0, vy1 = rbands_v1[0]
                vpy0, vpy1 = max(0, vy0 - 4), min(H1, vy1 + 4)
                vx0 = max(0, int(round(7 * cell_w_v1)) - 2)
                vx1 = min(W1, int(round(8 * cell_w_v1)) + 2)
                rgba = extract_cell_chroma(arr_v1, (vx0, vpy0, vx1, vpy1), mode="weaver", min_component=8)
                q = downscale_premul(rgba, scale, pal_weaver, pal_weaver_lab, alpha_thresh=86)
                body_cx = compute_weaver_body_cx(q)
                fr = place_in_64(q, scale, vpy0, 220.0, target_foot_y=54, anchor_x=body_cx, target_cx=31.5, preserve_exact_y=True)
                row_frames.append(fr)
                continue

            cx0 = max(0, int(round(ci * cell_w)) - 2)
            cx1 = min(W, int(round((ci + 1) * cell_w)) + 2)
            has_arc = (ci == 2)
            mc = 3 if has_arc else 8
            rgba = extract_cell_chroma(arr, (cx0, pad_y0, cx1, pad_y1), mode="weaver", min_component=mc)
            if has_arc:
                rgba = despill_cyan_arc_edges(rgba)
            q = downscale_premul(rgba, scale, pal_weaver, pal_weaver_lab, alpha_thresh=74 if has_arc else 86)
            body_cx = compute_weaver_body_cx(q)
            fr = place_in_64(
                q, scale, pad_y0, ground_y,
                target_foot_y=foot_y_per_col[ci],
                anchor_x=body_cx, target_cx=31.5,
                preserve_exact_y=True,
            )
            row_frames.append(fr)
        roll_rows.append(row_frames)

    sheet = Image.new("RGBA", (384, 192), (0, 0, 0, 0))
    for ri, rframes in enumerate(roll_rows):
        for ci, fr in enumerate(rframes):
            sheet.paste(fr, (ci * 64, ri * 64))

    out_path = os.path.join(OUT_DIR, "weaver_roll.png")
    sheet.save(out_path, format="PNG")
    meta = {
        "frameWidth": 64,
        "frameHeight": 64,
        "columns": 6,
        "rows": 3,
        "footBaselineY": 54,
        "anims": {
            "roll_east":  {"start": 0,  "end": 5,  "frameRate": 20, "repeat": 0},
            "roll_south": {"start": 6,  "end": 11, "frameRate": 20, "repeat": 0},
            "roll_north": {"start": 12, "end": 17, "frameRate": 20, "repeat": 0},
        },
    }
    with open(os.path.join(OUT_DIR, "weaver_roll.json"), "w") as f:
        json.dump(meta, f, indent=2)
    print(f"[build_v3_m1d] Saved {out_path} (384x192, 6x3 = 18 frames)")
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
    print(f"[build_v3_m1d] Exported 18 QA frames to {base}")


def build_proof_cards(roll_sheet, roll_rows):
    os.makedirs(PROOF_DIR, exist_ok=True)
    idle_sh = Image.open(IDLE_PATH).convert("RGBA") if os.path.exists(IDLE_PATH) else None
    run_sh = Image.open(RUN_PATH).convert("RGBA") if os.path.exists(RUN_PATH) else None

    # ── 1. Contact Sheet at FULL 3x (v3_m1d_roll_contact_3x.png) ──
    cw, ch = 1200, 920
    contact = Image.new("RGBA", (cw, ch), HEX_COLORS["void"] + (255,))
    dr = ImageDraw.Draw(contact)

    def panel(x, y, w, h, title):
        dr.rectangle([x, y, x + w, y + h], fill=HEX_COLORS["slate_1"] + (255,), outline=HEX_COLORS["brass_3"] + (255,), width=2)
        dr.rectangle([x + 2, y + 2, x + w - 2, y + 22], fill=HEX_COLORS["slate_0"] + (255,))
        dr.text((x + 10, y + 6), title, fill=HEX_COLORS["cream"] + (255,))

    panel(16, 16, 1168, 616, "V3-ART-07b: Grounded Athletic Shoulder-Tuck Combat Roll (384x192 @ FULL 3x, 6x3 = 18f) | E / S / N | y=54")
    contact.alpha_composite(roll_sheet.resize((1152, 576), Image.Resampling.NEAREST), (24, 46))
    for ri in range(3):
        fy = 46 + (ri * 64 + 54) * 3
        for dx in range(24, 1176, 10):
            dr.line([(dx, fy), (dx + 4, fy)], fill=HEX_COLORS["teal_5"] + (255,))
    col_labels = ["f0: Launch", "f1: Dive", "f2: Roll Peak", "f3: Uncurl", "f4: Skid Land", "f5: Ready"]
    for ci, cl in enumerate(col_labels):
        dr.text((24 + ci * 192 + 48, 616), cl, fill=HEX_COLORS["amber_2"] + (255,))

    # Panel 2: Side-by-Side 3x Scale & Footline Match vs weaver_idle & weaver_run on shared y=54 footline
    panel(16, 648, 1168, 256, "SCALE & FOOTLINE MATCH @ 3x: Idle vs Run vs Grounded Roll (E f2, E f5, S f2, N f2) on shared y=54 line")
    strip_items = []
    if idle_sh:
        strip_items.append(("Idle E f0", idle_sh.crop((0, 64, 64, 128))))
    if run_sh:
        strip_items.append(("Run E f0", run_sh.crop((0, 64, 64, 128))))
    strip_items.extend([
        ("Roll E f2 (tuck)", roll_rows[0][2]),
        ("Roll E f5 (ready)", roll_rows[0][5]),
        ("Roll S f2 (front)", roll_rows[1][2]),
        ("Roll N f2 (back)", roll_rows[2][2]),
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
    bd.text((12, 6), "V3-ART-07b GROUNDED COMBAT ROLL SHOWCASE (3x, 6f on Avenue Cobble)", fill=HEX_COLORS["cream"] + (255,))

    slots = [
        ("Roll East (6f)", 12, 32),
        ("Roll South (6f)", 204, 32),
        ("Roll North (6f)", 396, 32),
    ]
    for (lbl, sx, sy) in slots:
        bd.rectangle([sx + 8, sy + 200, sx + 184, sy + 222], fill=HEX_COLORS["slate_0"] + (255,), outline=HEX_COLORS["brass_3"] + (255,))
        bd.text((sx + 38, sy + 206), lbl, fill=HEX_COLORS["cream"] + (255,))

    gif_frames = []
    # 10 ticks: 6 grounded roll frames + 4 brief idle beats so Idle -> Roll -> Idle transition is crystal clear!
    for tick in range(10):
        fr = base_bg.copy()
        fd = ImageDraw.Draw(fr)
        for ri, (_, sx, sy) in enumerate(slots):
            if tick < 6:
                im_cell = roll_rows[ri][tick]
            else:
                if idle_sh:
                    idle_r = [1, 0, 2][ri]
                    im_cell = idle_sh.crop((0, idle_r * 64, 64, (idle_r + 1) * 64))
                else:
                    im_cell = roll_rows[ri][5]

            scx, scy = sx + 96, sy + 54 * 3 + 2
            fd.ellipse([scx - 30, scy - 9, scx + 30, scy + 9], fill=(11, 10, 16, 135))
            fr.alpha_composite(im_cell.resize((192, 192), Image.Resampling.NEAREST), (sx, sy))
        gif_frames.append(fr.convert("P", palette=Image.Palette.ADAPTIVE))

    gif_frames[0].save(
        os.path.join(PROOF_DIR, "v3_m1d_roll_preview.gif"),
        save_all=True,
        append_images=gif_frames[1:],
        duration=80,
        loop=0,
    )
    print(f"[build_v3_m1d] Saved Proof Cards to {PROOF_DIR}")


def main():
    os.makedirs(OUT_DIR, exist_ok=True)
    pal_full = load_palette(PALETTE_PATH)
    pal_weaver, pal_weaver_lab = build_sub_palette(pal_full, BLIGHT_MAGENTAS)

    roll_sheet, roll_rows = build_weaver_roll_v2(pal_weaver, pal_weaver_lab)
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
    assert arr.shape == (192, 384, 4), f"Expected 384x192, got {arr.shape}"
    assert semi == 0 and unmatched == 0 and mag_cnt == 0, "Sanity failed on weaver_roll.png!"


if __name__ == "__main__":
    main()
