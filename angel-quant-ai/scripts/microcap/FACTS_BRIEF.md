# Small-cap fact-gathering brief (companies under ₹200 Cr, NSE/BSE main board and SME)

Research only, not advice. NEVER invent or estimate a number: if a page you read doesn't show it, use null and say "not found" in notes. Free public pages only (no login).

How: WebSearch "screener.in <company name>" and WebFetch the screener.in/company/... result (WebFetch only opens links that came from a search). Screener's company page has the top ratios, quarterly or half-yearly results, P&L with OPM and Compounded Sales/Profit Growth tables, cash flows, ratios (debtor days, working-capital days), shareholding with number of shareholders, and pros/cons. Read the rest of a long page with the WebFetch offset. Optionally one search for ASM/GSM surveillance or serious news (SEBI order, auditor resignation, promoter fraud). Keep to about 10 tool calls per company.

Write ONE JSON file (a JSON array, one object per company) at the path you are given, with exactly these keys:
sym (NSE symbol, or BSE code as a string), name, exchange ("NSE" | "BSE" | "NSE SME" | "BSE SME"), sector,
price, priceAsOf ("YYYY-MM-DD"), mcapCr, pe, bookValue, divYieldPct, roce, roe, opmPct (latest full-year OPM %),
salesTtmCr, patTtmCr, salesGrowth3yPct, salesGrowthTtmPct, profitGrowth3yPct, profitGrowthTtmPct,
qSalesYoYPct, qProfitYoYPct (latest quarter or half vs the same period a year earlier, 1 decimal),
debtEquity (borrowings ÷ (equity capital + reserves), latest balance sheet), cfo3yCr (sum of operating cash flow, last 3 financial years), pat3yCr (sum of net profit, same 3 years),
debtorDays, wcDays, promoterPct, promoterChgPts (latest minus about 4 quarters / 1 year earlier, in points), pledgePct, fiiPct, diiPct,
shareholders, shareholdersChgPct (vs about 1 year earlier), high52, low52, ret1yPct (screener "Stock Price CAGR 1 Year"),
listedSince ("YYYY" or null), surveillance ("" or e.g. "ASM Stage I"),
flags (short strings: real red flags you found, each with the fact), pros (≤3), cons (≤3),
thesis (1–2 plain sentences: why the business could grow, from the facts), risk (1 sentence), notes (consolidated/standalone, what was not found, disagreements),
sources ([{label, url}] http/https only).
Plain numbers (no % signs, no strings). Validate: python3 -c "import json;json.load(open(PATH))".
