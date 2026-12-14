#!/usr/bin/env python3
"""Add 'Multibagger Hunter' to the live dashboard's left menu. Display only (reads mbh/multibagger.json from GitHub in the browser).
Usage: python3 install_mbh.py <dashboard.html> <mbh.js>. Every anchor must match exactly once, else NOTHING is written."""
import sys
from pathlib import Path
html, js = Path(sys.argv[1]), Path(sys.argv[2]).read_text(encoding="utf-8")
s = html.read_text(encoding="utf-8")
if 'id="tab-mbh"' in s:
    print("already installed"); sys.exit(0)
EDITS = [
 ('<a href="#crypto" data-p="crypto"><span class="ic">🪙</span>Crypto Scout</a>',
  '<a href="#crypto" data-p="crypto"><span class="ic">🪙</span>Crypto Scout</a>\n<a href="#mbh" data-p="mbh"><span class="ic">🚀</span>Multibagger Hunter</a>'),
 ('<div id="tab-crypto" data-page="crypto"><div class="card sm mut">loading Crypto Scout…</div></div>',
  '<div id="tab-crypto" data-page="crypto"><div class="card sm mut">loading Crypto Scout…</div></div>\n'
  '<div id="tab-mbh" data-page="mbh"><div class="card sm mut">loading Multibagger Hunter…</div></div>'),
 ("const PT={overview:'Overview',", js + "\nconst PT={overview:'Overview',mbh:'Multibagger Hunter',"),
 ("if(p==='crypto')cryLoad();", "if(p==='crypto')cryLoad();if(p==='mbh')mbhLoad();"),
]
for old, new in EDITS:
    n = s.count(old)
    if n != 1:
        sys.exit(f"STOP, nothing written: anchor found {n} times: {old[:60]!r}")
    s = s.replace(old, new)
html.write_text(s, encoding="utf-8")
print("installed OK")
