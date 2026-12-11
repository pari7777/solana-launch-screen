#!/usr/bin/env python3
"""Helper for the SME Stock Picks research task (used by the scheduled Claude task, never by the bot itself).

The research file (sme/sme_stocks.json on the `sme-data` branch) feeds the dashboard's "SME Stock Picks" page and the
claude.ai SME Stock Picks page. Claude gathers the facts from the web (price, volume, delivery %, holdings,
fundamentals, red flags); this tool turns them into scores, a call, targets and expected % moves with ONE fixed rule,
the same way every scan, and keeps a record of past calls so their real results can be graded later:

  check  FILE                                  validate the file (exit 1 on errors)
  score  FILE                                  compute scores, call, entry, stop, targets and expected % for every stock
  freeze FILE --date YYYY-MM-DD --scan NAME    record today's BUY calls in `picks` (once per stock per day)
  grade  FILE                                  update every past pick with the latest price: return, target/stop hit
  stamp  FILE --date YYYY-MM-DD --scan NAME --notes TEXT
  summary FILE                                 print the picks in plain words

Research for the owner's own decision, not financial advice. Expected % figures are model estimates, not promises.
Standard library only.
"""
from __future__ import annotations

import argparse
import json
import math
import sys
from datetime import date, datetime, timezone
from pathlib import Path

MODEL = "sme-picks v1"
CALLS = ("BUY · long term", "BUY · short term", "WATCH", "AVOID")
NUM = ("price", "chg1dPct", "ret1mPct", "ret3mPct", "ret6mPct", "ret1yPct", "high52", "low52", "mcapCr", "pe", "industryPe",
       "roe", "roce", "debtEquity", "salesGrowthTtmPct", "profitGrowthTtmPct", "salesGrowth3yPct", "profitGrowth3yPct",
       "opmPct", "promoterPct", "promoterChgPts", "fiiPct", "diiPct", "pledgePct", "shareholders", "shareholdersChgPct",
       "volume", "avgVolume", "deliveryPct", "tradedValueCr", "issuePrice")
WEIGHTS = {"quality": 20, "growth": 20, "value": 15, "momentum": 15, "liquidity": 10, "holding": 10, "safety": 10}


def isnum(v) -> bool:
    return isinstance(v, (int, float)) and not isinstance(v, bool) and math.isfinite(v)


def r2(v):
    return round(v, 2) if isnum(v) else None


def clamp(v, lo, hi):
    return max(lo, min(hi, v))


def step(v, table, default):
    """First score whose threshold v reaches; table = [(threshold, score), ...] from high to low."""
    if not isnum(v):
        return None
    for th, sc in table:
        if v >= th:
            return sc
    return default


def avg(xs, default=None):
    xs = [x for x in xs if isnum(x)]
    return sum(xs) / len(xs) if xs else default


def load(p) -> dict:
    return json.loads(Path(p).read_text(encoding="utf-8"))


def save(p, d) -> None:
    Path(p).write_text(json.dumps(d, ensure_ascii=False, indent=0), encoding="utf-8")


# ── scoring: one fixed rule ──
def scores(s: dict) -> dict:
    g = lambda k: s.get(k) if isnum(s.get(k)) else None  # noqa: E731
    q = avg([step(g("roce"), [(30, 10), (25, 8.5), (20, 7), (15, 5.5), (10, 4)], 2),
             step(g("roe"), [(30, 10), (25, 8.5), (20, 7), (15, 5.5), (10, 4)], 2),
             step(-(g("debtEquity") if g("debtEquity") is not None else 99), [(-0.2, 10), (-0.5, 8), (-1, 5), (-2, 3)], 1)
             if g("debtEquity") is not None else None], 3)
    if s.get("cfoPositive") is False:
        q -= 2
    gr = avg([step(g(k), [(50, 10), (35, 8.5), (25, 7.5), (15, 6), (8, 4.5), (0, 3)], 1)
              for k in ("profitGrowthTtmPct", "salesGrowthTtmPct", "profitGrowth3yPct", "salesGrowth3yPct")], 3)
    pe = g("pe")
    if pe is None or pe <= 0:
        val = 1.5
    else:
        gro = avg([g("profitGrowthTtmPct"), g("profitGrowth3yPct"), g("salesGrowthTtmPct")], 0)
        peg = pe / max(gro, 1)
        val = step(-peg, [(-0.5, 10), (-0.8, 8.5), (-1.2, 7), (-1.8, 5), (-2.5, 3.5)], 2)
        if pe > 60:
            val = min(val, 2)
        elif pe > 40:
            val = min(val, 5)
        if g("industryPe") and pe < 0.7 * g("industryPe"):
            val = min(10, val + 1)
    pos = None
    if g("high52") and g("low52") is not None and g("high52") > g("low52") and g("price"):
        pos = (g("price") - g("low52")) / (g("high52") - g("low52"))
    mo = avg([step(pos, [(0.85, 9), (0.7, 7.5), (0.5, 6), (0.3, 4.5)], 3),
              step(g("ret1mPct"), [(15, 9), (5, 7.5), (0, 6), (-5, 4.5), (-15, 3)], 1.5),
              step(g("ret3mPct"), [(30, 9), (10, 7.5), (0, 6), (-10, 4), (-25, 2.5)], 1.5),
              step(g("ret6mPct"), [(40, 8.5), (10, 7), (0, 5.5), (-20, 3.5)], 2)], 5)
    if isnum(g("ret1mPct")) and g("ret1mPct") > 60:
        mo = min(mo, 6)                                   # vertical run-ups are fragile in SME stocks
    li = step(g("tradedValueCr"), [(5, 10), (2, 8.5), (1, 7), (0.5, 5), (0.2, 3)], 1.5) or 3
    dp = g("deliveryPct")
    if dp is not None:
        li += 1 if 40 <= dp <= 85 else (-1 if dp < 25 else 0)
    li = clamp(li, 1, 10)
    pr = g("promoterPct")
    ho = step(pr, [(76, 6), (60, 8.5), (50, 8), (40, 6), (30, 4)], 2) if pr is not None else 5
    if isnum(g("promoterChgPts")):
        ho += 1 if g("promoterChgPts") >= 1 else (-3 if g("promoterChgPts") <= -3 else (-1.5 if g("promoterChgPts") <= -1 else 0))
    if isnum(g("pledgePct")) and g("pledgePct") > 0:
        ho -= 5 if g("pledgePct") > 10 else 2.5
    if (g("fiiPct") or 0) + (g("diiPct") or 0) >= 5:
        ho += 1
    ho = clamp(ho, 1, 10)
    sa = 10.0
    surv = str(s.get("surveillance") or "").strip()
    if surv:
        sa -= 5
    sa -= 1.5 * len([f for f in (s.get("flags") or []) if str(f).strip()])
    if isnum(g("mcapCr")) and g("mcapCr") < 50:
        sa -= 2
    if isnum(g("ret1yPct")) and g("ret1yPct") > 300:
        sa -= 2
    if dp is not None and dp >= 98 and (g("tradedValueCr") or 0) < 1.5:
        sa -= 2                                           # 100% delivery on thin volume: often a few accounts trading
    if isnum(g("profitGrowthTtmPct")) and g("profitGrowthTtmPct") > 200 and (g("salesGrowthTtmPct") or 0) < 30:
        sa -= 1.5                                         # profit jump without matching sales
    sa = clamp(sa, 1, 10)
    sc = {"quality": q, "growth": gr, "value": val, "momentum": mo, "liquidity": li, "holding": ho, "safety": sa}
    sc = {k: round(clamp(v, 1, 10), 1) for k, v in sc.items()}
    sc["total"] = round(sum(sc[k] * w for k, w in WEIGHTS.items()) / 10, 1)   # 0–100
    return sc


def completeness(s: dict) -> float:
    keys = ("price", "high52", "low52", "mcapCr", "pe", "roe", "roce", "debtEquity", "salesGrowthTtmPct",
            "profitGrowthTtmPct", "promoterPct", "deliveryPct", "tradedValueCr", "ret1mPct", "ret3mPct")
    return sum(1 for k in keys if isnum(s.get(k))) / len(keys)


def call_for(s: dict, sc: dict) -> str:
    g = lambda k: s.get(k) if isnum(s.get(k)) else None  # noqa: E731
    if str(s.get("surveillance") or "").strip() or sc["safety"] <= 4 or (g("pledgePct") or 0) > 10:
        return "AVOID"
    if g("pe") is None or g("pe") <= 0 or (g("profitGrowthTtmPct") is not None and g("profitGrowthTtmPct") < -25):
        return "AVOID" if sc["total"] < 55 else "WATCH"
    if sc["total"] >= 68 and s.get("cfoPositive") is not False and sc["quality"] >= 6 and sc["growth"] >= 6 and sc["value"] >= 4.5 and sc["liquidity"] >= 4.5 and sc["safety"] >= 6:
        return "BUY · long term"
    if sc["momentum"] >= 7 and sc["liquidity"] >= 6 and sc["total"] >= 60 and sc["safety"] >= 6 and sc["quality"] >= 5:
        return "BUY · short term"
    return "WATCH" if sc["total"] >= 50 else "AVOID"


def targets(s: dict, sc: dict) -> dict:
    g = lambda k: s.get(k) if isnum(s.get(k)) else None  # noqa: E731
    p = g("price")
    out = {}
    if not p:
        return out
    # long term (2 years): earnings grow at a capped rate, then priced at a fair P/E that depends on growth and quality
    pe = g("pe")
    if pe and pe > 0:
        eps = p / pe
        gro = avg([g("profitGrowthTtmPct"), g("profitGrowth3yPct")], None)
        sal = avg([g("salesGrowthTtmPct"), g("salesGrowth3yPct")], None)
        gr = avg([x for x in (gro, sal) if x is not None], 0) if gro is None or sal is None else 0.6 * gro + 0.4 * sal
        # SME earnings growth rarely holds: cap at 25% a year and fade it (year 2 at 70% of year 1)
        gr = clamp(gr, -10, 25) / 100
        qual = 1.0 if sc["quality"] >= 7 else 0.88 if sc["quality"] >= 5 else 0.75
        fair = clamp(8 + 0.55 * gr * 100, 10, 30) * qual
        if g("industryPe"):
            fair = min(fair, max(10, g("industryPe") * 1.1))
        # SME stocks stay cheap for reasons (thin trading, governance): the P/E may move at most −25% / +30%
        # how far the P/E can rise depends on quality and on how easily the shares trade
        up_cap = clamp(1 + 0.025 * (sc["quality"] + sc["liquidity"] - 8), 1.0, 1.3)
        fair = clamp(fair, pe * 0.75, pe * up_cap)
        grow2 = (1 + gr) * (1 + 0.7 * gr)
        base = eps * grow2 * fair
        bull = eps * (1 + gr * 1.25) * (1 + 0.9 * gr * 1.25) * min(fair * 1.15, pe * (up_cap + 0.2))
        bear = eps * (1 + gr * 0.3) * (1 + 0.1 * gr) * pe * (0.45 + 0.035 * sc["safety"])
        out.update(targetLong=r2(base), expLongPct=r2((base / p - 1) * 100), bullLongPct=r2((bull / p - 1) * 100),
                   bearLongPct=r2((bear / p - 1) * 100), fairPe=r2(fair))
    # short term (1–3 months): momentum + room to the 52-week high
    up = 0.03 + 0.022 * (sc["momentum"] - 5) + 0.01 * (sc["growth"] - 5)
    up = clamp(up, 0.02, 0.22)
    tgt = p * (1 + up)
    if g("high52") and g("high52") > p * 1.03:
        tgt = min(tgt, g("high52") * 1.04) if sc["momentum"] < 8 else tgt
    stop_pct = clamp(0.08 + 0.008 * (10 - sc["liquidity"]) + 0.004 * (10 - sc["safety"]), 0.08, 0.16)
    out.update(targetShort=r2(tgt), expShortPct=r2((tgt / p - 1) * 100), stopLoss=r2(p * (1 - stop_pct)),
               stopPct=r2(-stop_pct * 100), entryLow=r2(p * 0.97), entryHigh=r2(p * 1.01),
               rewardRisk=r2((tgt / p - 1) / stop_pct))
    return out


def score_all(d: dict) -> int:
    n = 0
    for s in d.get("stocks", []):
        sc = scores(s)
        s["scores"] = sc
        s["call"] = call_for(s, sc)
        s.update(targets(s, sc))
        c = completeness(s)
        s["dataPct"] = round(c * 100)
        s["confidence"] = ("High" if c >= 0.9 and sc["liquidity"] >= 6 and sc["safety"] >= 7
                           else "Medium" if c >= 0.75 and sc["liquidity"] >= 4 else "Low")
        n += 1
    order = {c: i for i, c in enumerate(CALLS)}
    d["stocks"].sort(key=lambda s: (order.get(s["call"], 9), -s["scores"]["total"]))
    for i, s in enumerate(d["stocks"], 1):
        s["rank"] = i
    return n


# ── record and grade past calls ──
def freeze(d: dict, day: str, scan: str) -> list[str]:
    have = {(p.get("sym"), p.get("madeOn")) for p in d.setdefault("picks", [])}
    out = []
    for s in d.get("stocks", []):
        if not s.get("call", "").startswith("BUY") or (s["sym"], day) in have or not isnum(s.get("price")):
            continue
        d["picks"].append({"sym": s["sym"], "name": s.get("name"), "madeOn": day, "scan": scan, "model": MODEL,
                           "call": s["call"], "price": s["price"], "targetShort": s.get("targetShort"),
                           "stopLoss": s.get("stopLoss"), "targetLong": s.get("targetLong"),
                           "expShortPct": s.get("expShortPct"), "expLongPct": s.get("expLongPct"),
                           "score": s["scores"]["total"], "high": s["price"], "low": s["price"],
                           "priceNow": s["price"], "asOf": s.get("priceAsOf") or day, "retPct": 0.0,
                           "hitTarget": False, "hitStop": False})
        out.append(f"{s.get('name')}: {s['call']} at ₹{s['price']}")
    return out


def grade(d: dict) -> int:
    by = {s["sym"]: s for s in d.get("stocks", []) if isnum(s.get("price"))}
    n = 0
    for p in d.get("picks", []):
        s = by.get(p.get("sym"))
        if not s or p.get("closed"):
            continue
        px = s["price"]
        p["priceNow"], p["asOf"] = px, s.get("priceAsOf") or p.get("asOf")
        p["high"], p["low"] = max(p.get("high") or px, px), min(p.get("low") or px, px)
        p["retPct"] = r2((px / p["price"] - 1) * 100)
        if isnum(p.get("targetShort")) and p["high"] >= p["targetShort"]:
            p["hitTarget"] = True
        if isnum(p.get("stopLoss")) and p["low"] <= p["stopLoss"]:
            p["hitStop"] = True
        n += 1
    return n


def track_record(d: dict) -> dict:
    ps = [p for p in d.get("picks", []) if isnum(p.get("retPct")) and p.get("madeOn")]
    old = [p for p in ps if (date.today() - date.fromisoformat(p["madeOn"])).days >= 20]
    return {"picks": len(ps), "graded20d": len(old),
            "avgRetPct": r2(avg([p["retPct"] for p in old])) if old else None,
            "winRatePct": r2(100 * sum(1 for p in old if p["retPct"] > 0) / len(old)) if old else None,
            "targetHitPct": r2(100 * sum(1 for p in old if p.get("hitTarget")) / len(old)) if old else None}


# ── check ──
def check(d: dict) -> tuple[list[str], list[str]]:
    err, warn = [], []
    if not isinstance(d.get("stocks"), list):
        return ["no stocks table"], warn
    seen = set()
    for i, s in enumerate(d["stocks"]):
        if not isinstance(s, dict) or not s.get("sym") or not s.get("name"):
            err.append(f"stocks[{i}]: needs sym and name")
            continue
        if s["sym"] in seen:
            err.append(f"stocks[{i}]: {s['sym']} twice")
        seen.add(s["sym"])
        if s.get("exchange") not in ("NSE SME", "BSE SME"):
            err.append(f"{s['sym']}: exchange must be 'NSE SME' or 'BSE SME' (main-board stocks do not belong in this list)")
        if not isnum(s.get("price")) or s["price"] <= 0:
            err.append(f"{s['sym']}: needs a price")
        for k in NUM:
            if s.get(k) is not None and not isnum(s.get(k)):
                err.append(f"{s['sym']}: {k} must be a number or null")
        for u in s.get("sources") or []:
            if not str((u or {}).get("url", "")).startswith(("http://", "https://")):
                err.append(f"{s['sym']}: source without http(s) url")
        if not s.get("sources"):
            warn.append(f"{s['sym']}: no sources")
        if completeness(s) < 0.6:
            warn.append(f"{s['sym']}: only {round(completeness(s) * 100)}% of the key facts found")
    for k in ("picks", "universe", "market"):
        if k in d and not isinstance(d[k], list):
            err.append(f"{k} is not a list")
    return err, warn


def stamp(d: dict, day: str, scan: str, notes: str) -> None:
    d["meta"] = {"updatedAt": datetime.now(timezone.utc).strftime("%Y-%m-%dT%H:%M:%SZ"), "asOf": day, "scan": scan,
                 "by": "Claude SME stock scan", "model": MODEL, "notes": notes[:600], "track": track_record(d)}


def summary(d: dict) -> str:
    lines = []
    for s in d.get("stocks", []):
        if s.get("call", "").startswith("BUY"):
            lines.append(f"#{s['rank']} {s['name']} ({s['sym']}): {s['call']} · ₹{s['price']} · score {s['scores']['total']} · "
                         f"1–3 m {s.get('expShortPct'):+}% (target ₹{s.get('targetShort')}, stop ₹{s.get('stopLoss')}) · "
                         f"2 y {s.get('expLongPct') if s.get('expLongPct') is not None else '—'}% · {s['confidence']}")
    w = [s["name"] for s in d.get("stocks", []) if s.get("call") == "WATCH"]
    a = [s["name"] for s in d.get("stocks", []) if s.get("call") == "AVOID"]
    lines.append(f"WATCH ({len(w)}): {', '.join(w[:12])}")
    lines.append(f"AVOID ({len(a)}): {', '.join(a[:12])}")
    t = track_record(d)
    lines.append(f"Track record: {t['picks']} calls recorded, {t['graded20d']} older than 20 days"
                 + (f", avg {t['avgRetPct']:+}%, {t['winRatePct']}% up" if t["graded20d"] else ""))
    return "\n".join(lines)


def main(argv=None) -> int:
    ap = argparse.ArgumentParser(description=__doc__, formatter_class=argparse.RawDescriptionHelpFormatter)
    ap.add_argument("cmd", choices=("check", "score", "freeze", "grade", "stamp", "summary"))
    ap.add_argument("file")
    ap.add_argument("--date")
    ap.add_argument("--scan", default="")
    ap.add_argument("--notes", default="")
    a = ap.parse_args(argv)
    d = load(a.file)
    if a.cmd == "check":
        err, warn = check(d)
        for w in warn:
            print("warning:", w)
        for e in err:
            print("ERROR:", e)
        print(("FAILED: " if err else "OK: ") + f"{len(d.get('stocks', []))} stocks, {len(err)} errors, {len(warn)} warnings")
        return 1 if err else 0
    if a.cmd == "score":
        print(f"score: {score_all(d)} stocks scored")
    elif a.cmd == "freeze":
        print("freeze:", "; ".join(freeze(d, a.date, a.scan)) or "no new BUY calls")
    elif a.cmd == "grade":
        print(f"grade: {grade(d)} past calls updated")
    elif a.cmd == "stamp":
        stamp(d, a.date, a.scan, a.notes)
        print("stamp:", a.date, a.scan)
    elif a.cmd == "summary":
        print(summary(d))
        return 0
    save(a.file, d)
    return 0


if __name__ == "__main__":
    sys.exit(main())
