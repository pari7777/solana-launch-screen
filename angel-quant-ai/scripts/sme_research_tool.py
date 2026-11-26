#!/usr/bin/env python3
"""Helper for the daily SME IPO research task (used by the scheduled Claude task, never by the bot itself).

The research file (sme/sme_ipo_research.json on the `sme-data` branch) feeds the dashboard's SME IPO Radar tab and the
claude.ai SME IPO Radar page. Research is done from the web; this tool does the mechanical parts the same way every day:

  check   FILE                                   validate tables, fields and links between them (exit 1 on errors)
  derive  FILE                                   recompute gmpPct, minRetail, issueCr, mcapCr from the raw fields
  freeze  FILE --brain JS --date YYYY-MM-DD      run the SME Brain; append the day's call for every IPO not yet listed
  retire  FILE --date YYYY-MM-DD [--keep-days 7] [--min-ipos 3]
                                                 move IPOs listed more than N days ago into `training` (the brain's
                                                 memory) and drop their radar rows; their calls keep the result
  stamp   FILE --date YYYY-MM-DD --notes TEXT    set market 'today' and meta {updatedAt, by, notes}
  summary FILE --brain JS                        print the brain's calls in plain words

Standard library only. JS = path to smebrain.js (copied to a temporary .cjs file before running, because the repository's
package.json declares ES modules).
"""
from __future__ import annotations

import argparse
import json
import math
import re
import shutil
import subprocess
import sys
import tempfile
from datetime import date, datetime, timedelta, timezone
from pathlib import Path

TABLES = ("ipos", "financials", "gmp", "subscription", "profile", "lists", "objects", "leadTrack", "links", "tracking",
          "training", "themes", "market", "calls")
PER_IPO = ("financials", "gmp", "subscription", "profile", "lists", "objects", "leadTrack", "links", "tracking")
VERDICTS = ("APPLY (listing gain)", "APPLY (long term)", "NEUTRAL", "AVOID")
SCORES = ("fundamentals", "valuation", "management", "growth", "sentiment", "manipulationRisk")
PROFILE_KEYS = ("business", "customers", "moat", "profitJump", "debt", "market", "management", "relatedParty", "legal",
                "industry", "bull", "base", "bear", "reservation")
IPO_DATES = ("open", "close", "allotment", "listing")
ID = re.compile(r"^[a-z0-9][a-z0-9_-]{1,39}$")


def load(p) -> dict:
    return json.loads(Path(p).read_text(encoding="utf-8"))


def save(p, d: dict) -> None:
    txt = json.dumps(d, ensure_ascii=False, indent=0, allow_nan=False)
    Path(p).write_text(txt + "\n", encoding="utf-8")


def isnum(v) -> bool:
    return isinstance(v, (int, float)) and not isinstance(v, bool) and math.isfinite(v)


def isdate(v) -> bool:
    try:
        return isinstance(v, str) and len(v) == 10 and date.fromisoformat(v) is not None
    except ValueError:
        return False


def r2(v):
    return None if v is None else round(v, 2)


# ── check ──
def check(d: dict) -> tuple[list[str], list[str]]:
    err, warn = [], []
    if not isinstance(d, dict):
        return ["the file is not a JSON object"], []
    for t in TABLES:
        if not isinstance(d.get(t), list):
            err.append(f"table '{t}' is missing or not a list")
    if err:
        return err, warn
    try:
        json.dumps(d, allow_nan=False)
    except ValueError:
        err.append("the file contains NaN or Infinity")
    mk = {m.get("key"): m.get("value") for m in d["market"] if isinstance(m, dict)}
    today = mk.get("today")
    if not isdate(today):
        err.append("market row 'today' (research date YYYY-MM-DD) is missing")
    for k, lo, hi in (("indiaMood", -1, 1), ("indiaVix", 5, 90)):
        if k in mk and not (isnum(mk[k]) and lo <= mk[k] <= hi):
            warn.append(f"market {k} = {mk[k]!r} looks wrong")
    ids = []
    for i, x in enumerate(d["ipos"]):
        w = f"ipos[{i}] {x.get('ipo')!r}"
        if not isinstance(x, dict) or not ID.match(str(x.get("ipo", ""))):
            err.append(f"{w}: 'ipo' must be a short lowercase id")
            continue
        ids.append(x["ipo"])
        for f in ("name", "exchange", "status", "sector", "leadManager"):
            if not isinstance(x.get(f), str) or not x[f].strip():
                err.append(f"{w}: '{f}' is missing")
        for f in IPO_DATES:
            if not isdate(x.get(f)):
                err.append(f"{w}: '{f}' must be a date YYYY-MM-DD")
        if all(isdate(x.get(f)) for f in IPO_DATES) and not (x["open"] <= x["close"] <= x["allotment"] <= x["listing"]):
            warn.append(f"{w}: dates are not in order open ≤ close ≤ allotment ≤ listing")
        for f in ("priceLow", "priceHigh", "lot", "issueCr"):
            if not (isnum(x.get(f)) and x[f] > 0):
                err.append(f"{w}: '{f}' must be a positive number")
        if x.get("verdict") not in VERDICTS:
            err.append(f"{w}: verdict must be one of {', '.join(VERDICTS)}")
        for f in SCORES:
            if not (isnum(x.get(f)) and 1 <= x[f] <= 10):
                err.append(f"{w}: score '{f}' must be 1–10")
        for f in ("gmp", "gmpPct", "subTotal", "pePost", "debtEquity", "roe", "roce", "promoterPre", "promoterPost", "mcapCr",
                  "sharesCr", "freshCr", "ofsCr", "minRetail"):
            if x.get(f) is not None and not isnum(x[f]):
                err.append(f"{w}: '{f}' must be a number or null")
        if isnum(x.get("gmp")) and isnum(x.get("priceHigh")) and isnum(x.get("gmpPct")) and abs(x["gmp"] / x["priceHigh"] * 100 - x["gmpPct"]) > 0.05:
            warn.append(f"{w}: gmpPct does not match gmp / priceHigh — run derive")
    if len(ids) != len(set(ids)):
        err.append("two IPOs share the same 'ipo' id")
    known = set(ids)
    if not known:
        warn.append("no IPOs on the radar — the dashboards will show an empty radar (keep at least the latest listings)")
    for t in PER_IPO:
        for i, r in enumerate(d[t]):
            if not isinstance(r, dict) or r.get("ipo") not in known:
                err.append(f"{t}[{i}]: belongs to unknown IPO {r.get('ipo') if isinstance(r, dict) else r!r}")
    seen = set()
    for i, g in enumerate(d["gmp"]):
        if isinstance(g, dict):
            if not isdate(g.get("date")) or not isnum(g.get("gmp")):
                err.append(f"gmp[{i}]: needs a date and a numeric gmp")
            if (g.get("ipo"), g.get("date")) in seen:
                err.append(f"gmp[{i}]: second reading for {g.get('ipo')} on {g.get('date')}")
            seen.add((g.get("ipo"), g.get("date")))
    for i, s in enumerate(d["subscription"]):
        if isinstance(s, dict) and not (isinstance(s.get("day"), str) and all(isnum(s.get(k)) for k in ("qib", "nii", "retail", "total"))):
            err.append(f"subscription[{i}]: needs 'day' and numeric qib, nii, retail, total")
    by = {x["ipo"]: x for x in d["ipos"] if isinstance(x, dict) and x.get("ipo") in known}
    if isdate(today):
        for ipo, x in by.items():
            rows = [s for s in d["subscription"] if isinstance(s, dict) and s.get("ipo") == ipo]
            if isdate(x.get("close")) and x["close"] < today and rows and "final" not in str(rows[-1].get("day", "")).lower():
                warn.append(f"{ipo}: bidding closed on {x['close']} but its last subscription row is not marked 'final'")
            if isdate(x.get("close")) and x["close"] < today and not rows:
                warn.append(f"{ipo}: bidding closed on {x['close']} but there is no subscription data")
            if isdate(x.get("listing")) and x["listing"] < today and not any(t.get("ipo") == ipo for t in d["tracking"] if isinstance(t, dict)):
                warn.append(f"{ipo}: listed on {x['listing']} but has no tracking (open/close) rows yet")
    seen = set()
    for i, t in enumerate(d["tracking"]):
        if isinstance(t, dict):
            if not (isdate(t.get("date")) and isnum(t.get("open")) and isnum(t.get("close"))):
                err.append(f"tracking[{i}]: needs date, open and close")
            elif t.get("ipo") in by and isdate(by[t["ipo"]].get("listing")) and t["date"] < by[t["ipo"]]["listing"]:
                err.append(f"tracking[{i}]: {t['ipo']} has a price before its listing date")
            if (t.get("ipo"), t.get("date")) in seen:
                err.append(f"tracking[{i}]: second row for {t.get('ipo')} on {t.get('date')}")
            seen.add((t.get("ipo"), t.get("date")))
    for i, r in enumerate(d["profile"]):
        if isinstance(r, dict) and (r.get("key") not in PROFILE_KEYS or not isinstance(r.get("text"), str)):
            err.append(f"profile[{i}]: key must be one of {', '.join(PROFILE_KEYS)} with a text")
    for i, r in enumerate(d["lists"]):
        if isinstance(r, dict) and (r.get("kind") not in ("reason", "risk", "flag") or not isnum(r.get("n")) or not isinstance(r.get("text"), str)):
            err.append(f"lists[{i}]: needs kind reason|risk|flag, a number n and a text")
    for i, r in enumerate(d["objects"]):
        if isinstance(r, dict) and not (isinstance(r.get("use"), str) and isnum(r.get("cr"))):
            err.append(f"objects[{i}]: needs 'use' and numeric 'cr'")
    for i, r in enumerate(d["links"]):
        if isinstance(r, dict) and not re.match(r"^https?://", str(r.get("url", ""))):
            err.append(f"links[{i}]: url must start with http:// or https://")
    for i, r in enumerate(d["training"]):
        if not (isinstance(r, dict) and isinstance(r.get("name"), str) and isdate(r.get("listingDate")) and isnum(r.get("listingOpenPct"))):
            err.append(f"training[{i}]: needs name, listingDate and numeric listingOpenPct")
    for i, r in enumerate(d["themes"]):
        if not (isinstance(r, dict) and isinstance(r.get("keywords"), str) and isnum(r.get("score")) and -1 <= r["score"] <= 1):
            err.append(f"themes[{i}]: needs keywords and a score from -1 to 1")
    for i, c in enumerate(d["calls"]):
        if not (isinstance(c, dict) and c.get("ipo") and isdate(c.get("madeOn")) and c.get("suggestion") and isnum(c.get("expectedListingPct"))):
            err.append(f"calls[{i}]: needs ipo, madeOn, suggestion and expectedListingPct")
    return err, warn


# ── derive ──
def derive(d: dict) -> int:
    n = 0
    for x in d["ipos"]:
        ph, lot = x.get("priceHigh"), x.get("lot")
        new = {}
        if isnum(x.get("gmp")) and isnum(ph) and ph:
            new["gmpPct"] = round(x["gmp"] / ph * 100, 2)
        if isnum(ph) and isnum(lot):
            new["minRetail"] = round(2 * lot * ph)
        if x.get("issueCr") is None and isnum(x.get("freshCr")) and isnum(x.get("ofsCr")):
            new["issueCr"] = r2(x["freshCr"] + x["ofsCr"])
        if x.get("mcapCr") is None and isnum(x.get("sharesCr")) and isnum(ph):
            new["mcapCr"] = r2(x["sharesCr"] * ph)
        for k, v in new.items():
            if x.get(k) != v:
                x[k] = v
                n += 1
    return n


# ── brain ──
def run_brain(d: dict, brain_js) -> dict:
    node = shutil.which("node")
    if not node:
        raise SystemExit("node is not installed")
    with tempfile.TemporaryDirectory() as tmp:
        js, data = Path(tmp) / "smebrain.cjs", Path(tmp) / "data.json"
        shutil.copyfile(brain_js, js)
        data.write_text(json.dumps(d, ensure_ascii=False), encoding="utf-8")
        out = subprocess.run([node, str(js), str(data)], capture_output=True, text=True, timeout=300)
        if out.returncode != 0:
            raise SystemExit("the SME Brain failed: " + out.stderr[-800:])
        return json.loads(out.stdout)


def freeze(d: dict, brain_js, day: str) -> list[str]:
    out = run_brain(d, brain_js)
    have = {(c.get("ipo"), c.get("madeOn")) for c in d["calls"]}
    added = []
    for p in out["picks"]:
        if p.get("listed") or p.get("actualListingPct") is not None or (p["ipo"], day) in have:
            continue
        d["calls"].append({"ipo": p["ipo"], "name": p["name"], "madeOn": day,
                           "stage": "After subscription" if p.get("subFinal") else "Before final subscription",
                           "model": out.get("version", "sme-brain"), "suggestion": p["suggestion"],
                           "expectedListingPct": p["expectedListingPct"], "gmpPct": p["gmpPct"], "pAboveIssue": p["pAboveIssue"]})
        added.append(f"{p['name']}: {p['suggestion']}, expected listing {p['expectedListingPct']:+}%")
    return added


# ── retire ──
def training_row(d: dict, x: dict) -> dict:
    ipo, ph = x["ipo"], x["priceHigh"]
    tr = sorted((t for t in d["tracking"] if t.get("ipo") == ipo), key=lambda t: t["date"])
    subs = [s for s in d["subscription"] if s.get("ipo") == ipo]
    fin = subs[-1] if subs else {}
    gm = [g for g in d["gmp"] if g.get("ipo") == ipo and g.get("date", "") < x["listing"] and isnum(g.get("gmp"))]
    gm.sort(key=lambda g: g["date"])
    links = [r["url"] for r in d["links"] if r.get("ipo") == ipo and re.match(r"^https?://", str(r.get("url", "")))]
    src = next((u for u in links if "chittorgarh" in u), links[0] if links else "")
    last_gmp = gm[-1]["gmp"] if gm else x.get("gmp")
    return {"name": x["name"], "exchange": x.get("exchange"), "listingDate": tr[0]["date"], "issuePrice": ph, "issueSizeCr": x.get("issueCr"),
            "ofsPct": r2((x.get("ofsCr") or 0) / x["issueCr"] * 100) if x.get("issueCr") else 0, "leadManager": x.get("leadManager"),
            "sector": x.get("sector"), "finalGmpPct": r2(last_gmp / ph * 100) if isnum(last_gmp) else None,
            "gmpPeakPct": r2(max(g["gmp"] for g in gm) / ph * 100) if gm else None,
            "subTotal": fin.get("total"), "subQib": fin.get("qib"), "subNii": fin.get("nii"), "subRetail": fin.get("retail"),
            "postIssuePe": x.get("pePost"), "listingOpenPct": r2((tr[0]["open"] / ph - 1) * 100),
            "listingClosePct": r2((tr[0]["close"] / ph - 1) * 100), "returnNowPct": r2((tr[-1]["close"] / ph - 1) * 100), "sourceUrl": src}


def retire(d: dict, day: str, keep_days: int = 7, min_ipos: int = 3) -> list[str]:
    cutoff = (date.fromisoformat(day) - timedelta(days=keep_days)).isoformat()
    first = {}
    for t in d["tracking"]:
        if isnum(t.get("open")) and (t["ipo"] not in first or t["date"] < first[t["ipo"]]):
            first[t["ipo"]] = t["date"]
    cands = sorted((x for x in d["ipos"] if first.get(x["ipo"], "9999") < cutoff), key=lambda x: first[x["ipo"]])
    done = []
    for x in cands:
        if len(d["ipos"]) - 1 < min_ipos:
            break
        row = training_row(d, x)
        if not any(t.get("name") == row["name"] and t.get("listingDate") == row["listingDate"] for t in d["training"]):
            d["training"].append(row)
        for c in d["calls"]:
            if c.get("ipo") == x["ipo"]:
                c.setdefault("name", x["name"])
                c["actualListingPct"] = row["listingOpenPct"]
        for t in PER_IPO:
            d[t] = [r for r in d[t] if r.get("ipo") != x["ipo"]]
        d["ipos"] = [r for r in d["ipos"] if r["ipo"] != x["ipo"]]
        done.append(f"{x['name']} (listed {row['listingDate']}, opened {row['listingOpenPct']:+}%)")
    d["training"].sort(key=lambda t: t.get("listingDate", ""))
    return done


# ── stamp ──
def stamp(d: dict, day: str, notes: str) -> None:
    rows = [m for m in d["market"] if m.get("key") == "today"]
    if rows:
        rows[0]["value"] = day
    else:
        d["market"].insert(0, {"key": "today", "value": day, "src": "Run date"})
    d["meta"] = {"updatedAt": datetime.now(timezone.utc).strftime("%Y-%m-%dT%H:%M:%SZ"), "by": "Claude daily SME research", "notes": notes[:600]}


def summary(d: dict, brain_js) -> str:
    out = run_brain(d, brain_js)
    rep = {r["metric"]: r["value"] for r in out["report"]}
    lines = [f"{p['name']}: {p['suggestion']} · expected listing {p['expectedListingPct']:+}% (GMP {p['gmpPct']:+}%) · "
             f"{p['pAboveIssue']}% chance above issue · confidence {p['confidence']}" for p in out["picks"]]
    lines.append(f"Brain error last 40 listings {rep.get('Brain error, last 40 listings (pts)')} pts vs GMP "
                 f"{rep.get('GMP error, last 40 listings (pts)')} pts · learned from {rep.get('Listings learned from')} listings")
    return "\n".join(lines)


def main(argv=None) -> int:
    ap = argparse.ArgumentParser(description=__doc__, formatter_class=argparse.RawDescriptionHelpFormatter)
    ap.add_argument("cmd", choices=("check", "derive", "freeze", "retire", "stamp", "summary"))
    ap.add_argument("file")
    ap.add_argument("--brain", help="path to smebrain.js")
    ap.add_argument("--date", help="research date YYYY-MM-DD (IST)")
    ap.add_argument("--keep-days", type=int, default=7)
    ap.add_argument("--min-ipos", type=int, default=3)
    ap.add_argument("--notes", default="")
    a = ap.parse_args(argv)
    d = load(a.file)
    if a.cmd == "check":
        err, warn = check(d)
        for w in warn:
            print("warning:", w)
        for e in err:
            print("ERROR:", e)
        print(f"{'FAILED' if err else 'OK'}: {len(d.get('ipos', []))} IPOs, {len(err)} errors, {len(warn)} warnings")
        return 1 if err else 0
    if a.cmd in ("freeze", "retire", "stamp") and not isdate(a.date):
        ap.error("--date YYYY-MM-DD is required")
    if a.cmd in ("freeze", "summary") and not a.brain:
        ap.error("--brain path/to/smebrain.js is required")
    if a.cmd == "derive":
        print(f"derive: {derive(d)} fields updated")
    elif a.cmd == "freeze":
        added = freeze(d, a.brain, a.date)
        print("freeze: " + ("; ".join(added) if added else "no new calls"))
    elif a.cmd == "retire":
        done = retire(d, a.date, a.keep_days, a.min_ipos)
        print("retire: " + ("; ".join(done) if done else "nothing to retire"))
    elif a.cmd == "stamp":
        stamp(d, a.date, a.notes)
        print("stamp: research date", a.date)
    elif a.cmd == "summary":
        print(summary(d, a.brain))
        return 0
    save(a.file, d)
    return 0


if __name__ == "__main__":
    sys.exit(main())
