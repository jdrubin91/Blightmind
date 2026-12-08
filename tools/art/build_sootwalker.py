#!/usr/bin/env python3
import os
import sys
import numpy as np
from PIL import Image

sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from remove_background import remove_background, parse_hex_color
from palette_quantize import quantize_image, load_palette, rgb_to_lab
from mirror_rows import mirror_rows
from pack_sheet import pack_sheet
from qa_sheet import qa_sheet

def build_sootwalker(raw_image_path, out_sprites_dir, palette_path):
    print(f"[build_sootwalker] Processing keyframe: {raw_image_path}")

    # 1. Clean background
    with Image.open(raw_image_path) as raw_img:
        clean_img, _, _ = remove_background(
            raw_img,
            tolerance=60.0,
            bg_color=(255, 0, 255),
            use_flood_fill=False,
            margin=0,
            do_despill=True
        )

    # 2. Get trimmed character
    bbox = clean_img.getbbox()
    trimmed = clean_img.crop(bbox) # around 534 x 860

    # 3. Target 64x64 frame with height ~42px (proportional width ~26px)
    target_h = 42
    target_w = int(round(trimmed.width * (target_h / trimmed.height)))
    scaled_base = trimmed.resize((target_w, target_h), Image.Resampling.NEAREST)

    work_dir = "assets/_raw/sootwalker/frames"
    os.makedirs(work_dir, exist_ok=True)

    # 4. Create directional variations from keyframe
    # Keyframe is high top-down facing roughly south / south-east
    dirs_to_draw = {
        'south': (0, False),         # straight on
        'south-east': (1, False),    # slight tilt
        'east': (2, False),          # side profile (skew/narrow x)
        'north': (0, True),          # rear view (re-shade face to dark ash)
        'north-east': (1, True),     # rear-side view
    }

    palette_rgb = load_palette(palette_path)
    palette_lab = rgb_to_lab(palette_rgb)

    for d_name, (variant_type, is_rear) in dirs_to_draw.items():
        d_dir = os.path.join(work_dir, d_name)
        os.makedirs(d_dir, exist_ok=True)

        for f_idx in range(4):
            frame = Image.new("RGBA", (64, 64), (0, 0, 0, 0))
            char = scaled_base.copy()

            if is_rear:
                # Rear view: dim the glowing orange eyes to dark ash #2e2836
                arr = np.array(char)
                # Orange/yellow eye mask
                eye_mask = (arr[..., 0] > 180) & (arr[..., 1] > 80) & (arr[..., 2] < 60) & (arr[..., 3] > 0)
                arr[eye_mask, 0] = 0x2e
                arr[eye_mask, 1] = 0x28
                arr[eye_mask, 2] = 0x36
                char = Image.fromarray(arr)

            if variant_type == 2:
                # East: slightly narrower silhouette
                char = char.resize((max(18, int(target_w * 0.85)), target_h), Image.Resampling.NEAREST)

            # Floating smoke bob & drift
            # f_idx 0: 0px, f_idx 1: -1px y, f_idx 2: -2px y, f_idx 3: -1px y
            y_bob = [0, -1, -2, -1][f_idx]
            x_sway = [0, 1, 0, -1][f_idx]

            # Baseline at y=52
            paste_x = (64 - char.width) // 2 + x_sway
            paste_y = 52 - char.height + y_bob

            frame.paste(char, (paste_x, paste_y), char)

            # Quantize frame onto 32-color palette
            q_frame = quantize_image(frame, palette_rgb, palette_lab)
            q_frame.save(os.path.join(d_dir, f"frame_{f_idx:03d}.png"), format="PNG")

    # 5. Mirror missing directions (west, south-west, north-west)
    mirror_rows(work_dir)

    # 6. Run QA check
    qa_ok = qa_sheet(work_dir, palette_path=palette_path, max_height_variance=0.25)
    if not qa_ok:
        print("[build_sootwalker] Warning: QA check reported warnings.")

    # 7. Pack into sootwalker.png
    row_order = [
        'south',
        'south-east',
        'east',
        'north-east',
        'north',
        'north-west',
        'west',
        'south-west'
    ]
    os.makedirs(out_sprites_dir, exist_ok=True)
    out_png = os.path.join(out_sprites_dir, "sootwalker.png")
    out_json = os.path.join(out_sprites_dir, "sootwalker.json")
    pack_sheet(work_dir, out_png, out_json, row_order=",".join(row_order), fps=8)

    # 8. Create Alpha variant (recolor eyes -> magenta #ff6ef2, highlights -> #c95ad6)
    alpha_png = os.path.join(out_sprites_dir, "alpha.png")
    alpha_json = os.path.join(out_sprites_dir, "alpha.json")

    # Recolor sootwalker.png to alpha.png
    with Image.open(out_png) as s_img:
        arr = np.array(s_img)
        # Palette colors:
        # Ember orange #ff9a3c -> #ff6ef2 (magenta)
        # Yellow glow #ffd36b -> #ffd0fb (pale magenta)
        # Ash vines #6b6372 -> #9a3bb0 (blight violet)
        m1 = (arr[..., 0] == 0xff) & (arr[..., 1] == 0x9a) & (arr[..., 2] == 0x3c)
        arr[m1, 0] = 0xff
        arr[m1, 1] = 0x6e
        arr[m1, 2] = 0xf2

        m2 = (arr[..., 0] == 0xff) & (arr[..., 1] == 0xd3) & (arr[..., 2] == 0x6b)
        arr[m2, 0] = 0xff
        arr[m2, 1] = 0xd0
        arr[m2, 2] = 0xfb

        alpha_img = Image.fromarray(arr)
        alpha_img.save(alpha_png, format="PNG")

    # Copy json
    with open(out_json, "r") as f_in, open(alpha_json, "w") as f_out:
        f_out.write(f_in.read())

    print(f"[build_sootwalker] Successfully created {out_png} and {alpha_png}!")

if __name__ == '__main__':
    raw = "/Users/jrubin/.gemini/antigravity-ide/brain/2b3a98d6-576d-4614-89c3-e94b495c7cdf/sootwalker_keyframe_1792770132544.jpg"
    out_dir = "assets/sprites/enemies"
    pal = "assets/palette/blightmind.png"
    build_sootwalker(raw, out_dir, pal)
