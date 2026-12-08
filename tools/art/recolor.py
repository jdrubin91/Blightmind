#!/usr/bin/env python3
import os
import argparse
import numpy as np
from PIL import Image

def hex_to_rgb(h):
    h = h.lstrip('#')
    return tuple(int(h[i:i+2], 16) for i in (0, 2, 4))

def recolor_image(img, color_map):
    """
    Replaces exact RGB colors according to color_map: dict[(r,g,b) -> (r,g,b)].
    """
    arr = np.array(img.convert('RGBA'))
    for src_rgb, dst_rgb in color_map.items():
        match = (arr[..., 0] == src_rgb[0]) & (arr[..., 1] == src_rgb[1]) & (arr[..., 2] == src_rgb[2]) & (arr[..., 3] > 0)
        arr[match, :3] = dst_rgb
    return Image.fromarray(arr)

def recolor_path(input_path, out_dir, color_map):
    if os.path.isdir(input_path):
        files = []
        for root, _, filenames in os.walk(input_path):
            for fn in filenames:
                if fn.lower().endswith(('.png', '.webp')):
                    files.append(os.path.join(root, fn))
    else:
        files = [input_path]

    for fp in files:
        with Image.open(fp) as img:
            out_img = recolor_image(img, color_map)
            if out_dir:
                rel = os.path.relpath(fp, input_path if os.path.isdir(input_path) else os.path.dirname(input_path))
                save_path = os.path.join(out_dir, rel)
                os.makedirs(os.path.dirname(save_path), exist_ok=True)
            else:
                save_path = fp
            out_img.save(save_path, format="PNG")
            print(f"[recolor] Saved: {save_path}")

def main():
    parser = argparse.ArgumentParser(description="Palette swap sprite colors according to mapping.")
    parser.add_argument("--in", dest="input_path", required=True, help="Input sprite or directory.")
    parser.add_argument("--out-dir", default=None, help="Output directory.")
    parser.add_argument("--map", required=True, help="Comma-separated color pairs, e.g. '#c4343a:#9a3bb0,#ff5a4f:#c95ad6'.")

    args = parser.parse_args()
    color_map = {}
    for pair in args.map.split(","):
        if ":" in pair:
            src, dst = pair.split(":")
            color_map[hex_to_rgb(src.strip())] = hex_to_rgb(dst.strip())

    recolor_path(args.input_path, args.out_dir, color_map)

if __name__ == '__main__':
    main()
