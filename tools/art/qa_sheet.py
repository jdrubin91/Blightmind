#!/usr/bin/env python3
import os
import sys
import re
import argparse
import numpy as np
from PIL import Image

sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from palette_quantize import load_palette

def natural_sort_key(s):
    return [int(text) if text.isdigit() else text.lower() for text in re.split(r'(\d+)', s)]

def check_frame(img, allowed_palette_rgb=None):
    """
    Runs QA checks on a single frame image.
    Returns (errors: list[str], bbox: tuple, centroid_x: float).
    """
    arr = np.array(img.convert('RGBA'))
    h, w, _ = arr.shape
    alpha = arr[..., 3]
    rgb = arr[..., :3]

    errors = []

    # 1. Semi-transparency check (0 < alpha < 255)
    semi_transparent = np.any((alpha > 0) & (alpha < 255))
    if semi_transparent:
        errors.append("Contains semi-transparent pixels (must be strictly 0 or 255)")

    # 2. Magenta residue check (r > 200, g < 80, b > 200 with alpha > 0)
    magenta_mask = (alpha > 0) & (rgb[..., 0] > 200) & (rgb[..., 1] < 80) & (rgb[..., 2] > 200)
    magenta_count = np.sum(magenta_mask)
    if magenta_count > 0:
        errors.append(f"Contains {magenta_count} magenta residue pixels")

    # 3. Empty frame check
    opaque = alpha > 0
    if not np.any(opaque):
        errors.append("Frame is completely empty")
        return errors, None, 0.0

    # 4. Touching cell edge check
    touches_edge = np.any(alpha[0, :] > 0) or np.any(alpha[h - 1, :] > 0) or np.any(alpha[:, 0] > 0) or np.any(alpha[:, w - 1] > 0)
    if touches_edge:
        errors.append("Sprite pixels touch cell boundary (missing padding)")

    # Compute bounding box and centroid
    y_indices, x_indices = np.where(opaque)
    bbox = (int(x_indices.min()), int(y_indices.min()), int(x_indices.max() + 1), int(y_indices.max() + 1))
    centroid_x = float(np.mean(x_indices))

    # 5. Palette check
    if allowed_palette_rgb is not None:
        opaque_rgb = rgb[opaque]
        # Check if all unique colors exist in palette
        unique_colors = np.unique(opaque_rgb, axis=0)
        # Match against palette
        matches = np.all(unique_colors[:, None, :] == allowed_palette_rgb[None, :, :], axis=-1)
        unmatched = np.sum(~np.any(matches, axis=1))
        if unmatched > 0:
            errors.append(f"{unmatched} colors outside allowed palette")

    return errors, bbox, centroid_x

def qa_sheet(frames_dir, palette_path=None, max_height_variance=0.15, allow_fx=False):
    allowed_palette_rgb = load_palette(palette_path) if palette_path and os.path.exists(palette_path) else None

    row_dirs = sorted([d for d in os.listdir(frames_dir) if os.path.isdir(os.path.join(frames_dir, d))], key=natural_sort_key)
    if not row_dirs:
        print(f"[qa_sheet] Error: No row directories in {frames_dir}")
        return False

    all_passed = True
    print(f"\n=== QA SHEET INSPECTION: {frames_dir} ===")
    print(f"{'Row':<16} | {'Frame':<10} | {'BBox (W x H)':<14} | {'Centroid X':<10} | {'Status'}")
    print("-" * 75)

    for r_name in row_dirs:
        r_path = os.path.join(frames_dir, r_name)
        frame_files = sorted([f for f in os.listdir(r_path) if f.lower().endswith(('.png', '.webp'))], key=natural_sort_key)

        heights = []
        centroids = []

        for fn in frame_files:
            fp = os.path.join(r_path, fn)
            with Image.open(fp) as img:
                errors, bbox, cx = check_frame(img, allowed_palette_rgb=allowed_palette_rgb)

            status = "PASS"
            bbox_str = "None"
            if bbox:
                bw = bbox[2] - bbox[0]
                bh = bbox[3] - bbox[1]
                bbox_str = f"{bw} x {bh}"
                heights.append(bh)
                centroids.append(cx)

            if errors:
                all_passed = False
                status = f"FAIL: {'; '.join(errors)}"

            print(f"{r_name:<16} | {fn:<10} | {bbox_str:<14} | {cx:<10.1f} | {status}")

        # Check height variance within row (> 15%) unless VFX animation (e.g. expanding shockwave)
        if not allow_fx and heights and len(heights) > 1:
            min_h = min(heights)
            max_h = max(heights)
            if min_h > 0 and (max_h - min_h) / min_h > max_height_variance:
                all_passed = False
                print(f"  [!] {r_name}: Height variance exceeds {int(max_height_variance*100)}% (min: {min_h}, max: {max_h})")

        # Check centroid jitter within row (> 3 px)
        if centroids and len(centroids) > 1:
            mean_cx = np.mean(centroids)
            max_jitter = max(abs(c - mean_cx) for c in centroids)
            if max_jitter > 3.0:
                all_passed = False
                print(f"  [!] {r_name}: Horizontal centroid jitter > 3px (max offset: {max_jitter:.2f}px)")

    print("-" * 75)
    if all_passed:
        print("[qa_sheet] RESULT: ALL CHECKS PASSED (Ready for production)\n")
        return True
    else:
        print("[qa_sheet] RESULT: FAILED CHECKS (Review errors above)\n")
        return False

def main():
    parser = argparse.ArgumentParser(description="Automated sprite QA inspection tool.")
    parser.add_argument("--dir", required=True, help="Directory containing row subdirectories of frames.")
    parser.add_argument("--palette", default="assets/palette/blightmind.png", help="Path to allowed palette PNG.")
    parser.add_argument("--max-height-variance", type=float, default=0.15, help="Maximum height variance ratio (default 0.15).")
    parser.add_argument("--allow-fx", action="store_true", help="Disable per-row height-variance check for FX animations.")

    args = parser.parse_args()
    success = qa_sheet(args.dir, palette_path=args.palette, max_height_variance=args.max_height_variance, allow_fx=args.allow_fx)
    sys.exit(0 if success else 1)

if __name__ == '__main__':
    main()
