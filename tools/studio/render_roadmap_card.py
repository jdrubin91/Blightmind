#!/usr/bin/env python3
"""Render a crisp Blightmind Vertical Slice Roadmap & Progress Card PNG.

Reads live studio state directly from:
  - docs/company/AUTOPILOT.md
  - docs/company/ROADMAP.md
  - docs/company/CEO_INBOX.md
  - docs/company/UX_ART_LOG.md
  - VERTICAL_SLICE_PLAN.md
  - git HEAD short SHA

Usage:
  .venv/bin/python tools/studio/render_roadmap_card.py --out path/to/roadmap_progress.png
"""

from __future__ import annotations

import argparse
import datetime as dt
import re
import subprocess
from pathlib import Path
from typing import Any

from PIL import Image, ImageDraw, ImageFont

REPO_ROOT = Path(__file__).resolve().parents[2]

# Blightmind Diegetic Weathered-Brass & Dark-Glass Palette
BG_TOP = (15, 17, 23)
BG_BOT = (21, 24, 33)
CARD_BG = (25, 29, 40)
CARD_BG_ACTIVE = (31, 35, 49)
CARD_BORDER = (62, 68, 86)
BRASS = (191, 154, 88)
BRASS_DIM = (118, 96, 58)
BRASS_BRIGHT = (224, 188, 118)
SCARF_RED = (214, 58, 62)
BLIGHT_VIOLET = (146, 84, 206)
TEAL = (64, 176, 172)
EMERALD = (74, 191, 134)
AMBER = (230, 162, 60)
TEXT_PRI = (238, 236, 228)
TEXT_SEC = (164, 169, 184)
TEXT_MUTED = (114, 120, 138)
TRACK_BG = (14, 17, 24)
TRACK_BORDER = (46, 52, 68)


def load_font(size: int, bold: bool = False, mono: bool = False) -> ImageFont.FreeTypeFont:
    candidates: list[tuple[str, int]] = []
    if mono:
        candidates = [
            ("/System/Library/Fonts/Menlo.ttc", 1 if bold else 0),
            ("/System/Library/Fonts/Monaco.ttf", 0),
            ("/System/Library/Fonts/Courier.ttc", 0),
        ]
    else:
        candidates = [
            ("/System/Library/Fonts/Avenir Next.ttc", 0 if bold else 7),
            ("/System/Library/Fonts/HelveticaNeue.ttc", 1 if bold else 0),
            ("/System/Library/Fonts/Helvetica.ttc", 1 if bold else 0),
        ]
    for path, index in candidates:
        if Path(path).exists():
            try:
                return ImageFont.truetype(path, size=size, index=index)
            except Exception:
                try:
                    return ImageFont.truetype(path, size=size)
                except Exception:
                    continue
    return ImageFont.load_default()


def read_text(rel_path: str) -> str:
    p = REPO_ROOT / rel_path
    return p.read_text(encoding="utf-8") if p.exists() else ""


def git_short_sha() -> str:
    try:
        out = subprocess.check_output(
            ["git", "rev-parse", "--short", "HEAD"],
            cwd=REPO_ROOT,
            text=True,
            stderr=subprocess.DEVNULL,
        )
        return out.strip() or "main"
    except Exception:
        return "main"


def parse_autopilot() -> dict[str, Any]:
    txt = read_text("docs/company/AUTOPILOT.md")

    def grab(key: str, default: str) -> str:
        m = re.search(rf"^{key}:\s*([^\s#]+)", txt, re.M)
        return m.group(1).strip() if m else default

    status = grab("status", "active")
    budget_pct = int(grab("weekly_budget_pct", "10"))
    iso_week = grab("current_iso_week", dt.date.today().strftime("%G-W%V"))
    cap_units = int(grab("weekly_cap_units", str(budget_pct)))
    spent_units = int(grab("spent_units", "0"))

    # Parse latest test pass count from ledger
    tests_label = "CHECK PASS"
    m_tests = re.findall(r"PASS \(`(\d+)` files, `(\d+)` tests\)", txt)
    if m_tests:
        files_n, tests_n = m_tests[-1]
        tests_label = f"{tests_n}/{tests_n} TESTS ({files_n} FILES)"

    return {
        "status": status,
        "budget_pct": budget_pct,
        "iso_week": iso_week,
        "cap_units": cap_units,
        "spent_units": spent_units,
        "tests_label": tests_label,
    }


def parse_section_checkboxes(md: str, heading_prefix: str) -> tuple[int, int]:
    """Count [x] and total [ ]/[x] checkboxes inside a ### heading section."""
    pattern = re.compile(
        rf"^###\s+{re.escape(heading_prefix)}[^\n]*\n(.*?)(?=^###\s+|^---\s*$|\Z)",
        re.M | re.S,
    )
    m = pattern.search(md)
    if not m:
        return 0, 0
    body = m.group(1)
    done = len(re.findall(r"^\s*-\s+\[x\]", body, re.M | re.I))
    todo = len(re.findall(r"^\s*-\s+\[ \]", body, re.M))
    return done, done + todo


def parse_milestone_status(md: str, heading_prefix: str) -> str:
    pattern = re.compile(
        rf"^###\s+{re.escape(heading_prefix)}[^\n]*\n(.*?)(?=^###\s+|^---\s*$|\Z)",
        re.M | re.S,
    )
    m = pattern.search(md)
    if not m:
        return "QUEUED"
    sm = re.search(r"\*\*Status\*\*:\s*`([^`]+)`", m.group(1))
    return sm.group(1).strip() if sm else "QUEUED"


def parse_queue(roadmap_md: str) -> list[dict[str, str]]:
    m = re.search(
        r"^##\s+Next Autopilot Safe-Lane Queue[^\n]*\n(.*?)(?=^##\s+|\Z)",
        roadmap_md,
        re.M | re.S,
    )
    if not m:
        return []
    items: list[dict[str, str]] = []
    for line in m.group(1).splitlines():
        lm = re.match(r"^\d+\.\s+\*\*\[(\d+)\s+units?\s*\|\s*([^\]]+)\]\*\*\s*(.+)$", line.strip())
        if lm:
            units, owner, raw_desc = lm.group(1), lm.group(2).replace("`", "").strip(), lm.group(3)
            # Extract clean bold title (even if preceded by a verb like "Produce **ART-00: ...**")
            tm = re.search(r"\*\*([^*]+)\*\*", raw_desc)
            if tm:
                title = tm.group(1).strip()
            else:
                parts = raw_desc.split(":", 1)
                title = re.sub(r"\*\*|`", "", parts[0]).strip()
            title = re.sub(r"`", "", title)
            # Shorten parentheticals slightly if very long
            title = re.sub(r"\s*\(48–64 colors harmonized with map\.png\)", "", title)
            items.append({"units": f"{units}u", "owner": owner, "title": title, "detail": ""})
    return items


def parse_p0_progress(vsp_md: str) -> tuple[int, int]:
    m = re.search(r"\*\*`P0 Blocker`.*?\n(.*?)(?=\n\*\*`P1 Major`|\Z)", vsp_md, re.S)
    if not m:
        return 0, 0
    body = m.group(1)
    done = len(re.findall(r"^\s*-\s+\[x\]", body, re.M | re.I))
    todo = len(re.findall(r"^\s*-\s+\[ \]", body, re.M))
    return done, done + todo


def parse_inbox_open() -> int:
    md = read_text("docs/company/CEO_INBOX.md")
    m = re.search(r"^##\s+Open Decisions.*?\n(.*?)(?=^##\s+Decided|\Z)", md, re.M | re.S)
    if not m:
        return 0
    return len(re.findall(r"^###\s+INBOX-\d+", m.group(1), re.M))


def parse_art_queue() -> tuple[int, int, int]:
    md = read_text("docs/company/UX_ART_LOG.md")
    done = len(re.findall(r"^\s*>\s*-\s+\[x\]\s+\*\*(?:ART|AUD)-\d+", md, re.M | re.I))
    todo = len(re.findall(r"^\s*>\s*-\s+\[ \]\s+\*\*(?:ART|AUD)-\d+", md, re.M))
    awaiting = len(re.findall(r"`\[AWAITING FEEDBACK\]`", md))
    # Exclude the legend line if matched
    m_sec = re.search(r"^##\s+3\.\s+Visual Proof.*?\n(.*)\Z", md, re.M | re.S)
    awaiting_rows = 0
    if m_sec:
        for line in m_sec.group(1).splitlines():
            if line.startswith("|") and "[AWAITING FEEDBACK]" in line and "Statuses" not in line:
                awaiting_rows += 1
    return done, done + todo, awaiting_rows


def build_state() -> dict[str, Any]:
    auto = parse_autopilot()
    roadmap = read_text("docs/company/ROADMAP.md")
    vsp = read_text("VERTICAL_SLICE_PLAN.md")
    p0_done, p0_total = parse_p0_progress(vsp)
    art_done, art_total, awaiting_proofs = parse_art_queue()
    inbox_open = parse_inbox_open()
    queue = parse_queue(roadmap)

    m0_done, m0_total = parse_section_checkboxes(roadmap, "M0:")
    m1_done, m1_total = parse_section_checkboxes(roadmap, "M1:")
    m2_done, m2_total = parse_section_checkboxes(roadmap, "M2:")
    m3_done, m3_total = parse_section_checkboxes(roadmap, "M3:")
    m4_done, m4_total = parse_section_checkboxes(roadmap, "M4:")

    m0_pct = round(100 * m0_done / m0_total) if m0_total else 0
    # M1 has AwarenessSystem, SpawnSystem, LootSystem already implemented & unit-tested (~35% baseline)
    m1_base = 35 if m1_done == 0 else round(35 + 65 * (m1_done / m1_total))
    m1_pct = min(100, m1_base if m1_total else 35)
    m2_pct = round(100 * m2_done / m2_total) if m2_total else 0
    m3_pct = round(100 * m3_done / m3_total) if m3_total else 0
    m4_pct = round(100 * m4_done / m4_total) if m4_total else 0

    # Weighted Vertical Slice completion (Foundation 40%, M0 10%, M1 15%, M2 15%, M3 10%, M4 10%)
    overall_pct = round(
        100 * 0.40
        + m0_pct * 0.10
        + m1_pct * 0.15
        + m2_pct * 0.15
        + m3_pct * 0.10
        + m4_pct * 0.10
    )

    m0_sub = (
        f"Live audit done · {p0_done}/{p0_total} P0 blockers fixed · P0-2 & P0-4 next"
        if p0_done < p0_total
        else "All P0 blockers fixed · M0 live-browser re-verify"
    )

    milestones = [
        {
            "id": "CORE",
            "title": "Foundation (Phases 0–3, 5, 6)",
            "subtitle": "Core loop, base fortifications, Blight Night, procedural dungeons & Strain Heart",
            "status": "BUILT",
            "pct": 100,
            "color": EMERALD,
            "active": False,
        },
        {
            "id": "M0",
            "title": "M0 — Baseline QA & P0 Stabilization",
            "subtitle": m0_sub,
            "status": "ACTIVE NOW" if parse_milestone_status(roadmap, "M0:") != "DONE" else "DONE",
            "pct": m0_pct,
            "color": AMBER if m0_pct < 100 else EMERALD,
            "active": m0_pct < 100,
        },
        {
            "id": "M1",
            "title": "M1 — Overworld & Cohesion (Phase 4 + D10–D15)",
            "subtitle": "Awareness/Spawn/Loot coded · TerritorySystem, Map Table & D10–D15 remaining",
            "status": parse_milestone_status(roadmap, "M1:"),
            "pct": m1_pct,
            "color": TEAL,
            "active": False,
        },
        {
            "id": "M2",
            "title": "M2 — Brass HUD, Onboarding & Mobile Touch (Phase 7)",
            "subtitle": "Pixelify Sans, Weaver's Watch 5-tab UI, twin-stick 390×844 mobile controls",
            "status": parse_milestone_status(roadmap, "M2:"),
            "pct": m2_pct,
            "color": BLIGHT_VIOLET,
            "active": False,
        },
        {
            "id": "M3",
            "title": "M3 — Moody Audio & Deep-Pulse (Phase 8 + D24)",
            "subtitle": "Offline DSP SFX, somber procedural WebAudio ambience & 60 bpm Deep-Pulse",
            "status": parse_milestone_status(roadmap, "M3:"),
            "pct": m3_pct,
            "color": BLIGHT_VIOLET,
            "active": False,
        },
        {
            "id": "M4",
            "title": "M4 — Balance, Full QA & Public Web Ship (Phase 9)",
            "subtitle": "GameConfig tuning, 60 FPS stress QA, GitHub Pages + itch.io vertical slice",
            "status": parse_milestone_status(roadmap, "M4:"),
            "pct": m4_pct,
            "color": SCARF_RED,
            "active": False,
        },
    ]

    return {
        "date": dt.date.today().isoformat(),
        "sha": git_short_sha(),
        "autopilot": auto,
        "overall_pct": overall_pct,
        "milestones": milestones,
        "p0_done": p0_done,
        "p0_total": p0_total,
        "art_done": art_done,
        "art_total": art_total,
        "awaiting_proofs": awaiting_proofs,
        "inbox_open": inbox_open,
        "queue": queue[:3],
    }


def draw_gradient_bg(img: Image.Image) -> None:
    w, h = img.size
    draw = ImageDraw.Draw(img)
    for y in range(h):
        t = y / max(1, h - 1)
        r = int(BG_TOP[0] + (BG_BOT[0] - BG_TOP[0]) * t)
        g = int(BG_TOP[1] + (BG_BOT[1] - BG_TOP[1]) * t)
        b = int(BG_TOP[2] + (BG_BOT[2] - BG_TOP[2]) * t)
        draw.line([(0, y), (w, y)], fill=(r, g, b))
    # Subtle atmospheric grid lines
    for x in range(40, w, 80):
        draw.line([(x, 0), (x, h)], fill=(26, 30, 41), width=1)
    for y in range(40, h, 80):
        draw.line([(0, y), (w, y)], fill=(26, 30, 41), width=1)


def draw_pill(
    draw: ImageDraw.ImageDraw,
    x: int,
    y: int,
    text: str,
    font: ImageFont.FreeTypeFont,
    fg: tuple[int, int, int],
    bg: tuple[int, int, int],
    border: tuple[int, int, int],
    pad_x: int = 12,
    pad_y: int = 5,
) -> int:
    bbox = draw.textbbox((0, 0), text, font=font)
    tw, th = bbox[2] - bbox[0], bbox[3] - bbox[1]
    w = tw + pad_x * 2
    h = th + pad_y * 2 + 2
    draw.rounded_rectangle([x, y, x + w, y + h], radius=h // 2, fill=bg, outline=border, width=1)
    draw.text((x + pad_x, y + pad_y - bbox[1]), text, font=font, fill=fg)
    return w


def wrap_text(draw: ImageDraw.ImageDraw, text: str, font: ImageFont.FreeTypeFont, max_w: int, max_lines: int = 2) -> list[str]:
    words = text.split()
    lines: list[str] = []
    curr = ""
    for word in words:
        trial = f"{curr} {word}".strip()
        bw = draw.textbbox((0, 0), trial, font=font)[2]
        if bw <= max_w or not curr:
            curr = trial
        else:
            lines.append(curr)
            curr = word
            if len(lines) == max_lines - 1:
                break
    if curr:
        # Ellipsize last line if overflow
        rest_idx = sum(len(l.split()) for l in lines)
        remaining = " ".join(words[rest_idx:])
        line = remaining
        while draw.textbbox((0, 0), line, font=font)[2] > max_w and len(line) > 4:
            line = line[:-4].rstrip() + "..."
        lines.append(line)
    return lines[:max_lines]


def draw_progress_bar(
    draw: ImageDraw.ImageDraw,
    x: int,
    y: int,
    w: int,
    h: int,
    pct: int,
    fill_color: tuple[int, int, int],
    ticks: bool = False,
) -> None:
    radius = h // 2
    draw.rounded_rectangle([x, y, x + w, y + h], radius=radius, fill=TRACK_BG, outline=TRACK_BORDER, width=1)
    if pct > 0:
        fill_w = max(h, int(w * min(100, pct) / 100))
        draw.rounded_rectangle([x + 1, y + 1, x + fill_w - 1, y + h - 1], radius=max(2, radius - 1), fill=fill_color)
        # Top subtle specular highlight
        hi = tuple(min(255, c + 36) for c in fill_color)
        draw.rounded_rectangle(
            [x + 4, y + 3, x + fill_w - 4, y + max(5, h // 3)],
            radius=max(1, radius // 2),
            fill=hi,
        )
    if ticks:
        for frac in (0.25, 0.50, 0.75):
            tx = int(x + w * frac)
            draw.line([(tx, y + 3), (tx, y + h - 3)], fill=(18, 22, 32), width=2)


def render_card(state: dict[str, Any], out_path: Path) -> None:
    W, H = 1600, 980
    img = Image.new("RGB", (W, H), BG_TOP)
    draw_gradient_bg(img)
    draw = ImageDraw.Draw(img)

    # Outer weathered-brass frame & corner rivets
    draw.rounded_rectangle([18, 18, W - 18, H - 18], radius=16, outline=BRASS_DIM, width=2)
    draw.rounded_rectangle([24, 24, W - 24, H - 24], radius=12, outline=(42, 47, 62), width=1)
    for rx, ry in [(36, 36), (W - 36, 36), (36, H - 36), (W - 36, H - 36)]:
        draw.ellipse([rx - 4, ry - 4, rx + 4, ry + 4], fill=BRASS, outline=BG_TOP, width=1)

    # Fonts
    f_title = load_font(34, bold=True)
    f_sub = load_font(15, mono=True)
    f_sec = load_font(15, bold=True, mono=True)
    f_hero_pct = load_font(44, bold=True)
    f_m_title = load_font(18, bold=True)
    f_m_sub = load_font(13)
    f_m_pct = load_font(17, bold=True, mono=True)
    f_pill = load_font(12, bold=True, mono=True)
    f_card_num = load_font(30, bold=True)
    f_body = load_font(14)
    f_body_bold = load_font(14, bold=True)
    f_small = load_font(12, mono=True)

    # Header
    hx, hy = 52, 46
    draw.rounded_rectangle([hx, hy + 4, hx + 7, hy + 58], radius=3, fill=SCARF_RED)
    draw.text((hx + 20, hy), "BLIGHTMIND", font=f_title, fill=TEXT_PRI)
    draw.text(
        (hx + 22, hy + 42),
        f"VERTICAL SLICE ROADMAP  ·  {state['date']}  ·  MAIN @ {state['sha']}",
        font=f_sub,
        fill=BRASS_BRIGHT,
    )

    # Top-right pills (right-aligned)
    auto = state["autopilot"]
    status_up = auto["status"].upper()
    pills = [
        (
            f"AUTOPILOT: {status_up} · 9:30 PM MST",
            EMERALD if status_up == "ACTIVE" else AMBER,
            (22, 42, 36) if status_up == "ACTIVE" else (48, 38, 22),
            EMERALD if status_up == "ACTIVE" else AMBER,
        ),
        (
            auto["tests_label"],
            TEAL,
            (20, 40, 44),
            TEAL,
        ),
    ]
    px = W - 52
    for label, fg, bg, border in reversed(pills):
        bbox = draw.textbbox((0, 0), label, font=f_pill)
        pw = (bbox[2] - bbox[0]) + 24
        px -= pw
        draw_pill(draw, px, hy + 12, label, f_pill, fg, bg, border)
        px -= 12

    # Hero Overall Progress Card
    hero_x, hero_y, hero_w, hero_h = 52, 126, W - 104, 134
    draw.rounded_rectangle(
        [hero_x, hero_y, hero_x + hero_w, hero_y + hero_h],
        radius=12,
        fill=CARD_BG,
        outline=BRASS_DIM,
        width=2,
    )
    draw.text((hero_x + 24, hero_y + 18), "OVERALL VERTICAL SLICE PROGRESS", font=f_sec, fill=BRASS_BRIGHT)
    draw.text(
        (hero_x + 24, hero_y + 40),
        "Target: Free Public Web Vertical Slice (GitHub Pages + itch.io · Desktop + Mobile Touch)",
        font=f_m_sub,
        fill=TEXT_SEC,
    )
    pct_str = f"{state['overall_pct']}%"
    pbbox = draw.textbbox((0, 0), pct_str, font=f_hero_pct)
    draw.text((hero_x + hero_w - 26 - (pbbox[2] - pbbox[0]), hero_y + 12), pct_str, font=f_hero_pct, fill=BRASS_BRIGHT)

    # Overall segmented/smooth bar
    draw_progress_bar(draw, hero_x + 24, hero_y + 72, hero_w - 48, 26, state["overall_pct"], BRASS, ticks=True)
    draw.text(
        (hero_x + 24, hero_y + 106),
        "Weighted:  Foundation (Ph 0–3, 5, 6) 40%  ·  M0 QA & P0 Fixes 10%  ·  M1 Overworld 15%  ·  M2 UI/Touch 15%  ·  M3 Audio 10%  ·  M4 Ship 10%",
        font=f_small,
        fill=TEXT_MUTED,
    )

    # Main 2-column layout
    col_y = 282
    left_x, left_w = 52, 976
    right_x, right_w = left_x + left_w + 24, W - 52 - (left_x + left_w + 24)

    # Left column header
    draw.text((left_x + 4, col_y), "KEY ROADMAP MILESTONES", font=f_sec, fill=BRASS_BRIGHT)
    my = col_y + 26
    card_h = 92
    card_gap = 12

    for m in state["milestones"]:
        is_act = m["active"]
        bg = CARD_BG_ACTIVE if is_act else CARD_BG
        border = AMBER if is_act else CARD_BORDER
        bw = 2 if is_act else 1
        draw.rounded_rectangle([left_x, my, left_x + left_w, my + card_h], radius=10, fill=bg, outline=border, width=bw)

        # Left color accent bar
        draw.rounded_rectangle([left_x + 12, my + 14, left_x + 17, my + card_h - 14], radius=2, fill=m["color"])

        # Title + Status pill
        draw.text((left_x + 30, my + 12), m["title"], font=f_m_title, fill=TEXT_PRI)
        st = m["status"]
        if st in ("BUILT", "DONE"):
            s_fg, s_bg = EMERALD, (20, 44, 34)
        elif "ACTIVE" in st:
            s_fg, s_bg = AMBER, (54, 40, 20)
        elif "PROGRESS" in st:
            s_fg, s_bg = TEAL, (20, 42, 46)
        else:
            s_fg, s_bg = TEXT_MUTED, (30, 34, 46)
        s_bbox = draw.textbbox((0, 0), st, font=f_pill)
        sw = (s_bbox[2] - s_bbox[0]) + 24
        draw_pill(draw, left_x + left_w - sw - 84, my + 12, st, f_pill, s_fg, s_bg, s_fg)

        # Percentage readout
        mpct = f"{m['pct']}%"
        mb = draw.textbbox((0, 0), mpct, font=f_m_pct)
        draw.text((left_x + left_w - 20 - (mb[2] - mb[0]), my + 13), mpct, font=f_m_pct, fill=TEXT_PRI if m["pct"] > 0 else TEXT_MUTED)

        # Subtitle
        draw.text((left_x + 30, my + 38), m["subtitle"], font=f_m_sub, fill=TEXT_SEC)

        # Progress bar
        draw_progress_bar(draw, left_x + 30, my + 63, left_w - 50, 14, m["pct"], m["color"])

        my += card_h + card_gap

    # Parked M5 note below left column
    draw.rounded_rectangle([left_x, my, left_x + left_w, my + 36], radius=8, fill=(21, 24, 34), outline=(44, 49, 64), width=1)
    draw.text(
        (left_x + 16, my + 10),
        "M5 — Family Co-op (Phase 10):  PARKED (Post-Slice — network/platform stubs compiling cleanly)",
        font=f_small,
        fill=TEXT_MUTED,
    )

    # Right column: 3 Telemetry Cards
    draw.text((right_x + 4, col_y), "STUDIO TELEMETRY & QUEUE", font=f_sec, fill=BRASS_BRIGHT)
    ry = col_y + 26

    # Card 1: Weekly Budget
    c1_h = 166
    draw.rounded_rectangle([right_x, ry, right_x + right_w, ry + c1_h], radius=10, fill=CARD_BG, outline=CARD_BORDER, width=1)
    draw.text((right_x + 20, ry + 16), f"WEEKLY BUDGET ({auto['iso_week']})", font=f_sec, fill=BRASS_BRIGHT)
    spent, cap = auto["spent_units"], max(1, auto["cap_units"])
    rem = max(0, cap - spent)
    draw.text((right_x + 20, ry + 40), f"{spent} / {cap} units", font=f_card_num, fill=TEXT_PRI)
    draw.text((right_x + 210, ry + 52), f"({round(100 * spent / cap)}% of {auto['budget_pct']}% knob)", font=f_m_sub, fill=TEXT_SEC)

    # Segmented unit blocks (up to 10 segments visually)
    seg_n = min(cap, 10)
    seg_gap = 6
    seg_total_w = right_w - 40
    seg_w = (seg_total_w - seg_gap * (seg_n - 1)) // seg_n
    filled_segs = round(seg_n * spent / cap)
    sy = ry + 92
    for i in range(seg_n):
        sx = right_x + 20 + i * (seg_w + seg_gap)
        fill = TEAL if i < filled_segs else TRACK_BG
        out = TEAL if i < filled_segs else TRACK_BORDER
        draw.rounded_rectangle([sx, sy, sx + seg_w, sy + 20], radius=4, fill=fill, outline=out, width=1)

    draw.text(
        (right_x + 20, ry + 126),
        f"{rem} units banked for remaining weekdays  ·  Mon–Fri 9:30 PM MST",
        font=f_small,
        fill=TEXT_SEC,
    )

    # Card 2: QA, Art & Inbox Health
    ry += c1_h + 14
    c2_h = 176
    draw.rounded_rectangle([right_x, ry, right_x + right_w, ry + c2_h], radius=10, fill=CARD_BG, outline=CARD_BORDER, width=1)
    draw.text((right_x + 20, ry + 16), "QA, ART & CEO INBOX GATES", font=f_sec, fill=BRASS_BRIGHT)

    rows = [
        (
            "M0 QA Gate",
            f"{state['p0_done']}/{state['p0_total']} P0s fixed · Re-verify pending",
            AMBER if state["p0_done"] < state["p0_total"] else EMERALD,
        ),
        (
            "Art Track (D18–21)",
            f"{state['art_done']}/{state['art_total']} sets · ART-00 Style Board queued",
            BLIGHT_VIOLET,
        ),
        (
            "Proof Cards",
            f"{state['awaiting_proofs']} [AWAITING FEEDBACK]" if state["awaiting_proofs"] else "0 awaiting feedback",
            AMBER if state["awaiting_proofs"] else TEXT_SEC,
        ),
        (
            "CEO Inbox",
            f"{state['inbox_open']} [OPEN] decisions" if state["inbox_open"] else "0 [OPEN] — all aligned",
            SCARF_RED if state["inbox_open"] else EMERALD,
        ),
    ]
    iy = ry + 48
    for label, val, color in rows:
        draw.ellipse([right_x + 20, iy + 5, right_x + 28, iy + 13], fill=color)
        draw.text((right_x + 38, iy), f"{label}:", font=f_body_bold, fill=TEXT_PRI)
        draw.text((right_x + 190, iy), val, font=f_body, fill=color if color != TEXT_SEC else TEXT_SEC)
        iy += 29

    # Card 3: Next Up Autopilot Queue
    ry += c2_h + 14
    c3_h = (my + 36) - ry
    draw.rounded_rectangle([right_x, ry, right_x + right_w, ry + c3_h], radius=10, fill=CARD_BG, outline=CARD_BORDER, width=1)
    draw.text((right_x + 20, ry + 16), "NEXT UP — SAFE-LANE QUEUE", font=f_sec, fill=BRASS_BRIGHT)

    qy = ry + 48
    for idx, item in enumerate(state["queue"], start=1):
        # Unit badge
        u_color = BRASS_BRIGHT if idx == 1 else TEXT_SEC
        u_bg = (52, 42, 24) if idx == 1 else (30, 34, 46)
        draw_pill(draw, right_x + 20, qy, item["units"], f_pill, u_color, u_bg, u_color, pad_x=9, pad_y=4)
        # Title + owner
        lines = wrap_text(draw, item["title"], f_body_bold, right_w - 86, max_lines=2)
        ty = qy
        for line in lines:
            draw.text((right_x + 68, ty), line, font=f_body_bold, fill=TEXT_PRI if idx == 1 else TEXT_SEC)
            ty += 19
        draw.text((right_x + 68, ty + 2), f"Owner: {item['owner']}", font=f_small, fill=TEXT_MUTED)
        qy += 78
        if idx < len(state["queue"]):
            draw.line([(right_x + 20, qy - 12), (right_x + right_w - 20, qy - 12)], fill=(38, 43, 58), width=1)

    out_path.parent.mkdir(parents=True, exist_ok=True)
    img.save(out_path, format="PNG")


def main() -> None:
    parser = argparse.ArgumentParser(description="Render Blightmind Roadmap Progress Card PNG")
    parser.add_argument("--out", required=True, help="Output PNG path")
    args = parser.parse_args()
    state = build_state()
    out = Path(args.out)
    render_card(state, out)
    print(f"Rendered roadmap card ({state['overall_pct']}% overall) -> {out}")


if __name__ == "__main__":
    main()
