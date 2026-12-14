#!/usr/bin/env python3
"""Multibagger Hunter helper (research only; never trades, never used by the bot itself).

Data file: mbh/multibagger.json on the `sme-data` branch. It holds
  meta     – scan info
  winners  – past small-cap winners with a 'before the run' snapshot and how the run ended
  stocks   – today's candidates (same fact keys as the winners)
  picks    – every 'Strong candidate' / 'Candidate' call recorded with its price, graded later
  learning – which signals actually led to gains (filled by `learn` once enough calls are 30+ days old)

One fixed rule, the same every scan:
  likeness  0-100  how closely a stock today looks like the BUSINESS-LED winners looked before their run
                   (growth, quality, order book, size, owners, value, theme, trend)
  opRisk    0-100  operator / manipulation risk from measurable facts and public actions only
                   (surveillance, SEBI/exchange action, op-style signals, circuits, preferential issues,
                    shareholder surges, sky-high P/E, pledge, promoter selling, poor cash conversion)
  verdict   Strong candidate | Candidate | Watch | Too risky

Commands:  check FILE | score FILE | freeze FILE --date D | grade FILE | learn FILE | summary FILE
Standard library only. Research for the owner's own decision, not financial advice.
"""
import argparse, json, sys, datetime as dt

NUM = lambda v: isinstance(v, (int, float)) and not isinstance(v, bool)
FACT_KEYS = ["sym", "name", "exchange", "board", "sector", "price", "priceAsOf", "mcapCr", "pe", "roce", "salesGrowthTtmPct",
             "profitGrowthTtmPct", "promoterPct", "orderBookCr", "salesCr", "surveillance", "sebiAction", "opSignals", "flags", "sources"]
MODEL = "mbh v1"


def clamp(x, lo=0.0, hi=10.0):
    return max(lo, min(hi, x))


def lin(v, a, b):
    """0 at a, 10 at b (works for a>b too)."""
    if not NUM(v):
        return None
    return clamp((v - a) / (b - a) * 10)


def avg(xs):
    xs = [x for x in xs if x is not None]
    return sum(xs) / len(xs) if xs else None


def obs(s):
    ob, sales = s.get("orderBookCr"), s.get("salesCr")
    return ob / sales if NUM(ob) and NUM(sales) and sales > 0 else None


def likeness(s):
    sg, pg = s.get("salesGrowthTtmPct"), s.get("profitGrowthTtmPct")
    growth = avg([lin(sg, 0, 70), lin(pg, 0, 90), lin(s.get("salesGrowth3yPct"), 0, 50), lin(s.get("profitGrowth3yPct"), 0, 60)])
    cfo = s.get("cfoPositive")
    quality = avg([lin(s.get("roce"), 8, 35), lin(s.get("roe"), 8, 30), lin(s.get("debtEquity"), 1.5, 0.2),
                   (10 if cfo is True else 0 if cfo is False else None), lin(s.get("opmPct"), 4, 20)])
    o = obs(s)
    orders = lin(o, 0.5, 3) if o is not None else None
    m = s.get("mcapCr")
    size = None if not NUM(m) else (10 if 100 <= m <= 1500 else 7 if m <= 3000 and m > 1500 else 5 if 50 <= m < 100 else 3 if m <= 6000 else 1)
    pr, pc, pl = s.get("promoterPct"), s.get("promoterChgPts"), s.get("pledgePct")
    owners = avg([lin(pr, 35, 70), (10 if NUM(pc) and pc >= 0 else clamp(10 + pc * 2) if NUM(pc) else None),
                  (10 if not NUM(pl) or pl == 0 else clamp(10 - pl / 3))])
    pe = s.get("pe")
    g = pg if NUM(pg) else sg
    if NUM(pe) and pe > 0 and NUM(g) and g > 0:
        value = lin(pe / g, 2.0, 0.5)
    elif NUM(pe) and pe > 0:
        value = lin(pe, 60, 10)
    else:
        value = 0 if NUM(pe) else None
    theme = 8 if (s.get("tailwind") or "").strip() else None
    trend = None
    if NUM(s.get("price")) and NUM(s.get("high52")) and NUM(s.get("low52")) and s["high52"] > s["low52"]:
        pos = (s["price"] - s["low52"]) / (s["high52"] - s["low52"])
        trend = clamp(10 - abs(pos - 0.6) * 14)  # best: recovering, not at the very top or bottom
    parts = {"growth": growth, "quality": quality, "orders": orders, "size": size, "owners": owners,
             "value": value, "theme": theme, "trend": trend}
    W = {"growth": 22, "quality": 20, "orders": 15, "size": 8, "owners": 12, "value": 12, "theme": 5, "trend": 6}
    have = {k: v for k, v in parts.items() if v is not None}
    wsum = sum(W[k] for k in have)
    total = sum(have[k] * W[k] for k in have) / wsum * 10 if wsum else 0
    cover = round(wsum / sum(W.values()) * 100)
    # missing data pulls the score toward neutral 50 so thin files can't look perfect
    total = total * (cover / 100) + 50 * (1 - cover / 100) if cover < 100 else total
    return round(total, 1), {k: (round(v, 1) if v is not None else None) for k, v in parts.items()}, cover


def op_risk(s):
    pts, why = 0, []
    def add(n, t):
        nonlocal pts
        pts += n; why.append(t)
    sv = (s.get("surveillance") or "").strip()
    if sv:
        add(25 if ("ASM" in sv or "GSM" in sv or "ESM" in sv) else 12, f"Exchange surveillance: {sv}")
    if (s.get("sebiAction") or "").strip():
        add(30, "Public SEBI / exchange action: " + s["sebiAction"][:120])
    ops = [o for o in (s.get("opSignals") or []) if str(o).strip()]
    if ops:
        add(min(36, 12 * len(ops)), f"{len(ops)} operator-style signal(s)")
    uc = s.get("upperCircuits1m")
    if NUM(uc) and uc >= 6:
        add(15, f"{int(uc)} upper circuits in a month")
    pa = (s.get("prefAllotment") or "").lower()
    if pa and "non-promoter" in pa:
        add(10, "Preferential issue to non-promoter investors")
    sh = s.get("shareholdersChgPct")
    if NUM(sh) and sh > 50:
        add(10, f"Shareholders up {sh:.0f}% in a quarter")
    pe, ipe = s.get("pe"), s.get("industryPe")
    if NUM(pe) and (pe > 80 or (NUM(ipe) and ipe > 0 and pe > 2.5 * ipe)):
        add(10, f"P/E {pe:.0f} far above normal")
    r1, pg = s.get("ret1yPct"), s.get("profitGrowthTtmPct")
    if NUM(r1) and r1 > 150 and (not NUM(pg) or r1 > 4 * max(pg, 1)):
        add(10, f"Price up {r1:.0f}% in a year, far faster than profits")
    pl = s.get("pledgePct")
    if NUM(pl) and pl > 10:
        add(min(20, 5 + pl / 5), f"{pl:.0f}% of promoter shares pledged")
    pc = s.get("promoterChgPts")
    if NUM(pc) and pc <= -3:
        add(10, f"Promoter stake down {abs(pc):.1f} pts")
    if s.get("cfoPositive") is False:
        add(5, "Operating cash flow negative")
    txt = " ".join(map(str, s.get("flags") or [])).lower()
    if "auditor" in txt and "resign" in txt:
        add(15, "Auditor resigned")
    if "going concern" in txt or "insolvency" in txt or "default" in txt:
        add(20, "Going-concern / default / insolvency issue")
    score = min(100, round(pts))
    level = "High" if score >= 50 else "Medium" if score >= 25 else "Low"
    return score, level, why


def verdict(s, like, risk, level, cover):
    if level == "High":
        return "Too risky"
    if like >= 80 and risk <= 15 and cover >= 95 and s.get("cfoPositive") is True:
        return "Strong candidate"   # full data incl. order book, cash-backed profits, clean trading
    if like >= 72 and risk < 50 and cover >= 70:
        return "Candidate"
    return "Watch"


def potential(s, like):
    """2-year 'if the pattern plays out' estimate: earnings growth (capped) with P/E kept or eased toward 25. Model estimate only."""
    pe, g = s.get("pe"), s.get("profitGrowthTtmPct")
    sg = s.get("salesGrowthTtmPct")
    gr = g if NUM(g) else sg
    if not (NUM(pe) and pe > 0 and NUM(gr)):
        return None
    gr = max(-20, min(gr, 40)) * (like / 100) ** 2  # better pattern -> more of the growth kept
    exit_pe = min(pe, max(15, (pe + 25) / 2)) if pe > 25 else pe
    return round(((1 + gr / 100) ** 2 * exit_pe / pe - 1) * 100, 1)


def score(d):
    for group in ("stocks", "winners"):
        for s in d.get(group, []):
            like, parts, cover = likeness(s)
            risk, level, why = op_risk(s)
            s["likeness"], s["parts"], s["dataPct"] = like, parts, cover
            s["opRisk"], s["opLevel"], s["opWhy"] = risk, level, why
            s["orderBookToSales"] = round(obs(s), 2) if obs(s) is not None else None
            if group == "stocks":
                s["verdict"] = verdict(s, like, risk, level, cover)
                s["potential2yPct"] = potential(s, like)
    order = {"Strong candidate": 0, "Candidate": 1, "Watch": 2, "Too risky": 3}
    d["stocks"].sort(key=lambda s: (order[s["verdict"]], -s["likeness"], s["opRisk"]))
    for i, s in enumerate(d["stocks"], 1):
        s["rank"] = i
    # pattern of the business-led winners (before the run)
    bl = [w for w in d.get("winners", []) if w.get("runType") == "Business-led"]
    def med(k):
        xs = sorted(w["before"][k] for w in bl if NUM((w.get("before") or {}).get(k)))
        return xs[len(xs) // 2] if xs else None
    d.setdefault("meta", {})["pattern"] = {k: med(k) for k in ("mcapCr", "pe", "roce", "salesGrowthPct", "profitGrowthPct", "promoterPct", "orderBookToSales")}
    d["meta"]["model"] = MODEL
    print(f"score: {len(d['stocks'])} stocks, {len(d.get('winners', []))} winners")


def freeze(d, date):
    have = {(p["sym"], p["madeOn"]) for p in d.setdefault("picks", [])}
    for s in d["stocks"]:
        if s["verdict"] in ("Strong candidate", "Candidate") and NUM(s.get("price")) and (s["sym"], date) not in have:
            if any(p["sym"] == s["sym"] and p.get("open", True) for p in d["picks"]):
                continue  # one open record per stock
            d["picks"].append({"sym": s["sym"], "name": s["name"], "madeOn": date, "verdict": s["verdict"], "price": s["price"],
                               "likeness": s["likeness"], "opRisk": s["opRisk"], "parts": s["parts"], "model": MODEL,
                               "priceNow": s["price"], "asOf": s.get("priceAsOf"), "retPct": 0.0, "open": True})
            print("freeze:", s["name"], s["verdict"], s["price"])


def grade(d):
    by = {s["sym"]: s for s in d["stocks"]}
    for p in d.get("picks", []):
        s = by.get(p["sym"])
        if s and NUM(s.get("price")):
            p["priceNow"], p["asOf"] = s["price"], s.get("priceAsOf")
            p["retPct"] = round((s["price"] / p["price"] - 1) * 100, 2)
    print("grade:", len(d.get("picks", [])), "calls updated")


def learn(d, today=None):
    today = dt.date.fromisoformat(today) if today else dt.date.today()
    old = [p for p in d.get("picks", []) if (today - dt.date.fromisoformat(p["madeOn"])).days >= 30 and NUM(p.get("retPct"))]
    L = {"graded30d": len(old), "avgRetPct": round(sum(p["retPct"] for p in old) / len(old), 2) if old else None, "factors": []}
    if len(old) >= 10:
        for k in ("growth", "quality", "orders", "size", "owners", "value", "theme", "trend"):
            xs = [p for p in old if NUM((p.get("parts") or {}).get(k))]
            if len(xs) < 6:
                continue
            xs.sort(key=lambda p: p["parts"][k])
            h = len(xs) // 2
            lo = sum(p["retPct"] for p in xs[:h]) / h
            hi = sum(p["retPct"] for p in xs[h:]) / (len(xs) - h)
            L["factors"].append({"factor": k, "highHalfRetPct": round(hi, 2), "lowHalfRetPct": round(lo, 2), "edgePct": round(hi - lo, 2)})
        L["factors"].sort(key=lambda f: -f["edgePct"])
    d["learning"] = L
    print("learn:", L["graded30d"], "calls 30+ days old;", "factor edges:", [(f["factor"], f["edgePct"]) for f in L["factors"]] or "need 10+")


def check(d):
    err, warn = [], []
    for g in ("stocks", "winners"):
        seen = set()
        for s in d.get(g, []):
            for k in FACT_KEYS:
                if k not in s:
                    err.append(f"{g}:{s.get('sym')}: missing {k}")
            if s.get("sym") in seen:
                err.append(f"{g}: duplicate {s.get('sym')}")
            seen.add(s.get("sym"))
            for u in s.get("sources") or []:
                if not str(u.get("url", "")).startswith(("http://", "https://")):
                    err.append(f"{g}:{s.get('sym')}: bad source url")
            if not NUM(s.get("price")):
                warn.append(f"{g}:{s.get('sym')}: no price")
    for w in d.get("winners", []):
        if w.get("runType") not in ("Business-led", "Ran ahead of business", "Operator-style signals"):
            err.append(f"winner {w.get('sym')}: runType missing/invalid")
    for e in err: print("ERROR", e)
    for w in warn: print("warn", w)
    print(("OK" if not err else "FAIL") + f": {len(d.get('stocks', []))} stocks, {len(d.get('winners', []))} winners, {len(err)} errors, {len(warn)} warnings")
    return not err


def summary(d):
    for s in d["stocks"]:
        if s["verdict"] in ("Strong candidate", "Candidate"):
            print(f"#{s['rank']} {s['name']} ({s['sym']}, {s.get('board')}): {s['verdict']} · ₹{s.get('price')} · looks-like-winners {s['likeness']}/100 · "
                  f"operator risk {s['opLevel']} ({s['opRisk']}) · 2y if pattern plays out {s.get('potential2yPct')}% · data {s['dataPct']}%")
    for v in ("Watch", "Too risky"):
        xs = [s["name"] for s in d["stocks"] if s["verdict"] == v]
        print(f"{v} ({len(xs)}): " + ", ".join(xs[:15]))
    L = d.get("learning") or {}
    print(f"Track: {len(d.get('picks', []))} calls recorded, {L.get('graded30d', 0)} older than 30 days")


def main():
    ap = argparse.ArgumentParser(description=__doc__, formatter_class=argparse.RawDescriptionHelpFormatter)
    ap.add_argument("cmd", choices=["check", "score", "freeze", "grade", "learn", "summary", "stamp"])
    ap.add_argument("file"); ap.add_argument("--date"); ap.add_argument("--scan"); ap.add_argument("--notes")
    a = ap.parse_args()
    d = json.load(open(a.file, encoding="utf-8"))
    if a.cmd == "check":
        sys.exit(0 if check(d) else 1)
    if a.cmd == "summary":
        return summary(d)
    if a.cmd == "score": score(d)
    elif a.cmd == "freeze": freeze(d, a.date or dt.date.today().isoformat())
    elif a.cmd == "grade": grade(d)
    elif a.cmd == "learn": learn(d, a.date)
    elif a.cmd == "stamp":
        m = d.setdefault("meta", {})
        m.update({"asOf": a.date, "scan": a.scan or "", "notes": a.notes or "", "by": "Claude multibagger scan",
                  "updatedAt": dt.datetime.now(dt.timezone.utc).strftime("%Y-%m-%dT%H:%M:%SZ")})
        print("stamp:", a.date, a.scan)
    json.dump(d, open(a.file, "w", encoding="utf-8"), ensure_ascii=False, indent=0)


if __name__ == "__main__":
    main()
