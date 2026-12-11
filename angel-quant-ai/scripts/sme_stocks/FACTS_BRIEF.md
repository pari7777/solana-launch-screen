# SME stock fact-gathering brief (use the latest close; give priceAsOf for every price)

You collect FACTS for listed Indian SME stocks (NSE Emerge / BSE SME) for a private research dashboard. Research only — not advice. Never invent a number: if no free source shows it, use null. Use only free public pages (no login). Use WebSearch to find pages, then WebFetch them.

Best sources per stock:
- screener.in company page https://www.screener.in/company/<SYMBOL>/ (also try /consolidated/): price, market cap, P/E, industry P/E, ROE, ROCE, borrowings/debt-to-equity, sales & profit growth (TTM, 3 years), OPM, cash flow from operations, shareholding pattern (promoter / FII / DII / public %, latest and previous period → promoter change in points), number of shareholders (latest and previous → % change), pledge, 52-week high/low.
- tapetide.com/stocks/<SYMBOL>.md or tapetide.com/stocks/<SYMBOL>: volume, 52-week high/low, returns.
- tapetide.com/insight/top-deliveries?cap=sme (latest session): delivery % and traded value for many SME stocks.
- Price returns (1 month, 3 months, 6 months, 1 year): from tapetide, strike.money, groww, indmoney, moneycontrol, trendlyne, or compute from two dated prices you saw (say so in `notes`).
- Surveillance: search "<name> ASM" / "GSM" / NSE surveillance; ASM/GSM stage if any, else "".
- Red flags: SEBI orders, promoter selling, pledge, auditor resignation, related-party sales, preferential allotment at a discount, sudden profit jump without sales, tiny float, operator-style price run, frequent upper circuits on thin volume, delayed results.

## Output
Write ONE JSON file (a JSON array of objects, one per stock) at the path given in your task. Each object has exactly these keys:
sym (NSE symbol, or BSE code if BSE-only), name, exchange ("NSE SME" or "BSE SME"), sector (short), listed (YYYY-MM-DD or null), issuePrice (or null),
price (latest close, ₹), priceAsOf (YYYY-MM-DD), chg1dPct, ret1mPct, ret3mPct, ret6mPct, ret1yPct, high52, low52, mcapCr, pe, industryPe,
roe, roce, debtEquity, salesGrowthTtmPct, profitGrowthTtmPct, salesGrowth3yPct, profitGrowth3yPct, opmPct, cfoPositive (true/false/null: operating cash flow positive in the last full year),
promoterPct, promoterChgPts (latest minus previous period, in points), fiiPct, diiPct, pledgePct, shareholders, shareholdersChgPct,
volume (latest day shares), avgVolume (or null), deliveryPct, tradedValueCr (latest day ₹ crore = volume × price / 1e7 if not shown),
surveillance ("" or e.g. "ASM Stage I"), flags (array of short texts — real red flags only, each with the fact), 
thesis (2–3 plain sentences: why this business could grow — your own words, from the facts),
risk (1–2 sentences: the biggest risk),
notes (where sources disagree or what was not found),
sources (array of {label, url} for every page used, http/https only).
All numbers plain numbers (no strings, no % signs). Validate with python3 -c "import json;json.load(open(PATH))".

Final message: one line per stock: symbol, price, P/E, ROCE, promoter %, delivery %, traded value, any flags; plus what was not found.
