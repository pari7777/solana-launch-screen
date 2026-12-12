#!/bin/bash
# One-step installer for the Small-Cap Growth Finder page. Run on the bot server:
#   curl -fsSL https://raw.githubusercontent.com/pari7777/solana-launch-screen/microcap/angel-quant-ai/scripts/microcap/install_remote.sh | sudo bash
# Changes only app/static/dashboard.html (host copy + running container). Makes a backup first. No restart.
set -e
STAMP=$(TZ=Asia/Kolkata date +%Y%m%d-%H%M)
CODE=/opt/angel-quant/angel-quant-ai
F=$CODE/app/static/dashboard.html
C=angel-quant-ai-bot-1
RAW=https://raw.githubusercontent.com/pari7777/solana-launch-screen/microcap/angel-quant-ai/scripts/microcap
W=/tmp/mcap; rm -rf $W; mkdir -p $W
curl -fsSL $RAW/install_live.py -o $W/install.py
curl -fsSL $RAW/mcbrain.js -o $W/mcbrain.js
curl -fsSL $RAW/mc_page.js -o $W/mc_page.js
{ echo "/* MCBUNDLE-START */"; cat $W/mcbrain.js; echo; cat $W/mc_page.js; echo "/* MCBUNDLE-END */"; } > $W/bundle.js
docker exec $C cat /app/app/static/dashboard.html > $W/live.html
cmp -s $W/live.html $F && echo host_and_container_same || echo "NOTE: host and container copies differ; using the container copy"
mkdir -p /home/ubuntu/mcap-revert-$STAMP && cp $W/live.html /home/ubuntu/mcap-revert-$STAMP/dashboard.html && echo backup=/home/ubuntu/mcap-revert-$STAMP/dashboard.html
cp $W/live.html $W/new.html
python3 $W/install.py $W/new.html $W/bundle.js
python3 - "$W/new.html" "$W/chk.js" <<'PY'
import re,sys
s=open(sys.argv[1],encoding='utf-8').read()
parts=re.findall(r'<script(?![^>]*\bsrc=)[^>]*>(.*?)</script>',s,re.S)
open(sys.argv[2],'w',encoding='utf-8').write('\n;\n'.join('(function(){\n'+p+'\n})' for p in parts))
PY
if docker image inspect node:20-alpine >/dev/null 2>&1; then docker run --rm -v $W/chk.js:/c.js:ro node:20-alpine node --check /c.js && echo JS_SYNTAX_OK || { echo "STOP: syntax error, nothing changed"; exit 1; }; else echo "node image missing - syntax check skipped"; fi
cp $W/new.html $F
docker cp $W/new.html $C:/app/app/static/dashboard.html
echo menu_items=$(docker exec $C grep -c 'data-p="mcap"' /app/app/static/dashboard.html)
echo "DONE. To undo: sudo cp /home/ubuntu/mcap-revert-$STAMP/dashboard.html $F && sudo docker cp $F $C:/app/app/static/dashboard.html"
