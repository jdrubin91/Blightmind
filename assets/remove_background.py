#!/usr/bin/env python3
"""
Shim for backward compatibility. Delegates to tools/art/remove_background.py.
"""
import sys
import os

repo_root = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
tools_dir = os.path.join(repo_root, 'tools', 'art')
if tools_dir not in sys.path:
    sys.path.insert(0, tools_dir)

from remove_background import main, remove_background, despill, parse_hex_color, TEMPLATES

if __name__ == '__main__':
    main()
