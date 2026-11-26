"""SME IPO Radar tab: research-file checks, GitHub refresh rules, API routes, and that the bundled SME Brain
gives the same calls as the claude.ai SME IPO Radar did on the same data."""
import copy
import json
import shutil
import subprocess
from pathlib import Path

import httpx
import pytest
from fastapi.testclient import TestClient

from app.ai import sme as M
from app.ai.sme import SmeRadar, as_of, stamp, validate

DATA = json.loads(M.BUNDLED.read_text(encoding="utf-8"))


class FakeStore:
    def __init__(self):
        self.kv = {}

    async def kv_get(self, k, default=None):
        return self.kv.get(k, default)

    def kv_put(self, k, v):
        self.kv[k] = v


class FakeEngine:
    def __init__(self, settings):
        self.s = settings
        self.store = FakeStore()
        self.events = []

    def event(self, kind, msg):
        self.events.append((kind, msg))


def newer(days_later: int = 1) -> dict:
    d = copy.deepcopy(DATA)
    for m in d["market"]:
        if m["key"] == "today":
            m["value"] = f"2026-11-{25 + days_later:02d}"
    d["meta"] = {"updatedAt": f"2026-11-{25 + days_later:02d}T12:30:00Z", "by": "test"}
    return d


def mock_http(monkeypatch, handler):
    real = httpx.AsyncClient
    monkeypatch.setattr(M.httpx, "AsyncClient", lambda **kw: real(transport=httpx.MockTransport(handler), **kw))


def test_bundled_file_is_valid_and_complete():
    assert validate(DATA) is None
    assert as_of(DATA) == "2026-11-25" and len(DATA["ipos"]) == 4 and len(DATA["training"]) == 155
    assert validate([]) and validate({"ipos": "x"}) and validate({"ipos": [{"name": "no id"}]}) and validate({"ipos": [], "gmp": {}})
    assert stamp(newer()) > stamp(DATA)


def test_snapshot_uses_bundled_copy_before_first_fetch(settings):
    r = SmeRadar(FakeEngine(settings))
    s = r.snapshot()
    assert s["source"] == "bundled copy" and s["asOf"] == "2026-11-25" and len(s["data"]["ipos"]) == 4 and s["fetchedAt"] is None


async def test_refresh_takes_newer_file_and_keeps_it(settings, monkeypatch):
    e = FakeEngine(settings)
    body = json.dumps(newer()).encode()
    seen = []

    def handler(req: httpx.Request):
        seen.append(req)
        if req.headers.get("if-none-match") == '"v2"':
            return httpx.Response(304)
        return httpx.Response(200, content=body, headers={"etag": '"v2"', "content-type": "application/json"})
    mock_http(monkeypatch, handler)
    r = SmeRadar(e)
    assert await r.refresh() == "updated"
    assert r.source == "GitHub" and r.snapshot()["asOf"] == "2026-11-26" and r.error == ""
    assert seen[0].url == httpx.URL(settings.sme_data_url)
    assert e.store.kv["sme_radar"]["data"]["meta"]["by"] == "test" and e.events and e.events[0][0] == "sme"
    r.checked_at = 0
    assert await r.refresh() == "no change"                       # ETag sent, GitHub says 304
    # after a restart the saved copy is used, not the older bundled one
    r2 = SmeRadar(e)
    await r2.load()
    assert r2.source == "saved copy" and as_of(r2.data) == "2026-11-26"


async def test_refresh_never_replaces_good_data_with_bad_or_older(settings, monkeypatch):
    e = FakeEngine(settings)
    r = SmeRadar(e)
    await r.load()
    answers = iter([httpx.Response(404, text="404: Not Found"),
                    httpx.Response(200, content=b"not json"),
                    httpx.Response(200, json={"ipos": [{"ipo": "x"}]}),             # no name → rejected
                    httpx.Response(200, json={**copy.deepcopy(DATA), "market": [{"key": "today", "value": "2026-11-20"}]})])
    mock_http(monkeypatch, lambda req: next(answers))
    assert "404" in await r.refresh() and r.source == "bundled copy"
    assert "failed" in await r.refresh() and r.source == "bundled copy"
    assert "rejected" in await r.refresh() and r.source == "bundled copy"
    assert "older" in await r.refresh() and as_of(r.data) == "2026-11-25"
    assert "sme_radar" not in e.store.kv


def test_api_routes(settings, monkeypatch):
    from pydantic import SecretStr

    from app.api.server import build_app
    from app.engine import Engine
    s = settings.model_copy(update={"angel_api_key": SecretStr(""), "database_url": ""})
    e = Engine(s)
    c = TestClient(build_app(e, "pw123"))
    assert c.get("/health").json()["sme_asof"] == "2026-11-25"     # public: lets the research task confirm the bot updated
    assert c.get("/api/sme").status_code == 401 and c.get("/sme/smebrain.js").status_code == 401
    j = c.get("/api/sme", auth=("any", "pw123")).json()
    assert j["asOf"] == "2026-11-25" and [x["ipo"] for x in j["data"]["ipos"]] == ["shree", "airpro", "ajpack", "watrana"]
    js = c.get("/sme/smebrain.js", auth=("any", "pw123"))
    assert js.status_code == 200 and js.headers["content-type"].startswith("application/javascript") and "SMEBrain" in js.text
    assert c.get("/sme/sme.js", auth=("any", "pw123")).status_code == 200
    assert c.get("/sme/sme_ipo_research.json", auth=("any", "pw123")).status_code == 404
    assert c.get("/sme/..%2Fdashboard.html", auth=("any", "pw123")).status_code == 404
    mock_http(monkeypatch, lambda req: httpx.Response(200, json=newer(2)))
    assert c.post("/api/sme/refresh", auth=("any", "pw123")).json()["msg"] == "New research file loaded."
    assert c.post("/api/sme/refresh", auth=("any", "pw123")).json()["msg"].startswith("Checked less than a minute ago")
    assert c.get("/api/sme", auth=("any", "pw123")).json()["asOf"] == "2026-11-27"
    html = c.get("/", auth=("any", "pw123")).text
    assert 'id="tb-sme"' in html and 'id="tab-sme"' in html and "sLoad()" in html


@pytest.mark.skipif(shutil.which("node") is None, reason="node not installed")
def test_bundled_brain_matches_the_radars_frozen_calls(tmp_path):
    """The brain served to the dashboard must be the radar's SME Brain v2: same calls on the same research file."""
    src = Path(M.STATIC / "smebrain.js")
    js = tmp_path / "smebrain.cjs"                      # .cjs: the repo's package.json says "type": "module"
    js.write_text(src.read_text(encoding="utf-8"), encoding="utf-8")
    out = json.loads(subprocess.run(["node", str(js), str(M.BUNDLED)], capture_output=True, text=True, check=True, timeout=120).stdout)
    calls = {c["ipo"]: c for c in DATA["calls"]}
    for p in out["picks"]:
        c = calls[p["ipo"]]
        assert (p["suggestion"], p["expectedListingPct"], p["gmpPct"], p["pAboveIssue"]) == \
               (c["suggestion"], c["expectedListingPct"], c["gmpPct"], c["pAboveIssue"]), p["ipo"]
    rep = {r["metric"]: r["value"] for r in out["report"]}
    assert rep["Listings learned from"] == 155 and out["version"] == "sme-brain v2"


# ── the daily research helper (scripts/sme_research_tool.py) ──
def _listed(d, ipo="watrana", days=(("2026-11-27", 140.0, 131.5), ("2026-11-28", 130.0, 126.0))):
    for day, o, c in days:
        d["tracking"].append({"ipo": ipo, "date": day, "open": o, "close": c})
    return d


def test_tool_check_and_derive_on_the_real_file():
    from scripts import sme_research_tool as T
    d = copy.deepcopy(DATA)
    err, warn = T.check(d)
    assert err == [], err
    T.derive(d)
    assert T.derive(d) == 0                                       # idempotent
    bad = copy.deepcopy(DATA)
    bad["ipos"][0]["verdict"] = "BUY"
    bad["gmp"].append({"ipo": "ghost", "date": "2026-11-25", "gmp": 3})
    bad["links"][0]["url"] = "javascript:alert(1)"
    err, _ = T.check(bad)
    assert any("verdict" in e for e in err) and any("unknown IPO" in e for e in err) and any("http" in e for e in err)


def test_tool_retire_moves_a_listed_ipo_into_the_brains_memory():
    from scripts import sme_research_tool as T
    d = _listed(copy.deepcopy(DATA))
    T.stamp(d, "2026-11-28", "test")
    assert T.retire(d, "2026-11-28") == []                         # listed only 1 day ago: stays on the radar
    done = T.retire(d, "2026-12-05")
    assert len(done) == 1 and "Watrana" in done[0]
    assert [x["ipo"] for x in d["ipos"]] == ["shree", "airpro", "ajpack"]
    assert not any(r.get("ipo") == "watrana" for t in T.PER_IPO for r in d[t])
    row = [t for t in d["training"] if t["name"] == "Watrana Rentals"][0]
    ph = DATA["ipos"][3]["priceHigh"]
    assert row["listingOpenPct"] == round((140.0 / ph - 1) * 100, 2) and row["returnNowPct"] == round((126.0 / ph - 1) * 100, 2)
    assert row["subTotal"] == 150.48 and row["finalGmpPct"] is not None and d["training"][-1]["name"] == "Watrana Rentals"
    call = [c for c in d["calls"] if c["ipo"] == "watrana"][0]
    assert call["actualListingPct"] == row["listingOpenPct"] and call["name"] == "Watrana Rentals"
    assert T.check(d)[0] == []
    assert T.retire(d, "2026-12-30") == []                         # never below 3 IPOs on the radar
    assert d["meta"]["by"] == "Claude daily SME research" and T.load(M.BUNDLED)["ipos"][3]["ipo"] == "watrana"


@pytest.mark.skipif(shutil.which("node") is None, reason="node not installed")
def test_tool_freeze_adds_one_call_per_ipo_per_day_and_grading_survives_retirement(tmp_path):
    from scripts import sme_research_tool as T
    js = M.STATIC / "smebrain.js"
    d = copy.deepcopy(DATA)
    added = T.freeze(d, js, "2026-11-26")
    assert len(added) == 4 and len(d["calls"]) == 8 and T.freeze(d, js, "2026-11-26") == []
    _listed(d)
    assert len(T.freeze(d, js, "2026-11-28")) == 3                 # Watrana has listed: no new call for it
    T.retire(d, "2026-12-05")
    out = T.run_brain(d, js)
    g = [x for x in out["graded"] if x["ipo"] == "watrana"]
    assert g and all(x["actualListingPct"] is not None and x["name"] == "Watrana Rentals" and x["callRight"] is not None for x in g)
    f = tmp_path / "x.json"
    T.save(f, d)
    assert T.main(["check", str(f)]) == 0 and "Brain error" in T.summary(T.load(f), js)
