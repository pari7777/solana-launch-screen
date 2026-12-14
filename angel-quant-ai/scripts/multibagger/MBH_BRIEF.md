# Multibagger Hunter — fact brief (research only, never invent numbers; null when not found)

Purpose: learn what past small-cap winners looked like BEFORE their big run, and find stocks that look like that today, while measuring OPERATOR / MANIPULATION RISK as a danger signal. Never name or accuse private individuals of manipulation. Only record manipulation facts that are public record (SEBI / exchange orders, ASM/GSM stage, published news of a SEBI investigation) or measurable market patterns.

Free public pages only: screener.in/company/<SYM>/ (try /consolidated/ too), tapetide.com, trendlyne, moneycontrol, groww, indmoney, dhan, 5paisa, businesstoday, economictimes, chittorgarh/investorgain (IPO data), NSE/BSE announcements via news, sebi.gov.in orders via WebSearch. Use WebSearch to find pages, then WebFetch. Many direct fetches may be blocked — search results/snippets from reputable pages are OK if you cite them.

## A. Stock record (both winners and candidates). Keys (all present; null if unknown):
sym, name, exchange ("NSE SME" | "BSE SME" | "NSE" | "BSE"), board ("SME" | "Main board"), series (e.g. "SM","ST","BE","EQ" or null), sector, listed (YYYY-MM-DD), issuePrice,
price, priceAsOf, chg1dPct, ret1mPct, ret3mPct, ret6mPct, ret1yPct, ret3yPct, high52, low52, mcapCr, pe, industryPe,
roe, roce, debtEquity, salesGrowthTtmPct, profitGrowthTtmPct, salesGrowth3yPct, profitGrowth3yPct, opmPct, cfoPositive, salesCr (TTM revenue ₹ Cr),
orderBookCr (latest disclosed order book ₹ Cr), orderBookAsOf, 
promoterPct, promoterChgPts, fiiPct, diiPct, pledgePct, shareholders, shareholdersChgPct (vs previous period),
volume, deliveryPct, tradedValueCr, 
surveillance ("" or "ASM Stage I", "GSM Stage II", "ESM Stage I", "Trade-for-trade (ST/BE series)"),
tailwind (short text: the sector/government theme helping it, or ""),
migration ("" | "migrated to main board YYYY-MM" | "applied" | text),
upperCircuits1m (count of upper-circuit days in the last ~month, or null), 
prefAllotment ("" or short fact: date, size, price vs market, to whom if public e.g. "promoter group"/"non-promoter investors"),
sebiAction ("" or short public fact with date: SEBI/exchange order or investigation naming THIS COMPANY or its shares),
opSignals (array of short measurable facts suggesting operator-style trading: e.g. "price up 400% in 6 months while sales up 20%", "18 upper circuits in 30 days on <₹0.2 Cr/day", "shareholders up 250% in one quarter", "P/E 180 vs industry 30", "preferential issue to 40 non-promoter allottees at 30% discount"),
flags (other real red flags with facts), thesis (2–3 plain sentences on why it could grow), risk (1–2 sentences), notes, sources (array of {label,url}).
Plain numbers only.

## B. Extra keys for PAST WINNERS only:
runStart (YYYY-MM approx), runStartPrice, runPeak (YYYY-MM), runPeakPrice, runPct (peak/start-1, %),
before: { mcapCr, pe, roce, salesGrowthPct, profitGrowthPct, promoterPct, orderBookToSales, shareholders, tradedValueCr, ageMonths (months since listing at run start) } — values around the run START (use annual report/screener history/news; null if unknown),
drawdownFromPeakPct (current price vs peak, %),
lessons (2–3 plain sentences: what signalled the run early; whether it was business-led, theme-led, or looked operator-led — based only on measurable facts).
