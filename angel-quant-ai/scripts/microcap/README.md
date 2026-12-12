# Small-Cap Growth Finder (companies under ₹200 Cr)

Display-only research page for the Angel Quant AI dashboard (left menu → 🌱 Small-Cap Growth) and a claude.ai copy.
Research, not financial advice. The bot never trades these.

- `mcbrain.js` — scoring + 1-yr / 3-yr bear-base-bull price model, 250 settings, presets. Runs in the browser and in Node.
- `mc_page.js` — the page (settings panel, future-price chart, cards, table, track record). Reads
  `sme/microcap.json` from the `sme-data` branch on GitHub in the browser.
- `microcap_tool.py` — used by the 6-hourly scheduled Claude scan: `merge`, `calls`, `stamp`, `check`, `summary`.
- `FACTS_BRIEF.md` — the field list every researched company must have.
- `install_live.py` / `install_remote.sh` — adds the menu item to the live `dashboard.html` (backup first, anchored, no restart):
  `curl -fsSL https://raw.githubusercontent.com/pari7777/solana-launch-screen/microcap/angel-quant-ai/scripts/microcap/install_remote.sh | sudo bash`
- `claude_head.html` — wrapper used to build the claude.ai copy (head + mcbrain.js + mc_page.js with `MC_URL='microcap.json'`).
