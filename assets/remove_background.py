#!/usr/bin/env python3
import os
import time
import argparse
from collections import deque, Counter
from PIL import Image

# Known background color templates in Blightmind
TEMPLATES = {
    "green": (78, 123, 63),    # Hex: #4e7b3f (Normal tiles background)
    "purple": (78, 70, 92),   # Hex: #4e465c (Blight tiles background)
    "black": (14, 13, 21)     # Hex: #0e0d15 (Tileset background)
}

def color_dist(c1, c2):
    """Euclidean distance in RGB space."""
    return sum((a - b) ** 2 for a, b in zip(c1[:3], c2[:3])) ** 0.5

def remove_background(img, tolerance=25.0, bg_color=None, use_flood_fill=True, margin=2):
    """
    Remove background from a PIL Image by replacing it with transparency.
    Uses optimized BFS starting from borders.
    """
    t0 = time.time()
    if img.mode != 'RGBA':
        img = img.convert('RGBA')
    
    w, h = img.size
    pixels = img.load()
    
    # 1. Determine background color
    if bg_color is None:
        # Collect border pixels (RGB)
        border_pixels = []
        for x in range(w):
            border_pixels.append(pixels[x, 0][:3])
            border_pixels.append(pixels[x, h - 1][:3])
        for y in range(1, h - 1):
            border_pixels.append(pixels[0, y][:3])
            border_pixels.append(pixels[w - 1, y][:3])
        
        # Calculate average border color
        avg_r = sum(p[0] for p in border_pixels) / len(border_pixels)
        avg_g = sum(p[1] for p in border_pixels) / len(border_pixels)
        avg_b = sum(p[2] for p in border_pixels) / len(border_pixels)
        avg_color = (avg_r, avg_g, avg_b)
        
        # Find closest template color
        best_template = None
        min_d = float('inf')
        for name, t_color in TEMPLATES.items():
            d = color_dist(avg_color, t_color)
            if d < min_d:
                min_d = d
                best_template = name
        
        # Snap to template if it is reasonably close (distance < 50)
        # Otherwise, fall back to the most common border color
        if min_d < 50.0:
            bg_color = TEMPLATES[best_template]
            # print(f"    Snapping to template: {best_template} {bg_color}")
        else:
            counter = Counter(border_pixels)
            bg_color = counter.most_common(1)[0][0]
            # print(f"    Using detected custom color: {bg_color}")
            
    # Ensure bg_color is a 3-tuple (RGB)
    bg_color = bg_color[:3]
    
    # 2. Collect unique colors in the image to precompute color matching cache
    unique_colors = set()
    for x in range(w):
        for y in range(h):
            unique_colors.add(pixels[x, y][:3])
            
    # 3. Precompute color matching cache
    # Key: RGB color tuple, Value: bool (is this color matching the background)
    color_cache = {}
    for c in unique_colors:
        dist = color_dist(c, bg_color)
        if dist <= tolerance:
            color_cache[c] = True
        else:
            color_cache[c] = False
            
    # 4. BFS flood-fill for background extraction
    bg_mask = [[False] * h for _ in range(w)]
    
    if use_flood_fill:
        queue = deque()
        visited = [[False] * h for _ in range(w)]
        
        # Initialize queue with all border coordinates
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
            
            # Check 4-way neighbors
            for nx, ny in [(cx - 1, cy), (cx + 1, cy), (cx, cy - 1), (cx, cy + 1)]:
                if 0 <= nx < w and 0 <= ny < h:
                    if not visited[nx][ny]:
                        color = pixels[nx, ny][:3]
                        is_bg = False
                        
                        # Match core background color using cached result
                        if color_cache[color]:
                            is_bg = True
                        # Match dark vignette boundary noise if within margin
                        elif margin > 0 and (nx < margin or nx >= w - margin or ny < margin or ny >= h - margin):
                            # Dark pixels (RGB sum < 180) on the border are classified as background vignette
                            if sum(color) < 180:
                                is_bg = True
                                
                        if is_bg:
                            visited[nx][ny] = True
                            queue.append((nx, ny))
    else:
        # Global replacement (replaces all pixels in the entire image matching the color)
        for x in range(w):
            for y in range(h):
                color = pixels[x, y][:3]
                if color_cache[color]:
                    bg_mask[x][y] = True
                elif margin > 0 and (x < margin or x >= w - margin or y < margin or y >= h - margin):
                    if sum(color) < 180:
                        bg_mask[x][y] = True
                      
    # 5. Apply transparency to mask pixels
    transparent_count = 0
    for x in range(w):
        for y in range(h):
            if bg_mask[x][y]:
                pixels[x, y] = (0, 0, 0, 0)
                transparent_count += 1
                
    t_total = time.time() - t0
    # print(f"    Processed in {t_total:.3f}s")
    return img, bg_color, transparent_count

def parse_hex_color(hex_str):
    """Parse a hex color string like '#ff00ff' or 'ff00ff' to a tuple of (r, g, b)"""
    hex_str = hex_str.lstrip('#')
    if len(hex_str) != 6:
        raise ValueError("Hex color must be 6 characters long (e.g., ff00ff)")
    return tuple(int(hex_str[i:i+2], 16) for i in (0, 2, 4))

def main():
    parser = argparse.ArgumentParser(description="Create transparent backgrounds for pixel art images.")
    parser.add_argument("path", help="Path to an image file or a directory of images.")
    parser.add_argument("-t", "--tolerance", type=float, default=25.0,
                        help="Color distance tolerance (0-255). Default is 25.0.")
    parser.add_argument("-c", "--color", type=str, default=None,
                        help="Specific background color to remove in hex format (e.g. #4e7c3c or 4e7c3c). Auto-detected if not specified.")
    parser.add_argument("--global-replace", action="store_true",
                        help="Use global replacement instead of flood-fill (BFS).")
    parser.add_argument("-m", "--margin", type=int, default=2,
                        help="Border margin size (in pixels) for cleaning dark vignette noise. Set to 0 to disable. Default is 2.")
    parser.add_argument("-o", "--output-dir", type=str, default=None,
                        help="Directory to save the output files. If not specified, overrides the original files in-place.")
    
    args = parser.parse_args()
    
    # Parse color if provided
    bg_color = None
    if args.color:
        try:
            bg_color = parse_hex_color(args.color)
            print(f"Using specified background color: {bg_color}")
        except ValueError as e:
            print(f"Error parsing color: {e}")
            return
            
    # Determine files to process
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
        print(f"Outputs will be written to: {args.output_dir}")
        
    t_start = time.time()
    for filepath in sorted(files):
        filename = os.path.basename(filepath)
        out_filename = os.path.splitext(filename)[0] + ".png"
        
        if args.output_dir:
            out_filepath = os.path.join(args.output_dir, out_filename)
        else:
            # Overwrite in-place (updating extension to .png if it was something else, and deleting the old one)
            out_filepath = os.path.join(os.path.dirname(filepath), out_filename)
            
        try:
            with Image.open(filepath) as img:
                orig_format = img.format
                orig_size = img.size
                
                # Process image
                processed_img, detected_color, t_count = remove_background(
                    img, 
                    tolerance=args.tolerance, 
                    bg_color=bg_color, 
                    use_flood_fill=not args.global_replace,
                    margin=args.margin
                )
                
                # Save the processed image
                processed_img.save(out_filepath, format="PNG")
                
                total_pixels = orig_size[0] * orig_size[1]
                t_percent = (t_count / total_pixels) * 100
                print(f"Processed: {filename:25} | Size: {str(orig_size):10} | Detected BG: {str(detected_color):12} | Transparent: {t_percent:4.1f}%")
                
                # If we saved to same path but name/extension changed, delete the original file
                if filepath != out_filepath:
                    os.remove(filepath)
                    # print(f"    Removed original file: {filepath}")
        except Exception as e:
            print(f"Error processing {filename}: {e}")
            
    print(f"\nCompleted in {time.time() - t_start:.2f} seconds.")

if __name__ == "__main__":
    main()
