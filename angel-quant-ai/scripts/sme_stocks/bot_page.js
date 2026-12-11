/* ───────── SME Stock Picks (left menu → SME Stock Picks). Display only: reads the scan file a scheduled Claude task writes 3× a day to the sme-data branch. Research, not advice. v2: settings / multi-parameter filters ───────── */
function stkLoad(){window.STK&&window.STK.load()}
window.STK=(()=>{
const STK_URL='https://raw.githubusercontent.com/pari7777/solana-launch-screen/sme-data/sme/sme_stocks.json';
let stkD=null,stkT=0,built=false;
const G=id=>document.getElementById(id);
const E=s=>String(s??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
const ok=v=>typeof v==='number'&&isFinite(v);
const rs=v=>ok(v)?'₹'+v.toLocaleString('en-IN',{maximumFractionDigits:v<100?2:0}):'—';
const pc=(v,d=1)=>ok(v)?(v>0?'+':v<0?'−':'')+Math.abs(v).toFixed(d)+'%':'—';
const nm=(v,d=1)=>ok(v)?v.toLocaleString('en-IN',{maximumFractionDigits:d}):'—';
const cl=v=>ok(v)?(v>0?'pos':v<0?'neg':''):'';
const vk=c=>/^BUY/.test(c)?'g':c==='WATCH'?'a':'r';
const short=n=>String(n||'').replace(/ (Ltd|Limited)\.?$/,'');
const CALLS=['BUY · long term','BUY · short term','WATCH','AVOID'],EXCH=['NSE SME','BSE SME'],CONF=['High','Medium','Low'];
const TOGS=[['noSurv','Not under ASM/GSM surveillance',s=>!s.surveillance],['noPledge','No promoter pledge',s=>!(s.pledgePct>0)],['noFlags','No red flags at all',s=>!(s.flags||[]).length],['cfo','Positive operating cash flow',s=>s.cfoPositive===true],['promHold','Promoters not selling',s=>!(s.promoterChgPts<0)],['keepMiss','Keep stocks with missing data',null]];
const NUMS=[['score','Score ≥ (0–100)',s=>(s.scores||{}).total,'min',5],['pe','P/E ≤',s=>s.pe>0?s.pe:null,'max',1],['roce','ROCE % ≥',s=>s.roce,'min',1],['roe','ROE % ≥',s=>s.roe,'min',1],['de','Debt / equity ≤',s=>s.debtEquity,'max',0.1],
 ['sales','Sales growth % ≥',s=>s.salesGrowthTtmPct,'min',5],['profit','Profit growth % ≥',s=>s.profitGrowthTtmPct,'min',5],['prom','Promoter holding % ≥',s=>s.promoterPct,'min',5],['inst','FII + DII % ≥',s=>(s.fiiPct==null&&s.diiPct==null)?null:(s.fiiPct||0)+(s.diiPct||0),'min',1],
 ['deliv','Delivery % ≥',s=>s.deliveryPct,'min',5],['tv','Traded ₹ Cr / day ≥',s=>s.tradedValueCr,'min',0.25],['mcap','Market cap ₹ Cr ≥',s=>s.mcapCr,'min',50],['mcapMax','Market cap ₹ Cr ≤',s=>s.mcapCr,'max',50],
 ['r1m','1-month return % ≥',s=>s.ret1mPct,'min',5],['r1y','1-year return % ≥',s=>s.ret1yPct,'min',5],['off52','Below 52-week high ≤ %',s=>s.high52&&s.price?(1-s.price/s.high52)*100:null,'max',5],
 ['es','1–3 m expected % ≥',s=>s.expShortPct,'min',1],['el','2-year expected % ≥',s=>s.expLongPct,'min',5],['rr','Reward / risk ≥',s=>s.rewardRisk,'min',0.1]];
const SORTS=[['rank','Rank (call, then score)'],['score','Score, high first'],['es','1–3 m expected, high first'],['el','2-year expected, high first'],['pe','P/E, low first'],['roce','ROCE, high first'],['deliv','Delivery %, high first'],['tv','Traded value, high first'],['r1m','1-month return, high first']];
const DEF=()=>({call:['BUY · long term','BUY · short term'],exch:[...EXCH],conf:[...CONF],tog:{keepMiss:true},num:{},q:'',sort:'rank'});
const NOAV=['BUY · long term','BUY · short term','WATCH'];
const PRESETS=[['Only BUY calls',{}],['Long-term quality',{call:NOAV,tog:{noSurv:1,noPledge:1,cfo:1,keepMiss:1},num:{roce:20,de:0.5,profit:15,prom:50}}],
 ['Short-term momentum',{call:NOAV,tog:{noSurv:1},num:{r1m:5,tv:1,deliv:50}}],['Cheap and growing',{call:NOAV,tog:{noSurv:1,keepMiss:1},num:{pe:15,profit:20,sales:15}}],
 ['Safe and liquid',{call:NOAV,tog:{noSurv:1,noPledge:1,noFlags:1},num:{tv:1,mcap:200}}],['Show everything',{call:[...CALLS]}]];
let F=DEF();
try{const v=JSON.parse(localStorage.getItem('aqSmeStkFilters')||'null');if(v&&v.call)F=Object.assign(DEF(),v)}catch(e){}
const save=()=>{try{localStorage.setItem('aqSmeStkFilters',JSON.stringify(F))}catch(e){}};
function pass(s){
  if(!F.call.includes(s.call)||!F.exch.includes(s.exchange)||!F.conf.includes(s.confidence))return false;
  for(const [k,,fn] of TOGS)if(fn&&F.tog[k]&&!fn(s))return false;
  for(const [k,,g,m] of NUMS){const t=F.num[k];if(!ok(t))continue;const v=g(s);if(!ok(v)){if(!F.tog.keepMiss)return false;continue}if(m==='min'?v<t:v>t)return false}
  if(F.q&&!(s.name+' '+s.sym+' '+(s.sector||'')).toLowerCase().includes(F.q))return false;
  return true;
}
function view(){
  const g=Object.fromEntries(NUMS.map(n=>[n[0],n[2]]));
  const key={rank:s=>s.rank,score:s=>-(s.scores||{}).total,es:s=>-(s.expShortPct??-1e9),el:s=>-(s.expLongPct??-1e9),pe:s=>g.pe(s)??1e9,roce:s=>-(s.roce??-1e9),deliv:s=>-(s.deliveryPct??-1e9),tv:s=>-(s.tradedValueCr??-1e9),r1m:s=>-(s.ret1mPct??-1e9)}[F.sort]||(s=>s.rank);
  return stkD.stocks.filter(pass).sort((a,b)=>key(a)-key(b));
}

function css(){if(G('stkCss'))return;const st=document.createElement('style');st.id='stkCss';st.textContent=`
.stk{display:grid;gap:14px;min-width:0}.stk .figs{display:grid;grid-template-columns:repeat(auto-fit,minmax(7em,1fr));gap:10px}.stk .figs b{display:block;font-size:26px;font-weight:700;line-height:1.1}.stk .figs span{font-size:12px;color:var(--mut)}
.stk .row{display:grid;grid-template-columns:minmax(0,200px) minmax(0,1fr);gap:12px;align-items:center;padding:8px 0;border-bottom:1px solid var(--line)}.stk .row small{display:block;color:var(--mut);font-size:12px}
.stk .trk{position:relative;height:44px}.stk .trk i{position:absolute;display:block}.stk .ax{top:22px;left:0;right:0;border-top:1px dashed var(--line)}.stk .zero{top:0;bottom:0;width:2px;background:var(--ink)}
.stk .stp{top:6px;height:8px;border-radius:4px;background:var(--r)}.stk .st{top:6px;height:8px;border-radius:4px;background:var(--g)}.stk .lt{top:28px;height:8px;border-radius:4px;background:color-mix(in srgb,var(--g) 25%,transparent)}.stk .lb{top:28px;height:8px;border-radius:4px;background:var(--g)}
.stk .trk em{position:absolute;font-style:normal;font-size:11px;white-space:nowrap;color:var(--mut);padding-left:4px}
.stk .cards{display:grid;gap:12px;grid-template-columns:repeat(auto-fit,minmax(min(100%,480px),1fr))}.stk .cards .card{margin:0}
.stk .ch{display:flex;justify-content:space-between;gap:8px;flex-wrap:wrap;align-items:flex-start}.stk h3{margin:0;font-size:17px}
.stk .vp{display:inline-block;padding:1px 9px;border-radius:99px;border:1px solid currentColor;font-size:12px;font-weight:600;white-space:nowrap}.stk .vp.g{color:var(--g)}.stk .vp.a{color:var(--a)}.stk .vp.r{color:var(--r)}
.stk .kv{display:grid;grid-template-columns:repeat(auto-fit,minmax(8.5em,1fr));gap:6px 12px;margin:10px 0}.stk .kv span{display:block;font-size:12px;color:var(--mut)}.stk .kv b{white-space:nowrap;font-variant-numeric:tabular-nums}
.stk .sc{display:grid;grid-template-columns:repeat(7,minmax(0,1fr));gap:4px;margin:6px 0 10px}.stk .sc div{font-size:11px;color:var(--mut);text-align:center}.stk .sc b{display:block;font-size:14px;color:var(--ink);border-radius:4px}
.stk .hi{background:color-mix(in srgb,var(--g) 22%,transparent)}.stk .md{background:color-mix(in srgb,var(--a) 22%,transparent)}.stk .lo{background:color-mix(in srgb,var(--r) 20%,transparent)}
.stk p{margin:4px 0}.stk ul.fl{margin:6px 0 0;padding-left:1.1em;font-size:13px}.stk ul.fl li::marker{color:var(--r)}.stk .pos{color:var(--g)}.stk .neg{color:var(--r)}
.stk .tw{overflow-x:auto}.stk table{width:100%;border-collapse:collapse;font-size:13px}.stk th,.stk td{padding:6px 5px;border-bottom:1px solid var(--line);text-align:left}.stk td.n,.stk th.n{text-align:right;white-space:nowrap;font-variant-numeric:tabular-nums}
.stk .fb button[aria-pressed=true]{background:var(--ink);color:var(--card);border-color:var(--ink)}
@media(max-width:700px){.stk .row{grid-template-columns:1fr}.stk .sc{grid-template-columns:repeat(4,minmax(0,1fr))}}
.stk .set .sethead{display:flex;justify-content:space-between;gap:10px;flex-wrap:wrap;align-items:baseline}.stk .pre{margin-top:8px}
.stk .fgrid{display:grid;gap:10px;grid-template-columns:repeat(auto-fit,minmax(min(100%,200px),1fr));margin:8px 0}
.stk fieldset{border:1px solid var(--line);border-radius:8px;padding:6px 10px 8px;margin:0}.stk legend{font-size:12px;font-weight:600;color:var(--mut);padding:0 4px}
.stk fieldset label{display:flex;gap:8px;align-items:center;font-size:13px;padding:2px 0;cursor:pointer}.stk fieldset input{width:16px;height:16px}
.stk .ngrid{display:grid;gap:8px 12px;grid-template-columns:repeat(auto-fit,minmax(min(100%,150px),1fr));margin-top:6px}
.stk .ngrid label{display:grid;gap:2px;font-size:12px;color:var(--mut)}.stk .ngrid input,.stk .set select,.stk .set input[type=search]{font:inherit;font-size:14px;padding:5px 8px;border-radius:6px;border:1px solid var(--line);background:var(--bg);color:var(--ink);width:100%}
.stk .ngrid input.on{border-color:var(--g);box-shadow:0 0 0 1px var(--g)}.stk .set select{width:auto}.stk .more summary{font-size:13px;font-weight:600;padding:6px 0;cursor:pointer}
.stk .pre button[aria-pressed=true]{background:var(--ink);color:var(--card)}`;document.head.appendChild(st)}
function load(){css();
 if(stkD&&Date.now()-stkT<5*60e3){if(!built)build();return}
 fetch(STK_URL+'?t='+Date.now(),{cache:'no-store'}).then(r=>{if(!r.ok)throw new Error(r.status);return r.json()}).then(d=>{stkD=d;stkT=Date.now();built?all():build()})
  .catch(()=>{if(!built)G('tab-smestk').innerHTML='<div class="card mut">The SME stock scan could not be loaded from GitHub — try again in a minute.</div>'});
}
function build(){
 G('tab-smestk').innerHTML=`<div class="stk"><div class="card" id="stkHead"></div>
 <div class="card"><h2>What each BUY call could do</h2><p class="sm mut">Top bar: stop loss (red) to 1–3 month target (green). Bottom bar: 2-year bear-to-bull range, base case solid. Black line = today's price.</p><div id="stkRange"></div></div>
 <div class="card set" id="stkSet"><div class="sethead"><h2 style="margin:0">⚙️ Settings · choose your filters</h2><span id="stkCnt" class="sm mut"></span></div>
  <div class="btns pre" id="stkPre"></div>
  <div class="fgrid"><fieldset><legend>Call</legend><div id="stkFCall"></div></fieldset><fieldset><legend>Exchange</legend><div id="stkFExch"></div></fieldset><fieldset><legend>Confidence</legend><div id="stkFConf"></div></fieldset><fieldset><legend>Safety checks</legend><div id="stkFTog"></div></fieldset></div>
  <details class="more" id="stkMore"><summary>More filters: P/E, ROCE, growth, holdings, delivery, returns, expected % <span id="stkNOn"></span></summary><div class="ngrid" id="stkFNum"></div></details>
  <div class="btns" style="align-items:center;margin-top:8px"><input id="stkQ" type="search" placeholder="Search name, symbol or sector" style="max-width:260px"><label class="sm">Sort by <select id="stkSort"></select></label><button id="stkReset" type="button">Reset</button></div></div>
 <div class="cards" id="stkCards"></div>
 <div class="card"><h2>Every stock scanned <span class="sm mut">(your settings apply)</span></h2><div class="tw" id="stkTbl"></div></div>
 <div class="card"><h2>Track record of past BUY calls</h2><div id="stkTrk"></div></div>
 <div class="card sm"><b>Research for your own decision, not financial advice.</b> SME shares trade in big lots, can be hard to sell and can fall fast. Targets and % figures come from one fixed scoring rule and are estimates, not promises. The bot never trades these.</div></div>`;
 built=true;settingsUI();
 const set=G('stkSet');
 set.addEventListener('change',e=>{if(e.target.closest('#stkPre'))return;read();refresh()});
 G('stkFNum').addEventListener('input',()=>{read();refresh()});
 G('stkQ').addEventListener('input',()=>{read();refresh()});
 G('stkPre').addEventListener('click',e=>{const b=e.target.closest('button');if(!b)return;const p=PRESETS[+b.dataset.i][1];F=Object.assign(DEF(),JSON.parse(JSON.stringify(p)));if(p.tog&&!('keepMiss' in p.tog))F.tog.keepMiss=0;save();settingsUI();refresh()});
 G('stkReset').addEventListener('click',()=>{F=DEF();save();settingsUI();refresh()});
 all();
}
function settingsUI(){
 const box=(g,v)=>`<label><input type="checkbox" data-g="${g}" value="${E(v)}"${F[g].includes(v)?' checked':''}>${E(v)}</label>`;
 G('stkFCall').innerHTML=CALLS.map(c=>box('call',c)).join('');G('stkFExch').innerHTML=EXCH.map(c=>box('exch',c)).join('');G('stkFConf').innerHTML=CONF.map(c=>box('conf',c)).join('');
 G('stkFTog').innerHTML=TOGS.map(([k,l])=>`<label><input type="checkbox" data-t="${k}"${F.tog[k]?' checked':''}>${E(l)}</label>`).join('');
 G('stkFNum').innerHTML=NUMS.map(([k,l,,m,st])=>`<label>${E(l)}<input type="number" inputmode="decimal" step="${st}" data-k="${k}" placeholder="any" value="${ok(F.num[k])?F.num[k]:''}" class="${ok(F.num[k])?'on':''}"></label>`).join('');
 G('stkSort').innerHTML=SORTS.map(([k,l])=>`<option value="${k}"${F.sort===k?' selected':''}>${E(l)}</option>`).join('');
 G('stkQ').value=F.q||'';G('stkPre').innerHTML=PRESETS.map(([n],i)=>`<button type="button" data-i="${i}">${E(n)}</button>`).join('');
 nOn();
}
function nOn(){const n=Object.keys(F.num).length;G('stkNOn').textContent=n?`(${n} in use)`:'';if(n)G('stkMore').open=true}
function read(){const S=G('stkSet');
 F.call=[...S.querySelectorAll('[data-g=call]:checked')].map(x=>x.value);F.exch=[...S.querySelectorAll('[data-g=exch]:checked')].map(x=>x.value);F.conf=[...S.querySelectorAll('[data-g=conf]:checked')].map(x=>x.value);
 F.tog={};S.querySelectorAll('[data-t]').forEach(x=>{if(x.checked)F.tog[x.dataset.t]=1});
 F.num={};S.querySelectorAll('#stkFNum [data-k]').forEach(x=>{const v=x.value.trim()===''?NaN:Number(x.value);x.classList.toggle('on',isFinite(v));if(isFinite(v))F.num[x.dataset.k]=v});
 F.sort=G('stkSort').value;F.q=G('stkQ').value.trim().toLowerCase();save();nOn();
}
function head(){const st=stkD.stocks||[],m=stkD.meta||{},b=st.filter(s=>/^BUY/.test(s.call));
 const upd=m.updatedAt?new Date(m.updatedAt).toLocaleString('en-IN',{timeZone:'Asia/Kolkata',day:'numeric',month:'short',hour:'numeric',minute:'2-digit'})+' IST':'—';
 G('stkHead').innerHTML=`<h2>📈 SME Stock Picks — ${b.length?b.length+' stock'+(b.length>1?'s pass':' passes')+' every check':'no stock passes every check'}</h2>
  <p class="sm mut">${E(m.scan||'')} · updated ${E(upd)} · scanned 3× each trading day (about 9:52 AM, 12:52 PM, 3:52 PM IST) · ${E(m.model||'')}</p>
  <div class="figs" style="margin-top:10px">${[[b.length,'BUY calls'],[st.filter(s=>s.call==='WATCH').length,'on watch'],[st.filter(s=>s.call==='AVOID').length,'to avoid'],[st.length,'stocks scanned']].map(([v,l])=>`<div><b>${v}</b><span>${l}</span></div>`).join('')}</div>`}
function range(){const b=stkD.stocks.filter(s=>/^BUY/.test(s.call)&&pass(s));
 if(!b.length){G('stkRange').innerHTML='<p class="mut">No BUY calls match your settings in this scan.</p>';return}
 let lo=-20,hi=40;b.forEach(s=>{lo=Math.min(lo,s.stopPct??0,s.bearLongPct??0);hi=Math.max(hi,s.bullLongPct??0,s.expShortPct??0)});hi*=1.22;
 const x=v=>((v-lo)/(hi-lo)*100).toFixed(2)+'%',w=(a,c)=>(Math.abs(c-a)/(hi-lo)*100).toFixed(2)+'%';
 G('stkRange').innerHTML=b.map(s=>`<div class="row"><div><b>${E(short(s.name))}</b><small>${E(s.call)} · ${rs(s.price)} · ${E(s.confidence)} confidence</small></div><div class="trk">
  <i class="ax"></i><i class="stp" style="left:${x(s.stopPct)};width:${w(s.stopPct,0)}"></i><i class="st" style="left:${x(0)};width:${w(0,s.expShortPct)}"></i>
  ${ok(s.bearLongPct)?`<i class="lt" style="left:${x(s.bearLongPct)};width:${w(s.bearLongPct,s.bullLongPct)}"></i><i class="lb" style="left:${x(Math.min(0,s.expLongPct))};width:${w(Math.min(0,s.expLongPct),Math.max(0,s.expLongPct))}"></i>`:''}
  <i class="zero" style="left:${x(0)}"></i><em style="left:${x(s.expShortPct)};top:-3px">${pc(s.expShortPct)} in 1–3 m</em><em style="left:${x(ok(s.bullLongPct)?s.bullLongPct:0)};top:24px">${ok(s.expLongPct)?pc(s.expLongPct,0)+' in 2 y':''}</em></div></div>`).join('')}
const scb=(k,v)=>`<div>${k}<b class="${v>=7?'hi':v>=5?'md':'lo'}">${nm(v)}</b></div>`;
function card(s){const c=s.scores||{};const src=(s.sources||[]).filter(u=>/^https?:\/\//i.test(u.url||'')).map(u=>`<li><a href="${E(u.url)}" target="_blank" rel="noopener">${E(u.label||u.url)}</a></li>`).join('');
  return `<div class="card"><div class="ch"><div><h3>${E(s.name)}</h3><div class="sm mut">${E(s.sym)} · ${E(s.exchange)} · ${E(s.sector||'')}</div></div><span class="vp ${vk(s.call)}">${E(s.call)}</span></div>
  <div class="kv"><div><span>Price (${E(s.priceAsOf||'')})</span><b>${rs(s.price)}</b> <span class="${cl(s.chg1dPct)}" style="display:inline">${pc(s.chg1dPct)}</span></div>
  <div><span>Buy zone</span><b>${rs(s.entryLow)}–${rs(s.entryHigh)}</b></div><div><span>Stop loss</span><b class="neg">${rs(s.stopLoss)} (${pc(s.stopPct)})</b></div>
  <div><span>1–3 month target</span><b class="pos">${rs(s.targetShort)} (${pc(s.expShortPct)})</b></div><div><span>2-year base</span><b class="${cl(s.expLongPct)}">${ok(s.targetLong)?rs(s.targetLong)+' ('+pc(s.expLongPct,0)+')':'—'}</b></div>
  <div><span>2-year bear / bull</span><b>${pc(s.bearLongPct,0)} / ${pc(s.bullLongPct,0)}</b></div><div><span>Score · confidence</span><b>${nm(c.total)}/100 · ${E(s.confidence)}</b></div>
  <div><span>P/E · ROCE</span><b>${nm(s.pe)} · ${nm(s.roce,0)}%</b></div><div><span>Promoter · pledge</span><b>${nm(s.promoterPct)}% · ${ok(s.pledgePct)?nm(s.pledgePct)+'%':'none'}</b></div>
  <div><span>Delivery · traded</span><b>${ok(s.deliveryPct)?nm(s.deliveryPct,0)+'%':'—'} · ${ok(s.tradedValueCr)?'₹'+nm(s.tradedValueCr,2)+' Cr':'—'}</b></div>
  <div><span>Return 1 m · 1 y</span><b>${pc(s.ret1mPct,0)} · ${pc(s.ret1yPct,0)}</b></div><div><span>52-week range</span><b>${rs(s.low52)}–${rs(s.high52)}</b></div></div>
  <div class="sc">${[['Quality',c.quality],['Growth',c.growth],['Value',c.value],['Trend',c.momentum],['Liquidity',c.liquidity],['Holding',c.holding],['Safety',c.safety]].map(([k,v])=>scb(k,v)).join('')}</div>
  ${s.surveillance?`<p class="neg"><b>Exchange surveillance: ${E(s.surveillance)}</b></p>`:''}<p><b>Why:</b> ${E(s.thesis||'—')}</p><p><b>Biggest risk:</b> ${E(s.risk||'—')}</p>
  ${(s.flags||[]).length?`<ul class="fl">${s.flags.map(f=>`<li>${E(f)}</li>`).join('')}</ul>`:'<p class="sm mut">No red flags found.</p>'}
  <details><summary class="sm mut">Sources and notes</summary>${s.notes?`<p class="sm mut">${E(s.notes)}</p>`:''}<ul class="sm">${src||'<li>none</li>'}</ul></details></div>`}
function lists(){const l=view();G('stkCnt').textContent=`${l.length} of ${stkD.stocks.length} stocks match`;
 G('stkCards').innerHTML=l.length?l.map(card).join(''):'<div class="card mut">No stocks match these settings. Loosen a filter or tap Reset.</div>';
 G('stkTbl').innerHTML=`<table><thead><tr><th class="n">#</th><th>Stock</th><th>Call</th><th class="n">Price</th><th class="n">Score</th><th class="n">1–3 m</th><th class="n">2 y</th><th class="n">P/E</th><th class="n">ROCE</th><th class="n">Deliv.</th><th class="n">₹ Cr/day</th></tr></thead><tbody>
  ${l.map(s=>`<tr><td class="n">${s.rank}</td><td>${E(short(s.name))}</td><td><span class="vp ${vk(s.call)}">${E(s.call)}</span></td><td class="n">${rs(s.price)}</td><td class="n">${nm((s.scores||{}).total)}</td><td class="n ${cl(s.expShortPct)}">${pc(s.expShortPct)}</td><td class="n ${cl(s.expLongPct)}">${pc(s.expLongPct,0)}</td><td class="n">${nm(s.pe)}</td><td class="n">${ok(s.roce)?nm(s.roce,0)+'%':'—'}</td><td class="n">${ok(s.deliveryPct)?nm(s.deliveryPct,0)+'%':'—'}</td><td class="n">${nm(s.tradedValueCr,2)}</td></tr>`).join('')||'<tr><td colspan="11" class="mut">No stocks match.</td></tr>'}</tbody></table>`}
function track(){const p=(stkD.picks||[]).slice().reverse(),t=(stkD.meta||{}).track||{};
 G('stkTrk').innerHTML=`<p class="sm mut">${t.graded20d?`${t.graded20d} calls older than 20 days: average ${pc(t.avgRetPct)}, ${t.winRatePct}% up, ${t.targetHitPct}% reached the 1–3 month target.`:`${p.length} BUY calls recorded so far; the hit rate shows once calls are 20 days old.`}</p>
  <div class="tw"><table><thead><tr><th>Called on</th><th>Stock</th><th class="n">Price then</th><th class="n">Now</th><th class="n">Return</th><th>Status</th></tr></thead><tbody>${p.map(x=>`<tr><td>${E(x.madeOn)}</td><td>${E(short(x.name||x.sym))}</td><td class="n">${rs(x.price)}</td><td class="n">${rs(x.priceNow)}</td><td class="n ${cl(x.retPct)}">${pc(x.retPct)}</td><td>${x.hitTarget?'<span class="pos">target reached</span>':x.hitStop?'<span class="neg">stop hit</span>':'open'}</td></tr>`).join('')||'<tr><td colspan="6" class="mut">No calls yet.</td></tr>'}</tbody></table></div>`}
function refresh(){if(!stkD)return;range();lists()}
function all(){head();refresh();track()}
return {load};
})();
