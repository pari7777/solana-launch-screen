#!/usr/bin/env python3
# Used 10 Dec 2026 to add the SME IPO Radar to the live server, whose code had moved ahead of GitHub (left-menu dashboard).
"""Install the SME IPO Radar into the live Angel Quant AI dashboard (left menu -> SME IPO Radar).
Usage: sudo python3 scripts/sme_install_live.py <angel-quant-ai dir> <git sha>
1. downloads 6 new files from GitHub at that exact commit and checks their sha256;
2. makes small anchored edits to app/api/server.py, app/config.py, app/engine.py, app/static/dashboard.html.
Every anchor must match exactly once, else NOTHING is written. Running it twice changes nothing the second time."""
import hashlib, sys, urllib.request
from pathlib import Path

ROOT, SHA = Path(sys.argv[1]), sys.argv[2]
FILES = {
 "app/ai/sme.py": "c2272582e6055b6e80cadfe38cc92c8e4e8188edebbaa36ddb20a46ed2342a9e",
 "app/static/sme/sme.js": "ee7288cbcf81ca690bf2deb45fcd53f49724ef94aa8a389b2eb6357a0bc834bb",
 "app/static/sme/smebrain.js": "3f1e4f4e9bb0d5f238e101ce5538f00a5550dd9342f87b6e31d5c575d258684e",
 "app/static/sme/sme_ipo_research.json": "0f52a725e2ddb0487a5b52f91bcef90b066cd6cf0b829ad623c61119ffca1bd3",
 "scripts/sme_research_tool.py": "0acc33545f0ccfaef609d397d397ddb6d66d044890d37baf9f6e46081b09abd7",
 "tests/test_sme.py": "5be1d11e138f06539a801e9f9dcd63e2a86df84767c34440817920acd711d2a4"
}
CSS = ".sme th.n,.sme td.n{text-align:right}.sme td.why{min-width:440px}.sme tr[data-sipo]{cursor:pointer}.sme tr[data-sipo]:hover td{background:var(--bg)}\n.sme .vp{display:inline-block;padding:1px 8px;border-radius:99px;border:1px solid currentColor;font-size:12px;font-weight:600;white-space:nowrap}.sme .vp.g{color:var(--g)}.sme .vp.r{color:var(--r)}.sme .vp.a{color:var(--a)}\n.sme .sb{display:inline-block;min-width:30px;text-align:center;padding:1px 4px;border-radius:4px;font-weight:600}.sme .sb.hi{background:color-mix(in srgb,var(--g) 20%,transparent)}.sme .sb.mid{background:color-mix(in srgb,var(--a) 20%,transparent)}.sme .sb.lo{background:color-mix(in srgb,var(--r) 20%,transparent)}\n.sme .card.in{background:var(--bg);margin-top:12px}.sme h3{font-size:14px;margin:0 0 6px}.sme .big{font-size:20px;font-weight:650;line-height:1.2}.sme .txt{max-width:80ch;line-height:1.5;margin:4px 0 0}\n.sme ol,.sme ul.l{margin:0;padding-left:1.2em;display:grid;gap:4px}.sme ul.flag li::marker{color:var(--r)}\n.sme .facts{display:grid;gap:8px 14px;grid-template-columns:repeat(auto-fit,minmax(min(100%,150px),1fr))}.sme .facts div{min-width:0}.sme .facts .k{display:block;font-size:12px;color:var(--mut)}.sme .facts .v{overflow-wrap:anywhere;font-variant-numeric:tabular-nums}\n.sme .g3{display:grid;gap:0 12px;grid-template-columns:repeat(auto-fit,minmax(min(100%,260px),1fr))}\n.sme .scen{display:grid;gap:10px;grid-template-columns:repeat(auto-fit,minmax(min(100%,220px),1fr))}.sme .scen>div{border:1px solid var(--line);border-top:3px solid var(--line);border-radius:8px;padding:10px;background:var(--card)}.sme .scen .bull{border-top-color:var(--g)}.sme .scen .base{border-top-color:var(--a)}.sme .scen .bear{border-top-color:var(--r)}\n.sme .sch{position:relative}.sme .sch svg{display:block;width:100%;height:auto;overflow:visible}.sme .sch text{fill:var(--mut);font-size:11px}\n.sme .tip{position:absolute;pointer-events:none;background:var(--card);border:1px solid var(--line);border-radius:6px;padding:4px 8px;font-size:12px;white-space:nowrap;box-shadow:0 2px 8px rgba(0,0,0,.15);z-index:3}\n.sme .lg{display:flex;flex-wrap:wrap;gap:6px 14px;font-size:12px;color:var(--mut);margin:4px 0 6px}.sme .lg i{display:inline-block;width:10px;height:10px;border-radius:2px;margin-right:5px;vertical-align:-1px}\n.sme .pick button[aria-pressed=true]{background:var(--ink);color:var(--card);border-color:var(--ink)}.sme #smeDeep{scroll-margin-top:120px}.sme details summary{cursor:pointer}\n"
ROUTES = "    @app.get(\"/api/sme\", dependencies=[Depends(auth)])\n    async def sme():\n        return JSONResponse(engine.sme.snapshot())\n\n    @app.post(\"/api/sme/refresh\", dependencies=[Depends(auth), Depends(same_origin)])\n    async def sme_refresh():\n        if engine.sme.running:\n            return {\"msg\": \"Already checking for a new research file.\"}\n        if time.time() - engine.sme.checked_at < 60:\n            return {\"msg\": \"Checked less than a minute ago — try again shortly.\"}\n        r = await engine.sme.refresh()\n        return {\"msg\": {\"updated\": \"New research file loaded.\", \"no change\": \"No newer research file yet.\"}.get(r, r)}\n\n    SME_FILES = {\"smebrain.js\": \"application/javascript; charset=utf-8\", \"sme.js\": \"application/javascript; charset=utf-8\"}\n\n    @app.get(\"/sme/{name}\", dependencies=[Depends(auth)])\n    async def sme_file(name: str):\n        if name not in SME_FILES:\n            raise HTTPException(404, \"not found\")\n        return Response((STATIC / \"sme\" / name).read_text(encoding=\"utf-8\"), media_type=SME_FILES[name],\n                        headers={\"Cache-Control\": \"no-cache\"})\n\n"

def get(rel):
    url = f"https://raw.githubusercontent.com/pari7777/solana-launch-screen/{SHA}/angel-quant-ai/{rel}"
    with urllib.request.urlopen(urllib.request.Request(url, headers={"User-Agent": "aq-sme-install"}), timeout=60) as r:
        b = r.read()
    h = hashlib.sha256(b).hexdigest()
    if h != FILES[rel]:
        raise SystemExit(f"checksum mismatch for {rel}: {h}")
    return b

EDITS = {
 "app/api/server.py": ("engine.sme.snapshot", [
   ("from fastapi.responses import HTMLResponse, JSONResponse, StreamingResponse",
    "from fastapi.responses import HTMLResponse, JSONResponse, Response, StreamingResponse"),
   ('        return {"ok": True, "status": engine.status, "mode": engine.mode}',
    '        # sme_asof: research date of the SME file the bot is showing (lets the daily research task confirm the bot picked it up)\n'
    '        return {"ok": True, "status": engine.status, "mode": engine.mode,\n'
    '                "sme_asof": engine.sme.snapshot()["asOf"] if engine.s.sme_enabled else None}'),
   ('    @app.get("/api/test-report", dependencies=[Depends(auth)])',
    ROUTES + '    @app.get("/api/test-report", dependencies=[Depends(auth)])'),
 ]),
 "app/config.py": ("sme_data_url", [
   ("    world_enabled: bool = True\n    world_every_min: int = 60\n",
    "    world_enabled: bool = True\n    world_every_min: int = 60\n"
    "    # SME IPO Radar (dashboard SME tab): daily research file written by a scheduled Claude task to the sme-data branch,\n"
    "    # checked every sme_every_min minutes. Display only — the bot never applies for or trades SME IPOs.\n"
    "    sme_enabled: bool = True\n    sme_every_min: int = 15\n"
    '    sme_data_url: str = "https://raw.githubusercontent.com/pari7777/solana-launch-screen/sme-data/sme/sme_ipo_research.json"\n'),
 ]),
 "app/engine.py": ("SmeRadar", [
   ("        self.world = WorldBrain(self)                     # world markets deep dive: hourly odds + self-grading (display only)\n",
    "        self.world = WorldBrain(self)                     # world markets deep dive: hourly odds + self-grading (display only)\n"
    "        from app.ai.sme import SmeRadar\n"
    "        self.sme = SmeRadar(self)                         # SME IPO radar page: daily research file + SME Brain (display only)\n"),
   ("            asyncio.create_task(self.world.loop())        # world deep dive needs no broker login\n",
    "            asyncio.create_task(self.world.loop())        # world deep dive needs no broker login\n"
    "        if self.s.sme_enabled:\n"
    "            asyncio.create_task(self.sme.loop())          # SME IPO radar needs no broker login either\n"),
 ]),
 "app/static/dashboard.html": ('id="tab-sme"', [
   ("[hidden]{display:none!important}", CSS + "[hidden]{display:none!important}"),
   ('<span class="ic">🏦</span>SME IPO</a>', '<span class="ic">🏦</span>SME IPO Radar</a>'),
   ("ipo:'SME IPO',", "ipo:'SME IPO Radar',"),
   ('<div class="card" data-page="ipo"><h2>🏦 SME IPO — open and upcoming (NSE)</h2>',
    '<div class="dd sme" id="tab-sme" data-page="ipo" style="display:grid;gap:14px;min-width:0"><div class="card sm mut">loading the SME IPO radar…</div></div>\n'
    '<div class="card" data-page="ipo"><h2>📋 Live from NSE — IPOs open and upcoming</h2>'),
   ("const PT={",
    "/* ───────── SME IPO Radar (left menu → SME IPO Radar; its scripts load on first open) ───────── */\n"
    "let smeP=null;\n"
    "function smeScript(src){return new Promise((ok,no)=>{const s=document.createElement('script');s.src=src;s.onload=ok;s.onerror=()=>no(new Error(src));document.head.appendChild(s)})}\n"
    "function smeLoad(){if(!smeP)smeP=smeScript('/sme/smebrain.js').then(()=>smeScript('/sme/sme.js'));\n"
    " smeP.then(()=>window.SME.open()).catch(()=>{smeP=null;$('tab-sme').innerHTML='<div class=\"card mut\">The SME radar could not load — reload the page to try again.</div>'})}\n"
    "const PT={"),
   ("if(w)dLoad();if(xPages().includes(p))xLoad(p);", "if(w)dLoad();if(p==='ipo')smeLoad();if(xPages().includes(p))xLoad(p);"),
 ]),
}

def main():
    new_text, done = {}, []
    for rel, (marker, edits) in EDITS.items():
        p = ROOT / rel
        s = p.read_text(encoding="utf-8")
        if marker in s:
            done.append(f"{rel}: already installed")
            continue
        for old, new in edits:
            n = s.count(old)
            if n != 1:
                raise SystemExit(f"STOP, nothing written: anchor found {n} times in {rel}: {old[:70]!r}")
            s = s.replace(old, new)
        new_text[rel] = s
    blobs = {rel: get(rel) for rel in FILES}
    for rel, b in blobs.items():
        p = ROOT / rel
        p.parent.mkdir(parents=True, exist_ok=True)
        p.write_bytes(b)
    for rel, s in new_text.items():
        (ROOT / rel).write_text(s, encoding="utf-8")
        done.append(f"{rel}: edited")
    print("SME install OK:", "; ".join(done), f"; {len(blobs)} files from {SHA[:7]}")

main()
