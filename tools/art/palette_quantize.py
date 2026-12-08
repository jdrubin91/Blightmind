#!/usr/bin/env python3
import os
import argparse
import numpy as np
from PIL import Image

def srgb_to_xyz(rgb):
    """Convert sRGB array in [0, 255] to XYZ."""
    rgb = rgb.astype(np.float64) / 255.0
    # Linearize sRGB
    mask = rgb > 0.04045
    rgb[mask] = ((rgb[mask] + 0.055) / 1.055) ** 2.4
    rgb[~mask] = rgb[~mask] / 12.92

    # Conversion matrix sRGB -> XYZ (D65)
    r = rgb[..., 0]
    g = rgb[..., 1]
    b = rgb[..., 2]

    x = r * 0.4124564 + g * 0.3575761 + b * 0.1804375
    y = r * 0.2126729 + g * 0.7151522 + b * 0.0721750
    z = r * 0.0193339 + g * 0.1191920 + b * 0.9503041

    return np.stack([x, y, z], axis=-1)

def xyz_to_lab(xyz):
    """Convert XYZ array to CIELab using D65 white point."""
    # D65 reference white
    xn, yn, zn = 0.95047, 1.00000, 1.08883

    x = xyz[..., 0] / xn
    y = xyz[..., 1] / yn
    z = xyz[..., 2] / zn

    delta = 6.0 / 29.0
    def f(t):
        mask = t > (delta ** 3)
        res = np.zeros_like(t)
        res[mask] = t[mask] ** (1.0 / 3.0)
        res[~mask] = t[~mask] / (3.0 * delta ** 2) + (4.0 / 29.0)
        return res

    fx = f(x)
    fy = f(y)
    fz = f(z)

    L = 116.0 * fy - 16.0
    a = 500.0 * (fx - fy)
    b = 200.0 * (fy - fz)

    return np.stack([L, a, b], axis=-1)

def rgb_to_lab(rgb):
    return xyz_to_lab(srgb_to_xyz(rgb))

def load_palette(palette_path):
    with Image.open(palette_path) as p_img:
        p_img = p_img.convert('RGB')
        arr = np.array(p_img)
        # Unique RGB colors
        flat = arr.reshape(-1, 3)
        unique_colors = np.unique(flat, axis=0)
        return unique_colors

def quantize_image(img, palette_rgb, palette_lab, max_colors=None):
    if img.mode != 'RGBA':
        img = img.convert('RGBA')

    arr = np.array(img)
    h, w, _ = arr.shape
    alpha = arr[..., 3]
    rgb = arr[..., :3]

    # Mask of opaque pixels (threshold at 128)
    opaque_mask = alpha >= 128
    if not np.any(opaque_mask):
        return Image.fromarray(np.zeros((h, w, 4), dtype=np.uint8))

    opaque_rgb = rgb[opaque_mask]
    opaque_lab = rgb_to_lab(opaque_rgb)

    # Compute Euclidean distance in Lab space: [N, 1, 3] vs [1, K, 3]
    # Chunking to avoid massive memory if large image
    chunk_size = 4096
    nearest_indices = np.empty(len(opaque_rgb), dtype=np.int64)

    for i in range(0, len(opaque_rgb), chunk_size):
        chunk_lab = opaque_lab[i:i + chunk_size]
        diff = chunk_lab[:, None, :] - palette_lab[None, :, :]
        dist_sq = np.sum(diff ** 2, axis=-1)
        nearest_indices[i:i + chunk_size] = np.argmin(dist_sq, axis=1)

    # If max_colors is specified, find top max_colors and remap to only those
    if max_colors is not None and max_colors < len(palette_rgb):
        counts = np.bincount(nearest_indices, minlength=len(palette_rgb))
        top_color_indices = np.argsort(counts)[::-1][:max_colors]
        restricted_lab = palette_lab[top_color_indices]

        # Reassign to closest among top colors
        for i in range(0, len(opaque_rgb), chunk_size):
            chunk_lab = opaque_lab[i:i + chunk_size]
            diff = chunk_lab[:, None, :] - restricted_lab[None, :, :]
            dist_sq = np.sum(diff ** 2, axis=-1)
            best_sub = np.argmin(dist_sq, axis=1)
            nearest_indices[i:i + chunk_size] = top_color_indices[best_sub]

    out_arr = np.zeros((h, w, 4), dtype=np.uint8)
    out_arr[opaque_mask, :3] = palette_rgb[nearest_indices]
    out_arr[opaque_mask, 3] = 255

    return Image.fromarray(out_arr)

def process_path(target_path, palette_path, max_colors=None, out_dir=None):
    palette_rgb = load_palette(palette_path)
    palette_lab = rgb_to_lab(palette_rgb)

    if os.path.isdir(target_path):
        files = []
        for root, _, filenames in os.walk(target_path):
            for fn in filenames:
                if fn.lower().endswith(('.png', '.webp')):
                    files.append(os.path.join(root, fn))
    else:
        files = [target_path]

    for file_path in files:
        try:
            with Image.open(file_path) as img:
                quantized = quantize_image(img, palette_rgb, palette_lab, max_colors=max_colors)
                save_path = file_path
                if out_dir:
                    rel = os.path.relpath(file_path, target_path if os.path.isdir(target_path) else os.path.dirname(target_path))
                    save_path = os.path.join(out_dir, rel)
                    os.makedirs(os.path.dirname(save_path), exist_ok=True)
                quantized.save(save_path, format="PNG")
                print(f"[palette_quantize] Processed: {save_path}")
        except Exception as e:
            print(f"[palette_quantize] Error processing {file_path}: {e}")

def main():
    parser = argparse.ArgumentParser(description="Quantize sprite pixels onto the Blightmind 32-color palette.")
    parser.add_argument("--in", dest="input_path", required=True, help="Input image file or directory.")
    parser.add_argument("--palette", default="assets/palette/blightmind.png", help="Path to 32-color palette PNG.")
    parser.add_argument("--max-colors", type=int, default=None, help="Cap to top N palette colors per sprite.")
    parser.add_argument("--out-dir", default=None, help="Output directory. If omitted, quantizes in-place.")

    args = parser.parse_args()
    process_path(args.input_path, args.palette, max_colors=args.max_colors, out_dir=args.out_dir)

if __name__ == '__main__':
    main()
