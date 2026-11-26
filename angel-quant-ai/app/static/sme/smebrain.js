/* SME Brain v2 — self-improving SME IPO engine (listing day + after listing).
   Runs in the dashboard (window.SMEBrain) and from the command line: node smebrain.js data.json > out.json
   data.json = {ipos, subscription, gmp, leadTrack, tracking, training, themes, market, calls, lists, params?}

   How it thinks
   1. Memory: every past SME listing in `training`, plus every radar IPO once it lists (its listing open comes from `tracking`).
      All signals for a listing use only information known before it (lead-manager record, SME heat), so tests are honest.
   2. A league of four models, each a different way of reading the market:
        GMP      — the grey market's own price (the crowd).
        Learner  — ridge regression on what GMP misses (subscription mix, lead manager, theme, size, OFS, P/E, heat), self-tuned.
        Memory   — the 9 most similar past listings ("look-alikes"); their median outcome.
        Patterns — average outcome of past listings in the same GMP band × demand band (with shrinkage).
   3. Self-improvement: every model is replayed walk-forward (trained only on earlier listings, then predicting the next).
      The final call blends the models by inverse squared walk-forward error, so whichever has been right lately gets more say.
      New listings change the memory, the weights, the blend and the error bands automatically.
   4. Experience it can't learn yet (small, visible, adjustable): India market mood and VIX, analyst score, red flags.
   5. After listing: a second learner estimates the drift from listing-day close to today, for hold-or-sell guidance.
   6. Risk: chances of listing above issue, of opening at or near the −20% floor, and of hitting the +90% cap, from
      walk-forward errors. Operator pattern: high GMP with thin real demand.
   Research tool, not financial advice. */
(function (root) {
  var VERSION = 'sme-brain v2';
  var FEATS = ['gmp', 'gmpFade', 'gmpZero', 'subLog', 'qibLog', 'niiLog', 'retailLog', 'hniTilt', 'sizeLog', 'ofs', 'pe', 'lm', 'theme', 'heat'];
  var NAMES = {
    gmp: 'Grey market premium', gmpFade: 'GMP fall from its peak', gmpZero: 'No grey market interest', subLog: 'Total subscription',
    qibLog: 'Institutional (QIB) demand', niiLog: 'HNI (NII) demand', retailLog: 'Retail demand', hniTilt: 'HNI demand vs institutions',
    sizeLog: 'Issue size', ofs: 'Promoters selling (OFS)', pe: 'Valuation (P/E)', lm: 'Lead manager record', theme: 'Sector theme tailwind', heat: 'SME market heat'
  };
  var SIM = ['gmp', 'subLog', 'qibLog', 'niiLog', 'retailLog', 'sizeLog', 'theme']; // what "similar" means for look-alikes
  var DEFAULTS = {
    lambdas: [1, 3, 10, 30, 100, 300], shrink: 3, floor: -20, cap: 90, k: 9,
    moodPts: 2.5, vixBase: 15, vixPts: 0.4, analystPts: 1.5, flagFree: 3, flagPts: 0.5, preSubGmpShare: 0.5,
    applyMinGain: 12, applyMinProb: 0.7, applyMinManip: 4, avoidMaxGain: 3, avoidMinProb: 0.55,
    longFund: 6, longVal: 6, longManip: 6, longMaxFlags: 4,
    exitBelowIssue: -15, bookAbove: 25, exitFromOpen: -10, holdMinVsIssue: -10, sellDrift: -5
  };
  var P = DEFAULTS, LAMBDA = 10;

  function lg(x) { return x == null || isNaN(x) ? null : Math.log10(1 + Math.max(0, +x)); }
  function clip(v, a, b) { return Math.max(a, Math.min(b, v)); }
  function mean(a) { return a.length ? a.reduce(function (s, v) { return s + v; }, 0) / a.length : null; }
  function median(a) { if (!a.length) return null; var s = a.slice().sort(function (x, y) { return x - y; }), m = s.length >> 1; return s.length % 2 ? s[m] : (s[m - 1] + s[m]) / 2; }
  function r1(v) { return v == null || isNaN(v) ? null : Math.round(v * 10) / 10; }
  function r2(v) { return v == null || isNaN(v) ? null : Math.round(v * 100) / 100; }
  function quant(a, q) { if (!a.length) return 0; var s = a.slice().sort(function (x, y) { return x - y; }); var i = (s.length - 1) * q, lo = Math.floor(i); return s[lo] + (s[Math.min(lo + 1, s.length - 1)] - s[lo]) * (i - lo); }
  function lmKey(s) { return (s || '').toLowerCase().replace(/\(.*?\)/g, '').replace(/[^a-z ;]/g, ' ').split(/[;]/)[0].split(/\s+/).filter(Boolean).slice(0, 2).join(' '); }
  function themeOf(sector, themes) {
    var s = (sector || '').toLowerCase();
    for (var i = 0; i < themes.length; i++) { var ks = String(themes[i].keywords).split('|'); for (var j = 0; j < ks.length; j++) if (ks[j] && s.indexOf(ks[j]) >= 0) return themes[i]; }
    return null;
  }
  function gmpBand(g) { return g == null ? 'unknown' : g <= 1 ? 'GMP ≈ 0' : g < 10 ? 'GMP 1–10%' : g < 30 ? 'GMP 10–30%' : g < 60 ? 'GMP 30–60%' : 'GMP 60%+'; }
  function demandBand(s) { return s == null ? 'unknown' : s < 5 ? 'demand < 5x' : s < 50 ? 'demand 5–50x' : s < 200 ? 'demand 50–200x' : 'demand 200x+'; }

  function solve(A, b) {
    var n = b.length, M = A.map(function (r, i) { return r.concat([b[i]]); });
    for (var c = 0; c < n; c++) {
      var p = c; for (var r = c + 1; r < n; r++) if (Math.abs(M[r][c]) > Math.abs(M[p][c])) p = r;
      var t = M[c]; M[c] = M[p]; M[p] = t; if (Math.abs(M[c][c]) < 1e-12) continue;
      for (var q = 0; q < n; q++) if (q !== c) { var f = M[q][c] / M[c][c]; for (var k = c; k <= n; k++) M[q][k] -= f * M[c][k]; }
    }
    return M.map(function (r, i) { return Math.abs(r[i]) < 1e-12 ? 0 : r[n] / r[i]; });
  }
  function stats(rows, feats) {
    var st = {}; feats.forEach(function (f) {
      var v = rows.map(function (r) { return r.x[f]; }).filter(function (x) { return x != null; });
      var m = mean(v) || 0, sd = Math.sqrt(mean(v.map(function (x) { return (x - m) * (x - m); })) || 0) || 1; st[f] = {m: m, sd: sd};
    }); return st;
  }
  function z(st, f, v) { return v == null ? 0 : (v - st[f].m) / st[f].sd; }
  function fit(rows, target, lam) {
    var use = rows.filter(function (r) { return r[target] != null; }), st = stats(use, FEATS);
    var ybar = mean(use.map(function (r) { return r[target]; })) || 0, n = FEATS.length, A = [], b = [];
    for (var i = 0; i < n; i++) { A.push(new Array(n).fill(0)); b.push(0); }
    use.forEach(function (r) { var zz = FEATS.map(function (f) { return z(st, f, r.x[f]); }), y = r[target] - ybar;
      for (var i = 0; i < n; i++) { b[i] += zz[i] * y; for (var j = 0; j < n; j++) A[i][j] += zz[i] * zz[j]; } });
    for (var d = 0; d < n; d++) A[d][d] += (lam == null ? LAMBDA : lam);
    return {st: st, ybar: ybar, w: solve(A, b), n: use.length};
  }
  function predict(m, x) { var c = {}, s = m.ybar; FEATS.forEach(function (f, i) { c[f] = m.w[i] * z(m.st, f, x[f]); s += c[f]; }); return {y: s, contrib: c}; }

  // the four models; each takes the past (rows with outcomes) and one listing
  var MODELS = {
    gmp: function (past, r) { return clip(r.gmpPct || 0, P.floor, P.cap); },
    learner: function (past, r, ctx) { var m = ctx.fitFor(past); return clip(clip(r.gmpPct || 0, P.floor, P.cap) + predict(m, r.x).y, P.floor, P.cap); },
    memory: function (past, r) { var a = analogs(past, r, P.k); return a.length ? clip(median(a.map(function (p) { return p.y; })), P.floor, P.cap) : clip(r.gmpPct || 0, P.floor, P.cap); },
    patterns: function (past, r) {
      var g = gmpBand(r.gmpPct), d = demandBand(r.subTotal), all = mean(past.map(function (p) { return p.y; })) || 0;
      var same = past.filter(function (p) { return gmpBand(p.gmpPct) === g && (r.subTotal == null || demandBand(p.subTotal) === d); }).map(function (p) { return p.y; });
      var gOnly = past.filter(function (p) { return gmpBand(p.gmpPct) === g; }).map(function (p) { return p.y; });
      var base = gOnly.length ? (gOnly.reduce(function (s, v) { return s + v; }, 0) + 3 * all) / (gOnly.length + 3) : all;
      return clip((same.reduce(function (s, v) { return s + v; }, 0) + 3 * base) / (same.length + 3), P.floor, P.cap);
    }
  };
  function analogs(past, r, k) {
    if (!past.length) return [];
    var st = stats(past, SIM);
    return past.map(function (p) {
      var d = 0, n = 0; SIM.forEach(function (f) { if (r.x[f] != null && p.x[f] != null) { var q = z(st, f, r.x[f]) - z(st, f, p.x[f]); d += (f === 'gmp' ? 2 : 1) * q * q; n += f === 'gmp' ? 2 : 1; } });
      return {p: p, d: n ? Math.sqrt(d / n) : 9};
    }).sort(function (a, b) { return a.d - b.d; }).slice(0, k).map(function (o) { return Object.assign({dist: o.d}, o.p); });
  }

  function featurize(rows, extraLm, themes) {
    rows.sort(function (a, b) { return a.date < b.date ? -1 : a.date > b.date ? 1 : 0; });
    var done = rows.filter(function (r) { return r.y != null; }), gm = mean(done.map(function (r) { return r.y; })) || 0;
    rows.forEach(function (r) {
      var before = done.filter(function (p) { return p.date < r.date; }), key = lmKey(r.lm);
      var past = before.filter(function (p) { return key && lmKey(p.lm) === key; }).map(function (p) { return p.y; }).concat(extraLm[r.id] || []);
      var prior = before.length ? mean(before.map(function (p) { return p.y; })) : gm;
      var th = themeOf(r.sector, themes), last = before.slice(-10).map(function (p) { return p.y; });
      r.themeName = th ? th.theme : 'Other'; r.lmN = past.length;
      r.x = {
        gmp: r.gmpPct, gmpFade: r.gmpPeakPct != null && r.gmpPct != null ? r.gmpPct - r.gmpPeakPct : 0, gmpZero: r.gmpPct != null && r.gmpPct <= 1 ? 1 : 0,
        subLog: lg(r.subTotal), qibLog: lg(r.subQib), niiLog: lg(r.subNii), retailLog: lg(r.subRetail),
        hniTilt: r.subNii != null && r.subQib != null ? lg(r.subNii) - lg(r.subQib) : null,
        sizeLog: r.issueSizeCr ? Math.log10(r.issueSizeCr) : null, ofs: r.ofsPct, pe: r.pe == null ? null : clip(r.pe, 0, 60),
        lm: (past.reduce(function (s, v) { return s + v; }, 0) + P.shrink * prior) / (past.length + P.shrink), theme: th ? +th.score : 0, heat: last.length >= 3 ? mean(last) : null
      };
    });
    return rows;
  }

  function run(d) {
    P = Object.assign({}, DEFAULTS, d.params || {});
    var ipos = d.ipos || [], subs = d.subscription || [], gmps = d.gmp || [], lt = d.leadTrack || [], tr = d.tracking || [], themes = d.themes || [];
    var mk = {}; (d.market || []).forEach(function (m) { mk[m.key] = m; }); var today = mk.today ? mk.today.value : '9999-12-31';
    var rows = (d.training || []).map(function (t, i) {
      return {id: 'h' + i, name: t.name, date: t.listingDate, gmpPct: t.finalGmpPct, gmpPeakPct: t.gmpPeakPct, subTotal: t.subTotal, subQib: t.subQib, subNii: t.subNii,
        subRetail: t.subRetail, issueSizeCr: t.issueSizeCr, ofsPct: t.ofsPct, pe: t.postIssuePe, lm: t.leadManager, sector: t.sector, y: t.listingOpenPct, yClose: t.listingClosePct,
        yNow: t.returnNowPct, days: Math.max(1, (new Date(today) - new Date(t.listingDate)) / 864e5), src: 'history'};
    });
    var extraLm = {};
    var live = ipos.map(function (ip) {
      var sr = subs.filter(function (s) { return s.ipo === ip.ipo; }), fin = sr.length ? sr[sr.length - 1] : null;
      var gr = gmps.filter(function (g) { return g.ipo === ip.ipo && g.date < ip.listing; });
      var peak = gr.length ? Math.max.apply(null, gr.map(function (g) { return g.gmp; })) : null;
      var t = tr.filter(function (x) { return x.ipo === ip.ipo; }).sort(function (a, b) { return a.date < b.date ? -1 : 1; });
      extraLm['l_' + ip.ipo] = lt.filter(function (x) { return x.ipo === ip.ipo && x.listingGainPct != null; }).map(function (x) { return x.listingGainPct; });
      return {id: 'l_' + ip.ipo, ipo: ip.ipo, name: ip.name, date: ip.listing, gmpPct: ip.gmpPct, gmpPeakPct: peak != null ? peak / ip.priceHigh * 100 : null,
        subTotal: fin ? fin.total : null, subQib: fin ? fin.qib : null, subNii: fin ? fin.nii : null, subRetail: fin ? fin.retail : null,
        subFinal: !!(fin && ip.close <= today && /final/i.test(fin.day)), issueSizeCr: ip.issueCr, ofsPct: ip.issueCr ? ip.ofsCr / ip.issueCr * 100 : 0, pe: ip.pePost,
        lm: ip.leadManager, sector: ip.sector, y: t.length ? (t[0].open / ip.priceHigh - 1) * 100 : null, yClose: t.length ? (t[0].close / ip.priceHigh - 1) * 100 : null,
        yNow: t.length ? (t[t.length - 1].close / ip.priceHigh - 1) * 100 : null, days: t.length ? Math.max(1, (new Date(t[t.length - 1].date) - new Date(t[0].date)) / 864e5) : null,
        src: 'radar', ip: ip, track: t};
    });
    // subscription that is still running says little about the final number: until it is final, models ignore it
    live.forEach(function (r) { r.subNow = r.subTotal; if (!r.subFinal && r.y == null) { r.subTotal = r.subQib = r.subNii = r.subRetail = null; } });
    var all = featurize(rows.concat(live), extraLm, themes), learn = all.filter(function (r) { return r.y != null; });
    learn.forEach(function (r) {
      r.resid = r.y - clip(r.gmpPct || 0, P.floor, P.cap);
      r.drift = r.yNow != null && r.yClose != null ? r.yNow - r.yClose : null;
    });

    // Self-tuning of the learner (leave-one-out over all listings)
    var tune = P.lambdas.map(function (l) {
      var e = learn.map(function (r, i) { var m = fit(learn.filter(function (_, j) { return j !== i; }), 'resid', l); return Math.abs(r.y - clip(clip(r.gmpPct || 0, P.floor, P.cap) + predict(m, r.x).y, P.floor, P.cap)); });
      return {lambda: l, maePts: r2(mean(e))};
    });
    LAMBDA = tune.slice().sort(function (a, b) { return a.maePts - b.maePts; })[0].lambda;

    // Walk-forward league: each model predicts each listing using only earlier listings
    var memo = {}, ctx = {fitFor: function (past) { var k = past.length; return memo[k] || (memo[k] = fit(past, 'resid')); }};
    var names = Object.keys(MODELS), wf = [], err = {}; names.forEach(function (n) { err[n] = []; });
    var blendErr = [], blendRes = [];
    learn.forEach(function (r) {
      var past = learn.filter(function (p) { return p.date < r.date; });
      if (past.length < 20) return;
      var preds = {}; names.forEach(function (n) { preds[n] = MODELS[n](past, r, ctx); });
      // blend weights from errors so far (inverse squared MAE, causal)
      var w = {}, tot = 0; names.forEach(function (n) { var m = err[n].length >= 5 ? mean(err[n]) : 10; w[n] = 1 / (m * m); tot += w[n]; });
      var b = 0; names.forEach(function (n) { b += preds[n] * w[n] / tot; });
      names.forEach(function (n) { err[n].push(Math.abs(r.y - preds[n])); });
      blendErr.push(Math.abs(r.y - b)); blendRes.push(r.y - b);
      wf.push({date: r.date, name: r.name, actual: r2(r.y), gmp: r2(preds.gmp), learner: r2(preds.learner), memory: r2(preds.memory), patterns: r2(preds.patterns), brain: r2(b),
        brainMae: r2(mean(blendErr)), gmpMae: r2(mean(err.gmp)), trainedOn: past.length});
    });
    var recent = function (a) { return mean(a.slice(-40)); };
    var wNow = {}, totNow = 0; names.forEach(function (n) { var m = recent(err[n]) || 10; wNow[n] = 1 / (m * m); totNow += wNow[n]; });
    var league = names.map(function (n) {
      return {model: {gmp: 'GMP (crowd price)', learner: 'Learner (what GMP misses)', memory: 'Memory (look-alike listings)', patterns: 'Patterns (GMP × demand bands)'}[n], key: n,
        maeAll: r1(mean(err[n])), maeRecent: r1(recent(err[n])), directionPct: Math.round(err[n].length ? 100 * wf.filter(function (x) { return (x[n] > 2) === (x.actual > 2); }).length / wf.length : 0),
        weightPct: Math.round(100 * wNow[n] / totNow)};
    }).concat([{model: 'SME Brain (blend)', key: 'brain', maeAll: r1(mean(blendErr)), maeRecent: r1(recent(blendErr)),
      directionPct: Math.round(100 * wf.filter(function (x) { return (x.brain > 2) === (x.actual > 2); }).length / (wf.length || 1)), weightPct: 100}]);

    var model = fit(learn, 'resid');
    var hold = learn.filter(function (r) { return r.drift != null; }).length >= 20 ? (function () {
      var hr = learn.filter(function (r) { return r.drift != null; }).map(function (r) { return Object.assign({}, r, {x: Object.assign({}, r.x, {heat: r.y})}); });
      return fit(hr, 'drift', 100);
    })() : null;
    var resPool = blendRes.slice(-80).length >= 20 ? blendRes.slice(-80) : blendRes;

    var mood = mk.indiaMood ? +mk.indiaMood.value : 0, vix = mk.indiaVix ? +mk.indiaVix.value : 15;
    var analogRows = [], contribs = [];
    var picks = live.map(function (r) {
      var ip = r.ip, past = learn.filter(function (p) { return p.id !== r.id && (r.y == null || p.date < r.date); });
      var preds = {}; names.forEach(function (n) { preds[n] = MODELS[n](past, r, ctx); });
      var blended = 0; names.forEach(function (n) { blended += preds[n] * wNow[n] / totNow; });
      var gmpB = preds.gmp;
      if (!r.subFinal) blended = (1 - P.preSubGmpShare) * blended + P.preSubGmpShare * gmpB;
      var analyst = mean([ip.fundamentals, ip.valuation, ip.management, ip.growth, ip.sentiment, ip.manipulationRisk]);
      var flags = (d.lists || []).filter(function (l) { return l.ipo === ip.ipo && l.kind === 'flag'; }).length;
      var adjSum = P.moodPts * mood - P.vixPts * clip(vix - P.vixBase, -5, 15) + P.analystPts * (analyst - 5) - P.flagPts * Math.max(0, flags - P.flagFree);
      var finalP = clip(blended + adjSum, P.floor, P.cap), n = resPool.length || 1;
      var p0 = resPool.filter(function (e) { return finalP + e > 0; }).length / n, p10 = resPool.filter(function (e) { return finalP + e > 10; }).length / n;
      var pFloor = resPool.filter(function (e) { return finalP + e <= -10; }).length / n, pCap = resPool.filter(function (e) { return finalP + e >= P.cap - 5; }).length / n;
      var lo = clip(finalP + quant(resPool, 0.1), P.floor, P.cap), hi = clip(finalP + quant(resPool, 0.9), P.floor, P.cap);
      var drift = hold ? predict(hold, Object.assign({}, r.x, {heat: finalP})).y : null;
      var an = analogs(past, r, P.k);
      an.forEach(function (a, i) { analogRows.push({ipo: r.ipo, rank: i + 1, name: a.name, listed: a.date, gmpPct: r1(a.gmpPct), subTotal: r1(a.subTotal), listingOpenPct: r1(a.y), returnNowPct: r1(a.yNow), similarity: Math.round(100 / (1 + a.dist))}); });
      var operator = r.gmpPct != null && r.gmpPct >= 15 && r.subTotal != null && r.subTotal < 5;
      var lowCircuit = (r.gmpPct == null || r.gmpPct <= 1) && (r.subTotal == null || r.subTotal < 3);
      var listed = r.y != null, last = r.track.length ? r.track[r.track.length - 1] : null;
      var longOK = ip.fundamentals >= P.longFund && ip.manipulationRisk >= P.longManip && ip.valuation >= P.longVal && flags <= P.longMaxFlags;
      var sug, why = [];
      if (listed) {
        var chg = (last.close / ip.priceHigh - 1) * 100, fromOpen = (last.close / r.track[0].open - 1) * 100;
        if (chg < P.exitBelowIssue && (drift == null || drift < 0)) { sug = 'EXIT'; why.push('Trading ' + r1(chg) + '% below issue and listings like this kept drifting lower.'); }
        else if (chg > P.bookAbove && !longOK) { sug = 'BOOK PROFIT'; why.push('Up ' + r1(chg) + '% on issue while the business score is weak — lock in gains.'); }
        else if (longOK && chg > P.holdMinVsIssue) { sug = 'HOLD'; why.push('Fundamentals and governance pass the long-term bar.'); }
        else if (fromOpen < P.exitFromOpen) { sug = 'EXIT'; why.push('Down ' + r1(-fromOpen) + '% from the listing open — momentum has turned.'); }
        else { sug = 'HOLD (watch)'; why.push('No exit trigger yet; review if it closes below the issue price.'); }
      } else if (longOK && finalP >= 0) { sug = 'APPLY (long term)'; why.push('Passes fundamentals, valuation and manipulation-risk bars.'); }
      else if (finalP >= P.applyMinGain && p0 >= P.applyMinProb && ip.manipulationRisk >= P.applyMinManip) { sug = 'APPLY (listing gain)'; why.push('Expected listing gain ' + r1(finalP) + '% with ' + Math.round(p0 * 100) + '% chance above issue.'); }
      else if (finalP < P.avoidMaxGain || p0 < P.avoidMinProb) { sug = 'AVOID'; why.push('Expected listing gain only ' + r1(finalP) + '%, chance above issue ' + Math.round(p0 * 100) + '%.'); }
      else { sug = 'NEUTRAL'; why.push(r.subFinal ? 'A modest gain is likely but small for a ₹' + Math.round(ip.minRetail / 1000) / 100 + ' lakh ticket.' : 'Gain likely but small for the risk; decide after final subscription.'); }
      if (!r.subFinal && !listed) why.push('Provisional: subscription not final, so the call leans on GMP.');
      if (an.length) { var ups = an.filter(function (a) { return a.y > 0; }).length; why.push(ups + ' of its ' + an.length + ' closest look-alikes listed above issue (median ' + r1(median(an.map(function (a) { return a.y; }))) + '%).'); }
      if (operator) why.push('Operator pattern: high GMP with thin real demand — pops like this have often faded after listing.');
      if (lowCircuit) why.push('Low-circuit risk: no grey market interest and weak demand — past listings like this often opened flat or at the −20% floor.');
      if (r.x.gmpFade != null && r.x.gmpFade < -10) why.push('GMP has fallen ' + r1(-r.x.gmpFade) + ' points from its peak.');
      var holdAdvice = drift == null ? '—' : drift <= P.sellDrift ? 'Sell on listing day' : drift >= 5 ? 'Hold after listing' : 'Neutral after listing';
      var pr = predict(model, r.x);
      FEATS.forEach(function (f) { contribs.push({ipo: r.ipo, factor: NAMES[f], key: f, pts: r2(pr.contrib[f])}); });
      var conf = listed ? 'Graded' : !r.subFinal ? 'Low' : Math.abs(finalP - gmpB) < 10 && hi - lo < 40 ? 'High' : 'Medium';
      return {ipo: ip.ipo, name: ip.name, suggestion: sug, confidence: conf, expectedListingPct: r1(finalP), brainPct: r1(blended), gmpPct: r1(gmpB),
        learnerPct: r1(preds.learner), memoryPct: r1(preds.memory), patternsPct: r1(preds.patterns), adjustPct: r1(adjSum),
        pAboveIssue: Math.round(p0 * 100), pAbove10: Math.round(p10 * 100), pNearFloor: Math.round(pFloor * 100), pNearCap: Math.round(pCap * 100),
        rangeLowPct: r1(lo), rangeHighPct: r1(hi), expectedRupees2Lots: Math.round(ip.minRetail * finalP / 100), afterListingDriftPct: r1(drift), holdAdvice: holdAdvice,
        operatorPattern: operator, lowCircuitRisk: lowCircuit, theme: r.themeName, themeScore: r.x.theme, lmRecordPct: r1(r.x.lm), lmIssues: r.lmN, smeHeatPct: r1(r.x.heat),
        subFinal: r.subFinal, listed: listed, actualListingPct: r1(r.y), why: why.join(' ')};
    });

    // Patterns the data shows (pattern memory, plain words)
    var patterns = [];
    var bandsG = ['GMP ≈ 0', 'GMP 1–10%', 'GMP 10–30%', 'GMP 30–60%', 'GMP 60%+'];
    bandsG.forEach(function (g) {
      var s = learn.filter(function (r) { return gmpBand(r.gmpPct) === g; }); if (!s.length) return;
      patterns.push({pattern: g, listings: s.length, avgListingPct: r1(mean(s.map(function (r) { return r.y; }))), aboveIssuePct: Math.round(100 * s.filter(function (r) { return r.y > 0; }).length / s.length),
        nearFloorPct: Math.round(100 * s.filter(function (r) { return r.y <= -10; }).length / s.length), avgDriftPct: r1(mean(s.filter(function (r) { return r.drift != null; }).map(function (r) { return r.drift; })))});
    });
    [['Operator pattern (GMP ≥ 15%, demand < 5x)', function (r) { return r.gmpPct >= 15 && r.subTotal < 5; }],
     ['Strong demand (200x+)', function (r) { return r.subTotal >= 200; }],
     ['Weak demand (< 3x) and GMP ≈ 0', function (r) { return (r.gmpPct || 0) <= 1 && r.subTotal < 3; }],
     ['HNI-heavy (NII > 3× QIB)', function (r) { return r.subNii != null && r.subQib != null && r.subNii > 3 * r.subQib; }],
     ['Promoters sell ≥ 15% (OFS)', function (r) { return r.ofsPct >= 15; }],
     ['GMP fell ≥ 10 pts from peak', function (r) { return r.gmpPeakPct != null && r.gmpPct != null && r.gmpPct - r.gmpPeakPct <= -10; }],
     ['Hit +90% cap at open', function (r) { return r.y >= 89.9; }]].forEach(function (pp) {
      var s = learn.filter(pp[1]); if (!s.length) return;
      patterns.push({pattern: pp[0], listings: s.length, avgListingPct: r1(mean(s.map(function (r) { return r.y; }))), aboveIssuePct: Math.round(100 * s.filter(function (r) { return r.y > 0; }).length / s.length),
        nearFloorPct: Math.round(100 * s.filter(function (r) { return r.y <= -10; }).length / s.length), avgDriftPct: r1(mean(s.filter(function (r) { return r.drift != null; }).map(function (r) { return r.drift; })))});
    });

    var weights = FEATS.map(function (f, i) { return {key: f, factor: NAMES[f], effectPts: r2(model.w[i]), typical: r2(model.st[f].m), spread: r2(model.st[f].sd)}; })
      .sort(function (a, b) { return Math.abs(b.effectPts) - Math.abs(a.effectPts); });
    var graded = (d.calls || []).map(function (c) {
      // an IPO retired from the radar into `training` keeps its result on its frozen calls (c.actualListingPct, c.name)
      var p = picks.find(function (x) { return x.ipo === c.ipo; }), a = p && p.actualListingPct != null ? p.actualListingPct : c.actualListingPct != null ? c.actualListingPct : null;
      var ok = a == null ? null : /AVOID/.test(c.suggestion) ? a <= 5 : /APPLY/.test(c.suggestion) ? a > 0 : Math.abs(a - c.expectedListingPct) <= 10;
      return {ipo: c.ipo, name: p ? p.name : c.name || c.ipo, madeOn: c.madeOn, suggestion: c.suggestion, expectedListingPct: c.expectedListingPct, gmpPct: c.gmpPct,
        actualListingPct: a, brainErrorPts: a == null ? null : r1(Math.abs(a - c.expectedListingPct)), gmpErrorPts: a == null ? null : r1(Math.abs(a - c.gmpPct)), callRight: ok};
    });
    var bl = league[league.length - 1], gl = league[0];
    var report = [
      {metric: 'Listings learned from', value: learn.length},
      {metric: 'Brain average error (walk-forward, pts)', value: bl.maeAll},
      {metric: 'GMP-only average error (pts)', value: gl.maeAll},
      {metric: 'Brain error, last 40 listings (pts)', value: bl.maeRecent},
      {metric: 'GMP error, last 40 listings (pts)', value: gl.maeRecent},
      {metric: 'Brain direction right (gain > 2%)', value: bl.directionPct},
      {metric: 'GMP direction right (gain > 2%)', value: gl.directionPct},
      {metric: 'Regularisation chosen by self-tuning (λ)', value: LAMBDA},
      {metric: 'Average SME listing gain in history (%)', value: r1(mean(learn.map(function (r) { return r.y; })))},
      {metric: 'SME market heat now: last 10 listings (%)', value: r1(mean(learn.slice(-10).map(function (r) { return r.y; })))}
    ];
    return {version: VERSION, tune: tune, league: league, picks: picks, contribs: contribs, analogs: analogRows, patterns: patterns, weights: weights, walk: wf, report: report, graded: graded};
  }

  var api = {run: run, VERSION: VERSION, FEATS: FEATS, NAMES: NAMES, DEFAULTS: DEFAULTS};
  if (typeof module !== 'undefined' && module.exports) {
    module.exports = api;
    if (require.main === module) { var fs = require('fs'); process.stdout.write(JSON.stringify(run(JSON.parse(fs.readFileSync(process.argv[2], 'utf8'))), null, 1)); }
  } else root.SMEBrain = api;
})(typeof window !== 'undefined' ? window : this);
