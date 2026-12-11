# Headless check of the SME Stock Picks page on the live dashboard (password read from .env, never printed)
set -e
cd /opt/angel-quant/angel-quant-ai
PW=$(sudo grep -E '^DASHBOARD_PASSWORD=' .env | head -1 | cut -d= -f2- | sed -e 's/^"//' -e 's/"$//' -e "s/^'//" -e "s/'$//")
cat > /tmp/smestk_check.py <<'PY'
import os
from playwright.sync_api import sync_playwright
with sync_playwright() as p:
    b = p.chromium.launch()
    pg = b.new_page(http_credentials={"username": "admin", "password": os.environ["PW"]}, viewport={"width": 1280, "height": 1600})
    errs = []
    pg.on("pageerror", lambda e: errs.append(str(e)))
    pg.goto("http://localhost:8000/#smestk", wait_until="networkidle")
    pg.wait_for_timeout(6000)
    t = pg.inner_text("#tab-smestk")[:300].replace("\n", " | ")
    n = pg.locator("#tab-smestk .cards .card").count()
    menu = pg.locator('a[data-p="smestk"]').count()
    pg.goto("http://localhost:8000/#crypto"); pg.wait_for_timeout(1500)
    pg.goto("http://localhost:8000/#overview"); pg.wait_for_timeout(1500)
    print("MENU", menu, "CARDS", n, "ERRORS", errs[:5])
    print("TEXT", t)
    b.close()
PY
timeout 300 sudo docker run --rm --network container:angel-quant-ai-bot-1 -e PW="$PW" -v /tmp/smestk_check.py:/c.py:ro mcr.microsoft.com/playwright/python:v1.48.0-noble sh -c "pip install -q playwright==1.48.0 >/dev/null 2>&1; python /c.py" 2>&1 | grep -E "MENU|TEXT|Error|error" | head -20
rm -f /tmp/smestk_check.py
