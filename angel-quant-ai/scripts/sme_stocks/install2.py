#!/usr/bin/env python3
"""Upgrade the live 'SME Stock Picks' page script (v1 -> v2 with settings). Usage: install2.py <dashboard.html> <stk2.js>. Writes nothing on any mismatch."""
import sys
from pathlib import Path
html, js = Path(sys.argv[1]), Path(sys.argv[2]).read_text(encoding="utf-8")
s = html.read_text(encoding="utf-8")
if "v2: settings / multi-parameter filters" in s:
    print("already v2"); sys.exit(0)
a = s.find("/* ───────── SME Stock Picks (left menu")
b = s.find("\nconst PT={overview:'Overview',smestk:")
if a < 0 or b < 0 or b < a or s.count("/* ───────── SME Stock Picks (left menu") != 1:
    sys.exit("STOP, nothing written: v1 block not found exactly once")
s = s[:a] + js.rstrip() + s[b:]
html.write_text(s, encoding="utf-8")
print("upgraded to v2 OK")
