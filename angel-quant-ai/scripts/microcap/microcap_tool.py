#!/usr/bin/env python3
"""Helper for the 6-hourly Small-Cap Growth Finder scan (used by the scheduled Claude task, never by the bot).

  check   FILE                                  validate the scan file (exit 1 on errors)
  merge   FILE RAW.json [RAW.json ...]          add or update companies (matched by sym); keeps picks
  calls   FILE --brain mcbrain.js --date D      run the brain with DEFAULT settings, record new STRONG GROWTH
                                                calls in `picks`, grade every pick against today's price
  stamp   FILE --notes TEXT [--scan TEXT]       set meta.updatedAt / notes
  summary FILE --brain mcbrain.js               print each company's call in plain words

Standard library + node (for the brain, so the page and the tool use the same rules)."""
import argparse, json, os, shutil, subprocess, sys, tempfile, datetime as dt

NUM = ["price", "mcapCr", "pe", "bookValue", "divYieldPct", "roce", "roe", "opmPct", "salesTtmCr", "patTtmCr",
       "salesGrowth3yPct", "salesGrowthTtmPct", "profitGrowth3yPct", "profitGrowthTtmPct", "qSalesYoYPct", "qProfitYoYPct",
       "debtEquity", "cfo3yCr", "pat3yCr", "debtorDays", "wcDays", "promoterPct", "promoterChgPts", "pledgePct", "fiiPct",
       "diiPct", "shareholders", "shareholdersChgPct", "high52", "low52", "ret1yPct"]
TXT = ["sym", "name", "exchange", "sector", "priceAsOf", "listedSince", "surveillance", "thesis", "risk", "notes"]
LST = ["flags", "pros", "cons", "sources"]
EXCH = {"NSE", "BSE", "NSE SME", "BSE SME"}


def load(p):
    with open(p, encoding="utf-8") as f:
        return json.load(f)


def save(p, d):
    with open(p, "w", encoding="utf-8") as f:
        json.dump(d, f, ensure_ascii=False, indent=0)


def check(d):
    err, warn = [], []
    for k in ("meta", "stocks", "picks"):
        if k not in d:
            err.append(f"missing top-level '{k}'")
    seen = set()
    for i, s in enumerate(d.get("stocks", [])):
        tag = s.get("sym") or f"stocks[{i}]"
        for k in NUM + TXT + LST:
            if k not in s:
                err.append(f"{tag}: missing field {k}")
        for k in NUM:
            v = s.get(k)
            if v is not None and not isinstance(v, (int, float)):
                err.append(f"{tag}: {k} must be a number or null")
        for k in LST:
            if not isinstance(s.get(k, []), list):
                err.append(f"{tag}: {k} must be a list")
        if s.get("exchange") not in EXCH:
            err.append(f"{tag}: exchange must be one of {sorted(EXCH)}")
        if s.get("sym") in seen:
            err.append(f"{tag}: duplicate sym")
        seen.add(s.get("sym"))
        for u in s.get("sources", []):
            if not str(u.get("url", "")).startswith(("http://", "https://")):
                err.append(f"{tag}: source url must be http(s)")
        if s.get("mcapCr") and s["mcapCr"] > 250:
            warn.append(f"{tag}: market cap ₹{s['mcapCr']} Cr is above 250 — consider dropping it")
        try:
            age = (dt.date.today() - dt.date.fromisoformat(s.get("priceAsOf") or "")).days
            if age > 10:
                warn.append(f"{tag}: price is {age} days old")
        except ValueError:
            warn.append(f"{tag}: priceAsOf missing or not YYYY-MM-DD")
    return err, warn


def merge(d, raws):
    by = {s["sym"]: i for i, s in enumerate(d["stocks"])}
    n_new = n_upd = 0
    for r in raws:
        for s in load(r):
            s = {k: s.get(k) for k in NUM + TXT + LST} | {k: s.get(k) or [] for k in LST}
            for k in TXT:
                if s[k] is None and k not in ("listedSince",):
                    s[k] = ""
            s["sym"] = str(s["sym"])
            if s["sym"] in by:
                old = d["stocks"][by[s["sym"]]]
                for k, v in s.items():  # never wipe a known value with null
                    if v is not None and v != "" and v != []:
                        old[k] = v
                n_upd += 1
            else:
                d["stocks"].append(s); by[s["sym"]] = len(d["stocks"]) - 1; n_new += 1
    print(f"merge: {n_new} new, {n_upd} updated, {len(d['stocks'])} total")


def run_brain(brain, stocks):
    tmp = tempfile.mkdtemp()
    try:
        shutil.copy(brain, os.path.join(tmp, "mcb.cjs"))
        with open(os.path.join(tmp, "in.json"), "w", encoding="utf-8") as f:
            json.dump(stocks, f, ensure_ascii=False)
        js = ("const M=require('./mcb.cjs');const st=require('./in.json');"
              "console.log(JSON.stringify(st.map(s=>{const r=M.evaluate(s);return {sym:s.sym,call:r.call,score:r.score,gp:r.gp,"
              "up1:r.pred?r.pred.up1:null,upL:r.pred?r.pred.upL:null,why:r.why,conf:r.confidence,model:M.version}})))")
        out = subprocess.run(["node", "-e", js], cwd=tmp, capture_output=True, text=True, check=True).stdout
        return json.loads(out)
    finally:
        shutil.rmtree(tmp, ignore_errors=True)


def calls(d, brain, date):
    res = {r["sym"]: r for r in run_brain(brain, d["stocks"])}
    price = {s["sym"]: s.get("price") for s in d["stocks"]}
    name = {s["sym"]: s.get("name") for s in d["stocks"]}
    open_syms = {p["sym"] for p in d["picks"] if not p.get("closed")}
    added = []
    for sym, r in res.items():
        if r["call"] == "STRONG GROWTH" and sym not in open_syms and price.get(sym):
            d["picks"].append({"sym": sym, "name": name[sym], "madeOn": date, "price": price[sym], "call": r["call"],
                               "gp": round(r["gp"], 1), "score": round(r["score"], 1), "expUp1Pct": r["up1"] and round(r["up1"], 1),
                               "expUpLPct": r["upL"] and round(r["upL"], 1), "model": r["model"], "priceNow": price[sym], "retPct": 0.0})
            added.append(name[sym])
    graded = []
    for p in d["picks"]:
        if price.get(p["sym"]):
            p["priceNow"] = price[p["sym"]]
            p["retPct"] = round((p["priceNow"] / p["price"] - 1) * 100, 2)
        age = (dt.date.fromisoformat(date) - dt.date.fromisoformat(p["madeOn"])).days
        if age >= 20:
            graded.append(p["retPct"])
    d["meta"]["track"] = {"picks": len(d["picks"]), "graded": len(graded),
                          "avgRetPct": round(sum(graded) / len(graded), 2) if graded else None,
                          "winRatePct": round(100 * sum(1 for g in graded if g > 0) / len(graded)) if graded else None}
    d["meta"]["model"] = next(iter(res.values()))["model"] if res else d["meta"].get("model")
    print(f"calls: {len(added)} new STRONG GROWTH picks" + (": " + ", ".join(added) if added else ""))


def summary(d, brain):
    res = sorted(run_brain(brain, d["stocks"]), key=lambda r: -r["gp"])
    nm = {s["sym"]: s["name"] for s in d["stocks"]}
    for r in res:
        up = lambda v: "—" if v is None else f"{v:+.0f}%"
        why = f" ({'; '.join(r['why'])})" if r["why"] else ""
        print(f"{nm[r['sym']]}: {r['call']}{why} · growth potential {r['gp']:.0f} · score {r['score']:.0f} · 1y {up(r['up1'])} · 3y {up(r['upL'])} · confidence {r['conf']}")
    c = {}
    for r in res:
        c[r["call"]] = c.get(r["call"], 0) + 1
    print("totals:", c)


def main():
    ap = argparse.ArgumentParser(description=__doc__, formatter_class=argparse.RawDescriptionHelpFormatter)
    ap.add_argument("cmd", choices=["check", "merge", "calls", "stamp", "summary"])
    ap.add_argument("file")
    ap.add_argument("raws", nargs="*")
    ap.add_argument("--brain"); ap.add_argument("--date"); ap.add_argument("--notes"); ap.add_argument("--scan")
    a = ap.parse_args()
    d = load(a.file) if os.path.exists(a.file) else {"meta": {}, "stocks": [], "picks": []}
    if a.cmd == "check":
        err, warn = check(d)
        for w in warn: print("warning:", w)
        for e in err: print("ERROR:", e)
        print(("OK" if not err else "FAILED") + f": {len(d.get('stocks', []))} companies, {len(err)} errors, {len(warn)} warnings")
        sys.exit(1 if err else 0)
    if a.cmd == "merge":
        merge(d, a.raws); save(a.file, d)
    elif a.cmd == "calls":
        calls(d, a.brain, a.date or dt.date.today().isoformat()); save(a.file, d)
    elif a.cmd == "stamp":
        d["meta"].update({"updatedAt": dt.datetime.now(dt.timezone.utc).strftime("%Y-%m-%dT%H:%M:%SZ"), "by": "Claude small-cap scan",
                          "notes": a.notes or "", "universe": "NSE/BSE main board and SME companies under ₹200 Cr"})
        if a.scan: d["meta"]["scan"] = a.scan
        save(a.file, d)
    elif a.cmd == "summary":
        summary(d, a.brain)


if __name__ == "__main__":
    main()
