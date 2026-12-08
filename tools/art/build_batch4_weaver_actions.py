#!/usr/bin/env python3
import os
import sys
import math
import shutil
import numpy as np
from PIL import Image, ImageDraw

sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from palette_quantize import quantize_image, load_palette, rgb_to_lab
from pack_sheet import pack_sheet
from qa_sheet import qa_sheet

def hex_to_rgb(hex_str):
    h = hex_str.lstrip('#')
    return tuple(int(h[i:i+2], 16) for i in (0, 2, 4))

# 32-color Blightmind Palette colors
C_DEEP_SHADOW = hex_to_rgb('0b0a10')
C_OUTLINE = hex_to_rgb('120c18')
C_VOID = hex_to_rgb('1a0f24')
C_DARK = hex_to_rgb('1f1a26')
C_SLATE_DARK = hex_to_rgb('2e2836')
C_ASH = hex_to_rgb('463f4f')
C_SLATE_MID = hex_to_rgb('6b6372')
C_LIGHT_ASH = hex_to_rgb('9a93a0')
C_WHITE = hex_to_rgb('d8d2cf')

C_SCARF_DEEP = hex_to_rgb('7a1f24')
C_SCARF_MID = hex_to_rgb('c4343a')
C_SCARF_BRIGHT = hex_to_rgb('ff5a4f')

C_HAIR_DARK = hex_to_rgb('5a4632')
C_HAIR_MID = hex_to_rgb('8a6a45')
C_SKIN = hex_to_rgb('b08a4a')

C_TEAL = hex_to_rgb('3fb6b0')
C_CYAN_LIGHT = hex_to_rgb('bff7ff')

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

DIR_VECTORS = {
    'south': (0.0, 1.0),
    'south-east': (0.7071, 0.7071),
    'east': (1.0, 0.0),
    'north-east': (0.7071, -0.7071),
    'north': (0.0, -1.0),
    'north-west': (-0.7071, -0.7071),
    'west': (-1.0, 0.0),
    'south-west': (-0.7071, 0.7071)
}

def load_base_frames():
    """Loads reference idle and walk frames for all 8 directions."""
    idle_img = Image.open('assets/sprites/weaver/weaver_idle.png')
    walk_img = Image.open('assets/sprites/weaver/weaver_walk.png')

    frames = {}
    for r_idx, d_name in enumerate(PLAYER_DIRECTIONS):
        # Extract idle frame 0 and walk frame 1 (passing) and 3 (stride)
        idle_f0 = idle_img.crop((0, r_idx * 64, 64, (r_idx + 1) * 64))
        idle_f1 = idle_img.crop((64, r_idx * 64, 128, (r_idx + 1) * 64))
        walk_f1 = walk_img.crop((64, r_idx * 64, 128, (r_idx + 1) * 64))
        walk_f3 = walk_img.crop((192, r_idx * 64, 256, (r_idx + 1) * 64))
        frames[d_name] = {
            'idle0': idle_f0,
            'idle1': idle_f1,
            'walk1': walk_f1,
            'walk3': walk_f3
        }
    return frames

def draw_scarf_ribbon(draw, points, width=3, color=C_SCARF_MID, highlight=C_SCARF_BRIGHT, shadow=C_SCARF_DEEP):
    """Draws a tapering, shaded flowing pixel scarf ribbon."""
    if len(points) < 2:
        return
    for i in range(len(points) - 1):
        p1 = points[i]
        p2 = points[i + 1]
        t = i / max(1, len(points) - 1)
        cur_w = max(1, int(round(width * (1.0 - t * 0.4))))
        cur_color = highlight if t > 0.6 else (color if t > 0.2 else shadow)
        draw.line([p1, p2], fill=cur_color, width=cur_w)

def align_frame_centroid(frame, target_cx=32.0):
    """Sub-pixel/pixel horizontal alignment of sprite centroid to target_cx."""
    arr = np.array(frame)
    opaque = arr[..., 3] > 0
    if not np.any(opaque):
        return frame
    y_indices, x_indices = np.where(opaque)
    cur_cx = float(np.mean(x_indices))
    shift_x = int(round(target_cx - cur_cx))
    if shift_x == 0:
        return frame
    min_x = x_indices.min() + shift_x
    max_x = x_indices.max() + shift_x
    if min_x < 1 or max_x > 62:
        return frame
    shifted = Image.new('RGBA', frame.size, (0, 0, 0, 0))
    shifted.paste(frame, (shift_x, 0), frame)
    return shifted

def generate_dodge_frames(base_frames, out_dir):
    """
    Generates 6-frame tuck-and-roll dodge animation for 8 directions.
    Frame 0: Crouch / Windup
    Frame 1: Tuck & Leap
    Frame 2: Inverted Roll Apex with streaming scarf circle
    Frame 3: Ground Roll Pass
    Frame 4: Unroll / Kickout
    Frame 5: Athletic 3-point Slide Recovery
    """
    os.makedirs(out_dir, exist_ok=True)

    for d_name in PLAYER_DIRECTIONS:
        d_dir = os.path.join(out_dir, d_name)
        os.makedirs(d_dir, exist_ok=True)
        vx, vy = DIR_VECTORS[d_name]
        ref = base_frames[d_name]['idle0']

        # Isolate character bbox from reference
        bbox = ref.getbbox() # typically x: 16-40, y: 13-52
        char_crop = ref.crop(bbox)
        cw, ch = char_crop.size

        for f_idx in range(6):
            frame = Image.new('RGBA', (64, 64), (0, 0, 0, 0))
            d = ImageDraw.Draw(frame)

            # Center base coordinates
            base_x = 32
            base_y = 52 # baseline feet

            if f_idx == 0:
                # ── Frame 0: Crouch / Windup ──
                # Compress vertically ~15%, drop 3px, center at x=32
                sq_w = int(cw * 1.08)
                sq_h = int(ch * 0.82)
                squashed = char_crop.resize((sq_w, sq_h), Image.Resampling.NEAREST)
                px = int(base_x - sq_w / 2)
                py = int(base_y - sq_h + 3)
                frame.paste(squashed, (px, py), squashed)

                # Trailing scarf windup whipping back opposite direction
                sp_x = base_x - int(vx * 3)
                sp_y = py + int(sq_h * 0.4)
                pts = [
                    (sp_x, sp_y),
                    (sp_x - int(vx * 5), sp_y - int(vy * 4) - 2),
                    (sp_x - int(vx * 10), sp_y - int(vy * 7) - 4)
                ]
                draw_scarf_ribbon(d, pts, width=3, color=C_SCARF_MID, highlight=C_SCARF_BRIGHT)

            elif f_idx == 1:
                # ── Frame 1: Tuck & Spring Forward ──
                # Body balls up (tuck), airborne +2px, rotated forward ~45 degrees, centered
                ball_size = int(max(cw, ch) * 0.78)
                balled = char_crop.resize((ball_size, ball_size), Image.Resampling.NEAREST)
                angle = -45 if vx >= 0 else 45
                rotated = balled.rotate(angle, resample=Image.Resampling.NEAREST, expand=False)
                px = int(base_x - ball_size / 2 + int(vx * 1))
                py = int(base_y - ball_size - 3)
                frame.paste(rotated, (px, py), rotated)

                # Scarf whipping out behind in high speed arc
                sp_x = px + ball_size // 2 - int(vx * 4)
                sp_y = py + ball_size // 2 - int(vy * 4)
                pts = [
                    (sp_x, sp_y),
                    (sp_x - int(vx * 7), sp_y - int(vy * 5) - 3),
                    (sp_x - int(vx * 13), sp_y - int(vy * 9) - 5),
                    (sp_x - int(vx * 18), sp_y - int(vy * 12) - 6)
                ]
                draw_scarf_ribbon(d, pts, width=4, color=C_SCARF_MID, highlight=C_SCARF_BRIGHT)

                # Subtle motion smear streak
                smear_p1 = (px + ball_size // 2, py + ball_size // 2)
                smear_p2 = (smear_p1[0] - int(vx * 8), smear_p1[1] - int(vy * 8))
                d.line([smear_p1, smear_p2], fill=C_CYAN_LIGHT, width=1)

            elif f_idx == 2:
                # ── Frame 2: Inverted Roll Apex ──
                # Fully coiled roll ball (rotated 135 deg), high energy, centered at x=32
                ball_size = int(max(cw, ch) * 0.75)
                balled = char_crop.resize((ball_size, ball_size), Image.Resampling.NEAREST)
                angle = -135 if vx >= 0 else 135
                rotated = balled.rotate(angle, resample=Image.Resampling.NEAREST, expand=False)
                px = int(base_x - ball_size / 2)
                py = int(base_y - ball_size - 1)
                frame.paste(rotated, (px, py), rotated)

                # Circular whipping arc of red scarf around the roll
                cx, cy = px + ball_size // 2, py + ball_size // 2
                pts = [
                    (cx - int(vx * 6), cy - int(vy * 6)),
                    (cx - int(vy * 8), cy + int(vx * 8)),
                    (cx + int(vx * 9), cy + int(vy * 9)),
                    (cx + int(vy * 10), cy - int(vx * 10))
                ]
                draw_scarf_ribbon(d, pts, width=3, color=C_SCARF_BRIGHT, highlight=C_SCARF_BRIGHT)

            elif f_idx == 3:
                # ── Frame 3: Ground Roll Pass ──
                # Rolling along ground baseline, rotated 225 deg, centered at x=32
                roll_w = int(cw * 0.95)
                roll_h = int(ch * 0.65)
                rolled = char_crop.resize((roll_w, roll_h), Image.Resampling.NEAREST)
                angle = -225 if vx >= 0 else 225
                rotated = rolled.rotate(angle, resample=Image.Resampling.NEAREST, expand=False)
                px = int(base_x - roll_w / 2)
                py = int(base_y - roll_h + 1)
                frame.paste(rotated, (px, py), rotated)

                # Scarf trailing low across ground
                sp_x = px + roll_w // 2 - int(vx * 4)
                sp_y = py + roll_h // 2
                pts = [
                    (sp_x, sp_y),
                    (sp_x - int(vx * 7), sp_y - int(vy * 4) - 1),
                    (sp_x - int(vx * 13), sp_y - int(vy * 7) - 2),
                    (sp_x - int(vx * 18), sp_y - int(vy * 9) - 3)
                ]
                draw_scarf_ribbon(d, pts, width=3, color=C_SCARF_MID, highlight=C_SCARF_DEEP)

            elif f_idx == 4:
                # ── Frame 4: Unroll / Kickout ──
                # Torso uncurling upward, feet reaching toward ground, rotated ~315 deg, centered
                un_w = int(cw * 0.9)
                un_h = int(ch * 0.9)
                unrolled = char_crop.resize((un_w, un_h), Image.Resampling.NEAREST)
                angle = -315 if vx >= 0 else 315
                rotated = unrolled.rotate(angle, resample=Image.Resampling.NEAREST, expand=False)
                px = int(base_x - un_w / 2)
                py = int(base_y - un_h + 1)
                frame.paste(rotated, (px, py), rotated)

                # Scarf billowing up and back as body opens
                sp_x = px + un_w // 2 - int(vx * 3)
                sp_y = py + int(un_h * 0.4)
                pts = [
                    (sp_x, sp_y),
                    (sp_x - int(vx * 6), sp_y - 4),
                    (sp_x - int(vx * 11), sp_y - 9),
                    (sp_x - int(vx * 15), sp_y - 12)
                ]
                draw_scarf_ribbon(d, pts, width=3, color=C_SCARF_MID, highlight=C_SCARF_BRIGHT)

            elif f_idx == 5:
                # ── Frame 5: Slide Recovery Ready ──
                # Low 3-point athletic crouch, sliding to halt
                crouch_w = int(cw * 1.05)
                crouch_h = int(ch * 0.85)
                crouched = char_crop.resize((crouch_w, crouch_h), Image.Resampling.NEAREST)
                px = int(base_x - crouch_w / 2)
                py = int(base_y - crouch_h + 2)
                frame.paste(crouched, (px, py), crouched)

                # Ground dust / skid sparks under feet
                d.point((px + 2, base_y - 1), fill=C_ASH)
                d.point((px + crouch_w - 3, base_y - 1), fill=C_ASH)

                # Scarf settling back onto shoulders
                sp_x = px + crouch_w // 2 - int(vx * 2)
                sp_y = py + int(crouch_h * 0.35)
                pts = [
                    (sp_x, sp_y),
                    (sp_x - int(vx * 5), sp_y + 2),
                    (sp_x - int(vx * 9), sp_y + 5)
                ]
                draw_scarf_ribbon(d, pts, width=3, color=C_SCARF_MID, highlight=C_SCARF_DEEP)

            frame = align_frame_centroid(frame, 32.0)
            frame_path = os.path.join(d_dir, f"frame_{f_idx:03d}.png")
            frame.save(frame_path)

def generate_hurt_frames(base_frames, out_dir):
    """
    Generates 2-frame recoil impact animation for 8 directions.
    Frame 0: Sharp impact flinch (body pushed back, head snaps, scarf whips forward)
    Frame 1: Bracing stagger recovery
    """
    os.makedirs(out_dir, exist_ok=True)

    for d_name in PLAYER_DIRECTIONS:
        d_dir = os.path.join(out_dir, d_name)
        os.makedirs(d_dir, exist_ok=True)
        vx, vy = DIR_VECTORS[d_name]
        ref = base_frames[d_name]['idle0']

        bbox = ref.getbbox()
        char_crop = ref.crop(bbox)
        cw, ch = char_crop.size

        base_x = 32
        base_y = 52

        for f_idx in range(2):
            frame = Image.new('RGBA', (64, 64), (0, 0, 0, 0))
            d = ImageDraw.Draw(frame)

            if f_idx == 0:
                # ── Frame 0: Sharp Flinch ──
                # Recoil backward 3px opposite facing vector, slight tilt away
                recoil_x = -int(vx * 4)
                recoil_y = -int(vy * 3) - 1
                tilt_angle = 12 if vx >= 0 else -12
                tilted = char_crop.rotate(tilt_angle, resample=Image.Resampling.NEAREST, expand=False)
                px = int(base_x - cw / 2 + recoil_x)
                py = int(base_y - ch + recoil_y)
                frame.paste(tilted, (px, py), tilted)

                # Edge hit flash / kinetic impact spark
                d.line([(px + cw // 2 + int(vx * 6), py + 4), (px + cw // 2 + int(vx * 10), py - 2)], fill=C_CYAN_LIGHT, width=1)
                d.line([(px + cw // 2 + int(vx * 7), py + 14), (px + cw // 2 + int(vx * 12), py + 10)], fill=C_WHITE, width=1)

                # Scarf whips violently forward toward impact point
                sp_x = px + cw // 2
                sp_y = py + int(ch * 0.35)
                pts = [
                    (sp_x, sp_y),
                    (sp_x + int(vx * 8) + 1, sp_y - 2),
                    (sp_x + int(vx * 16) + 2, sp_y - 6),
                    (sp_x + int(vx * 22) + 3, sp_y - 8)
                ]
                draw_scarf_ribbon(d, pts, width=3, color=C_SCARF_BRIGHT, highlight=C_WHITE)

            elif f_idx == 1:
                # ── Frame 1: Stagger Recovery ──
                # Back foot planted, torso hunched slightly forward to regain balance
                sq_w = int(cw * 1.05)
                sq_h = int(ch * 0.95)
                squashed = char_crop.resize((sq_w, sq_h), Image.Resampling.NEAREST)
                px = int(base_x - sq_w / 2 - int(vx * 2))
                py = int(base_y - sq_h + 1)
                frame.paste(squashed, (px, py), squashed)

                # Scarf floating back down to rest
                sp_x = px + sq_w // 2
                sp_y = py + int(sq_h * 0.35)
                pts = [
                    (sp_x, sp_y),
                    (sp_x + int(vx * 4), sp_y + 3),
                    (sp_x + int(vx * 8), sp_y + 7)
                ]
                draw_scarf_ribbon(d, pts, width=3, color=C_SCARF_MID, highlight=C_SCARF_DEEP)

            frame_path = os.path.join(d_dir, f"frame_{f_idx:03d}.png")
            frame.save(frame_path)

def generate_stumble_frames(base_frames, out_dir):
    """
    Generates 4-frame off-balance wobble animation for 8 directions.
    Frame 0: Overextended stumble step (knees buckle, torso pitches forward)
    Frame 1: Off-balance tilt (arms flail wide)
    Frame 2: Frantic foot shuffle catch
    Frame 3: Shaky recovery crouch
    """
    os.makedirs(out_dir, exist_ok=True)

    for d_name in PLAYER_DIRECTIONS:
        d_dir = os.path.join(out_dir, d_name)
        os.makedirs(d_dir, exist_ok=True)
        vx, vy = DIR_VECTORS[d_name]
        ref = base_frames[d_name]['walk1']

        bbox = ref.getbbox()
        char_crop = ref.crop(bbox)
        cw, ch = char_crop.size

        base_x = 32
        base_y = 52

        for f_idx in range(4):
            frame = Image.new('RGBA', (64, 64), (0, 0, 0, 0))
            d = ImageDraw.Draw(frame)

            if f_idx == 0:
                # ── Frame 0: Heavy Trip / Overreach ──
                # Torso pitches forward 3px, knees slightly buckled
                tilt = -10 if vx >= 0 else 10
                tilted = char_crop.rotate(tilt, resample=Image.Resampling.NEAREST, expand=False)
                px = int(base_x - cw / 2 + vx * 3)
                py = int(base_y - ch + 2)
                frame.paste(tilted, (px, py), tilted)

                # Scarf flops forward awkwardly
                sp_x = px + cw // 2 + int(vx * 2)
                sp_y = py + int(ch * 0.35)
                pts = [
                    (sp_x, sp_y),
                    (sp_x + int(vx * 6) + 1, sp_y + 4),
                    (sp_x + int(vx * 12) + 2, sp_y + 9)
                ]
                draw_scarf_ribbon(d, pts, width=3, color=C_SCARF_MID, highlight=C_SCARF_DEEP)

            elif f_idx == 1:
                # ── Frame 1: Off-balance Tilt ──
                # Extreme sideways tilt, arms flail wide
                tilt = 16 if vx >= 0 else -16
                tilted = char_crop.rotate(tilt, resample=Image.Resampling.NEAREST, expand=False)
                px = int(base_x - cw / 2 + vx * 2)
                py = int(base_y - ch + 1)
                frame.paste(tilted, (px, py), tilted)

                # Arms flailing silhouette pixels
                arm_y = py + int(ch * 0.35)
                d.line([(px - 3, arm_y), (px - 8, arm_y - 4)], fill=C_SLATE_MID, width=2)
                d.line([(px + cw + 2, arm_y), (px + cw + 7, arm_y - 3)], fill=C_SLATE_MID, width=2)

                # Scarf whips sideways erratically
                sp_x = px + cw // 2
                sp_y = arm_y
                pts = [
                    (sp_x, sp_y),
                    (sp_x - int(vy * 8) - 2, sp_y - 4),
                    (sp_x - int(vy * 14) - 4, sp_y - 8)
                ]
                draw_scarf_ribbon(d, pts, width=3, color=C_SCARF_BRIGHT, highlight=C_SCARF_MID)

            elif f_idx == 2:
                # ── Frame 2: Frantic Foot Shuffle Catch ──
                # Trailing foot scrambles forward, body snaps back upright
                px = int(base_x - cw / 2 + vx * 1)
                py = int(base_y - ch)
                frame.paste(char_crop, (px, py), char_crop)

                # Scuff mark under shuffling feet
                d.line([(px + 4, base_y - 1), (px + cw - 4, base_y - 1)], fill=C_ASH, width=1)

                # Scarf rippling
                sp_x = px + cw // 2
                sp_y = py + int(ch * 0.35)
                pts = [
                    (sp_x, sp_y),
                    (sp_x - int(vx * 6), sp_y + 3),
                    (sp_x - int(vx * 12), sp_y + 1)
                ]
                draw_scarf_ribbon(d, pts, width=3, color=C_SCARF_MID, highlight=C_SCARF_BRIGHT)

            elif f_idx == 3:
                # ── Frame 3: Shaky Recovery Crouch ──
                # Low crouch, hands on knees catching breath
                c_w = int(cw * 1.08)
                c_h = int(ch * 0.85)
                crouched = char_crop.resize((c_w, c_h), Image.Resampling.NEAREST)
                px = int(base_x - c_w / 2)
                py = int(base_y - c_h + 2)
                frame.paste(crouched, (px, py), crouched)

                # Scarf resting on knees/chest
                sp_x = px + c_w // 2
                sp_y = py + int(c_h * 0.4)
                pts = [
                    (sp_x, sp_y),
                    (sp_x + 2, sp_y + 5),
                    (sp_x + 4, sp_y + 9)
                ]
                draw_scarf_ribbon(d, pts, width=3, color=C_SCARF_MID, highlight=C_SCARF_DEEP)

            frame_path = os.path.join(d_dir, f"frame_{f_idx:03d}.png")
            frame.save(frame_path)

def generate_death_frames(base_frames, out_dir):
    """
    Generates 6-frame dramatic collapse death sequence for all 8 directions.
    Frame 0: Fatal strike (knees buckle, head drops back)
    Frame 1: Kneeling drop
    Frame 2: Forward collapse (hands touch ground, scarf loosens)
    Frame 3: Prone motionless
    Frame 4: Ash dissolution (body dissolves into soot particles, scarf remains)
    Frame 5: The Fallen Scarf (child is gone; only the crimson scarf rests on stone)
    """
    os.makedirs(out_dir, exist_ok=True)

    for d_name in PLAYER_DIRECTIONS:
        d_dir = os.path.join(out_dir, d_name)
        os.makedirs(d_dir, exist_ok=True)
        vx, vy = DIR_VECTORS[d_name]
        ref = base_frames[d_name]['idle0']
        bbox = ref.getbbox()
        char_crop = ref.crop(bbox)
        cw, ch = char_crop.size

        base_x = 32
        base_y = 52

        for f_idx in range(6):
            frame = Image.new('RGBA', (64, 64), (0, 0, 0, 0))
            d = ImageDraw.Draw(frame)

            if f_idx == 0:
                # ── Frame 0: Fatal Strike ──
                # Body arches back, knees buckle, head snaps back
                tilt = 12 if vx >= 0 else -12
                tilted = char_crop.rotate(tilt, resample=Image.Resampling.NEAREST, expand=False)
                px = int(base_x - cw / 2)
                py = int(base_y - ch - 1)
                frame.paste(tilted, (px, py), tilted)

                # Scarf knot loosening and drifting up
                sp_x = px + cw // 2
                sp_y = py + int(ch * 0.3)
                pts = [(sp_x, sp_y), (sp_x + int(vx * 6) + 2, sp_y - 6), (sp_x + int(vx * 12) + 4, sp_y - 10)]
                draw_scarf_ribbon(d, pts, width=3, color=C_SCARF_BRIGHT, highlight=C_WHITE)

            elif f_idx == 1:
                # ── Frame 1: Kneeling Drop ──
                # Knees hit ground, body drops 8px, torso hunches forward
                sq_w = int(cw * 1.05)
                sq_h = int(ch * 0.75)
                kneeling = char_crop.resize((sq_w, sq_h), Image.Resampling.NEAREST)
                px = int(base_x - sq_w / 2)
                py = int(base_y - sq_h + 2)
                frame.paste(kneeling, (px, py), kneeling)

                # Red scarf sliding forward over shoulders
                sp_x = px + sq_w // 2
                sp_y = py + int(sq_h * 0.35)
                pts = [(sp_x, sp_y), (sp_x - int(vx * 4) - 2, sp_y + 4), (sp_x - int(vx * 8) - 4, sp_y + 8)]
                draw_scarf_ribbon(d, pts, width=3, color=C_SCARF_MID, highlight=C_SCARF_BRIGHT)

            elif f_idx == 2:
                # ── Frame 2: Forward Collapse ──
                # Torso pitches forward to ground, hands touch stone
                c_w = int(cw * 1.25)
                c_h = int(ch * 0.5)
                collapsing = char_crop.resize((c_w, c_h), Image.Resampling.NEAREST)
                px = int(base_x - c_w / 2)
                py = int(base_y - c_h + 2)
                frame.paste(collapsing, (px, py), collapsing)

                # Scarf detaching and sprawling forward
                sp_x = px + c_w // 2
                sp_y = py + 4
                pts = [(sp_x, sp_y), (sp_x + int(vx * 8) + 3, sp_y + 2), (sp_x + int(vx * 16) + 5, sp_y + 6)]
                draw_scarf_ribbon(d, pts, width=4, color=C_SCARF_MID, highlight=C_SCARF_BRIGHT)

            elif f_idx == 3:
                # ── Frame 3: Prone Motionless ──
                # Body flat on ground, limp
                flat_w = int(cw * 1.35)
                flat_h = int(ch * 0.35)
                flat = char_crop.resize((flat_w, flat_h), Image.Resampling.NEAREST)
                px = int(base_x - flat_w / 2)
                py = int(base_y - flat_h + 1)
                frame.paste(flat, (px, py), flat)

                # Scarf lying across the back and spilling onto stone
                sp_x = px + flat_w // 2
                sp_y = py + 2
                pts = [(sp_x - 10, sp_y + 2), (sp_x, sp_y), (sp_x + 12, sp_y + 3), (sp_x + 22, sp_y + 5)]
                draw_scarf_ribbon(d, pts, width=4, color=C_SCARF_MID, highlight=C_SCARF_BRIGHT)

            elif f_idx == 4:
                # ── Frame 4: Ash Dissolution ──
                # Body pixels dissolve into dark ash/shadow, scarf remains bright
                flat_w = int(cw * 1.35)
                flat_h = int(ch * 0.35)
                px = int(base_x - flat_w / 2)
                py = int(base_y - flat_h + 1)

                # Scatter ash particles representing dissolving body
                np.random.seed(42)
                ash_palette = [C_DEEP_SHADOW, C_DARK, C_ASH, C_SLATE_MID]
                for _ in range(35):
                    rx = px + np.random.randint(0, flat_w)
                    ry = py + np.random.randint(-4, flat_h + 1)
                    color = ash_palette[np.random.randint(0, len(ash_palette))]
                    d.point((rx, ry), fill=color)

                # Scarf is completely solid, vibrant crimson resting on ground
                pts = [
                    (base_x - 12, base_y - 4),
                    (base_x - 4, base_y - 6),
                    (base_x + 8, base_y - 3),
                    (base_x + 18, base_y - 1)
                ]
                draw_scarf_ribbon(d, pts, width=4, color=C_SCARF_MID, highlight=C_SCARF_BRIGHT)

            elif f_idx == 5:
                # ── Frame 5: The Fallen Scarf ──
                # Body is completely gone! Only the iconic folded crimson scarf on stone.
                pts1 = [
                    (base_x - 14, base_y - 3),
                    (base_x - 6, base_y - 6),
                    (base_x + 4, base_y - 5),
                    (base_x + 14, base_y - 2)
                ]
                draw_scarf_ribbon(d, pts1, width=4, color=C_SCARF_MID, highlight=C_SCARF_BRIGHT)

                # Secondary fold
                pts2 = [
                    (base_x - 6, base_y - 5),
                    (base_x + 2, base_y - 2),
                    (base_x + 18, base_y - 1)
                ]
                draw_scarf_ribbon(d, pts2, width=3, color=C_SCARF_DEEP, highlight=C_SCARF_MID)

                # Delicate glowing red thread embers at frayed fringe
                d.point((base_x + 19, base_y - 1), fill=C_SCARF_BRIGHT)
                d.point((base_x + 21, base_y - 2), fill=C_CYAN_LIGHT)
                d.point((base_x - 15, base_y - 4), fill=C_SCARF_BRIGHT)

            frame = align_frame_centroid(frame, 32.0)
            frame_path = os.path.join(d_dir, f"frame_{f_idx:03d}.png")
            frame.save(frame_path)

def build_batch4():
    palette_path = "assets/palette/blightmind.png"
    palette_rgb = load_palette(palette_path)
    palette_lab = rgb_to_lab(palette_rgb)

    out_weaver_dir = "assets/sprites/weaver"
    os.makedirs(out_weaver_dir, exist_ok=True)

    print("[build_batch4] Loading Weaver base frames...")
    base_frames = load_base_frames()

    row_order_str = ",".join(PLAYER_DIRECTIONS)

    # ─────────────────────────────────────────────────────────────────────────
    # 1. WEAVER DODGE (64x64, 8 directions x 6 frames, 18 fps)
    # ─────────────────────────────────────────────────────────────────────────
    print("[build_batch4] Generating Weaver Dodge frames...")
    dodge_raw_dir = "assets/_raw/weaver_dodge/frames"
    shutil.rmtree(dodge_raw_dir, ignore_errors=True)
    generate_dodge_frames(base_frames, dodge_raw_dir)

    # Quantize each frame to 32-color palette
    for d_name in PLAYER_DIRECTIONS:
        r_dir = os.path.join(dodge_raw_dir, d_name)
        for fn in os.listdir(r_dir):
            if fn.endswith('.png'):
                fp = os.path.join(r_dir, fn)
                with Image.open(fp) as f_img:
                    q = quantize_image(f_img, palette_rgb, palette_lab)
                    q.save(fp)

    dodge_png = os.path.join(out_weaver_dir, "weaver_dodge.png")
    dodge_json = os.path.join(out_weaver_dir, "weaver_dodge.json")
    pack_sheet(dodge_raw_dir, dodge_png, out_json=dodge_json, row_order=row_order_str, fps=18)
    print(f"[build_batch4] Packed {dodge_png}")
    qa_sheet(dodge_raw_dir, palette_path, allow_fx=True)

    # ─────────────────────────────────────────────────────────────────────────
    # 2. WEAVER HURT (64x64, 8 directions x 2 frames, 10 fps)
    # ─────────────────────────────────────────────────────────────────────────
    print("[build_batch4] Generating Weaver Hurt frames...")
    hurt_raw_dir = "assets/_raw/weaver_hurt/frames"
    shutil.rmtree(hurt_raw_dir, ignore_errors=True)
    generate_hurt_frames(base_frames, hurt_raw_dir)

    for d_name in PLAYER_DIRECTIONS:
        r_dir = os.path.join(hurt_raw_dir, d_name)
        for fn in os.listdir(r_dir):
            if fn.endswith('.png'):
                fp = os.path.join(r_dir, fn)
                with Image.open(fp) as f_img:
                    q = quantize_image(f_img, palette_rgb, palette_lab)
                    q.save(fp)

    hurt_png = os.path.join(out_weaver_dir, "weaver_hurt.png")
    hurt_json = os.path.join(out_weaver_dir, "weaver_hurt.json")
    pack_sheet(hurt_raw_dir, hurt_png, out_json=hurt_json, row_order=row_order_str, fps=10)
    print(f"[build_batch4] Packed {hurt_png}")
    qa_sheet(hurt_raw_dir, palette_path, max_height_variance=0.30)

    # ─────────────────────────────────────────────────────────────────────────
    # 3. WEAVER STUMBLE (64x64, 8 directions x 4 frames, 8 fps)
    # ─────────────────────────────────────────────────────────────────────────
    print("[build_batch4] Generating Weaver Stumble frames...")
    stumble_raw_dir = "assets/_raw/weaver_stumble/frames"
    shutil.rmtree(stumble_raw_dir, ignore_errors=True)
    generate_stumble_frames(base_frames, stumble_raw_dir)

    for d_name in PLAYER_DIRECTIONS:
        r_dir = os.path.join(stumble_raw_dir, d_name)
        for fn in os.listdir(r_dir):
            if fn.endswith('.png'):
                fp = os.path.join(r_dir, fn)
                with Image.open(fp) as f_img:
                    q = quantize_image(f_img, palette_rgb, palette_lab)
                    q.save(fp)

    stumble_png = os.path.join(out_weaver_dir, "weaver_stumble.png")
    stumble_json = os.path.join(out_weaver_dir, "weaver_stumble.json")
    pack_sheet(stumble_raw_dir, stumble_png, out_json=stumble_json, row_order=row_order_str, fps=8)
    print(f"[build_batch4] Packed {stumble_png}")
    qa_sheet(stumble_raw_dir, palette_path, max_height_variance=0.50)

    # ─────────────────────────────────────────────────────────────────────────
    # 4. WEAVER DEATH (64x64, 1 row south x 6 frames, 8 fps)
    # ─────────────────────────────────────────────────────────────────────────
    print("[build_batch4] Generating Weaver Death frames...")
    death_raw_dir = "assets/_raw/weaver_death/frames"
    shutil.rmtree(death_raw_dir, ignore_errors=True)
    generate_death_frames(base_frames, death_raw_dir)

    for d_name in PLAYER_DIRECTIONS:
        r_dir = os.path.join(death_raw_dir, d_name)
        for fn in os.listdir(r_dir):
            if fn.endswith('.png'):
                fp = os.path.join(r_dir, fn)
                with Image.open(fp) as f_img:
                    q = quantize_image(f_img, palette_rgb, palette_lab)
                    q.save(fp)

    death_png = os.path.join(out_weaver_dir, "weaver_death.png")
    death_json = os.path.join(out_weaver_dir, "weaver_death.json")
    pack_sheet(death_raw_dir, death_png, out_json=death_json, row_order=row_order_str, fps=8)
    print(f"[build_batch4] Packed {death_png}")
    qa_sheet(death_raw_dir, palette_path, allow_fx=True)

    print("\n[build_batch4] Successfully created all Weaver action animation sheets!")

if __name__ == "__main__":
    build_batch4()
