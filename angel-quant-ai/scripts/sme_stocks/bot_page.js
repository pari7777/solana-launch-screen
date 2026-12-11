/* ───────── SME Stock Picks (left menu → SME Stock Picks). Display only: reads the scan file a scheduled Claude task writes 3× a day to the sme-data branch. Research, not advice. ───────── */
let stkD=null,stkF='BUY',stkQ='',stkT=0;
const STK_URL='https://raw.githubusercontent.com/pari7777/solana-launch-screen/sme-data/sme/sme_stocks.json';
function stkLoad(){
 if(!document.getElementById('stkCss')){const st=document.createElement('style');st.id='stkCss';st.textContent=`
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
@media(max-width:700px){.stk .row{grid-template-columns:1fr}.stk .sc{grid-template-columns:repeat(4,minmax(0,1fr))}}`;document.head.appendChild(st)}
 const box=document.getElementById('tab-smestk');
 if(stkD&&Date.now()-stkT<5*60e3){stkDraw();return}
 fetch(STK_URL+'?t='+Date.now(),{cache:'no-store'}).then(r=>{if(!r.ok)throw new Error(r.status);return r.json()}).then(d=>{stkD=d;stkT=Date.now();stkDraw()})
  .catch(()=>{box.innerHTML='<div class="card mut">The SME stock scan could not be loaded from GitHub — try again in a minute.</div>'});
}
function stkDraw(){
 const E=s=>String(s??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
 const ok=v=>typeof v==='number'&&isFinite(v);
 const rs=v=>ok(v)?'₹'+v.toLocaleString('en-IN',{maximumFractionDigits:v<100?2:0}):'—';
 const pc=(v,d=1)=>ok(v)?(v>0?'+':v<0?'−':'')+Math.abs(v).toFixed(d)+'%':'—';
 const nm=(v,d=1)=>ok(v)?v.toLocaleString('en-IN',{maximumFractionDigits:d}):'—';
 const cl=v=>ok(v)?(v>0?'pos':v<0?'neg':''):'';
 const vk=c=>/^BUY/.test(c)?'g':c==='WATCH'?'a':'r';
 const short=n=>String(n||'').replace(/ (Ltd|Limited)\.?$/,'');
 const D=stkD,st=D.stocks||[],m=D.meta||{},t=m.track||{},b=st.filter(s=>/^BUY/.test(s.call));
 const upd=m.updatedAt?new Date(m.updatedAt).toLocaleString('en-IN',{timeZone:'Asia/Kolkata',day:'numeric',month:'short',hour:'numeric',minute:'2-digit'})+' IST':'—';
 let lo=-20,hi=40;b.forEach(s=>{lo=Math.min(lo,s.stopPct??0,s.bearLongPct??0);hi=Math.max(hi,s.bullLongPct??0,s.expShortPct??0)});hi*=1.22;
 const x=v=>((v-lo)/(hi-lo)*100).toFixed(2)+'%',w=(a,c)=>(Math.abs(c-a)/(hi-lo)*100).toFixed(2)+'%';
 const rng=b.map(s=>`<div class="row"><div><b>${E(short(s.name))}</b><small>${E(s.call)} · ${rs(s.price)} · ${E(s.confidence)} confidence</small></div><div class="trk">
  <i class="ax"></i><i class="stp" style="left:${x(s.stopPct)};width:${w(s.stopPct,0)}"></i><i class="st" style="left:${x(0)};width:${w(0,s.expShortPct)}"></i>
  ${ok(s.bearLongPct)?`<i class="lt" style="left:${x(s.bearLongPct)};width:${w(s.bearLongPct,s.bullLongPct)}"></i><i class="lb" style="left:${x(Math.min(0,s.expLongPct))};width:${w(Math.min(0,s.expLongPct),Math.max(0,s.expLongPct))}"></i>`:''}
  <i class="zero" style="left:${x(0)}"></i><em style="left:${x(s.expShortPct)};top:-3px">${pc(s.expShortPct)} in 1–3 m</em><em style="left:${x(ok(s.bullLongPct)?s.bullLongPct:0)};top:24px">${ok(s.expLongPct)?pc(s.expLongPct,0)+' in 2 y':''}</em></div></div>`).join('');
 const sc=(k,v)=>`<div>${k}<b class="${v>=7?'hi':v>=5?'md':'lo'}">${nm(v)}</b></div>`;
 const card=s=>{const c=s.scores||{};const src=(s.sources||[]).filter(u=>/^https?:\/\//i.test(u.url||'')).map(u=>`<li><a href="${E(u.url)}" target="_blank" rel="noopener">${E(u.label||u.url)}</a></li>`).join('');
  return `<div class="card"><div class="ch"><div><h3>${E(s.name)}</h3><div class="sm mut">${E(s.sym)} · ${E(s.exchange)} · ${E(s.sector||'')}</div></div><span class="vp ${vk(s.call)}">${E(s.call)}</span></div>
  <div class="kv"><div><span>Price (${E(s.priceAsOf||'')})</span><b>${rs(s.price)}</b> <span class="${cl(s.chg1dPct)}" style="display:inline">${pc(s.chg1dPct)}</span></div>
  <div><span>Buy zone</span><b>${rs(s.entryLow)}–${rs(s.entryHigh)}</b></div><div><span>Stop loss</span><b class="neg">${rs(s.stopLoss)} (${pc(s.stopPct)})</b></div>
  <div><span>1–3 month target</span><b class="pos">${rs(s.targetShort)} (${pc(s.expShortPct)})</b></div><div><span>2-year base</span><b class="${cl(s.expLongPct)}">${ok(s.targetLong)?rs(s.targetLong)+' ('+pc(s.expLongPct,0)+')':'—'}</b></div>
  <div><span>2-year bear / bull</span><b>${pc(s.bearLongPct,0)} / ${pc(s.bullLongPct,0)}</b></div><div><span>Score · confidence</span><b>${nm(c.total)}/100 · ${E(s.confidence)}</b></div>
  <div><span>P/E · ROCE</span><b>${nm(s.pe)} · ${nm(s.roce,0)}%</b></div><div><span>Promoter · pledge</span><b>${nm(s.promoterPct)}% · ${ok(s.pledgePct)?nm(s.pledgePct)+'%':'none'}</b></div>
  <div><span>Delivery · traded</span><b>${ok(s.deliveryPct)?nm(s.deliveryPct,0)+'%':'—'} · ${ok(s.tradedValueCr)?'₹'+nm(s.tradedValueCr,2)+' Cr':'—'}</b></div>
  <div><span>Return 1 m · 1 y</span><b>${pc(s.ret1mPct,0)} · ${pc(s.ret1yPct,0)}</b></div><div><span>52-week range</span><b>${rs(s.low52)}–${rs(s.high52)}</b></div></div>
  <div class="sc">${[['Quality',c.quality],['Growth',c.growth],['Value',c.value],['Trend',c.momentum],['Liquidity',c.liquidity],['Holding',c.holding],['Safety',c.safety]].map(([k,v])=>sc(k,v)).join('')}</div>
  ${s.surveillance?`<p class="neg"><b>Exchange surveillance: ${E(s.surveillance)}</b></p>`:''}<p><b>Why:</b> ${E(s.thesis||'—')}</p><p><b>Biggest risk:</b> ${E(s.risk||'—')}</p>
  ${(s.flags||[]).length?`<ul class="fl">${s.flags.map(f=>`<li>${E(f)}</li>`).join('')}</ul>`:'<p class="sm mut">No red flags found.</p>'}
  <details><summary class="sm mut">Sources and notes</summary>${s.notes?`<p class="sm mut">${E(s.notes)}</p>`:''}<ul class="sm">${src||'<li>none</li>'}</ul></details></div>`};
 const list=st.filter(s=>(!stkF||String(s.call).startsWith(stkF))&&(!stkQ||(s.name+' '+s.sym).toLowerCase().includes(stkQ)));
 const picks=(D.picks||[]).slice().reverse();
 document.getElementById('tab-smestk').innerHTML=`<div class="stk">
 <div class="card"><h2>📈 SME Stock Picks — ${b.length?b.length+' stock'+(b.length>1?'s pass':' passes')+' every check':'no stock passes every check'}</h2>
  <p class="sm mut">${E(m.scan||'')} · updated ${E(upd)} · scanned 3× each trading day (about 9:52 AM, 12:52 PM, 3:52 PM IST) · ${E(m.model||'')}</p>
  <div class="figs" style="margin-top:10px">${[[b.length,'BUY calls'],[st.filter(s=>s.call==='WATCH').length,'on watch'],[st.filter(s=>s.call==='AVOID').length,'to avoid'],[st.length,'stocks scanned']].map(([v,l])=>`<div><b>${v}</b><span>${l}</span></div>`).join('')}</div></div>
 <div class="card"><h2>What each BUY call could do</h2><p class="sm mut">Top bar: stop loss (red) to 1–3 month target (green). Bottom bar: 2-year bear-to-bull range, base case solid. Black line = today's price.</p>${rng||'<p class="mut">No BUY calls in this scan.</p>'}</div>
 <div class="card"><div class="btns fb" id="stkFb" style="align-items:center">${[['BUY','Buy'],['WATCH','Watch'],['AVOID','Avoid'],['','All']].map(([f,l])=>`<button data-f="${f}" aria-pressed="${stkF===f}">${l}</button>`).join('')}<input id="stkQ" type="search" placeholder="Search name or symbol" value="${E(stkQ)}" style="min-width:180px"></div></div>
 <div class="cards">${list.length?list.map(card).join(''):'<div class="card mut">No stocks match.</div>'}</div>
 <div class="card"><h2>Every stock scanned</h2><div class="tw"><table><thead><tr><th class="n">#</th><th>Stock</th><th>Call</th><th class="n">Price</th><th class="n">Score</th><th class="n">1–3 m</th><th class="n">2 y</th><th class="n">P/E</th><th class="n">ROCE</th><th class="n">Deliv.</th></tr></thead><tbody>
  ${st.map(s=>`<tr><td class="n">${s.rank}</td><td>${E(short(s.name))}</td><td><span class="vp ${vk(s.call)}">${E(s.call)}</span></td><td class="n">${rs(s.price)}</td><td class="n">${nm((s.scores||{}).total)}</td><td class="n ${cl(s.expShortPct)}">${pc(s.expShortPct)}</td><td class="n ${cl(s.expLongPct)}">${pc(s.expLongPct,0)}</td><td class="n">${nm(s.pe)}</td><td class="n">${ok(s.roce)?nm(s.roce,0)+'%':'—'}</td><td class="n">${ok(s.deliveryPct)?nm(s.deliveryPct,0)+'%':'—'}</td></tr>`).join('')}</tbody></table></div></div>
 <div class="card"><h2>Track record of past BUY calls</h2><p class="sm mut">${t.graded20d?`${t.graded20d} calls older than 20 days: average ${pc(t.avgRetPct)}, ${t.winRatePct}% up, ${t.targetHitPct}% reached the 1–3 month target.`:`${picks.length} BUY calls recorded so far; the hit rate shows once calls are 20 days old.`}</p>
  <div class="tw"><table><thead><tr><th>Called on</th><th>Stock</th><th class="n">Price then</th><th class="n">Now</th><th class="n">Return</th><th>Status</th></tr></thead><tbody>${picks.map(p=>`<tr><td>${E(p.madeOn)}</td><td>${E(short(p.name||p.sym))}</td><td class="n">${rs(p.price)}</td><td class="n">${rs(p.priceNow)}</td><td class="n ${cl(p.retPct)}">${pc(p.retPct)}</td><td>${p.hitTarget?'<span class="pos">target reached</span>':p.hitStop?'<span class="neg">stop hit</span>':'open'}</td></tr>`).join('')||'<tr><td colspan="6" class="mut">No calls yet.</td></tr>'}</tbody></table></div></div>
 <div class="card sm"><b>Research for your own decision, not financial advice.</b> SME shares trade in big lots, can be hard to sell and can fall fast. Targets and % figures come from one fixed scoring rule and are estimates, not promises. The bot never trades these.</div></div>`;
 document.getElementById('stkFb').onclick=e=>{const bt=e.target.closest('button');if(!bt)return;stkF=bt.dataset.f;stkDraw()};
 const qi=document.getElementById('stkQ');qi.oninput=e=>{stkQ=e.target.value.trim().toLowerCase();clearTimeout(qi._t);qi._t=setTimeout(()=>{stkDraw();const n=document.getElementById('stkQ');n.focus();n.setSelectionRange(n.value.length,n.value.length)},250)};
}
