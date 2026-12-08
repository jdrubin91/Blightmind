#!/usr/bin/env python3
import os
import sys
import shutil
import argparse

sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from pack_sheet import pack_sheet

PLAYER_DIRECTIONS = [
    'south',
    'south-east',
    'east',
    'north-east',
    'north',
    'north-west',
    'west',
    'south-west'
]

def repack_pixellab(source_base, out_dir):
    """
    Repacks PixelLab animations folder structure:
    animations/Breathing_Idle-8b031b82/<direction>/frame_*.png
    animations/Walk-acb557f6/<direction>/frame_*.png
    into Weaver spritesheets with 8 rows ordered by PLAYER_DIRECTIONS.
    """
    os.makedirs(out_dir, exist_ok=True)
    anims_root = os.path.join(source_base, "animations")

    if not os.path.isdir(anims_root):
        raise ValueError(f"Animations directory not found at: {anims_root}")

    subdirs = os.listdir(anims_root)
    idle_dir_name = next((d for d in subdirs if "idle" in d.lower()), None)
    walk_dir_name = next((d for d in subdirs if "walk" in d.lower()), None)

    if not idle_dir_name or not walk_dir_name:
        raise ValueError(f"Could not locate idle and walk folders in {anims_root} (found: {subdirs})")

    idle_path = os.path.join(anims_root, idle_dir_name)
    walk_path = os.path.join(anims_root, walk_dir_name)

    row_order_str = ",".join(PLAYER_DIRECTIONS)

    # 1. Pack Idle
    idle_out_png = os.path.join(out_dir, "weaver_idle.png")
    idle_out_json = os.path.join(out_dir, "weaver_idle.json")
    print(f"[repack_pixellab] Packing Weaver idle frames from {idle_path}...")
    pack_sheet(idle_path, idle_out_png, out_json=idle_out_json, row_order=row_order_str, fps=4)

    # 2. Pack Walk
    walk_out_png = os.path.join(out_dir, "weaver_walk.png")
    walk_out_json = os.path.join(out_dir, "weaver_walk.json")
    print(f"[repack_pixellab] Packing Weaver walk frames from {walk_path}...")
    pack_sheet(walk_path, walk_out_png, out_json=walk_out_json, row_order=row_order_str, fps=8)

    print(f"[repack_pixellab] Complete! Weaver sheets written to {out_dir}")

def main():
    parser = argparse.ArgumentParser(description="Repack PixelLab source frames into unified Weaver spritesheets.")
    parser.add_argument("--src", default="assets/sprites/A_child_with_a_flowing_scarf_and_tattered_clothing/A_child_with_a_flowing_scarf_and_tattered_clothing",
                        help="Base path to PixelLab unpacked asset folder.")
    parser.add_argument("--out-dir", default="assets/sprites/weaver",
                        help="Output directory for weaver_idle.png and weaver_walk.png.")

    args = parser.parse_args()
    repack_pixellab(args.src, args.out_dir)

if __name__ == '__main__':
    main()
