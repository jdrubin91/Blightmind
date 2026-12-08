#!/usr/bin/env python3
import os
import argparse
from PIL import Image

MIRROR_MAP = {
    'west': 'east',
    'south-west': 'south-east',
    'north-west': 'north-east'
}

def mirror_rows(frames_dir):
    """
    Generates missing directions by horizontally flipping counterpart rows:
    west = flip(east)
    south-west = flip(south-east)
    north-west = flip(north-east)
    """
    for target_dir, source_dir in MIRROR_MAP.items():
        src_path = os.path.join(frames_dir, source_dir)
        dst_path = os.path.join(frames_dir, target_dir)

        if not os.path.isdir(src_path):
            print(f"[mirror_rows] Source row '{source_dir}' not found, skipping '{target_dir}'.")
            continue

        os.makedirs(dst_path, exist_ok=True)
        frame_files = sorted([f for f in os.listdir(src_path) if f.lower().endswith(('.png', '.webp'))])

        for fn in frame_files:
            src_file = os.path.join(src_path, fn)
            dst_file = os.path.join(dst_path, fn)
            with Image.open(src_file) as img:
                flipped = img.transpose(Image.Transpose.FLIP_LEFT_RIGHT)
                flipped.save(dst_file, format="PNG")

        print(f"[mirror_rows] Mirrored {len(frame_files)} frames from {source_dir} -> {target_dir}")

def main():
    parser = argparse.ArgumentParser(description="Mirror 5-direction animation rows to generate full 8 directions.")
    parser.add_argument("--dir", required=True, help="Directory containing row subdirectories of frames.")

    args = parser.parse_args()
    mirror_rows(args.dir)

if __name__ == '__main__':
    main()
