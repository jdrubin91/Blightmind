#!/usr/bin/env python3
import os
import re
import json
import argparse
from PIL import Image

def natural_sort_key(s):
    return [int(text) if text.isdigit() else text.lower() for text in re.split(r'(\d+)', s)]

def pack_sheet(frames_dir, out_png, out_json=None, row_order=None, fps=8):
    """
    Packs directories of frames DIR/<row_name>/frame_*.png into a single spritesheet.
    """
    if row_order:
        row_names = [r.strip() for r in row_order.split(",") if r.strip()]
    else:
        row_names = sorted([d for d in os.listdir(frames_dir) if os.path.isdir(os.path.join(frames_dir, d))], key=natural_sort_key)

    if not row_names:
        raise ValueError(f"No row subdirectories found in {frames_dir}")

    rows_data = []
    frame_width = None
    frame_height = None
    max_cols = 0

    for r_name in row_names:
        r_dir = os.path.join(frames_dir, r_name)
        if not os.path.isdir(r_dir):
            continue

        frame_files = sorted([f for f in os.listdir(r_dir) if f.lower().endswith(('.png', '.webp'))], key=natural_sort_key)
        if not frame_files:
            continue

        frames = []
        for fn in frame_files:
            fp = os.path.join(r_dir, fn)
            img = Image.open(fp).convert('RGBA')
            if frame_width is None:
                frame_width, frame_height = img.size
            elif img.size != (frame_width, frame_height):
                raise ValueError(f"Inconsistent frame size in {fp}: {img.size} vs expected {(frame_width, frame_height)}")
            frames.append(img)

        max_cols = max(max_cols, len(frames))
        rows_data.append((r_name, frames))

    if not rows_data or frame_width is None or frame_height is None:
        raise ValueError(f"No frames to pack in {frames_dir}")

    sheet_w = max_cols * frame_width
    sheet_h = len(rows_data) * frame_height
    sheet = Image.new('RGBA', (sheet_w, sheet_h), (0, 0, 0, 0))

    anims_def = {}

    for row_idx, (r_name, frames) in enumerate(rows_data):
        y = row_idx * frame_height
        for col_idx, f_img in enumerate(frames):
            x = col_idx * frame_width
            sheet.paste(f_img, (x, y), f_img)

        start_frame = row_idx * max_cols
        end_frame = start_frame + len(frames) - 1
        anims_def[r_name] = {
            "start": start_frame,
            "end": end_frame,
            "frameRate": fps,
            "repeat": -1
        }

    os.makedirs(os.path.dirname(os.path.abspath(out_png)), exist_ok=True)
    sheet.save(out_png, format="PNG")
    print(f"[pack_sheet] Saved spritesheet: {out_png} ({sheet_w}x{sheet_h}, {len(rows_data)} rows x {max_cols} cols)")

    if out_json is None:
        out_json = os.path.splitext(out_png)[0] + ".json"

    metadata = {
        "frameWidth": frame_width,
        "frameHeight": frame_height,
        "totalRows": len(rows_data),
        "totalCols": max_cols,
        "rows": [r_name for r_name, _ in rows_data],
        "anims": anims_def
    }

    with open(out_json, "w") as jf:
        json.dump(metadata, jf, indent=2)

    print(f"[pack_sheet] Saved metadata: {out_json}")

def main():
    parser = argparse.ArgumentParser(description="Pack frame directory tree into a single Phaser-ready spritesheet PNG and JSON.")
    parser.add_argument("--in-dir", required=True, help="Directory containing row subdirectories of frame_*.png.")
    parser.add_argument("--out-png", required=True, help="Output PNG path.")
    parser.add_argument("--out-json", default=None, help="Output JSON path (defaults to same base name as out-png).")
    parser.add_argument("--rows", default=None, help="Comma-separated explicit row order.")
    parser.add_argument("--fps", type=int, default=8, help="Animation playback FPS in generated JSON.")

    args = parser.parse_args()
    pack_sheet(args.in_dir, args.out_png, out_json=args.out_json, row_order=args.rows, fps=args.fps)

if __name__ == '__main__':
    main()
