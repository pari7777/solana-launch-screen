#!/usr/bin/env python3
"""Add '50cr stock' (Small-Cap Growth Finder, companies under ₹200 Cr) to the live dashboard's left menu, just below SME Stock Picks.
Display only: the page reads sme/microcap.json from GitHub in the browser. No bot restart, no API change.
Usage: python3 install_live.py <dashboard.html> <microcap_bundle.js>. Every anchor must match exactly once, else NOTHING is written."""
import sys
from pathlib import Path

html, js = Path(sys.argv[1]), Path(sys.argv[2]).read_text(encoding="utf-8")
s = html.read_text(encoding="utf-8")
if 'id="tab-mcap"' in s:
    # upgrade: replace the previous bundle between the markers
    a, b = s.find("/* MCBUNDLE-START */"), s.find("/* MCBUNDLE-END */")
    if a < 0 or b < a:
        sys.exit("STOP, nothing written: installed page found but bundle markers missing")
    s = s[:a] + js.strip() + s[b + len("/* MCBUNDLE-END */"):]
    s = s.replace('<span class="ic">🌱</span>Small-Cap Growth</a>', '<span class="ic">🌱</span>50cr stock</a>').replace("mcap:'Small-Cap Growth Finder',", "mcap:'50cr stock',")
    html.write_text(s, encoding="utf-8"); print("upgraded OK"); sys.exit(0)
EDITS = [
    ('<a href="#smestk" data-p="smestk"><span class="ic">📈</span>SME Stock Picks</a>',
     '<a href="#smestk" data-p="smestk"><span class="ic">📈</span>SME Stock Picks</a>\n<a href="#mcap" data-p="mcap"><span class="ic">🌱</span>50cr stock</a>'),
    ('<div id="tab-smestk" data-page="smestk"><div class="card sm mut">loading SME Stock Picks…</div></div>',
     '<div id="tab-smestk" data-page="smestk"><div class="card sm mut">loading SME Stock Picks…</div></div>\n'
     '<div id="tab-mcap" data-page="mcap"><div class="card sm mut">loading Small-Cap Growth Finder…</div></div>'),
    ("\nconst PT={overview:'Overview',smestk:'SME Stock Picks',", "\n" + js.strip() + "\nconst PT={overview:'Overview',mcap:'50cr stock',smestk:'SME Stock Picks',"),
    ("if(p==='smestk')stkLoad();", "if(p==='smestk')stkLoad();if(p==='mcap')mcLoad();"),
]
for old, new in EDITS:
    n = s.count(old)
    if n != 1:
        sys.exit(f"STOP, nothing written: anchor found {n} times: {old[:70]!r}")
    s = s.replace(old, new)
html.write_text(s, encoding="utf-8")
print("installed OK")
