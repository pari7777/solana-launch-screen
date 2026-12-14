/* ───────── Multibagger Hunter (left menu → Multibagger Hunter). Display only: reads mbh/multibagger.json that a scheduled Claude task writes to the sme-data branch. Research, not advice. v1 ───────── */
function mbhLoad(){window.MBH&&window.MBH.load()}
window.MBH=(()=>{
const URL_=window.MBH_URL||'https://raw.githubusercontent.com/pari7777/solana-launch-screen/sme-data/mbh/multibagger.json';
let D=null,T=0,fV='pick',fB='',fQ='';
const G=id=>document.getElementById(id);
const E=s=>String(s??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
const ok=v=>typeof v==='number'&&isFinite(v);
const rs=v=>ok(v)?'₹'+v.toLocaleString('en-IN',{maximumFractionDigits:v<100?2:0}):'—';
const pc=(v,d=0)=>ok(v)?(v>0?'+':v<0?'−':'')+Math.abs(v).toLocaleString('en-IN',{maximumFractionDigits:d})+'%':'—';
const nm=(v,d=1)=>ok(v)?v.toLocaleString('en-IN',{maximumFractionDigits:d}):'—';
const cl=v=>ok(v)?(v>0?'pos':v<0?'neg':''):'';
const short=n=>String(n||'').replace(/ (Ltd|Limited)\.?$/,'');
const VK={'Strong candidate':'g','Candidate':'g2','Watch':'a','Too risky':'r'};
const RK={Low:'g',Medium:'a',High:'r'};
const TK={'Business-led':'g','Ran ahead of business':'a','Operator-style signals':'r'};
const PARTS=[['growth','Growth'],['quality','Quality'],['orders','Orders'],['size','Size'],['owners','Owners'],['value','Value'],['theme','Theme'],['trend','Trend']];
function css(){if(G('mbhCss'))return;const st=document.createElement('style');st.id='mbhCss';st.textContent=`
.mbh{display:grid;gap:14px;min-width:0}.mbh *{min-width:0}.mbh h2{margin:0 0 6px}.mbh h3{margin:0;font-size:17px}
.mbh .figs{display:grid;grid-template-columns:repeat(auto-fit,minmax(7em,1fr));gap:10px;margin-top:10px}.mbh .figs b{display:block;font-size:26px;font-weight:700;line-height:1.1}.mbh .figs span{font-size:12px;color:var(--mut)}
.mbh .vp{display:inline-block;padding:1px 9px;border-radius:99px;border:1px solid currentColor;font-size:12px;font-weight:600;white-space:nowrap}
.mbh .g{color:var(--g)}.mbh .g2{color:var(--g);opacity:.85}.mbh .a{color:var(--a)}.mbh .r{color:var(--r)}.mbh .pos{color:var(--g)}.mbh .neg{color:var(--r)}
.mbh .cards{display:grid;gap:12px;grid-template-columns:repeat(auto-fit,minmax(min(100%,480px),1fr))}.mbh .cards .card{margin:0}
.mbh .ch{display:flex;justify-content:space-between;gap:8px;flex-wrap:wrap;align-items:flex-start}
.mbh .meters{display:grid;grid-template-columns:1fr 1fr;gap:10px;margin:10px 0}.mbh .mt span{font-size:12px;color:var(--mut)}.mbh .mt b{font-size:18px}
.mbh .bar{height:8px;border-radius:4px;background:color-mix(in srgb,var(--mut) 18%,transparent);overflow:hidden;margin-top:3px}.mbh .bar i{display:block;height:100%;border-radius:4px}
.mbh .kv{display:grid;grid-template-columns:repeat(auto-fit,minmax(8.5em,1fr));gap:6px 12px;margin:10px 0}.mbh .kv span{display:block;font-size:12px;color:var(--mut)}.mbh .kv b{white-space:nowrap;font-variant-numeric:tabular-nums}
.mbh .sc{display:grid;grid-template-columns:repeat(8,minmax(0,1fr));gap:4px;margin:6px 0 10px}.mbh .sc div{font-size:11px;color:var(--mut);text-align:center}.mbh .sc b{display:block;font-size:14px;color:var(--ink);border-radius:4px}
.mbh .hi{background:color-mix(in srgb,var(--g) 22%,transparent)}.mbh .md{background:color-mix(in srgb,var(--a) 22%,transparent)}.mbh .lo{background:color-mix(in srgb,var(--r) 20%,transparent)}.mbh .na{background:color-mix(in srgb,var(--mut) 12%,transparent)}
.mbh p{margin:4px 0}.mbh ul.fl{margin:6px 0 0;padding-left:1.1em;font-size:13px}.mbh ul.fl li::marker{color:var(--r)}.mbh ul.ok li::marker{color:var(--g)}
.mbh .tw{overflow-x:auto}.mbh table{width:100%;border-collapse:collapse;font-size:13px}.mbh th,.mbh td{padding:6px 5px;border-bottom:1px solid var(--line);text-align:left;vertical-align:top}.mbh td.n,.mbh th.n{text-align:right;white-space:nowrap;font-variant-numeric:tabular-nums}
.mbh .fb{display:flex;flex-wrap:wrap;gap:6px;align-items:center}.mbh .fb button{font:inherit;font-size:13px;padding:6px 12px;border-radius:99px;border:1px solid var(--line);background:var(--card);color:var(--ink);cursor:pointer;min-height:36px}
.mbh .fb button[aria-pressed=true]{background:var(--ink);color:var(--card);border-color:var(--ink)}.mbh .fb input{font:inherit;font-size:15px;padding:6px 10px;border-radius:8px;border:1px solid var(--line);background:var(--card);color:var(--ink);min-width:170px}
.mbh .pat{display:grid;grid-template-columns:repeat(auto-fit,minmax(9em,1fr));gap:8px;margin-top:8px}.mbh .pat div{border-top:1px solid var(--line);padding-top:4px}.mbh .pat span{display:block;font-size:12px;color:var(--mut)}
@media(max-width:700px){.mbh .sc{grid-template-columns:repeat(4,minmax(0,1fr))}.mbh .meters{grid-template-columns:1fr}.mbh .hs{display:none}}`;document.head.appendChild(st)}
function load(){css();const box=G('tab-mbh');if(!box)return;
 if(D&&Date.now()-T<5*60e3){draw();return}
 fetch(URL_+'?t='+Date.now(),{cache:'no-store'}).then(r=>{if(!r.ok)throw new Error(r.status);return r.json()}).then(d=>{D=d;T=Date.now();draw()})
 .catch(()=>{box.innerHTML='<div class="card mut">The Multibagger Hunter scan could not be loaded from GitHub. Try again in a minute.</div>'})}
const bar=(v,c)=>`<div class="bar"><i style="width:${Math.max(2,Math.min(100,v||0))}%;background:var(--${c})"></i></div>`;
const part=(l,v)=>`<div>${l}<b class="${v==null?'na':v>=7?'hi':v>=5?'md':'lo'}">${v==null?'?':nm(v,0)}</b></div>`;
function card(s){
 const src=(s.sources||[]).filter(u=>/^https?:\/\//i.test(u.url||'')).map(u=>`<li><a href="${E(u.url)}" target="_blank" rel="noopener">${E(u.label||u.url)}</a></li>`).join('');
 const lc=s.likeness>=80?'g':s.likeness>=65?'a':'r';
 return `<div class="card"><div class="ch"><div><h3>${E(s.name)}</h3><div class="sm mut">${E(s.sym)} · ${E(s.exchange||'')} · ${E(s.board||'')} · ${E(s.sector||'')}</div></div><span class="vp ${VK[s.verdict]}">${E(s.verdict)}</span></div>
 <div class="meters"><div class="mt"><span>Looks like past winners</span><b class="${lc}">${nm(s.likeness,0)}/100</b>${bar(s.likeness,lc==='g'?'g':lc==='a'?'a':'r')}</div>
 <div class="mt"><span>Operator / manipulation risk</span><b class="${RK[s.opLevel]}">${E(s.opLevel)} (${nm(s.opRisk,0)})</b>${bar(s.opRisk,RK[s.opLevel]==='g'?'g':RK[s.opLevel]==='a'?'a':'r')}</div></div>
 <div class="kv"><div><span>Price (${E(s.priceAsOf||'')})</span><b>${rs(s.price)}</b></div><div><span>2 y if pattern plays out</span><b class="${cl(s.potential2yPct)}">${pc(s.potential2yPct)}</b></div>
 <div><span>Market cap</span><b>${ok(s.mcapCr)?'₹'+nm(s.mcapCr,0)+' Cr':'—'}</b></div><div><span>P/E · ROCE</span><b>${nm(s.pe)} · ${ok(s.roce)?nm(s.roce,0)+'%':'—'}</b></div>
 <div><span>Sales · profit growth</span><b>${pc(s.salesGrowthTtmPct)} · ${pc(s.profitGrowthTtmPct)}</b></div><div><span>Order book ÷ sales</span><b>${ok(s.orderBookToSales)?nm(s.orderBookToSales)+'×':'not yet found'}</b></div>
 <div><span>Promoter · pledge</span><b>${ok(s.promoterPct)?nm(s.promoterPct)+'%':'—'}${ok(s.promoterChgPts)&&s.promoterChgPts!==0?' ('+(s.promoterChgPts>0?'+':'')+nm(s.promoterChgPts)+')':''} · ${ok(s.pledgePct)&&s.pledgePct>0?nm(s.pledgePct)+'%':'none'}</b></div>
 <div><span>Cash from operations</span><b class="${s.cfoPositive===true?'pos':s.cfoPositive===false?'neg':''}">${s.cfoPositive===true?'positive':s.cfoPositive===false?'negative':'—'}</b></div>
 <div><span>52-week range</span><b>${rs(s.low52)}–${rs(s.high52)}</b></div><div><span>Data found</span><b>${nm(s.dataPct,0)}%</b></div></div>
 <div class="sc">${PARTS.map(([k,l])=>part(l,(s.parts||{})[k])).join('')}</div>
 ${s.tailwind?`<p class="sm"><b>Theme:</b> ${E(s.tailwind)}</p>`:''}${s.surveillance?`<p class="neg"><b>Exchange surveillance: ${E(s.surveillance)}</b></p>`:''}${s.sebiAction?`<p class="neg"><b>Public action:</b> ${E(s.sebiAction)}</p>`:''}
 <p><b>Why it could grow:</b> ${E(s.thesis||'—')}</p><p><b>Biggest risk:</b> ${E(s.risk||'—')}</p>
 ${(s.opWhy||[]).length?`<p class="sm" style="margin-top:8px"><b>Operator-risk reasons</b></p><ul class="fl">${s.opWhy.map(x=>`<li>${E(x)}</li>`).join('')}</ul>`:'<p class="sm pos">No operator-style warning signs found.</p>'}
 ${(s.opSignals||[]).length?`<ul class="fl">${s.opSignals.map(x=>`<li>${E(x)}</li>`).join('')}</ul>`:''}
 ${(s.flags||[]).length?`<p class="sm" style="margin-top:8px"><b>Other red flags</b></p><ul class="fl">${s.flags.map(x=>`<li>${E(x)}</li>`).join('')}</ul>`:''}
 <details><summary class="sm mut">Sources and notes</summary>${s.notes?`<p class="sm mut">${E(s.notes)}</p>`:''}<ul class="sm">${src||'<li>none</li>'}</ul></details></div>`}
function draw(){
 const box=G('tab-mbh');if(!box||!D)return;const m=D.meta||{},st=D.stocks||[],W=D.winners||[],P=m.pattern||{},L=D.learning||{};
 const cnt=v=>st.filter(s=>s.verdict===v).length;
 const upd=m.updatedAt?new Date(m.updatedAt).toLocaleString('en-IN',{timeZone:'Asia/Kolkata',day:'numeric',month:'short',hour:'numeric',minute:'2-digit'})+' IST':'—';
 const list=st.filter(s=>(fV==='pick'?/candidate/i.test(s.verdict):!fV||s.verdict===fV)&&(!fB||s.board===fB)&&(!fQ||(s.name+' '+s.sym+' '+(s.sector||'')+' '+(s.tailwind||'')).toLowerCase().includes(fQ)));
 const picks=(D.picks||[]).slice().reverse();
 box.innerHTML=`<div class="mbh">
 <div class="card"><h2>🚀 Multibagger Hunter</h2><p class="sm mut">Finds small-cap and SME stocks that look like past winners looked <b>before</b> their big run, and warns where trading looks operator-driven. ${E(m.scan||'')} · updated ${E(upd)} · ${E(m.model||'')}</p>
  <div class="figs">${[[cnt('Strong candidate'),'strong candidates'],[cnt('Candidate'),'candidates'],[cnt('Watch'),'on watch'],[cnt('Too risky'),'too risky'],[W.length,'past winners studied']].map(([v,l])=>`<div><b>${v}</b><span>${l}</span></div>`).join('')}</div></div>
 <div class="card"><h2>What the past winners teach</h2><p class="sm mut">${E(m.period||'')}. Each run is labelled from measurable facts only (sales, profits, orders, cash flow, circuits, public exchange/SEBI actions).</p>
  <div class="tw"><table><thead><tr><th>Stock</th><th>Run</th><th class="n">Rise</th><th>What drove it</th><th class="n">Now vs peak</th><th class="n hs">Op. risk now</th></tr></thead><tbody>
  ${W.slice().sort((a,b)=>(a.runType>b.runType)-(a.runType<b.runType)).map(w=>`<tr><td><b>${E(short(w.name))}</b><div class="sm mut">${E(w.sym)} · ${E(w.board||'')}</div></td><td class="sm">${E(w.runStart||'?')} → ${E(w.runPeak||'?')}<div class="mut">${rs(w.runStartPrice)} → ${rs(w.runPeakPrice)}</div></td><td class="n pos">${pc(w.runPct)}</td><td><span class="vp ${TK[w.runType]}">${E(w.runType)}</span><div class="sm" style="margin-top:4px">${E(w.lessons||'')}</div></td><td class="n ${cl(w.drawdownFromPeakPct)}">${pc(w.drawdownFromPeakPct)}</td><td class="n hs ${RK[w.opLevel]}">${E(w.opLevel||'')}</td></tr>`).join('')}</tbody></table></div>
  <p class="sm" style="margin-top:10px"><b>The pattern this page hunts for</b> — business-led winners just before their run (typical values):</p>
  <div class="pat">${[['Market cap',ok(P.mcapCr)?'₹'+nm(P.mcapCr,0)+' Cr':'—'],['P/E',nm(P.pe)],['ROCE',ok(P.roce)?nm(P.roce,0)+'%':'—'],['Sales growth',pc(P.salesGrowthPct)],['Profit growth',pc(P.profitGrowthPct)],['Promoter',ok(P.promoterPct)?nm(P.promoterPct)+'%':'—'],['Order book ÷ sales',ok(P.orderBookToSales)?nm(P.orderBookToSales)+'×':'—']].map(([l,v])=>`<div><span>${l}</span><b>${E(v)}</b></div>`).join('')}</div>
  ${(m.lessons||[]).length?`<ul class="sm ok" style="margin-top:10px">${m.lessons.map(x=>`<li>${E(x)}</li>`).join('')}</ul>`:''}</div>
 <div class="card"><div class="fb" id="mbhV">${[['pick','Strong + candidates'],['Strong candidate','Strong only'],['Watch','Watch'],['Too risky','Too risky'],['','All']].map(([v,l])=>`<button data-v="${E(v)}" aria-pressed="${fV===v}">${l}</button>`).join('')}</div>
  <div class="fb" id="mbhB" style="margin-top:8px">${[['','All boards'],['SME','SME only'],['Main board','Main board only']].map(([v,l])=>`<button data-b="${E(v)}" aria-pressed="${fB===v}">${l}</button>`).join('')}<input id="mbhQ" type="search" placeholder="Search name, sector, theme" value="${E(fQ)}"></div>
  <p class="sm mut" style="margin-top:6px">${list.length} of ${st.length} stocks shown, best match first.</p></div>
 <div class="cards">${list.length?list.map(card).join(''):'<div class="card mut">No stocks match.</div>'}</div>
 <div class="card"><h2>Every stock scored</h2><div class="tw"><table><thead><tr><th class="n">#</th><th>Stock</th><th>Verdict</th><th class="n">Looks-like</th><th class="n">Op. risk</th><th class="n">Price</th><th class="n hs">P/E</th><th class="n hs">ROCE</th><th class="n hs">Orders÷sales</th><th class="n">2 y</th></tr></thead><tbody>
  ${st.map(s=>`<tr><td class="n">${s.rank}</td><td>${E(short(s.name))}<div class="sm mut">${E(s.board||'')}</div></td><td><span class="vp ${VK[s.verdict]}">${E(s.verdict)}</span></td><td class="n">${nm(s.likeness,0)}</td><td class="n ${RK[s.opLevel]}">${E(s.opLevel)}</td><td class="n">${rs(s.price)}</td><td class="n hs">${nm(s.pe)}</td><td class="n hs">${ok(s.roce)?nm(s.roce,0)+'%':'—'}</td><td class="n hs">${ok(s.orderBookToSales)?nm(s.orderBookToSales)+'×':'—'}</td><td class="n ${cl(s.potential2yPct)}">${pc(s.potential2yPct)}</td></tr>`).join('')}</tbody></table></div></div>
 <div class="card"><h2>Learning: did the calls work?</h2><p class="sm mut">${L.graded30d?`${L.graded30d} calls are 30+ days old, average ${pc(L.avgRetPct,1)}.`:`${picks.length} calls recorded. Each call is checked against the real price every scan; once 10+ calls are 30 days old this shows which signals actually led to gains, and the rule is tuned (only with your OK).`}</p>
  ${(L.factors||[]).length?`<div class="tw"><table><thead><tr><th>Signal</th><th class="n">Strong half</th><th class="n">Weak half</th><th class="n">Edge</th></tr></thead><tbody>${L.factors.map(f=>`<tr><td>${E(f.factor)}</td><td class="n ${cl(f.highHalfRetPct)}">${pc(f.highHalfRetPct,1)}</td><td class="n ${cl(f.lowHalfRetPct)}">${pc(f.lowHalfRetPct,1)}</td><td class="n ${cl(f.edgePct)}">${pc(f.edgePct,1)}</td></tr>`).join('')}</tbody></table></div>`:''}
  <div class="tw"><table><thead><tr><th>Called on</th><th>Stock</th><th>Verdict</th><th class="n">Price then</th><th class="n">Now</th><th class="n">Return</th></tr></thead><tbody>${picks.map(p=>`<tr><td>${E(p.madeOn)}</td><td>${E(short(p.name||p.sym))}</td><td>${E(p.verdict)}</td><td class="n">${rs(p.price)}</td><td class="n">${rs(p.priceNow)}</td><td class="n ${cl(p.retPct)}">${pc(p.retPct,1)}</td></tr>`).join('')||'<tr><td colspan="6" class="mut">No calls yet.</td></tr>'}</tbody></table></div></div>
 <div class="card sm"><b>Research for your own decision, not financial advice.</b> "Looks like past winners" and "2 y if pattern plays out" are model estimates from one fixed rule, not promises; most small-cap runs end in deep falls (see the winners table). Operator risk uses only measurable trading patterns and public exchange/SEBI actions — it never names people. Small caps and SME shares can be hard to sell. The bot never trades these.</div></div>`;
 G('mbhV').onclick=e=>{const b=e.target.closest('button');if(!b)return;fV=b.dataset.v;draw()};
 G('mbhB').onclick=e=>{const b=e.target.closest('button');if(!b)return;fB=b.dataset.b;draw()};
 const q=G('mbhQ');q.oninput=e=>{fQ=e.target.value.trim().toLowerCase();clearTimeout(q._t);q._t=setTimeout(()=>{draw();const n=G('mbhQ');n.focus();n.setSelectionRange(n.value.length,n.value.length)},300)};
}
return {load};
})();
