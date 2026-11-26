"""SME IPO Radar on the bot server — data for the dashboard's SME IPO tab.

The research itself (SME IPOs open now, opening soon or just listed; GMP, subscription, financials, red flags, verdicts and
prices after listing) is done once each NSE trading day after the close by a scheduled Claude research task. That task
writes one JSON file to the `sme-data` branch of this repository (sme/sme_ipo_research.json), so data updates never
touch `main` and never rebuild or restart the bot. This module:
  1. fetches that file from GitHub every SME_EVERY_MIN minutes (default 15; with an ETag, so an unchanged file is cheap);
  2. checks it has the expected tables and keeps the newest good copy in memory and in the kv store, so the tab survives
     restarts and GitHub outages; until the first fetch it uses the copy shipped with the code (app/static/sme/);
  3. serves it to the dashboard at /api/sme. The SME Brain (app/static/sme/smebrain.js) runs in the browser on it.
Display only: nothing here applies for IPOs or places, sizes or blocks a trade.
"""
from __future__ import annotations

import asyncio
import hashlib
import json
import logging
import time
from datetime import datetime, timezone
from pathlib import Path

import httpx

log = logging.getLogger("aq.sme")
KV = "sme_radar"
STATIC = Path(__file__).resolve().parents[1] / "static" / "sme"
BUNDLED = STATIC / "sme_ipo_research.json"
TABLES = ("ipos", "financials", "gmp", "subscription", "profile", "lists", "objects", "leadTrack", "links", "tracking",
          "training", "themes", "market", "calls")
MAX_BYTES = 5_000_000


def validate(d) -> str | None:
    """None when `d` looks like an SME research file, else the reason it doesn't."""
    if not isinstance(d, dict):
        return "not a JSON object"
    if not isinstance(d.get("ipos"), list):
        return "no ipos table"
    for k in TABLES:
        if k in d and not isinstance(d[k], list):
            return f"{k} is not a list"
    for r in d["ipos"]:
        if not isinstance(r, dict) or not r.get("ipo") or not r.get("name"):
            return "an IPO row has no id or name"
    return None


def as_of(d) -> str:
    """The research date written in the file (market row 'today'), '' if missing."""
    for m in (d or {}).get("market") or []:
        if isinstance(m, dict) and m.get("key") == "today":
            return str(m.get("value") or "")
    return ""


def stamp(d) -> tuple[str, str]:
    """(research date, update time) — used to keep whichever copy is newer."""
    meta = (d or {}).get("meta") if isinstance(d, dict) else None
    return as_of(d), str((meta or {}).get("updatedAt") or "") if isinstance(meta, dict) else ""


def _iso(ts: float) -> str | None:
    return datetime.fromtimestamp(ts, timezone.utc).strftime("%Y-%m-%dT%H:%M:%SZ") if ts else None


class SmeRadar:
    def __init__(self, engine):
        self.e = engine
        self.data: dict | None = None
        self.source = ""
        self.sha = ""
        self.etag = ""
        self.fetched_at = 0.0          # when the copy in use was downloaded
        self.checked_at = 0.0          # when GitHub was last asked
        self.error = ""
        self.running = False
        self.loaded = False

    def _bundled(self) -> dict | None:
        try:
            d = json.loads(BUNDLED.read_text(encoding="utf-8"))
            return d if validate(d) is None else None
        except Exception as ex:  # noqa: BLE001
            log.warning("sme bundled copy: %s", ex)
            return None

    def _use_bundled_if_newer(self) -> None:
        b = self._bundled()
        if b is not None and (self.data is None or stamp(b) > stamp(self.data)):
            self.data, self.source, self.sha, self.etag, self.fetched_at = b, "bundled copy", "", "", 0.0

    async def load(self) -> None:
        """Saved copy from the kv store, or the bundled one if that is newer (e.g. right after a code update)."""
        try:
            st = await self.e.store.kv_get(KV)
            if isinstance(st, dict) and validate(st.get("data")) is None:
                self.data, self.source = st["data"], "saved copy"
                self.sha, self.etag, self.fetched_at = st.get("sha") or "", st.get("etag") or "", float(st.get("fetchedAt") or 0)
        except Exception as ex:  # noqa: BLE001
            log.warning("sme load: %s", ex)
        self._use_bundled_if_newer()
        self.loaded = True

    async def refresh(self) -> str:
        """Ask GitHub for the research file; keep it if it is valid and not older than the copy in use."""
        url = (self.e.s.sme_data_url or "").strip()
        if not url:
            return "no data address set"
        if self.running:
            return "already checking"
        self.running = True
        try:
            if not self.loaded:
                await self.load()
            h = {"Accept": "application/json", "User-Agent": "angel-quant-ai"}
            if self.etag:
                h["If-None-Match"] = self.etag
            async with httpx.AsyncClient(timeout=25, follow_redirects=True) as c:
                r = await c.get(url, headers=h)
            if r.status_code == 304:
                self.error = ""
                return "no change"
            if r.status_code != 200:
                self.error = f"research file not reachable (GitHub answered {r.status_code}) — showing the last good copy"
                return self.error
            if len(r.content) > MAX_BYTES:
                self.error = "research file too large — ignored"
                return self.error
            d = r.json()
            why = validate(d)
            if why:
                self.error = f"research file rejected ({why}) — showing the last good copy"
                return self.error
            if self.data is not None and stamp(d) < stamp(self.data):
                self.error = ""
                return "GitHub copy is older than the one in use — kept"
            sha = hashlib.sha1(r.content).hexdigest()
            changed = sha != self.sha
            self.data, self.source, self.sha, self.etag = d, "GitHub", sha, r.headers.get("etag", "")
            self.fetched_at, self.error = time.time(), ""
            self.e.store.kv_put(KV, {"data": d, "sha": sha, "etag": self.etag, "fetchedAt": self.fetched_at})
            if changed:
                self.e.event("sme", f"SME radar updated: {len(d['ipos'])} IPOs, research of {as_of(d) or '—'}")
            return "updated" if changed else "no change"
        except Exception as ex:  # noqa: BLE001
            self.error = f"research file check failed ({type(ex).__name__}) — showing the last good copy"
            log.info("sme refresh: %s", ex)
            return self.error
        finally:
            self.running = False
            self.checked_at = time.time()

    async def loop(self) -> None:
        await self.load()
        await asyncio.sleep(30)                       # let the bot finish starting up first
        while True:
            if time.time() - self.checked_at >= max(5, self.e.s.sme_every_min) * 60:
                await self.refresh()
            await asyncio.sleep(60)

    def snapshot(self) -> dict:
        if self.data is None:                         # loop not started yet: show the bundled copy
            self._use_bundled_if_newer()
        d = self.data
        meta = (d or {}).get("meta") if isinstance((d or {}).get("meta"), dict) else {}
        return {"data": d, "source": self.source, "asOf": as_of(d) or None, "updatedAt": meta.get("updatedAt"),
                "fetchedAt": _iso(self.fetched_at), "checkedAt": _iso(self.checked_at), "error": self.error,
                "everyMin": self.e.s.sme_every_min, "running": self.running}
