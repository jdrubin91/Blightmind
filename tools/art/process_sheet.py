#!/usr/bin/env python3
import os
import sys
import argparse
import numpy as np
from PIL import Image

sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from remove_background import remove_background, parse_hex_color

def find_gutters(transparency_mask_1d, expected_splits):
    """
    Finds split cutlines between frames along an axis using transparent bands.
    transparency_mask_1d is boolean (True where the entire row or column is transparent).
    Falls back to even splitting if gutters are not clearly defined.
    """
    length = len(transparency_mask_1d)
    even_width = length / expected_splits

    if expected_splits == 1:
        return [0, length]

    # Find contiguous bands of transparent pixels
    bands = []
    in_band = False
    start = 0

    for i, is_trans in enumerate(transparency_mask_1d):
        if is_trans and not in_band:
            in_band = True
            start = i
        elif not is_trans and in_band:
            in_band = False
            bands.append((start, i))
    if in_band:
        bands.append((start, length))

    # We expect split points roughly at i * even_width
    cutlines = [0]
    for split_idx in range(1, expected_splits):
        target_pos = split_idx * even_width
        best_cut = None
        min_dist = float('inf')

        for b_start, b_end in bands:
            mid = (b_start + b_end) / 2
            dist = abs(mid - target_pos)
            # Must be reasonably close to expected cell division (within 35%)
            if dist < even_width * 0.35 and dist < min_dist:
                min_dist = dist
                best_cut = int(round(mid))

        if best_cut is None:
            # Fallback to even split
            best_cut = int(round(target_pos))

        cutlines.append(best_cut)

    cutlines.append(length)
    return cutlines

def split_grid(img, cols, rows, inset=0):
    """
    Splits transparent RGBA image into rows x cols cell images using gutter detection.
    Optional inset (pixels) trims borders from each cell to discard grid lines.
    """
    w, h = img.size
    arr = np.array(img)
    alpha = arr[..., 3]

    # Fully transparent columns and rows
    col_transparent = np.all(alpha == 0, axis=0)
    row_transparent = np.all(alpha == 0, axis=1)

    x_cuts = find_gutters(col_transparent, cols)
    y_cuts = find_gutters(row_transparent, rows)

    cells = []
    for r in range(rows):
        row_cells = []
        y0, y1 = y_cuts[r], y_cuts[r + 1]
        for c in range(cols):
            x0, x1 = x_cuts[c], x_cuts[c + 1]
            if inset > 0:
                cx0 = min(x0 + inset, x1)
                cx1 = max(x1 - inset, cx0)
                cy0 = min(y0 + inset, y1)
                cy1 = max(y1 - inset, cy0)
                cell = img.crop((cx0, cy0, cx1, cy1))
            else:
                cell = img.crop((x0, y0, x1, y1))
            row_cells.append(cell)
        cells.append(row_cells)

    return cells

def get_alpha_bbox(cell_img):
    """Returns (x0, y0, x1, y1) bounding box of pixels with alpha > 0, or None."""
    arr = np.array(cell_img)
    alpha = arr[..., 3]
    nonzero = np.argwhere(alpha > 0)
    if len(nonzero) == 0:
        return None
    y0, x0 = nonzero.min(axis=0)
    y1, x1 = nonzero.max(axis=0) + 1
    return (int(x0), int(y0), int(x1), int(y1))

def process_sheet(input_file, cols, rows, target_frame_size, baseline_y, out_dir,
                  bg_hex="ff00ff", pad=2, row_names=None, inset=0):
    os.makedirs(out_dir, exist_ok=True)
    bg_color = parse_hex_color(bg_hex)

    with Image.open(input_file) as raw_img:
        print(f"[process_sheet] Removing background {bg_color} from {input_file} ({raw_img.size})...")
        clean_img, _, _ = remove_background(
            raw_img,
            tolerance=60.0,
            bg_color=bg_color,
            use_flood_fill=False,
            margin=0,
            do_despill=True
        )

    grid = split_grid(clean_img, cols, rows, inset=inset)
    max_w = 0
    max_h = 0
    bboxes = []

    # Calculate bboxes for all cells
    for r in range(rows):
        row_bboxes = []
        for c in range(cols):
            bbox = get_alpha_bbox(grid[r][c])
            row_bboxes.append(bbox)
            if bbox:
                bw = bbox[2] - bbox[0]
                bh = bbox[3] - bbox[1]
                if bw > max_w: max_w = bw
                if bh > max_h: max_h = bh
        bboxes.append(row_bboxes)

    available_w = target_frame_size - (pad * 2)
    available_h = baseline_y - pad

    scale = 1.0
    if max_w > 0 and max_h > 0:
        scale_w = available_w / max_w
        scale_h = available_h / max_h
        scale = min(1.0, min(scale_w, scale_h))

    print(f"[process_sheet] Max sprite bbox: {max_w}x{max_h}, target area: {available_w}x{available_h}. Uniform scale: {scale:.4f}")

    if row_names is None or len(row_names) != rows:
        row_names = [f"row_{r:02d}" for r in range(rows)]

    for r in range(rows):
        row_dir = os.path.join(out_dir, row_names[r])
        os.makedirs(row_dir, exist_ok=True)

        for c in range(cols):
            cell = grid[r][c]
            bbox = bboxes[r][c]

            out_frame = Image.new('RGBA', (target_frame_size, target_frame_size), (0, 0, 0, 0))

            if bbox is not None:
                cropped = cell.crop(bbox)
                cw, ch = cropped.size
                if scale != 1.0:
                    new_w = max(1, int(round(cw * scale)))
                    new_h = max(1, int(round(ch * scale)))
                    cropped = cropped.resize((new_w, new_h), Image.Resampling.NEAREST)

                fw, fh = cropped.size
                # Center horizontally, place bottom at baseline_y
                paste_x = (target_frame_size - fw) // 2
                paste_y = baseline_y - fh

                out_frame.paste(cropped, (paste_x, paste_y), cropped)

            out_path = os.path.join(row_dir, f"frame_{c:03d}.png")
            out_frame.save(out_path, format="PNG")

    print(f"[process_sheet] Complete. Output saved to {out_dir}/ ({rows} rows x {cols} frames).")

def main():
    parser = argparse.ArgumentParser(description="Process raw sprite sheet grid into normalized Phaser-ready frame folders.")
    parser.add_argument("--in", dest="input_file", required=True, help="Raw sprite sheet image.")
    parser.add_argument("--cols", type=int, required=True, help="Number of columns.")
    parser.add_argument("--rows", type=int, required=True, help="Number of rows.")
    parser.add_argument("--frame", type=int, default=64, help="Target frame square dimension (default 64).")
    parser.add_argument("--baseline", type=int, default=58, help="Y coordinate for feet baseline (default 58).")
    parser.add_argument("--out-dir", required=True, help="Output directory.")
    parser.add_argument("--bg", default="ff00ff", help="Background hex color (default ff00ff).")
    parser.add_argument("--pad", type=int, default=2, help="Padding in pixels from frame borders (default 2).")
    parser.add_argument("--inset", type=int, default=0, help="Inset border padding in pixels to discard grid lines (default 0).")
    parser.add_argument("--names", default=None, help="Comma-separated row directory names.")

    args = parser.parse_args()
    names = args.names.split(",") if args.names else None

    process_sheet(
        args.input_file,
        args.cols,
        args.rows,
        args.frame,
        args.baseline,
        args.out_dir,
        bg_hex=args.bg,
        pad=args.pad,
        row_names=names,
        inset=args.inset
    )

if __name__ == '__main__':
    main()
