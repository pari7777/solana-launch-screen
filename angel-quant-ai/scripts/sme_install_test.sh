#!/bin/bash
# Test the SME install on COPIES of the bot code (the live folder and the running bot are not touched).
set -u
LOG=/tmp/sme-job.log; : > $LOG; rm -f /tmp/sme-job.done
SHA=575c4999a568640a7609c651bf45dc77df275b92
SRC=/opt/angel-quant/angel-quant-ai
echo "start $(date '+%F %T %Z')" >> $LOG
for d in aq-base aq-sme; do sudo rm -rf /tmp/$d; sudo cp -a $SRC /tmp/$d; sudo rm -f /tmp/$d/.env; done
echo "== patch" >> $LOG
if ! sudo python3 /tmp/sme_install_live.py /tmp/aq-sme $SHA >> $LOG 2>&1; then echo PATCH_FAILED >> $LOG; echo done > /tmp/sme-job.done; exit 0; fi
for d in aq-base aq-sme; do
  echo "== tests $d" >> $LOG
  sudo docker run --rm --cpus=0.5 --user root -e HOME=/tmp -v /tmp/$d:/w -w /w --entrypoint sh angel-quant-ai-bot:latest -c \
    "pip install -q --root-user-action=ignore pytest==9.2.0 pytest-asyncio==1.4.1 >/dev/null 2>&1; timeout 1200 python -m pytest -q -p no:cacheprovider -rf 2>&1 | tail -25" >> $LOG 2>&1
done
echo "end $(date '+%F %T %Z')" >> $LOG
echo done > /tmp/sme-job.done
