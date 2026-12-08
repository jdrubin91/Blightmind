#!/usr/bin/env python3
import os
import re
import argparse
from PIL import Image, ImageDraw, ImageFont

def natural_sort_key(s):
    return [int(text) if text.isdigit() else text.lower() for text in re.split(r'(\d+)', s)]

def make_preview(frames_dir, out_dir=None, zoom=4, fps=8):
    if out_dir is None:
        out_dir = os.path.join(frames_dir, "preview")
    os.makedirs(out_dir, exist_ok=True)

    row_dirs = sorted([d for d in os.listdir(frames_dir) if os.path.isdir(os.path.join(frames_dir, d)) and d != "preview"], key=natural_sort_key)
    if not row_dirs:
        raise ValueError(f"No row directories found in {frames_dir}")

    rows_data = []
    frame_w = None
    frame_h = None
    max_cols = 0

    for r_name in row_dirs:
        r_path = os.path.join(frames_dir, r_name)
        frame_files = sorted([f for f in os.listdir(r_path) if f.lower().endswith(('.png', '.webp'))], key=natural_sort_key)
        if not frame_files:
            continue

        frames = []
        for fn in frame_files:
            img = Image.open(os.path.join(r_path, fn)).convert('RGBA')
            if frame_w is None:
                frame_w, frame_h = img.size
            frames.append(img)

        max_cols = max(max_cols, len(frames))
        rows_data.append((r_name, frames))

    # 1. Generate Contact Sheet at x4 zoom
    cell_w = frame_w * zoom
    cell_h = frame_h * zoom
    label_h = 24
    contact_w = max_cols * cell_w
    contact_h = len(rows_data) * (cell_h + label_h)

    contact = Image.new('RGBA', (contact_w, contact_h), (18, 12, 24, 255))
    draw = ImageDraw.Draw(contact)

    for r_idx, (r_name, frames) in enumerate(rows_data):
        y_offset = r_idx * (cell_h + label_h)
        draw.text((8, y_offset + 4), f"{r_name} ({len(frames)} frames)", fill=(226, 215, 197))

        for c_idx, f_img in enumerate(frames):
            x_offset = c_idx * cell_w
            scaled_frame = f_img.resize((cell_w, cell_h), Image.Resampling.NEAREST)
            # Checkerboard background under transparent frame
            for cy in range(0, cell_h, 16):
                for cx in range(0, cell_w, 16):
                    c_col = (30, 24, 38) if (cx // 16 + cy // 16) % 2 == 0 else (46, 38, 54)
                    draw.rectangle([x_offset + cx, y_offset + label_h + cy, x_offset + cx + 15, y_offset + label_h + cy + 15], fill=c_col)

            contact.paste(scaled_frame, (x_offset, y_offset + label_h), scaled_frame)
            # Frame index badge
            draw.text((x_offset + 4, y_offset + label_h + 4), str(c_idx), fill=(255, 255, 255, 180))

    contact_path = os.path.join(out_dir, "contact.png")
    contact.save(contact_path)
    print(f"[make_preview] Saved contact sheet: {contact_path}")

    # 2. Generate animated GIFs per row
    duration_ms = int(1000 / fps)
    for r_name, frames in rows_data:
        if len(frames) <= 1:
            continue
        gif_frames = [f.resize((cell_w, cell_h), Image.Resampling.NEAREST) for f in frames]
        gif_path = os.path.join(out_dir, f"{r_name}.gif")
        gif_frames[0].save(
            gif_path,
            save_all=True,
            append_images=gif_frames[1:],
            duration=duration_ms,
            loop=0,
            disposal=2
        )
        print(f"[make_preview] Saved animation: {gif_path}")

def main():
    parser = argparse.ArgumentParser(description="Create contact sheet preview and animation GIFs.")
    parser.add_argument("--dir", required=True, help="Directory containing row frame subdirectories.")
    parser.add_argument("--out-dir", default=None, help="Output directory for previews (default: <dir>/preview).")
    parser.add_argument("--zoom", type=int, default=4, help="Zoom scale factor for contact sheet (default 4).")
    parser.add_argument("--fps", type=int, default=8, help="Animation playback FPS for GIFs (default 8).")

    args = parser.parse_args()
    make_preview(args.dir, out_dir=args.out_dir, zoom=args.zoom, fps=args.fps)

if __name__ == '__main__':
    main()
