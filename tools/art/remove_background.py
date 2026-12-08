#!/usr/bin/env python3
import os
import time
import argparse
from collections import deque, Counter
from PIL import Image

# Known background color templates in Blightmind
TEMPLATES = {
    "magenta": (255, 0, 255),  # Pure magenta generation background
    "green": (78, 123, 63),    # Hex: #4e7b3f (Normal tiles background)
    "purple": (78, 70, 92),    # Hex: #4e465c (Blight tiles background)
    "black": (14, 13, 21)      # Hex: #0e0d15 (Tileset background)
}

def color_dist(c1, c2):
    """Euclidean distance in RGB space."""
    return sum((a - b) ** 2 for a, b in zip(c1[:3], c2[:3])) ** 0.5

def despill(img):
    """
    Despill pass: any pixel with r > 150 and b > 150 and g < 110
    that touches a transparent pixel becomes fully transparent.
    """
    if img.mode != 'RGBA':
        img = img.convert('RGBA')
    w, h = img.size
    pixels = img.load()
    to_clear = []

    for x in range(w):
        for y in range(h):
            r, g, b, a = pixels[x, y]
            if a > 0 and r > 150 and b > 150 and g < 110:
                touches_transparency = False
                for nx, ny in [(x - 1, y), (x + 1, y), (x, y - 1), (x, y + 1)]:
                    if 0 <= nx < w and 0 <= ny < h:
                        if pixels[nx, ny][3] == 0:
                            touches_transparency = True
                            break
                    else:
                        touches_transparency = True
                        break
                if touches_transparency:
                    to_clear.append((x, y))

    for x, y in to_clear:
        pixels[x, y] = (0, 0, 0, 0)

    return img

def remove_background(img, tolerance=25.0, bg_color=None, use_flood_fill=True, margin=2, do_despill=True):
    """
    Remove background from a PIL Image by replacing it with transparency.
    Uses BFS starting from borders or global color replacement.
    """
    t0 = time.time()
    if img.mode != 'RGBA':
        img = img.convert('RGBA')
    
    w, h = img.size
    pixels = img.load()
    
    # 1. Determine background color
    if bg_color is None:
        border_pixels = []
        for x in range(w):
            border_pixels.append(pixels[x, 0][:3])
            border_pixels.append(pixels[x, h - 1][:3])
        for y in range(1, h - 1):
            border_pixels.append(pixels[0, y][:3])
            border_pixels.append(pixels[w - 1, y][:3])
        
        avg_r = sum(p[0] for p in border_pixels) / len(border_pixels)
        avg_g = sum(p[1] for p in border_pixels) / len(border_pixels)
        avg_b = sum(p[2] for p in border_pixels) / len(border_pixels)
        avg_color = (avg_r, avg_g, avg_b)
        
        best_template = None
        min_d = float('inf')
        for name, t_color in TEMPLATES.items():
            d = color_dist(avg_color, t_color)
            if d < min_d:
                min_d = d
                best_template = name
        
        if min_d < 50.0 and best_template is not None:
            bg_color = TEMPLATES[best_template]
        else:
            counter = Counter(border_pixels)
            bg_color = counter.most_common(1)[0][0]
            
    bg_color = bg_color[:3]
    
    # 2. Collect unique colors to precompute match cache
    unique_colors = set()
    for x in range(w):
        for y in range(h):
            unique_colors.add(pixels[x, y][:3])
            
    color_cache = {}
    for c in unique_colors:
        dist = color_dist(c, bg_color)
        color_cache[c] = (dist <= tolerance)
            
    # 3. Create mask
    bg_mask = [[False] * h for _ in range(w)]
    
    if use_flood_fill:
        queue = deque()
        visited = [[False] * h for _ in range(w)]
        
        for x in range(w):
            for y in (0, h - 1):
                queue.append((x, y))
                visited[x][y] = True
            for y in range(1, h - 1):
                for x in (0, w - 1):
                    queue.append((x, y))
                    visited[x][y] = True
                    
        while queue:
            cx, cy = queue.popleft()
            bg_mask[cx][cy] = True
            
            for nx, ny in [(cx - 1, cy), (cx + 1, cy), (cx, cy - 1), (cx, cy + 1)]:
                if 0 <= nx < w and 0 <= ny < h:
                    if not visited[nx][ny]:
                        color = pixels[nx, ny][:3]
                        is_bg = False
                        
                        if color_cache[color]:
                            is_bg = True
                        elif margin > 0 and (nx < margin or nx >= w - margin or ny < margin or ny >= h - margin):
                            if sum(color) < 180:
                                is_bg = True
                                
                        if is_bg:
                            visited[nx][ny] = True
                            queue.append((nx, ny))
    else:
        for x in range(w):
            for y in range(h):
                color = pixels[x, y][:3]
                if color_cache[color]:
                    bg_mask[x][y] = True
                elif margin > 0 and (x < margin or x >= w - margin or y < margin or y >= h - margin):
                    if sum(color) < 180:
                        bg_mask[x][y] = True
                      
    transparent_count = 0
    for x in range(w):
        for y in range(h):
            if bg_mask[x][y]:
                pixels[x, y] = (0, 0, 0, 0)
                transparent_count += 1

    if do_despill:
        despill(img)
                
    return img, bg_color, transparent_count

def parse_hex_color(hex_str):
    hex_str = hex_str.lstrip('#')
    if len(hex_str) != 6:
        raise ValueError("Hex color must be 6 characters long (e.g. ff00ff)")
    return tuple(int(hex_str[i:i+2], 16) for i in (0, 2, 4))

def main():
    parser = argparse.ArgumentParser(description="Create transparent backgrounds for pixel art images.")
    parser.add_argument("path", help="Path to an image file or a directory of images.")
    parser.add_argument("-t", "--tolerance", type=float, default=25.0,
                        help="Color distance tolerance (0-255). Default is 25.0.")
    parser.add_argument("-c", "--color", type=str, default=None,
                        help="Specific background color to remove in hex format (e.g. #ff00ff or ff00ff).")
    parser.add_argument("--global-replace", action="store_true",
                        help="Use global replacement instead of flood-fill (BFS).")
    parser.add_argument("-m", "--margin", type=int, default=2,
                        help="Border margin size (in pixels) for cleaning dark vignette noise. Default is 2.")
    parser.add_argument("--no-despill", action="store_true",
                        help="Disable despill pass.")
    parser.add_argument("-o", "--output-dir", type=str, default=None,
                        help="Directory to save the output files. If not specified, overrides in-place.")
    
    args = parser.parse_args()
    
    bg_color = None
    if args.color:
        try:
            bg_color = parse_hex_color(args.color)
            print(f"Using specified background color: {bg_color}")
        except ValueError as e:
            print(f"Error parsing color: {e}")
            return
            
    if os.path.isdir(args.path):
        files = [os.path.join(args.path, f) for f in os.listdir(args.path) if f.lower().endswith(('.png', '.jpg', '.jpeg'))]
        print(f"Processing directory: {args.path} ({len(files)} image files found)")
    elif os.path.isfile(args.path):
        files = [args.path]
        print(f"Processing single file: {args.path}")
    else:
        print(f"Error: Path '{args.path}' does not exist.")
        return

    if args.output_dir:
        os.makedirs(args.output_dir, exist_ok=True)
        
    for file_path in files:
        try:
            with Image.open(file_path) as img:
                processed_img, detected_color, count = remove_background(
                    img,
                    tolerance=args.tolerance,
                    bg_color=bg_color,
                    use_flood_fill=not args.global_replace,
                    margin=args.margin,
                    do_despill=not args.no_despill
                )
                
                out_path = os.path.join(args.output_dir, os.path.basename(file_path)) if args.output_dir else file_path
                processed_img.save(out_path, format="PNG")
                print(f"Saved: {out_path} (color: {detected_color}, transparent: {count} px)")
        except Exception as e:
            print(f"Failed to process {file_path}: {e}")

if __name__ == '__main__':
    main()
