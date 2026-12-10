/* SME IPO Radar — tab of the Angel Quant AI dashboard.
   Data: /api/sme = the research file a scheduled Claude task writes once each NSE trading day after the close
   (sme-data branch on GitHub; the bot checks it every 15 minutes). Brain: window.SMEBrain (smebrain.js), the same
   SME Brain v2 as the claude.ai SME IPO Radar, run here in the browser.
   Display only: the bot never applies for or trades SME IPOs. Research for your own decision, not financial advice. */
(() => {
  'use strict';
  const $ = id => document.getElementById(id);
  const E = s => String(s ?? '').replace(/[&<>"']/g, c => ({'&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;'}[c]));
  const ok = v => v != null && v !== '' && !isNaN(v);
  const num = (v, d = 2) => ok(v) ? Number(v).toLocaleString('en-IN', {minimumFractionDigits: d, maximumFractionDigits: d}) : '—';
  const rs = v => ok(v) ? (v < 0 ? '−' : '') + '₹' + Math.abs(Math.round(v)).toLocaleString('en-IN') : '—';
  const sg = (v, u = '%', d = 1) => ok(v) ? (v > 0 ? '+' : v < 0 ? '−' : '') + Math.abs(Number(v)).toFixed(d) + u : '—';
  const cl = v => ok(v) ? (v > 0 ? 'pos' : v < 0 ? 'neg' : '') : '';
  const MON = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];
  const dt = s => { const d = new Date(String(s || '').slice(0, 10) + 'T00:00:00Z'); return isNaN(d) ? null : d; };
  const day = s => { const d = dt(s); return d ? d.getUTCDate() + ' ' + MON[d.getUTCMonth()] : E(s || '—'); };
  const dayY = s => { const d = dt(s); return d ? day(s) + ' ' + d.getUTCFullYear() : '—'; };
  const ago = s => { const t = Date.parse(s || ''); if (isNaN(t)) return 'not yet'; const m = Math.round((Date.now() - t) / 60000);
    return m < 1 ? 'just now' : m < 60 ? m + ' min ago' : m < 1440 ? Math.round(m / 60) + ' h ago' : Math.round(m / 1440) + ' days ago'; };
  const isUrl = u => /^https?:\/\//i.test(String(u || ''));
  const PAL = ['var(--b)', 'var(--a)', 'var(--g)', 'var(--r)', '#8b5cf6', '#0891b2', '#db2777', '#65a30d', '#64748b'];
  const S = {d: null, meta: null, out: null, err: '', sel: null, timer: null, key: '', built: false, trainDone: false,
    ipos: [], order: [], by: {}, ranked: [], rk: {}, track: [], trackBy: {}, trackSeries: [], gmpTrend: []};
  const color = id => PAL[Math.max(0, S.order.indexOf(id)) % PAL.length];
  const pill = s => `<span class="vp ${/APPLY|HOLD$/.test(s || '') ? 'g' : /AVOID|EXIT/.test(s || '') ? 'r' : 'a'}">${E(s || '—')}</span>`;
  const sb = (v, d) => ok(v) ? `<span class="sb ${v >= 7 ? 'hi' : v >= 5 ? 'mid' : 'lo'}">${d == null ? E(v) : Number(v).toFixed(d)}</span>` : '—';
  const td = (h, n, c) => `<td${n || c ? ` class="${[n ? 'n' : '', c || ''].join(' ').trim()}"` : ''}>${h}</td>`;
  const table = (head, rows, empty) => `<table><thead><tr>${head.map(h => `<th${h[1] ? ' class="n"' : ''}>${E(h[0])}</th>`).join('')}</tr></thead><tbody>${
    rows.length ? rows.join('') : `<tr><td colspan="${head.length}" class="mut">${E(empty || 'Nothing yet.')}</td></tr>`}</tbody></table>`;
  const legend = series => `<div class="lg">${series.map(s => `<span><i style="background:${s.color}"></i>${E(s.name)}</span>`).join('')}</div>`;
  const pc2 = v => ok(v) ? (v > 0 ? '+' : v < 0 ? '−' : '') + Math.abs(v).toFixed(2) + '%' : '—';
  const bars = list => { const mx = Math.max(1e-9, ...list.map(([, v]) => Math.abs(v || 0)));
    return list.map(([l, v]) => { v = +v || 0; const w = Math.abs(v) / mx * 50;
      return `<div class="r"><span>${E(l)}</span><div class="tr"><i style="left:${v >= 0 ? 50 : 50 - w}%;width:${w}%;background:${v >= 0 ? 'var(--g)' : 'var(--r)'}"></i></div><span class="v ${cl(v)}">${v > 0 ? '+' : ''}${v.toFixed(2)}</span></div>`; }).join(''); };
  const safe = f => { try { f(); } catch (e) { console.error('SME tab:', e); } };

  /* ── charts (plain SVG, no library) ── */
  function niceStep(span, n) { const s0 = (span || 1) / Math.max(1, n), m = Math.pow(10, Math.floor(Math.log10(s0))), e = s0 / m; return (e >= 7.5 ? 10 : e >= 3.5 ? 5 : e >= 1.5 ? 2 : 1) * m; }
  function line(box, series, o) {
    if (!box) return; o = o || {};
    series = series.filter(s => s.pts && s.pts.length);
    const pts = [].concat(...series.map(s => s.pts));
    if (pts.length < 2) { box.innerHTML = `<div class="sm mut">${E(o.empty || 'Not enough points yet.')}</div>`; return; }
    const W = Math.max(box.clientWidth || 0, 300), H = o.h || 210, m = {t: 10, r: 14, b: o.xlab ? 32 : 22, l: 46};
    let x0 = Math.min(...pts.map(p => p.x)), x1 = Math.max(...pts.map(p => p.x));
    if (x0 === x1) { const pad = o.xfmt ? 1 : 864e5; x0 -= pad; x1 += pad; }
    let y0 = Math.min(...pts.map(p => p.y)), y1 = Math.max(...pts.map(p => p.y));
    if (o.zero) { y0 = Math.min(0, y0); y1 = Math.max(0, y1); }
    if (y0 === y1) { y0 -= 1; y1 += 1; }
    const st = niceStep(y1 - y0, 4); y0 = Math.floor(y0 / st) * st; y1 = Math.ceil(y1 / st) * st;
    const X = v => m.l + (v - x0) / (x1 - x0) * (W - m.l - m.r), Y = v => H - m.b - (v - y0) / (y1 - y0) * (H - m.t - m.b);
    let g = '';
    for (let v = y0; v <= y1 + st / 2; v += st) { const yy = Y(v).toFixed(1), lab = +v.toFixed(6);
      g += `<line x1="${m.l}" x2="${W - m.r}" y1="${yy}" y2="${yy}" stroke="var(--line)"/><text x="${m.l - 6}" y="${yy}" dy="0.32em" text-anchor="end">${E(o.fmt ? o.fmt(lab) : lab)}</text>`; }
    if (o.zero && y0 < 0) g += `<line x1="${m.l}" x2="${W - m.r}" y1="${Y(0).toFixed(1)}" y2="${Y(0).toFixed(1)}" stroke="var(--mut)" stroke-dasharray="4 3"/>`;
    const nx = Math.max(2, Math.min(6, Math.floor((W - m.l - m.r) / 90)));
    if (o.xfmt) { const sx = Math.max(1, niceStep(x1 - x0, nx)); for (let v = Math.ceil(x0 / sx) * sx; v <= x1; v += sx) g += `<text x="${X(v).toFixed(1)}" y="${H - m.b + 15}" text-anchor="middle">${E(o.xfmt(v))}</text>`; }
    else for (let i = 0; i < nx; i++) { const v = x0 + (x1 - x0) * i / (nx - 1), d = new Date(v);
      g += `<text x="${X(v).toFixed(1)}" y="${H - m.b + 15}" text-anchor="${i === 0 ? 'start' : i === nx - 1 ? 'end' : 'middle'}">${d.getUTCDate()} ${MON[d.getUTCMonth()]}</text>`; }
    if (o.xlab) g += `<text x="${W - m.r}" y="${H - 2}" text-anchor="end">${E(o.xlab)}</text>`;
    series.forEach(s => { const p = s.pts.slice().sort((a, b) => a.x - b.x);
      g += `<polyline fill="none" stroke="${s.color}" stroke-width="2" points="${p.map(q => X(q.x).toFixed(1) + ',' + Y(q.y).toFixed(1)).join(' ')}"/>` +
        p.map(q => `<circle cx="${X(q.x).toFixed(1)}" cy="${Y(q.y).toFixed(1)}" r="${p.length > 60 ? 1.8 : 3}" fill="${s.color}"/>`).join(''); });
    box.innerHTML = `<svg viewBox="0 0 ${W} ${H}" role="img" aria-label="${E(o.aria || 'Line chart')}">${g}</svg><div class="tip" hidden></div>`;
    const svg = box.querySelector('svg'), tip = box.querySelector('.tip'), all = [].concat(...series.map(s => s.pts.map(q => ({px: X(q.x), py: Y(q.y), t: q.t}))));
    svg.addEventListener('pointermove', ev => {
      const r = svg.getBoundingClientRect(), k = W / r.width, px = (ev.clientX - r.left) * k, py = (ev.clientY - r.top) * k;
      let b = null, bd = 1e9; all.forEach(q => { const dd = Math.hypot(q.px - px, q.py - py); if (dd < bd) { bd = dd; b = q; } });
      if (!b || bd > 40 * k) { tip.hidden = true; return; }
      tip.hidden = false; tip.textContent = b.t; const sx = r.width / W;
      tip.style.left = Math.max(0, Math.min(b.px * sx + 8, r.width - tip.offsetWidth)) + 'px'; tip.style.top = Math.max(0, b.py * sx - 34) + 'px';
    });
    svg.addEventListener('pointerleave', () => { tip.hidden = true; });
  }
  function gbars(box, rows, keys) {
    if (!box) return;
    rows = rows.filter(r => keys.some(([k]) => ok(r[k])));
    if (!rows.length) { box.innerHTML = ''; return; }
    const W = Math.max(box.clientWidth || 0, 300), H = 200, m = {t: 10, r: 8, b: 22, l: 46};
    const vals = [].concat(...rows.map(r => keys.map(([k]) => +r[k] || 0)));
    let y0 = Math.min(0, ...vals), y1 = Math.max(0, ...vals); if (y0 === y1) y1 = 1;
    const st = niceStep(y1 - y0, 4); y0 = Math.floor(y0 / st) * st; y1 = Math.ceil(y1 / st) * st;
    const Y = v => H - m.b - (v - y0) / (y1 - y0) * (H - m.t - m.b), bw = (W - m.l - m.r) / rows.length, inner = bw * 0.75 / keys.length;
    let g = '';
    for (let v = y0; v <= y1 + st / 2; v += st) { const yy = Y(v).toFixed(1);
      g += `<line x1="${m.l}" x2="${W - m.r}" y1="${yy}" y2="${yy}" stroke="var(--line)"/><text x="${m.l - 6}" y="${yy}" dy="0.32em" text-anchor="end">${+v.toFixed(6)}</text>`; }
    rows.forEach((r, i) => { const cx = m.l + bw * i + bw * 0.125;
      keys.forEach(([k, lab], j) => { const v = +r[k] || 0, hh = Math.abs(Y(v) - Y(0));
        g += `<rect x="${(cx + j * inner).toFixed(1)}" y="${Y(Math.max(0, v)).toFixed(1)}" width="${(inner * 0.9).toFixed(1)}" height="${Math.max(0.5, hh).toFixed(1)}" fill="${PAL[j]}" rx="2"><title>${E(r.period)} · ${E(lab)}: ₹${num(v)} Cr</title></rect>`; });
      g += `<text x="${(m.l + bw * i + bw / 2).toFixed(1)}" y="${H - m.b + 15}" text-anchor="middle">${E(r.period)}</text>`; });
    box.innerHTML = `<svg viewBox="0 0 ${W} ${H}" role="img" aria-label="Bar chart of revenue, EBITDA and PAT by period">${g}</svg>`;
  }

  /* ── layout ── */
  function build() {
    $('tab-sme').innerHTML = `
<div class="card"><div style="display:flex;flex-wrap:wrap;gap:8px;justify-content:space-between;align-items:center"><div class="sm mut" id="smeStat">loading the SME IPO radar…</div><button id="smeCheck" class="small" type="button">Check for new research</button></div>
<p class="hl" id="smeHl" style="margin-top:8px">—</p><div class="sm" style="margin-top:4px"><span id="smeTop"></span><span class="mut">NSE Emerge &amp; BSE SME · open now, opening within 14 days, or listed in the last 7 days · tap an IPO for its deep dive</span></div><div id="smeWarn"></div></div>
<div class="banner sm">Research for your own decision, not financial advice. Grey market premium (GMP) is an unofficial, unregulated price that is easy to push up, and SME shares often trade thinly after listing. Scores and 3-year scenarios are analyst estimates, not company guidance. Display only: the bot never applies for or trades SME IPOs.</div>
<div class="grid" id="smeKpi"></div>
<div class="card"><h2>SME Brain — listing-day calls</h2><p class="sm" id="smeTake" style="margin:0 0 8px">—</p><div class="tw" id="smePicks"></div>
<div class="sm mut" style="margin-top:8px">Four models compete: the grey market price, a learner that finds what GMP misses (subscription mix, lead manager record, sector theme, issue size, promoter selling, valuation, SME heat), a memory of the most similar past listings, and pattern bands. The blend gives more weight to whichever has been right lately, and it grades its own calls after each listing. These calls are about the listing-day price; the verdict below is about the business.</div></div>
<div class="card"><h2>All IPOs ranked</h2><div class="tw" id="smeRank"></div><div class="sm mut" style="margin-top:8px">Score = average of six analyst scores (10 is best; for manipulation risk 10 means lowest risk). Minimum investment = 2 lots at the upper price, the SME retail minimum.</div></div>
<div class="two"><div class="card"><h2>Scorecard by factor</h2><div class="tw" id="smeScore"></div></div>
<div class="card"><h2>Grey market premium — % of upper price</h2><div id="smeGmp"></div></div></div>
<div class="card"><h2>After listing — price &amp; market cap</h2><div class="tw" id="smeTrack"></div><div id="smeTrackChart" style="margin-top:10px"></div><div class="sm mut" style="margin-top:6px">Updated each trading day after the NSE close. Change is against the upper issue price; market cap = latest close × shares after the IPO.</div></div>
<div class="card" id="smeDeep"><h2>Deep dive</h2><div class="btns pick" id="smePick" role="group" aria-label="Choose an IPO"></div><div id="smeDD" style="margin-top:12px"></div></div>
<div class="two"><div class="card"><h2>How well the brain predicts</h2><div class="sm mut" style="margin-bottom:6px">Leave-one-out and walk-forward tests: each past listing is predicted by a model that never saw it.</div><div class="tw" id="smeReport"></div>
<h2 style="margin-top:16px">What it has learned</h2><div class="sm mut" style="margin-bottom:6px">Points added to (or taken from) the GMP-implied listing gain when a factor is one typical step above average.</div><div class="bars" id="smeWeights"></div></div>
<div class="card"><h2>Model league — who has been most accurate</h2><div class="tw" id="smeLeague"></div><div class="sm mut" style="margin-top:6px">Weight = share of the final call each model gets now (more accurate lately → more weight).</div>
<h2 style="margin-top:16px">Learning curve — average error as listings accumulate</h2><div class="lg"><span><i style="background:${PAL[0]}"></i>SME Brain</span><span><i style="background:${PAL[1]}"></i>GMP alone</span></div><div class="sch" id="smeCurve"></div></div></div>
<div class="two"><div class="card"><h2>Patterns from past listings</h2><div class="tw" id="smePat"></div><div class="sm mut" style="margin-top:6px">Drift = change from the listing-day close to now.</div></div>
<div class="card"><h2>Its calls, graded after listing</h2><div class="tw" id="smeGraded"></div></div></div>
<div class="card"><details id="smeTrainBox"><summary class="sm">What the brain learned from — past SME listings, sector themes and market inputs</summary><div id="smeTrain" style="margin-top:10px"></div></details></div>
<div class="card sm mut"><b>How to read this tab.</b> APPLY (listing gain): fundamentals weak or fair, but demand looks strong enough for a listing pop. APPLY (long term): sound fundamentals at a fair price. NEUTRAL: balanced, depends on subscription and anchor quality. AVOID: the risks outweigh the likely gain. QIB = institutions, NII = high-net-worth investors, Retail = up to 2 lots; very high NII with low QIB is a classic sign of funded, short-term demand. SME openings are capped at +90% and floored at −20% of the issue price. Each deep dive lists its sources; where aggregator sites disagreed, both figures are given.</div>`;
    $('tab-sme').addEventListener('click', onClick);
    $('smeTrainBox').addEventListener('toggle', () => { if ($('smeTrainBox').open) safe(renderTrain); });
    S.built = true;
  }
  function onClick(e) {
    const b = e.target.closest('[data-sipo]');
    if (b && !e.target.closest('a')) {
      S.sel = b.dataset.sipo; safe(renderPicker); safe(renderDD);
      if (b.tagName === 'TR') $('smeDeep').scrollIntoView({behavior: 'smooth', block: 'start'});
      return;
    }
    if (e.target.closest('#smeCheck')) check();
  }
  async function check() {
    const b = $('smeCheck'); b.disabled = true;
    try { const r = await fetch('/api/sme/refresh', {method: 'POST', credentials: 'same-origin'}); $('smeStat').textContent = (await r.json()).msg; }
    catch (e) { $('smeStat').textContent = 'Could not check right now.'; }
    b.disabled = false; setTimeout(load, 2500);
  }

  /* ── data ── */
  async function load() {
    clearTimeout(S.timer);
    try {
      const r = await fetch('/api/sme', {credentials: 'same-origin', cache: 'no-store'});
      if (!r.ok) throw new Error('HTTP ' + r.status);
      const j = await r.json(), key = [j.asOf, j.updatedAt, j.fetchedAt, j.source].join('|');
      S.meta = j;
      if (key !== S.key || !S.d) { S.key = key; S.d = j.data || {}; compute(); renderAll(); } else safe(renderStatus);
    } catch (e) {
      if ($('smeStat')) $('smeStat').textContent = 'SME radar not reachable — retrying in a minute';
      if (!$('tab-sme').hidden) S.timer = setTimeout(load, 60000);
      return;
    }
    if (!$('tab-sme').hidden) S.timer = setTimeout(load, 5 * 60000);
  }
  function compute() {
    const d = S.d || {}, ipos = (d.ipos || []).filter(x => x && x.ipo);
    S.ipos = ipos; S.order = ipos.map(x => x.ipo); S.by = Object.fromEntries(ipos.map(x => [x.ipo, x]));
    if (!S.sel || !S.by[S.sel]) S.sel = S.order[0] || null;
    S.out = null; S.err = '';
    try { if (!window.SMEBrain) throw new Error('brain script missing'); S.out = window.SMEBrain.run(JSON.parse(JSON.stringify(d))); }
    catch (e) { S.err = 'The SME Brain could not run on this data (' + ((e && e.message) || e) + '). The research below is unaffected.'; }
    const F = ['fundamentals', 'valuation', 'management', 'growth', 'sentiment', 'manipulationRisk'];
    S.ranked = ipos.map(r => { const v = F.map(k => r[k]).filter(ok).map(Number);
      return {ipo: r.ipo, overall: v.length ? Math.round(v.reduce((a, b) => a + b, 0) / v.length * 10) / 10 : null}; })
      .sort((a, b) => (b.overall ?? -1) - (a.overall ?? -1)).map((r, i) => Object.assign(r, {rank: i + 1}));
    S.rk = Object.fromEntries(S.ranked.map(r => [r.ipo, r]));
    const tr = (d.tracking || []).filter(t => S.by[t.ipo] && ok(t.close) && ok(t.open) && dt(t.date) && ok(S.by[t.ipo].priceHigh));
    const r2 = v => Math.round(v * 100) / 100;
    S.track = ipos.map(ip => {
      const rows = tr.filter(t => t.ipo === ip.ipo).sort((a, b) => a.date < b.date ? -1 : 1); if (!rows.length) return null;
      const f = rows[0], l = rows[rows.length - 1];
      return {ipo: ip.ipo, name: ip.name, listedOn: f.date, listingPrice: f.open, listingGainPct: r2((f.open / ip.priceHigh - 1) * 100), lastPrice: l.close, asOf: l.date,
        chgVsIssuePct: r2((l.close / ip.priceHigh - 1) * 100), mcapIssueCr: ip.mcapCr, mcapNowCr: ok(ip.sharesCr) ? r2(l.close * ip.sharesCr) : null,
        mcapChgCr: ok(ip.sharesCr) && ok(ip.mcapCr) ? r2(l.close * ip.sharesCr - ip.mcapCr) : null};
    }).filter(Boolean);
    S.trackBy = Object.fromEntries(S.track.map(t => [t.ipo, t]));
    S.trackSeries = tr.map(t => ({ipo: t.ipo, date: t.date, close: t.close, pct: Math.round((t.close / S.by[t.ipo].priceHigh - 1) * 1000) / 10}));
    S.gmpTrend = (d.gmp || []).filter(g => S.by[g.ipo] && ok(g.gmp) && dt(g.date) && ok(S.by[g.ipo].priceHigh))
      .map(g => ({ipo: g.ipo, date: g.date, gmp: g.gmp, pct: Math.round(g.gmp / S.by[g.ipo].priceHigh * 1000) / 10}));
    S.trainDone = false;
  }

  /* ── rendering ── */
  function renderAll() {
    [renderStatus, renderKpi, renderPicks, renderRank, renderScore, renderGmp, renderTrack, renderPicker, renderDD, renderBrain].forEach(safe);
    if ($('smeTrainBox').open) safe(renderTrain);
  }
  function renderStatus() {
    const m = S.meta || {}, src = {GitHub: 'daily research file', 'saved copy': 'last saved research file', 'bundled copy': 'copy shipped with the bot'}[m.source] || m.source || '—';
    $('smeStat').innerHTML = `Research of <b>${dayY(m.asOf)}</b> (after the NSE close) · ${E(src)} · checked ${E(ago(m.checkedAt))} · new research Mon–Fri evenings (about 7 PM IST)` +
      (m.error ? ` · <span class="neg">${E(m.error)}</span>` : '');
    const a = dt(m.asOf), age = a ? (Date.now() - a.getTime()) / 864e5 : null;
    $('smeWarn').innerHTML = age != null && age > 4.5 ? `<div class="banner sm" style="margin-top:8px">This research is ${Math.floor(age)} days old — the daily update may have stopped. Statuses, GMP and subscription below are as of ${day(m.asOf)}.</div>` : '';
    const cnt = v => S.ipos.filter(x => String(x.verdict || '').startsWith(v)).length, top = S.ranked[0];
    $('smeHl').textContent = !S.ipos.length ? 'No SME IPOs open, opening soon or just listed in this research.' :
      `${S.ipos.length} SME IPOs on the radar: ${cnt('APPLY')} apply, ${cnt('NEUTRAL')} neutral, ${cnt('AVOID')} avoid`;
    $('smeTop').textContent = top && ok(top.overall) ? `Highest overall score: ${S.by[top.ipo].name}, ${top.overall.toFixed(1)}/10. ` : '';
  }
  function renderKpi() {
    const mk = Object.fromEntries(((S.d || {}).market || []).map(m => [m.key, m.value])), rep = S.out ? Object.fromEntries(S.out.report.map(r => [r.metric, r.value])) : {};
    const t = String(mk.today || ''), n = {open: 0, soon: 0, wait: 0, listed: 0};
    S.ipos.forEach(x => { if (S.trackBy[x.ipo]) n.listed++; else if (String(x.open || '') > t) n.soon++; else if (String(x.close || '') >= t) n.open++; else n.wait++; });
    const k = (l, v, s, c) => `<div class="card kpi"><div class="s">${l}</div><div class="v ${c || ''}">${v}</div><div class="s">${s}</div></div>`;
    const bm = rep['Brain error, last 40 listings (pts)'], gm = rep['GMP error, last 40 listings (pts)'], heat = rep['SME market heat now: last 10 listings (%)'];
    $('smeKpi').innerHTML =
      k('IPOs on the radar', S.ipos.length, `${n.open} open · ${n.soon} opening soon · ${n.wait} awaiting listing · ${n.listed} listed`) +
      k('Brain vs GMP, last 40 listings', ok(bm) && ok(gm) ? `${num(bm, 1)} vs ${num(gm, 1)}` : '—', 'average miss on the listing-day price, in points (lower is better)', ok(bm) && ok(gm) ? (bm < gm ? 'pos' : 'neg') : '') +
      k('SME market heat', sg(heat), `average listing gain of the last 10 SME listings · all history ${sg(rep['Average SME listing gain in history (%)'])}`, cl(heat)) +
      k('India mood (World Brain)', ok(mk.indiaMood) ? sg(mk.indiaMood * 100, '', 0) : '—', `−100 gloomy · +100 upbeat · India VIX ${ok(mk.indiaVix) ? num(mk.indiaVix) : '—'}`, cl(mk.indiaMood)) +
      k('Listings learned from', E(rep['Listings learned from'] ?? '—'), 'SME IPOs since April 2026 — grows as new ones list');
  }
  function renderPicks() {
    if (!S.out) { $('smeTake').textContent = ''; $('smePicks').innerHTML = `<div class="banner sm">${E(S.err || 'The SME Brain is loading…')}</div>`; return; }
    const rep = Object.fromEntries(S.out.report.map(r => [r.metric, r.value])), mb = rep['Brain error, last 40 listings (pts)'], mg = rep['GMP error, last 40 listings (pts)'];
    $('smeTake').textContent = `Learned from ${rep['Listings learned from']} SME listings. Over the last 40 it missed by ${mb} points on average vs ${mg} for GMP alone, and called the direction right ` +
      `${rep['Brain direction right (gain > 2%)']}% of the time vs ${rep['GMP direction right (gain > 2%)']}% for GMP. ` +
      (mb < mg ? 'It is currently ahead of the grey market.' : 'It has not beaten the grey market yet, so it stays close to GMP.');
    $('smePicks').innerHTML = table([['IPO'], ['Brain call'], ['Confidence'], ['Expected listing', 1], ['GMP implies', 1], ['Likely range (80%)', 1], ['Chance above issue', 1], ['Chance ≤ −10%', 1], ['₹ on 2 lots', 1], ['Drift after listing', 1], ['After listing'], ['Why']],
      S.out.picks.map(r => `<tr data-sipo="${E(r.ipo)}">${td(`<b>${E(r.name)}</b>`)}${td(pill(r.suggestion))}${td(E(r.confidence))}${td(sg(r.expectedListingPct), 1, cl(r.expectedListingPct))}${td(sg(r.gmpPct), 1)}` +
        `${td(sg(r.rangeLowPct) + ' to ' + sg(r.rangeHighPct), 1)}${td(E(r.pAboveIssue) + '%', 1)}${td(E(r.pNearFloor) + '%', 1)}${td(rs(r.expectedRupees2Lots), 1, cl(r.expectedRupees2Lots))}` +
        `${td(sg(r.afterListingDriftPct), 1, cl(r.afterListingDriftPct))}${td(E(r.holdAdvice))}${td(`<span class="sm">${E(r.why)}</span>`, 0, 'wrap why')}</tr>`), 'No IPOs on the radar.');
  }
  function renderRank() {
    $('smeRank').innerHTML = table([['#'], ['IPO'], ['Status'], ['Listing'], ['Price (₹)', 1], ['Min. invest', 1], ['Issue (₹ Cr)', 1], ['GMP (₹)', 1], ['GMP %', 1], ['Subscribed', 1], ['P/E post', 1], ['Debt/Equity', 1], ['Score', 1], ['Verdict']],
      S.ranked.map(rk => { const x = S.by[rk.ipo];
        return `<tr data-sipo="${E(x.ipo)}">${td(rk.rank)}${td(`<b>${E(x.name)}</b>`)}${td(E(x.status))}${td(day(x.listing))}${td(x.priceLow === x.priceHigh ? E(x.priceHigh) : E(x.priceLow) + '–' + E(x.priceHigh), 1)}` +
          `${td(rs(x.minRetail), 1)}${td(num(x.issueCr), 1)}${td(ok(x.gmp) ? E(x.gmp) : '—', 1)}${td(ok(x.gmpPct) ? num(x.gmpPct, 1) + '%' : '—', 1)}${td(ok(x.subTotal) ? num(x.subTotal) + 'x' : 'not open', 1)}` +
          `${td(ok(x.pePost) ? num(x.pePost, 1) + 'x' : '—', 1)}${td(ok(x.debtEquity) ? num(x.debtEquity) + 'x' : '—', 1)}${td(sb(rk.overall, 1), 1)}${td(pill(x.verdict))}</tr>`; }), 'No IPOs on the radar.');
  }
  function renderScore() {
    const F = [['fundamentals', 'Fundamentals'], ['valuation', 'Valuation'], ['management', 'Management'], ['growth', 'Growth'], ['sentiment', 'Sentiment'], ['manipulationRisk', 'Manipulation risk']];
    $('smeScore').innerHTML = table([['IPO']].concat(F.map(f => [f[1], 1])), S.ipos.map(x => `<tr data-sipo="${E(x.ipo)}">${td(E(x.name))}${F.map(f => td(sb(x[f[0]]), 1)).join('')}</tr>`), 'No IPOs on the radar.');
  }
  function renderGmp() {
    const by = {}; S.gmpTrend.forEach(g => (by[g.ipo] = by[g.ipo] || []).push(g));
    const series = S.order.filter(id => by[id]).map(id => ({name: S.by[id].name, color: color(id),
      pts: by[id].map(g => ({x: dt(g.date).getTime(), y: g.pct, t: `${S.by[id].name} · ${day(g.date)}: ${g.pct}% (₹${g.gmp})`}))}));
    $('smeGmp').innerHTML = legend(series) + '<div class="sch"></div><div class="sm mut" style="margin-top:6px">Daily reading, mainly from investorgain. GMP is unofficial and can be manipulated.</div>';
    line($('smeGmp').querySelector('.sch'), series, {fmt: v => v + '%', zero: true, aria: 'GMP as a percent of the upper price, by day, for each IPO', empty: 'No GMP readings yet.'});
  }
  function renderTrack() {
    if (!S.track.length) {
      const next = S.ipos.slice().sort((a, b) => String(a.listing) < String(b.listing) ? -1 : 1)[0];
      $('smeTrack').innerHTML = `<div class="sm mut">${next ? `None listed yet. ${E(next.name)} lists first, on ${day(next.listing)}; its prices appear here after that day's close.` : 'No IPOs on the radar.'}</div>`;
      $('smeTrackChart').innerHTML = ''; return;
    }
    $('smeTrack').innerHTML = table([['IPO'], ['Listed'], ['Listing open (₹)', 1], ['Listing gain', 1], ['Latest close (₹)', 1], ['As of'], ['vs issue', 1], ['M cap at issue (₹ Cr)', 1], ['M cap now (₹ Cr)', 1], ['M cap change (₹ Cr)', 1]],
      S.track.map(r => `<tr data-sipo="${E(r.ipo)}">${td(`<b>${E(r.name)}</b>`)}${td(day(r.listedOn))}${td(num(r.listingPrice), 1)}${td(pc2(r.listingGainPct), 1, cl(r.listingGainPct))}${td(num(r.lastPrice), 1)}` +
        `${td(day(r.asOf))}${td(pc2(r.chgVsIssuePct), 1, cl(r.chgVsIssuePct))}${td(num(r.mcapIssueCr), 1)}${td(num(r.mcapNowCr), 1)}${td((r.mcapChgCr > 0 ? '+' : '') + num(r.mcapChgCr), 1, cl(r.mcapChgCr))}</tr>`));
    const by = {}; S.trackSeries.forEach(t => (by[t.ipo] = by[t.ipo] || []).push(t));
    const series = S.order.filter(id => by[id]).map(id => ({name: S.by[id].name, color: color(id),
      pts: by[id].map(t => ({x: dt(t.date).getTime(), y: t.pct, t: `${S.by[id].name} · ${day(t.date)}: ₹${t.close} (${t.pct > 0 ? '+' : ''}${t.pct}% vs issue)`}))}));
    $('smeTrackChart').innerHTML = '<b class="sm">Close vs issue price since listing</b>' + legend(series) + '<div class="sch"></div>';
    line($('smeTrackChart').querySelector('.sch'), series, {fmt: v => v + '%', zero: true, aria: 'Daily close of each listed IPO as a percent change from its issue price', empty: 'The chart starts once a listed IPO has two trading days of prices.'});
  }
  function renderPicker() {
    $('smePick').innerHTML = S.order.map(id => `<button type="button" class="small" data-sipo="${E(id)}" aria-pressed="${id === S.sel}">${E(S.by[id].name)}</button>`).join('') ||
      '<span class="sm mut">No IPOs on the radar.</span>';
  }
  function renderDD() {
    const id = S.sel, x = S.by[id], d = S.d || {};
    if (!x) { $('smeDD').innerHTML = ''; return; }
    const of = k => (d[k] || []).filter(r => r && r.ipo === id);
    const prof = Object.fromEntries(of('profile').map(r => [r.key, r.text]));
    const P = k => prof[k] ? `<p class="txt">${E(prof[k])}</p>` : '<p class="txt mut">Not found.</p>';
    const L = kind => of('lists').filter(r => r.kind === kind).sort((a, b) => a.n - b.n).map(r => `<li>${E(r.text)}</li>`).join('') || '<li class="mut">None listed.</li>';
    const facts = arr => `<div class="facts">${arr.map(([k, v]) => `<div><span class="k">${E(k)}</span><span class="v">${v}</span></div>`).join('')}</div>`;
    const card = (title, body) => `<div class="card in"><h3>${title}</h3>${body}</div>`;
    const rk = S.rk[id] || {}, pk = S.out ? S.out.picks.find(p => p.ipo === id) : null, t = S.trackBy[id];
    let h = `<div class="card in"><div style="display:flex;flex-wrap:wrap;gap:10px 16px;align-items:center"><div><div class="big">${E(x.name)}</div><div class="sm mut">${E(x.exchange)} · ${E(x.sector)} · ${E(x.status)}</div></div>` +
      `${pill(x.verdict)}<span class="sm mut">Overall score ${sb(rk.overall, 1)} / 10 · rank ${rk.rank ?? '—'} of ${S.ranked.length}</span></div>` +
      `<div class="two" style="margin-top:10px"><div><h3>Why</h3><ol>${L('reason')}</ol></div><div><h3>Key risks</h3><ul class="l">${L('risk')}</ul></div></div></div>`;
    if (pk) {
      const cs = S.out.contribs.filter(c => c.ipo === id).sort((a, b) => Math.abs(b.pts) - Math.abs(a.pts)), an = S.out.analogs.filter(a => a.ipo === id);
      h += card('Brain view', `<p class="txt">${pill(pk.suggestion)} Expected listing <b class="${cl(pk.expectedListingPct)}">${sg(pk.expectedListingPct)}</b> (GMP alone ${sg(pk.gmpPct)}; market mood, VIX, analyst score and red flags adjust ${sg(pk.adjustPct, ' pts')}). ` +
        `Likely range ${sg(pk.rangeLowPct)} to ${sg(pk.rangeHighPct)} · ${E(pk.pAboveIssue)}% chance above issue · ${E(pk.pNearFloor)}% chance of opening at −10% or lower. Theme: ${E(pk.theme)}. ` +
        `Lead manager record ${sg(pk.lmRecordPct)} average listing gain over ${E(pk.lmIssues)} past issues. ${E(pk.why)}</p>` +
        `<div class="bars" style="margin-top:8px">${bars(cs.map(c => [c.factor, c.pts]))}</div><div class="sm mut">Bars: points each factor adds to or takes from the GMP-implied gain for this IPO.</div>` +
        `<h3 style="margin-top:12px">Closest look-alike listings</h3><div class="tw">${table([['Past listing'], ['Listed'], ['GMP %', 1], ['Subscribed', 1], ['Listing open', 1], ['Now vs issue', 1], ['Similarity', 1]],
          an.map(a => `<tr>${td(E(a.name))}${td(dayY(a.listed))}${td(ok(a.gmpPct) ? num(a.gmpPct, 1) : '—', 1)}${td(ok(a.subTotal) ? num(a.subTotal, 1) + 'x' : '—', 1)}${td(sg(a.listingOpenPct), 1, cl(a.listingOpenPct))}${td(sg(a.returnNowPct), 1, cl(a.returnNowPct))}${td(E(a.similarity) + '%', 1)}</tr>`), 'No look-alikes yet.')}</div>`);
    }
    h += card('After listing', t ? facts([['Listing open', '₹' + num(t.listingPrice)], ['Listing gain', `<span class="${cl(t.listingGainPct)}">${pc2(t.listingGainPct)}</span>`], [`Latest close (${day(t.asOf)})`, '₹' + num(t.lastPrice)],
      ['vs issue price', `<span class="${cl(t.chgVsIssuePct)}">${pc2(t.chgVsIssuePct)}</span>`], ['M cap now', '₹' + num(t.mcapNowCr) + ' Cr'], ['M cap change', '₹' + num(t.mcapChgCr) + ' Cr']]) :
      `<p class="sm mut">Not listed yet. Lists on ${day(x.listing)}; daily price and market cap appear here after that.</p>`);
    h += card('Issue details', facts([['Exchange', E(x.exchange)], ['Opens', day(x.open)], ['Closes', day(x.close)], ['Allotment', day(x.allotment)], ['Listing', day(x.listing)],
      ['Price band (₹)', x.priceLow === x.priceHigh ? E(x.priceHigh) + ' (fixed)' : E(x.priceLow) + '–' + E(x.priceHigh)], ['Lot size', ok(x.lot) ? Number(x.lot).toLocaleString('en-IN') + ' shares' : '—'],
      ['Min. invest (2 lots)', rs(x.minRetail)], ['Issue size', '₹' + num(x.issueCr) + ' Cr'], ['Fresh issue', '₹' + num(x.freshCr) + ' Cr'], ['Offer for sale', '₹' + num(x.ofsCr) + ' Cr'],
      ['Lead manager', E(x.leadManager)], ['Market maker', E(x.marketMaker)], ['Registrar', E(x.registrar)], ['GMP', ok(x.gmp) ? '₹' + E(x.gmp) : '—'], ['GMP sources', E(x.gmpAlt)],
      ['Subscription', ok(x.subTotal) ? num(x.subTotal) + 'x' : 'Not open yet'], ['As of', E(x.subAsOf)], ['Promoters pre-issue', ok(x.promoterPre) ? num(x.promoterPre) + '%' : '—'], ['Promoters post-issue', ok(x.promoterPost) ? num(x.promoterPost) + '%' : '—']]));
    h += `<div class="g3">${card('Business', P('business'))}${card('Customers &amp; concentration', P('customers'))}${card('Moat', P('moat'))}</div>`;
    const fin = of('financials').map(r => Object.assign({}, r, {em: ok(r.revenueCr) && +r.revenueCr ? r.ebitdaCr / r.revenueCr * 100 : null, pm: ok(r.revenueCr) && +r.revenueCr ? r.patCr / r.revenueCr * 100 : null}));
    h += card('Financials (₹ Cr)', `<div class="lg"><span><i style="background:${PAL[0]}"></i>Revenue</span><span><i style="background:${PAL[1]}"></i>EBITDA</span><span><i style="background:${PAL[2]}"></i>PAT</span></div><div class="sch" id="smeFin"></div>` +
      `<div class="tw">${table([['Period'], ['Revenue', 1], ['EBITDA', 1], ['PAT', 1], ['EBITDA %', 1], ['PAT %', 1], ['Net worth', 1], ['Borrowings', 1], ['Op. cash flow', 1]],
        fin.map(r => `<tr>${td(E(r.period))}${td(num(r.revenueCr), 1)}${td(num(r.ebitdaCr), 1)}${td(num(r.patCr), 1)}${td(ok(r.em) ? num(r.em, 1) + '%' : '—', 1)}${td(ok(r.pm) ? num(r.pm, 1) + '%' : '—', 1)}` +
          `${td(num(r.netWorthCr), 1)}${td(num(r.borrowingsCr), 1)}${td(num(r.cfoCr), 1, cl(r.cfoCr))}</tr>`), 'Not found.')}</div><p class="txt"><b>Profit jump before IPO? </b>${E(prof.profitJump || 'Not found.')}</p>`);
    h += `<div class="two">${card('Debt', P('debt'))}${card('Valuation &amp; peers', facts([['Market cap (post)', '₹' + num(x.mcapCr) + ' Cr'], ['P/E post-issue', ok(x.pePost) ? num(x.pePost, 1) + 'x' : '—'], ['Peer P/E', E(x.pePeer)],
      ['Debt/Equity', ok(x.debtEquity) ? num(x.debtEquity) + 'x' : '—'], ['ROE', ok(x.roe) ? num(x.roe) + '%' : '—'], ['ROCE', ok(x.roce) ? num(x.roce) + '%' : '—']]) + P('market'))}</div>`;
    h += `<div class="g3">${card('Promoters &amp; management', P('management'))}${card('Related parties &amp; auditor', P('relatedParty'))}${card('Legal cases', P('legal'))}</div>`;
    const obj = of('objects').filter(o => ok(o.cr)).sort((a, b) => b.cr - a.cr), mo = Math.max(1e-9, ...obj.map(o => +o.cr));
    h += card('Where the IPO money goes (₹ Cr)', obj.length ? `<div class="bars rel">${obj.map(o => `<div class="r"><span>${E(o.use)}</span><div class="tr"><i style="left:0;width:${o.cr / mo * 100}%;background:${/OFS/.test(o.use || '') ? 'var(--mut)' : 'var(--b)'}"></i></div><span class="v">₹${num(o.cr)} Cr</span></div>`).join('')}</div>` : '<p class="sm mut">Not found.</p>');
    h += card('Industry &amp; future demand', P('industry'));
    h += card('3-year outlook (to FY29, analyst estimates)', `<div class="scen"><div class="bull"><b>Bull case</b>${P('bull')}</div><div class="base"><b>Base case</b>${P('base')}</div><div class="bear"><b>Bear case</b>${P('bear')}</div></div>`);
    const sub = of('subscription'), gm = of('gmp').filter(g => ok(g.gmp) && dt(g.date)).sort((a, b) => a.date < b.date ? -1 : 1);
    h += `<div class="two">${card('Subscription (times)', P('reservation') + `<div class="tw">${table([['Day'], ['QIB', 1], ['NII', 1], ['Retail', 1], ['Total', 1]],
        sub.map(r => `<tr>${td(E(r.day))}${td(num(r.qib) + 'x', 1)}${td(num(r.nii) + 'x', 1)}${td(num(r.retail) + 'x', 1)}${td('<b>' + num(r.total) + 'x</b>', 1)}</tr>`), "Bidding hasn't started yet.")}</div>`)}` +
      `${card('GMP history (₹)', `<div class="sch" id="smeDdGmp"></div><p class="sm mut">Latest: ${E(x.gmpAlt || '—')}. GMP is unofficial and can be manipulated.</p>`)}</div>`;
    const lt = of('leadTrack'), pc1 = v => ok(v) ? (v > 0 ? '+' : v < 0 ? '−' : '') + Math.abs(v).toFixed(1) + '%' : 'not found';
    h += card('Lead manager track record', `<p class="sm mut">${E(x.leadManager)}</p><div class="tw">${table([['Past SME IPO'], ['Listing-day gain', 1], ['Return now', 1]],
      lt.map(r => `<tr>${td(E(r.issue))}${td(pc1(r.listingGainPct), 1, cl(r.listingGainPct))}${td(pc1(r.currentReturnPct), 1, cl(r.currentReturnPct))}</tr>`), 'No past SME IPOs by this lead manager found.')}</div>`);
    h += card('Manipulation &amp; red flags', `<ul class="l flag">${L('flag')}</ul>`);
    const links = of('links');
    h += card('Sources', links.length ? `<ul class="l">${links.map(r => `<li>${isUrl(r.url) ? `<a href="${E(r.url)}" target="_blank" rel="noopener noreferrer">${E(r.label || r.url)}</a>` : E(r.label)}</li>`).join('')}</ul>` : '<p class="sm mut">None listed.</p>');
    $('smeDD').innerHTML = h;
    gbars($('smeFin'), fin, [['revenueCr', 'Revenue'], ['ebitdaCr', 'EBITDA'], ['patCr', 'PAT']]);
    line($('smeDdGmp'), gm.length ? [{name: x.name, color: PAL[0], pts: gm.map(g => ({x: dt(g.date).getTime(), y: +g.gmp, t: `${day(g.date)}: ₹${g.gmp}`}))}] : [],
      {fmt: v => '₹' + v, zero: true, h: 170, aria: 'GMP in rupees by day', empty: 'Fewer than two GMP readings so far.'});
  }
  function renderBrain() {
    const o = S.out, none = '<div class="sm mut">' + E(S.err || 'Waiting for the SME Brain…') + '</div>';
    if (!o) { ['smeReport', 'smeWeights', 'smeLeague', 'smeCurve', 'smePat', 'smeGraded'].forEach(i => { $(i).innerHTML = none; }); return; }
    $('smeReport').innerHTML = table([['Measure'], ['Value', 1]], o.report.map(r => `<tr>${td(E(r.metric))}${td(E(r.value), 1)}</tr>`));
    $('smeWeights').innerHTML = bars(o.weights.map(w => [w.factor, w.effectPts]));
    const best = Math.min(...o.league.map(r => ok(r.maeRecent) ? r.maeRecent : Infinity));
    $('smeLeague').innerHTML = table([['Model'], ['Avg error, all (pts)', 1], ['Avg error, last 40', 1], ['Direction right', 1], ['Weight now', 1]],
      o.league.map(r => `<tr${r.key === 'brain' ? ' style="font-weight:600"' : ''}>${td(E(r.model) + (r.maeRecent === best ? ' <span class="star">★ best lately</span>' : ''))}${td(num(r.maeAll, 1), 1)}${td(num(r.maeRecent, 1), 1)}${td(E(r.directionPct) + '%', 1)}${td(E(r.weightPct) + '%', 1)}</tr>`));
    const w = o.walk;
    line($('smeCurve'), w.length > 1 ? [
      {name: 'SME Brain', color: PAL[0], pts: w.map((r, i) => ({x: i + 1, y: r.brainMae, t: `${r.name} (${day(r.date)}): actual ${sg(r.actual)}, brain ${sg(r.brain)}, GMP ${sg(r.gmp)} · avg error ${r.brainMae} vs ${r.gmpMae}`}))},
      {name: 'GMP alone', color: PAL[1], pts: w.map((r, i) => ({x: i + 1, y: r.gmpMae, t: `${r.name} (${day(r.date)}): GMP-only avg error ${r.gmpMae}`}))}] : [],
      {xfmt: v => w[Math.round(v) - 1] ? w[Math.round(v) - 1].trainedOn : '', xlab: 'listings learned from', zero: true, aria: 'Running average error of the SME Brain and of GMP alone', empty: 'Needs at least 21 past listings.'});
    $('smePat').innerHTML = table([['Situation'], ['Listings', 1], ['Avg listing gain', 1], ['Listed above issue', 1], ['Opened ≤ −10%', 1], ['Avg drift after', 1]],
      o.patterns.map(r => `<tr>${td(E(r.pattern))}${td(E(r.listings), 1)}${td(sg(r.avgListingPct), 1, cl(r.avgListingPct))}${td(E(r.aboveIssuePct) + '%', 1)}${td(E(r.nearFloorPct) + '%', 1)}${td(sg(r.avgDriftPct), 1, cl(r.avgDriftPct))}</tr>`));
    $('smeGraded').innerHTML = table([['IPO'], ['Called on'], ['Call'], ['Predicted', 1], ['GMP said', 1], ['Actual', 1], ['Brain error', 1], ['GMP error', 1], ['Call right?']],
      o.graded.slice().sort((a, b) => String(a.madeOn) < String(b.madeOn) ? 1 : -1).slice(0, 60).map(r => `<tr>${td(E(r.name))}${td(day(r.madeOn))}${td(pill(r.suggestion))}${td(sg(r.expectedListingPct), 1)}${td(sg(r.gmpPct), 1)}` +
        `${td(r.actualListingPct == null ? 'awaiting listing' : sg(r.actualListingPct), 1, cl(r.actualListingPct))}${td(r.brainErrorPts == null ? '—' : num(r.brainErrorPts, 1), 1)}${td(r.gmpErrorPts == null ? '—' : num(r.gmpErrorPts, 1), 1)}` +
        `${td(r.callRight == null ? 'pending' : r.callRight ? '✓ yes' : '✗ no')}</tr>`), 'No calls frozen yet.');
  }
  function renderTrain() {
    if (S.trainDone) return; S.trainDone = true;
    const d = S.d || {}, f2 = (v, u) => ok(v) ? num(v) + (u || '') : '—';
    const tr = (d.training || []).slice().sort((a, b) => String(a.listingDate) < String(b.listingDate) ? 1 : -1);
    $('smeTrain').innerHTML = `<b class="sm">${tr.length} past SME listings</b><div class="tw" style="max-height:420px;overflow:auto">${table([['Listing'], ['Listed'], ['Sector'], ['Lead manager'], ['Final GMP %', 1], ['Subscribed', 1], ['QIB', 1], ['NII', 1], ['Listing open %', 1], ['Now %', 1]],
      tr.map(r => `<tr>${td(E(r.name))}${td(dayY(r.listingDate))}${td(E(r.sector))}${td(E(r.leadManager))}${td(f2(r.finalGmpPct), 1)}${td(f2(r.subTotal, 'x'), 1)}${td(f2(r.subQib, 'x'), 1)}${td(f2(r.subNii, 'x'), 1)}` +
        `${td(sg(r.listingOpenPct), 1, cl(r.listingOpenPct))}${td(sg(r.returnNowPct), 1, cl(r.returnNowPct))}</tr>`))}</div>` +
      `<b class="sm" style="display:block;margin-top:12px">Sector theme tailwinds (−1 to 1)</b><div class="tw">${table([['Theme'], ['Tailwind', 1], ['Reasoning']],
        (d.themes || []).map(r => `<tr>${td(E(r.theme))}${td(sg(r.score, '', 2), 1, cl(r.score))}${td(`<span class="sm">${E(r.why)}</span>`, 0, 'wrap')}</tr>`))}</div>` +
      `<b class="sm" style="display:block;margin-top:12px">Market inputs</b><div class="tw">${table([['Input'], ['Value', 1], ['Source']],
        (d.market || []).map(r => `<tr>${td(E(r.key))}${td(E(r.value), 1)}${td(`<span class="sm">${E(r.src)}</span>`, 0, 'wrap')}</tr>`))}</div>` +
      '<p class="sm mut">SME openings are capped at +90% and floored at −20% of the issue price, so predictions stay inside that band. Market mood, India VIX, the analyst score and red flags are small fixed adjustments until there is enough history to learn them.</p>';
  }

  function open() { if (!S.built) build(); load(); }
  window.SME = {open, load};
})();
