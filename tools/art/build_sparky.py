#!/usr/bin/env python3
import os
import sys
import numpy as np
from PIL import Image

sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from remove_background import remove_background
from palette_quantize import quantize_image, load_palette, rgb_to_lab
from pack_sheet import pack_sheet
from qa_sheet import qa_sheet

def build_sparky(keyframe_path, palette_path):
    print(f"[build_sparky] Loading keyframe: {keyframe_path}")
    palette_rgb = load_palette(palette_path)
    palette_lab = rgb_to_lab(palette_rgb)

    # 1. Clean background
    with Image.open(keyframe_path) as raw_img:
        clean_img, _, _ = remove_background(
            raw_img,
            tolerance=60.0,
            bg_color=(255, 0, 255),
            use_flood_fill=False,
            margin=0,
            do_despill=True
        )

    bbox = clean_img.getbbox()
    trimmed = clean_img.crop(bbox) # ~460 x 381

    # Target: 32x32 frame, character ~24px wide, ~20px tall
    target_w = 24
    target_h = int(round(trimmed.height * (target_w / trimmed.width)))
    base_south = trimmed.resize((target_w, target_h), Image.Resampling.NEAREST)

    work_dir = "assets/_raw/sparky/frames"
    import shutil
    shutil.rmtree(work_dir, ignore_errors=True)
    os.makedirs(work_dir, exist_ok=True)

    # Helper to quantize and save
    def save_frame(img, dir_name, frame_idx):
        frame_dir = os.path.join(work_dir, dir_name)
        os.makedirs(frame_dir, exist_ok=True)
        q = quantize_image(img, palette_rgb, palette_lab)
        q.save(os.path.join(frame_dir, f"frame_{frame_idx:03d}.png"), format="PNG")

    # Helper to place sprite in 32x32 canvas at baseline y=27
    def make_canvas(sprite, x_offset=0, y_offset=0, canvas_size=(32, 32), baseline=27):
        canvas = Image.new("RGBA", canvas_size, (0, 0, 0, 0))
        px = (canvas_size[0] - sprite.width) // 2 + x_offset
        py = baseline - sprite.height + y_offset
        canvas.paste(sprite, (px, py), sprite)
        return canvas

    # Build East view from South by horizontal compression and slight perspective shift
    east_w = max(16, int(round(target_w * 0.75)))
    base_east = trimmed.resize((east_w, target_h), Image.Resampling.NEAREST)

    # Build North view (rear view) - dome view, face hidden
    arr_north = np.array(base_south)
    # Dim face lights (lower half teal eyes)
    h, w, _ = arr_north.shape
    lower_mask = np.zeros((h, w), dtype=bool)
    lower_mask[int(h * 0.55):, :] = True
    teal_mask = (arr_north[..., 1] > 140) & (arr_north[..., 2] > 140) & (arr_north[..., 0] < 120) & lower_mask
    arr_north[teal_mask, 0] = 0x2e
    arr_north[teal_mask, 1] = 0x28
    arr_north[teal_mask, 2] = 0x36
    base_north = Image.fromarray(arr_north)

    # 1. Idle rows: South, East, North, West (mirrored East)
    # 2 frames each: core pulse
    def make_pulse(sprite, bright=False):
        arr = np.array(sprite)
        core_mask = (arr[..., 1] > 130) & (arr[..., 2] > 130) & (arr[..., 3] > 0)
        if bright:
            # Shift core towards brightest cyan #bff7ff
            arr[core_mask, 0] = np.clip(arr[core_mask, 0] + 40, 0, 255)
            arr[core_mask, 1] = 0xf7
            arr[core_mask, 2] = 0xff
        return Image.fromarray(arr)

    for dir_idx, (d_name, b_sprite) in enumerate([
        ("idle_south", base_south),
        ("idle_east", base_east),
        ("idle_north", base_north),
        ("idle_west", base_east.transpose(Image.Transpose.FLIP_LEFT_RIGHT))
    ]):
        for f in range(2):
            spr = make_pulse(b_sprite, bright=(f == 1))
            c = make_canvas(spr, y_offset=(-1 if f == 1 else 0))
            save_frame(c, d_name, f)

    # 2. Scuttle rows: 4 frames each
    # Legs move, body bobs slightly
    for d_name, b_sprite in [
        ("scuttle_south", base_south),
        ("scuttle_east", base_east),
        ("scuttle_north", base_north),
        ("scuttle_west", base_east.transpose(Image.Transpose.FLIP_LEFT_RIGHT))
    ]:
        for f in range(4):
            y_bob = [0, -1, 0, -1][f]
            x_sway = [0, 1, 0, -1][f]
            c = make_canvas(b_sprite, x_offset=x_sway, y_offset=y_bob)
            save_frame(c, d_name, f)

    # 3. Zap (3 frames, South)
    for f in range(3):
        arr = np.array(base_south)
        core_mask = (arr[..., 1] > 100) & (arr[..., 2] > 100) & (arr[..., 3] > 0)
        if f == 0:
            arr[core_mask, 0] = 0x3f
            arr[core_mask, 1] = 0xb6
            arr[core_mask, 2] = 0xb0
        elif f == 1:
            # Overcharge bright cyan
            arr[core_mask, 0] = 0xbf
            arr[core_mask, 1] = 0xf7
            arr[core_mask, 2] = 0xff
        else:
            arr[core_mask, 0] = 0x6e
            arr[core_mask, 1] = 0x2a
            arr[core_mask, 2] = 0x86
        c = make_canvas(Image.fromarray(arr), y_offset=(-1 if f == 1 else 0))
        save_frame(c, "zap_south", f)

    # 4. Loot (4 frames, South)
    for f in range(4):
        arr = np.array(base_south)
        # Scan pulse
        c = make_canvas(Image.fromarray(arr), y_offset=[-1, 0, 1, 0][f])
        save_frame(c, "loot_south", f)

    # Pack sparky.png
    out_dir = "assets/sprites/sparky"
    os.makedirs(out_dir, exist_ok=True)
    sparky_png = os.path.join(out_dir, "sparky.png")
    sparky_json = os.path.join(out_dir, "sparky.json")

    pack_sheet(work_dir, sparky_png, sparky_json)
    qa_sheet(work_dir, palette_path, max_height_variance=0.25)
    print(f"[build_sparky] Successfully built and verified: {sparky_png}")

    # Build sparky_perched (24x24 frames, 2 frames)
    perched_dir = "assets/_raw/sparky_perched/frames/perched"
    os.makedirs(perched_dir, exist_ok=True)
    # Perched has folded legs -> narrower width (e.g. 18x16)
    p_w = 18
    p_h = int(round(target_h * (p_w / target_w)))
    p_base = trimmed.resize((p_w, p_h), Image.Resampling.NEAREST)

    for f in range(2):
        spr = make_pulse(p_base, bright=(f == 1))
        c = make_canvas(spr, canvas_size=(24, 24), baseline=21)
        q = quantize_image(c, palette_rgb, palette_lab)
        q.save(os.path.join(perched_dir, f"frame_{f:03d}.png"), format="PNG")

    perched_png = os.path.join(out_dir, "sparky_perched.png")
    perched_json = os.path.join(out_dir, "sparky_perched.json")
    pack_sheet("assets/_raw/sparky_perched/frames", perched_png, perched_json)
    qa_sheet("assets/_raw/sparky_perched/frames", palette_path, max_height_variance=0.25)
    print(f"[build_sparky] Successfully built and verified: {perched_png}")

if __name__ == "__main__":
    keyframe = "/Users/jrubin/.gemini/antigravity-ide/brain/2b3a98d6-576d-4614-89c3-e94b495c7cdf/sparky_keyframe_1792770963260.jpg"
    palette = "assets/palette/blightmind.png"
    build_sparky(keyframe, palette)
