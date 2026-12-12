/* ───────── Small-Cap Growth Finder (left menu, companies under ₹200 Cr). Display only: reads the scan file a scheduled
   Claude task writes every 6 hours to the sme-data branch, scores it in the browser with MCB (250 settings). Research, not advice. ───────── */
var mcD = null, mcT = 0, mcP = null, mcQ = '', mcSetQ = '';
var MC_URL = 'https://raw.githubusercontent.com/pari7777/solana-launch-screen/sme-data/sme/microcap.json';
var MC_KEY = 'mcSettings_v1';
function mcSettings() {
  if (mcP) return mcP;
  var saved = {};
  try { saved = JSON.parse(localStorage.getItem(MC_KEY) || '{}') || {}; } catch (e) { saved = {}; }
  mcP = Object.assign({}, MCB.DEFAULTS, saved); return mcP;
}
function mcSave() {
  var diff = {}; Object.keys(mcP).forEach(function (k) { if (mcP[k] !== MCB.DEFAULTS[k]) diff[k] = mcP[k]; });
  try { localStorage.setItem(MC_KEY, JSON.stringify(diff)); } catch (e) {}
}
function mcLoad() {
  if (!document.getElementById('mcCss')) {
    var st = document.createElement('style'); st.id = 'mcCss'; st.textContent = [
      '.mcx{display:grid;gap:14px;min-width:0}.mcx .figs{display:grid;grid-template-columns:repeat(auto-fit,minmax(7em,1fr));gap:10px}.mcx .figs b{display:block;font-size:26px;font-weight:700;line-height:1.1}.mcx .figs span{font-size:12px;color:var(--mut)}',
      '.mcx h3{margin:0;font-size:17px}.mcx p{margin:4px 0}.mcx .pos{color:var(--g)}.mcx .neg{color:var(--r)}',
      '.mcx .vp{display:inline-block;padding:1px 9px;border-radius:99px;border:1px solid currentColor;font-size:12px;font-weight:600;white-space:nowrap}.mcx .vp.g{color:var(--g)}.mcx .vp.a{color:var(--a)}.mcx .vp.n{color:var(--mut)}.mcx .vp.r{color:var(--r)}',
      '.mcx .row{display:grid;grid-template-columns:minmax(0,210px) minmax(0,1fr);gap:12px;align-items:center;padding:7px 0;border-bottom:1px solid var(--line)}.mcx .row small{display:block;color:var(--mut);font-size:12px}',
      '.mcx .trk{position:relative;height:40px}.mcx .trk i{position:absolute;display:block}.mcx .ax{top:20px;left:0;right:0;border-top:1px dashed var(--line)}.mcx .zero{top:0;bottom:0;width:2px;background:var(--ink)}',
      '.mcx .rg{top:14px;height:12px;border-radius:6px;background:color-mix(in srgb,var(--g) 22%,transparent)}.mcx .rg.neg{background:color-mix(in srgb,var(--r) 22%,transparent)}.mcx .bs{top:11px;width:4px;height:18px;border-radius:2px;background:var(--g)}.mcx .bs.neg{background:var(--r)}.mcx .d1{top:16px;width:8px;height:8px;border-radius:50%;background:var(--a)}',
      '.mcx .trk em{position:absolute;top:-2px;font-style:normal;font-size:11px;white-space:nowrap;color:var(--mut);padding-left:4px}',
      '.mcx .cards{display:grid;gap:12px;grid-template-columns:repeat(auto-fit,minmax(min(100%,460px),1fr))}.mcx .cards .card{margin:0}.mcx .ch{display:flex;justify-content:space-between;gap:8px;flex-wrap:wrap;align-items:flex-start}',
      '.mcx .kv{display:grid;grid-template-columns:repeat(auto-fit,minmax(8.5em,1fr));gap:6px 12px;margin:10px 0}.mcx .kv span{display:block;font-size:12px;color:var(--mut)}.mcx .kv b{white-space:nowrap;font-variant-numeric:tabular-nums}',
      '.mcx .sc{display:grid;grid-template-columns:repeat(4,minmax(0,1fr));gap:4px;margin:6px 0 10px}.mcx .sc div{font-size:11px;color:var(--mut);text-align:center}.mcx .sc b{display:block;font-size:14px;color:var(--ink);border-radius:4px}',
      '.mcx .hi{background:color-mix(in srgb,var(--g) 22%,transparent)}.mcx .md{background:color-mix(in srgb,var(--a) 22%,transparent)}.mcx .lo{background:color-mix(in srgb,var(--r) 20%,transparent)}',
      '.mcx ul.fl{margin:6px 0 0;padding-left:1.1em;font-size:13px}.mcx ul.fl li::marker{color:var(--r)}',
      '.mcx .tw{overflow-x:auto}.mcx table{width:100%;border-collapse:collapse;font-size:13px}.mcx th,.mcx td{padding:6px 5px;border-bottom:1px solid var(--line);text-align:left}.mcx td.n,.mcx th.n{text-align:right;white-space:nowrap;font-variant-numeric:tabular-nums}',
      '.mcx .bar{display:flex;flex-wrap:wrap;gap:8px;align-items:center}.mcx .bar select,.mcx .bar input,.mcx .bar button,.mcx .set input,.mcx .set select{font:inherit;font-size:13px;padding:5px 8px;border:1px solid var(--line);border-radius:6px;background:var(--card);color:var(--ink)}.mcx .bar button{cursor:pointer}',
      '.mcx .set details{border-top:1px solid var(--line);padding:6px 0}.mcx .set summary{cursor:pointer;font-weight:600;font-size:14px}.mcx .set .f{display:grid;grid-template-columns:minmax(0,1fr) 120px;gap:8px;align-items:center;padding:4px 0;font-size:13px}.mcx .set .f small{display:block;color:var(--mut);font-size:11px}.mcx .set .f.ch label{font-weight:600}',
      '.mcx .set input[type=number],.mcx .set select{width:100%;box-sizing:border-box}.mcx .set input[type=checkbox]{width:18px;height:18px;justify-self:start}',
      '.mcx .fb button[aria-pressed=true]{background:var(--ink);color:var(--card);border-color:var(--ink)}.mcx .brk{display:grid;grid-template-columns:repeat(auto-fit,minmax(min(100%,230px),1fr));gap:14px;margin-top:8px}.mcx .brk h3{font-size:15px;margin:0 0 4px}.mcx .brk p{margin:6px 0}',
      '.mcx>*,.mcx .row>div{min-width:0}.mcx .trk{overflow:hidden}',
      '@media(max-width:700px){.mcx .row{grid-template-columns:minmax(0,1fr)}.mcx .set .f{grid-template-columns:minmax(0,1fr) 96px}}'
    ].join('\n'); document.head.appendChild(st);
  }
  var box = document.getElementById('tab-mcap');
  if (mcD && Date.now() - mcT < 5 * 60e3) { mcDraw(); return; }
  fetch(MC_URL + '?t=' + Date.now(), { cache: 'no-store' }).then(function (r) { if (!r.ok) throw new Error(r.status); return r.json(); })
    .then(function (d) { mcD = d; mcT = Date.now(); mcDraw(); })
    .catch(function () { box.innerHTML = '<div class="card mut">The small-cap scan could not be loaded from GitHub. Try again in a minute.</div>'; });
}
function mcDraw() {
  var box = document.getElementById('tab-mcap'); var P = mcSettings();
  box.innerHTML = '<div class="mcx"><div id="mcHead" class="mcx"></div><div class="card set" id="mcSet"></div><div id="mcRes" class="mcx"></div></div>';
  mcDrawSettings(); mcDrawRes();
}
function mcE(s) { return String(s == null ? '' : s).replace(/[&<>"']/g, function (c) { return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]; }); }
function mcDrawSettings() {
  var P = mcSettings(), S = MCB.SETTINGS, el = document.getElementById('mcSet');
  var changed = S.filter(function (x) { return P[x.id] !== x.def; }).length;
  var secs = []; S.forEach(function (x) { if (secs.indexOf(x.sec) < 0) secs.push(x.sec); });
  secs = secs.filter(function (x) { return x.indexOf('Parameter:') !== 0; }).concat(secs.filter(function (x) { return x.indexOf('Parameter:') === 0; }));
  var q = mcSetQ.toLowerCase();
  var field = function (x) {
    var v = P[x.id], ch = v !== x.def ? ' ch' : '', inp;
    if (x.type === 'bool') inp = '<input type="checkbox" data-id="' + x.id + '"' + (v ? ' checked' : '') + '>';
    else if (x.type === 'sel') inp = '<select data-id="' + x.id + '">' + x.opts.map(function (o) { return '<option value="' + o[0] + '"' + (o[0] === v ? ' selected' : '') + '>' + mcE(o[1]) + '</option>'; }).join('') + '</select>';
    else inp = '<input type="number" data-id="' + x.id + '" value="' + (v === null || v === undefined ? '' : v) + '"' + (x.step ? ' step="' + x.step + '"' : ' step="any"') + ' placeholder="no limit">';
    return '<div class="f' + ch + '"><label>' + mcE(x.label) + (x.help ? '<small>' + mcE(x.help) + '</small>' : '') + '</label>' + inp + '</div>';
  };
  var body = secs.map(function (sec) {
    var items = S.filter(function (x) { return x.sec === sec && (!q || (x.label + ' ' + sec).toLowerCase().indexOf(q) >= 0); });
    if (!items.length) return '';
    var nch = items.filter(function (x) { return P[x.id] !== x.def; }).length;
    return '<details' + (q ? ' open' : '') + '><summary>' + mcE(sec) + ' <span class="sm mut">(' + items.length + (nch ? ' · ' + nch + ' changed' : '') + ')</span></summary>' + items.map(field).join('') + '</details>';
  }).join('');
  el.innerHTML = '<details id="mcSetBox"' + (mcSetQ ? ' open' : '') + '><summary><b>⚙️ Settings</b> <span class="sm mut">' + S.length + ' settings · ' + changed + ' changed from my defaults · saved in this browser</span></summary>' +
    '<div class="bar" style="margin:10px 0"><select id="mcPre"><option value="">Load a preset…</option>' + Object.keys(MCB.PRESETS).map(function (k) { return '<option>' + mcE(k) + '</option>'; }).join('') + '</select>' +
    '<input id="mcSetQ" type="search" placeholder="Find a setting" value="' + mcE(mcSetQ) + '" style="min-width:160px">' +
    '<button id="mcReset">Reset to my defaults</button><button id="mcExp">Copy my settings</button><button id="mcImp">Paste settings</button></div>' +
    '<div id="mcIO" hidden style="margin:0 0 10px"><p class="sm msg"></p><textarea rows="3" style="width:100%;box-sizing:border-box;font:13px monospace"></textarea><div class="bar"><button>Apply</button></div></div>' + body + '</details>';
  var rerun = function () { mcSave(); mcDrawRes(); var n = S.filter(function (x) { return mcP[x.id] !== x.def; }).length; var sm = el.querySelector('summary .sm'); if (sm) sm.textContent = S.length + ' settings · ' + n + ' changed from my defaults · saved in this browser'; };
  el.oninput = function (e) {
    var id = e.target.dataset && e.target.dataset.id; if (!id) return; var x = S.filter(function (y) { return y.id === id; })[0];
    if (x.type === 'bool') mcP[id] = e.target.checked; else if (x.type === 'sel') mcP[id] = e.target.value; else mcP[id] = e.target.value === '' ? null : +e.target.value;
    e.target.closest('.f').classList.toggle('ch', mcP[id] !== x.def);
    clearTimeout(el._t); el._t = setTimeout(rerun, 250);
  };
  document.getElementById('mcSetQ').oninput = function (e) { mcSetQ = e.target.value; clearTimeout(el._q); el._q = setTimeout(function () { mcDrawSettings(); var n = document.getElementById('mcSetQ'); n.focus(); n.setSelectionRange(n.value.length, n.value.length); }, 300); };
  document.getElementById('mcPre').onchange = function (e) { if (!e.target.value) return; mcP = Object.assign({}, MCB.DEFAULTS, MCB.PRESETS[e.target.value]); mcSave(); mcDrawSettings(); document.getElementById('mcSetBox').open = true; mcDrawRes(); };
  document.getElementById('mcReset').onclick = function () { mcP = Object.assign({}, MCB.DEFAULTS); mcSave(); mcDrawSettings(); document.getElementById('mcSetBox').open = true; mcDrawRes(); };
  var io = document.getElementById('mcIO');
  document.getElementById('mcExp').onclick = function () {
    var diff = {}; Object.keys(mcP).forEach(function (k) { if (mcP[k] !== MCB.DEFAULTS[k]) diff[k] = mcP[k]; });
    var t = JSON.stringify(diff); io.hidden = false; io.querySelector('textarea').value = t; io.querySelector('.msg').textContent = 'Your changed settings are below. Keep a copy in a note; paste them back here any time.';
    io.querySelector('button').hidden = true; try { navigator.clipboard.writeText(t).then(function () { io.querySelector('.msg').textContent = 'Copied. Your changed settings are also shown below.'; }, function () {}); } catch (e) {}
    io.querySelector('textarea').select();
  };
  document.getElementById('mcImp').onclick = function () { io.hidden = false; io.querySelector('textarea').value = ''; io.querySelector('.msg').textContent = 'Paste settings you copied earlier, then press Apply.'; io.querySelector('button').hidden = false; io.querySelector('textarea').focus(); };
  io.querySelector('button').onclick = function () {
    try { var o = JSON.parse(io.querySelector('textarea').value); mcP = Object.assign({}, MCB.DEFAULTS); Object.keys(o).forEach(function (k) { if (k in MCB.DEFAULTS) mcP[k] = o[k]; }); mcSave(); mcDrawSettings(); document.getElementById('mcSetBox').open = true; mcDrawRes(); }
    catch (e) { io.querySelector('.msg').textContent = 'Those settings could not be read. Paste the exact text you copied.'; }
  };
}
function mcDrawRes() {
  var P = mcSettings(), D = mcD, st = D.stocks || [], m = D.meta || {}, E = mcE;
  var ok = function (v) { return typeof v === 'number' && isFinite(v); };
  var dec = Math.max(0, Math.min(2, Math.round(P.d_dec || 0)));
  var nm = function (v, d) { return ok(v) ? v.toLocaleString('en-IN', { maximumFractionDigits: d == null ? dec : d }) : '—'; };
  var pc = function (v, d) { return ok(v) ? (v > 0 ? '+' : v < 0 ? '−' : '') + Math.abs(v).toFixed(d == null ? dec : d) + '%' : '—'; };
  var rs = function (v) { return ok(v) ? '₹' + v.toLocaleString('en-IN', { maximumFractionDigits: v < 100 ? 2 : 0 }) : '—'; };
  var cl = function (v) { return ok(v) ? (v > 0 ? 'pos' : v < 0 ? 'neg' : '') : ''; };
  var vk = function (c) { return c === 'STRONG GROWTH' ? 'g' : c === 'WATCH' ? 'a' : c === 'AVOID' ? 'r' : 'n'; };
  var short = function (n) { return String(n || '').replace(/ (Ltd|Limited)\.?$/, ''); };
  var all = st.map(function (s) { return { s: s, r: MCB.evaluate(s, P) }; });
  var cnt = { 'STRONG GROWTH': 0, WATCH: 0, NEUTRAL: 0, AVOID: 0 }; all.forEach(function (x) { cnt[x.r.call]++; });
  var list = all.filter(function (x) { return MCB.visible(x.s, x.r, P) && (!mcQ || (x.s.name + ' ' + x.s.sym + ' ' + (x.s.sector || '')).toLowerCase().indexOf(mcQ) >= 0); });
  var key = { gp: function (x) { return x.r.gp; }, score: function (x) { return x.r.score; }, up3: function (x) { return x.r.pred ? x.r.pred.upL : -999; }, up1: function (x) { return x.r.pred ? x.r.pred.up1 : -999; }, mcap: function (x) { return -(x.s.mcapCr || 0); }, pe: function (x) { return -(x.s.pe || 999); }, roce: function (x) { return x.s.roce || -999; }, name: function (x) { return x.s.name; } }[P.d_sort] || function (x) { return x.r.gp; };
  list.sort(function (a, b) { var ka = key(a), kb = key(b); var c = ka < kb ? -1 : ka > kb ? 1 : 0; return P.d_desc ? -c : c; });
  var upd = m.updatedAt ? new Date(m.updatedAt).toLocaleString('en-IN', { timeZone: 'Asia/Kolkata', day: 'numeric', month: 'short', hour: 'numeric', minute: '2-digit' }) + ' IST' : '—';
  document.getElementById('mcHead').innerHTML = '<div class="card"><h2>🌱 Small-Cap Growth Finder — companies under ₹' + nm(P.u_maxmcap, 0) + ' Cr</h2>' +
    '<p class="sm mut">Updated ' + E(upd) + ' · refreshed about every 6 hours · ' + E(m.model || '') + ' · ' + st.length + ' companies researched</p>' +
    '<div class="figs" style="margin-top:10px">' + [[cnt['STRONG GROWTH'], 'strong growth'], [cnt.WATCH, 'on watch'], [cnt.NEUTRAL, 'neutral'], [cnt.AVOID, 'to avoid'], [list.length, 'shown with your settings']].map(function (a) { return '<div><b>' + a[0] + '</b><span>' + a[1] + '</span></div>'; }).join('') + '</div>' +
    '<div class="bar fb" id="mcBr" style="margin-top:12px">' + [200, 150, 100, 50].map(function (c) {
      var n = all.filter(function (x) { return ok(x.s.mcapCr) && x.s.mcapCr <= c; }).length;
      return '<button data-c="' + c + '" aria-pressed="' + (+P.u_maxmcap === c) + '">Below ₹' + c + ' Cr <span class="sm">(' + n + ')</span></button>'; }).join('') +
    '<input id="mcQ" type="search" placeholder="Search name, symbol or sector" value="' + E(mcQ) + '" style="min-width:200px"></div></div>' +
    '<div class="card"><h2>Best growth potential in each size bracket</h2><p class="sm mut">Top 3 per bracket by growth potential, AVOID calls left out. Each bracket holds only its own band, so no company appears twice. Click a bracket button above to see all of it.</p><div class="brk">' +
    [[150, 200], [100, 150], [50, 100], [0, 50]].map(function (b) {
      var inb = all.filter(function (x) { return ok(x.s.mcapCr) && x.s.mcapCr > b[0] && x.s.mcapCr <= b[1] && x.r.call !== 'AVOID'; }).sort(function (u, v) { return v.r.gp - u.r.gp; });
      return '<div><h3>' + (b[0] ? '₹' + b[0] + '–' + b[1] + ' Cr' : 'Below ₹50 Cr') + ' <span class="sm mut">' + inb.length + ' companies</span></h3>' +
        (inb.slice(0, 3).map(function (x, i) { var p = x.r.pred; return '<p class="sm"><b>' + (i + 1) + '. ' + E(short(x.s.name)) + '</b> <span class="vp ' + vk(x.r.call) + '">' + E(x.r.call) + '</span><br><span class="mut">₹' + nm(x.s.mcapCr, 0) + ' Cr · growth potential ' + nm(x.r.gp, 0) + ' · ' + (p ? p.years : 3) + '-yr base ' + (p ? '<b class="' + cl(p.upL) + '">' + pc(p.upL, 0) + '</b>' : '—') + '</span></p>'; }).join('') || '<p class="sm mut">No company yet.</p>') + '</div>';
    }).join('') + '</div></div>';
  var lo = -60, hi = 150; list.forEach(function (x) { var p = x.r.pred; if (!p) return; lo = Math.min(lo, p.upLbear); hi = Math.max(hi, P.d_pred ? p.upLbull : p.upL); }); hi = Math.min(hi * 1.1, 600); lo = Math.max(lo, -100);
  var X = function (v) { return ((Math.max(lo, Math.min(hi, v)) - lo) / (hi - lo) * 100).toFixed(2) + '%'; };
  var W = function (a, b) { return (Math.abs(Math.max(lo, Math.min(hi, b)) - Math.max(lo, Math.min(hi, a))) / (hi - lo) * 100).toFixed(2) + '%'; };
  var top = list.filter(function (x) { return x.r.pred && x.r.call !== 'AVOID'; }).slice(0, 15);
  var chart = top.map(function (x) {
    var p = x.r.pred, s = x.s;
    var rg = P.d_pred ? '<i class="rg' + (p.upL < 0 ? ' neg' : '') + '" style="left:' + X(Math.min(p.upLbear, p.upLbull)) + ';width:' + W(p.upLbear, p.upLbull) + '"></i>' : '';
    return '<div class="row"><div><b>' + E(short(s.name)) + '</b><small>' + E(x.r.call) + ' · growth potential ' + nm(x.r.gp, 0) + '/100</small></div><div class="trk"><i class="ax"></i>' + rg +
      '<i class="zero" style="left:' + X(0) + '"></i><i class="bs' + (p.upL < 0 ? ' neg' : '') + '" style="left:' + X(p.upL) + '"></i><i class="d1" style="left:' + X(p.up1) + '"></i>' +
      '<em style="' + (parseFloat(X(p.upL)) > 70 ? 'right:' + (100 - parseFloat(X(p.upL))).toFixed(2) + '%;padding-right:6px' : 'left:' + X(p.upL)) + '">' + pc(p.upL, 0) + ' in ' + p.years + ' y</em></div></div>';
  }).join('');
  var sc = function (k, v) { return '<div>' + k + '<b class="' + (!ok(v) ? '' : v >= 65 ? 'hi' : v >= 45 ? 'md' : 'lo') + '">' + nm(v, 0) + '</b></div>'; };
  var card = function (x) {
    var s = x.s, r = x.r, p = r.pred, g = r.groups;
    var src = (s.sources || []).filter(function (u) { return /^https?:\/\//i.test(u.url || ''); }).map(function (u) { return '<li><a href="' + E(u.url) + '" target="_blank" rel="noopener">' + E(u.label || u.url) + '</a></li>'; }).join('');
    return '<div class="card"><div class="ch"><div><h3>' + E(s.name) + '</h3><div class="sm mut">' + E(s.sym) + ' · ' + E(s.exchange) + ' · ' + E(s.sector || '') + '</div></div><span class="vp ' + vk(r.call) + '">' + E(r.call) + '</span></div>' +
      '<div class="kv"><div><span>Price (' + E(s.priceAsOf || '') + ')</span><b>' + rs(s.price) + '</b></div><div><span>Market cap</span><b>₹' + nm(s.mcapCr, 0) + ' Cr</b></div>' +
      '<div><span>Growth potential · score</span><b>' + nm(r.gp, 0) + ' · ' + nm(r.score, 0) + '/100</b></div><div><span>Confidence</span><b>' + E(r.confidence) + '</b></div>' +
      '<div><span>1-year base</span><b class="' + cl(p && p.up1) + '">' + (p ? pc(p.up1, 0) : '—') + '</b></div><div><span>' + (p ? p.years : P.p_years) + '-year base</span><b class="' + cl(p && p.upL) + '">' + (p ? pc(p.upL, 0) : '—') + '</b></div>' +
      (P.d_pred && p ? '<div><span>' + p.years + '-yr bear / bull</span><b>' + pc(p.upLbear, 0) + ' / ' + pc(p.upLbull, 0) + '</b></div>' : '') +
      '<div><span>Growth used · fair P/E</span><b>' + (p ? nm(p.growthPct, 0) + '%/yr · ' + nm(p.exitPe, 0) + 'x' : '—') + '</b></div>' +
      '<div><span>P/E · ROCE</span><b>' + nm(s.pe) + ' · ' + nm(s.roce, 0) + '%</b></div><div><span>Sales · profit 3-yr growth</span><b>' + pc(s.salesGrowth3yPct, 0) + ' · ' + pc(s.profitGrowth3yPct, 0) + '</b></div>' +
      '<div><span>Debt/equity · cash conv.</span><b>' + nm(s.debtEquity, 2) + ' · ' + (ok(r.vals.cash) ? nm(r.vals.cash, 0) + '%' : '—') + '</b></div><div><span>Promoter · change</span><b>' + nm(s.promoterPct) + '% · ' + (ok(s.promoterChgPts) ? pc(s.promoterChgPts) : '—') + '</b></div></div>' +
      '<div class="sc">' + [['Quality', g.quality], ['Growth', g.growth], ['Value', g.value], ['Strength', g.strength], ['Ownership', g.ownership], ['Trend', g.momentum], ['Safety', g.safety]].map(function (a) { return sc(a[0], a[1]); }).join('') + '</div>' +
      (r.why.length ? '<p class="neg"><b>Why AVOID:</b> ' + E(r.why.join('; ')) + '</p>' : '') + (r.warn.length ? '<p class="sm"><b>Note:</b> ' + E(r.warn.join('; ')) + '</p>' : '') +
      (P.d_thesis ? '<p><b>Growth story:</b> ' + E(s.thesis || '—') + '</p><p><b>Biggest risk:</b> ' + E(s.risk || '—') + '</p>' : '') +
      (P.d_flags ? ((s.flags || []).length ? '<ul class="fl">' + s.flags.map(function (f) { return '<li>' + E(f) + '</li>'; }).join('') + '</ul>' : '<p class="sm mut">No red flags found.</p>') : '') +
      (P.d_src ? '<details><summary class="sm mut">Sources and notes</summary>' + (s.notes ? '<p class="sm mut">' + E(s.notes) + '</p>' : '') + '<ul class="sm">' + (src || '<li>none</li>') + '</ul></details>' : '') + '</div>';
  };
  var picks = (D.picks || []).slice().reverse();
  var tr = m.track || {};
  document.getElementById('mcRes').innerHTML =
    (P.d_chart ? '<div class="card"><h2>Future price estimate — top ' + top.length + ' (AVOID calls left out)</h2><p class="sm mut">Green bar: ' + (P.d_pred ? 'bear-to-bull range over ' + Math.round(P.p_years) + ' years; ' : '') + 'solid mark: base case; orange dot: 1-year base; upright line: today\'s price. Model estimates from your settings, not promises.</p>' + (chart || '<p class="mut">No company matches your settings.</p>') + '</div>' : '') +
    '<div class="cards">' + (list.slice(0, Math.max(0, Math.round(P.d_cards))).map(card).join('') || '<div class="card mut">No company matches your settings. Try the preset "Show everything".</div>') + '</div>' +
    (P.d_table ? '<div class="card"><h2>Every company that matches (' + list.length + ')</h2><div class="tw"><table><thead><tr><th>Company</th><th>Call</th><th class="n">Mcap ₹Cr</th><th class="n">Growth pot.</th><th class="n">Score</th><th class="n">1 y</th><th class="n">' + Math.round(P.p_years) + ' y</th><th class="n">P/E</th><th class="n">ROCE</th><th class="n">Sales 3y</th><th class="n">D/E</th><th class="n">Flags</th></tr></thead><tbody>' +
      list.map(function (x) { var s = x.s, p = x.r.pred; return '<tr><td>' + E(short(s.name)) + '<div class="sm mut">' + E(s.exchange) + '</div></td><td><span class="vp ' + vk(x.r.call) + '">' + E(x.r.call) + '</span></td><td class="n">' + nm(s.mcapCr, 0) + '</td><td class="n">' + nm(x.r.gp, 0) + '</td><td class="n">' + nm(x.r.score, 0) + '</td><td class="n ' + cl(p && p.up1) + '">' + (p ? pc(p.up1, 0) : '—') + '</td><td class="n ' + cl(p && p.upL) + '">' + (p ? pc(p.upL, 0) : '—') + '</td><td class="n">' + nm(s.pe) + '</td><td class="n">' + (ok(s.roce) ? nm(s.roce, 0) + '%' : '—') + '</td><td class="n">' + pc(s.salesGrowth3yPct, 0) + '</td><td class="n">' + nm(s.debtEquity, 2) + '</td><td class="n">' + (s.flags || []).length + '</td></tr>'; }).join('') +
      '</tbody></table></div></div>' : '') +
    '<div class="card"><h2>Track record of STRONG GROWTH calls</h2><p class="sm mut">' + (tr.graded ? tr.graded + ' calls older than ' + P.t_days + ' days: average ' + pc(tr.avgRetPct) + ', ' + tr.winRatePct + '% up.' : picks.length + ' calls recorded so far (made with the default settings). Results show once calls are ' + P.t_days + ' days old.') + '</p>' +
    '<div class="tw"><table><thead><tr><th>Called on</th><th>Company</th><th class="n">Price then</th><th class="n">Now</th><th class="n">Return</th><th>Status</th></tr></thead><tbody>' +
    (picks.filter(function (p) { return P.t_closed || !(p.retPct >= P.t_target || p.retPct <= P.t_stop); }).map(function (p) { return '<tr><td>' + E(p.madeOn) + '</td><td>' + E(short(p.name)) + '</td><td class="n">' + rs(p.price) + '</td><td class="n">' + rs(p.priceNow) + '</td><td class="n ' + cl(p.retPct) + '">' + pc(p.retPct) + '</td><td>' + (p.retPct >= P.t_target ? '<span class="pos">hit +' + P.t_target + '%</span>' : p.retPct <= P.t_stop ? '<span class="neg">down ' + P.t_stop + '%</span>' : 'open') + '</td></tr>'; }).join('') || '<tr><td colspan="6" class="mut">No calls yet.</td></tr>') +
    '</tbody></table></div></div>' +
    '<div class="card sm"><b>Research for your own decision, not financial advice.</b> Companies under ₹200 Cr can be hard to sell, can be moved by a few traders and can fall fast. Scores and future prices come from one fixed model with your settings; they are estimates, not promises. The bot never trades these.</div>';
  document.getElementById('mcBr').onclick = function (e) { var bt = e.target.closest('button'); if (!bt) return; mcP.u_maxmcap = +bt.dataset.c; mcSave(); mcDrawSettings(); mcDrawRes(); };
  var qi = document.getElementById('mcQ'); qi.oninput = function (e) { mcQ = e.target.value.trim().toLowerCase(); clearTimeout(qi._t); qi._t = setTimeout(function () { mcDrawRes(); var n = document.getElementById('mcQ'); n.focus(); n.setSelectionRange(n.value.length, n.value.length); }, 250); };
}
