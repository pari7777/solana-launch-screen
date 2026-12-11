#!/usr/bin/env python3
"""Add 'SME Stock Picks' to the live dashboard's left menu. Display only (reads the scan file from GitHub in the browser).
Usage: sudo python3 install.py <dashboard.html> <stk.js>. Every anchor must match exactly once, else NOTHING is written."""
import sys
from pathlib import Path

html, js = Path(sys.argv[1]), Path(sys.argv[2]).read_text(encoding="utf-8")
s = html.read_text(encoding="utf-8")
if 'id="tab-smestk"' in s:
    print("already installed"); sys.exit(0)
EDITS = [
 ('<a href="#crypto" data-p="crypto"><span class="ic">🪙</span>Crypto Scout</a>',
  '<a href="#crypto" data-p="crypto"><span class="ic">🪙</span>Crypto Scout</a>\n<a href="#smestk" data-p="smestk"><span class="ic">📈</span>SME Stock Picks</a>'),
 ('<div id="tab-crypto" data-page="crypto"><div class="card sm mut">loading Crypto Scout…</div></div>',
  '<div id="tab-crypto" data-page="crypto"><div class="card sm mut">loading Crypto Scout…</div></div>\n'
  '<div id="tab-smestk" data-page="smestk"><div class="card sm mut">loading SME Stock Picks…</div></div>'),
 ("const PT={overview:'Overview',", js + "\nconst PT={overview:'Overview',smestk:'SME Stock Picks',"),
 ("if(p==='crypto')cryLoad();", "if(p==='crypto')cryLoad();if(p==='smestk')stkLoad();"),
]
for old, new in EDITS:
    n = s.count(old)
    if n != 1:
        sys.exit(f"STOP, nothing written: anchor found {n} times: {old[:60]!r}")
    s = s.replace(old, new)
html.write_text(s, encoding="utf-8")
print("installed OK")
