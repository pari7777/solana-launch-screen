# SME IPO research data (branch `sme-data`)

This branch holds only data. **Don't merge it into `main`.**

`sme/sme_ipo_research.json` is the research file behind the **SME IPO Radar**:

- the "SME IPO Radar" tab on the Angel Quant AI dashboard (prakritifintech.com), which checks this file every 15 minutes;
- the SME IPO Radar page on claude.ai.

A scheduled Claude research task updates it once each NSE trading day in the evening (about 7 PM IST). The task covers NSE Emerge and BSE SME IPOs that are open now, open within the next 14 days, or listed in the last 7 days. It updates GMP, subscription, prices after listing, financials, red flags and verdicts, then freezes the SME Brain's calls so they can be graded after listing. When an IPO has been listed for more than 7 days, the task moves it into `training`, the brain's memory of past listings.

Changes here never touch `main`, so they never rebuild or restart the bot.

The task uses the helper `angel-quant-ai/scripts/sme_research_tool.py` on `main` (check / derive / freeze / retire / stamp). Edit the file only through that helper or small scripts, never by hand.

This is research for your own decision, not financial advice. The bot never applies for or trades SME IPOs.
