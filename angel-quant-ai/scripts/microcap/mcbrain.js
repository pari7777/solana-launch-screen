/* Microcap Growth Brain v1 — scores Indian listed companies under ₹200 Cr for growth potential and
   projects 1-year and 3-year bear/base/bull prices. Research only, not financial advice.
   Same file runs in the browser (window.MCB) and in Node (module.exports). 250 settings, all editable. */
(function (root) {
  'use strict';
  var ok = function (v) { return typeof v === 'number' && isFinite(v); };
  var clamp = function (v, a, b) { return Math.max(a, Math.min(b, v)); };

  /* ── 30 measured parameters. Each gets 5 settings: filter min, filter max, "good at", "bad at", weight ── */
  var METRICS = [
    // key, label, group, unit, good, bad, weight, filterMin, filterMax, value(s)
    ['mcap', 'Market cap', 'value', '₹ Cr', 30, 200, 1, null, null, function (s) { return s.mcapCr; }],
    ['pe', 'P/E', 'value', 'x', 8, 40, 2, null, null, function (s) { return ok(s.pe) && s.pe > 0 ? s.pe : null; }],
    ['pb', 'Price / book', 'value', 'x', 1, 8, 1, null, null, function (s) { return ok(s.price) && ok(s.bookValue) && s.bookValue > 0 ? s.price / s.bookValue : null; }],
    ['ey', 'Earnings yield', 'value', '%', 12, 2, 0, null, null, function (s) { return ok(s.pe) && s.pe > 0 ? 100 / s.pe : null; }],
    ['peg', 'PEG (P/E ÷ 3-yr profit growth)', 'value', 'x', 0.5, 2.5, 2, null, null, function (s) { return ok(s.pe) && s.pe > 0 && ok(s.profitGrowth3yPct) && s.profitGrowth3yPct > 0 ? s.pe / Math.min(s.profitGrowth3yPct, 100) : null; }],
    ['div', 'Dividend yield', 'value', '%', 2, 0, 0.5, null, null, function (s) { return s.divYieldPct; }],
    ['roce', 'ROCE', 'quality', '%', 30, 8, 3, null, null, function (s) { return s.roce; }],
    ['roe', 'ROE', 'quality', '%', 25, 8, 2, null, null, function (s) { return s.roe; }],
    ['opm', 'Operating margin', 'quality', '%', 20, 5, 1, null, null, function (s) { return s.opmPct; }],
    ['npm', 'Net margin', 'quality', '%', 12, 2, 1, null, null, function (s) { return ok(s.patTtmCr) && ok(s.salesTtmCr) && s.salesTtmCr > 0 ? s.patTtmCr / s.salesTtmCr * 100 : null; }],
    ['sg3', 'Sales growth 3 yr', 'growth', '%/yr', 30, 5, 2, null, null, function (s) { return s.salesGrowth3yPct; }],
    ['sgt', 'Sales growth last 12 m', 'growth', '%', 30, 0, 2, null, null, function (s) { return s.salesGrowthTtmPct; }],
    ['pg3', 'Profit growth 3 yr', 'growth', '%/yr', 35, 5, 2, null, null, function (s) { return s.profitGrowth3yPct; }],
    ['pgt', 'Profit growth last 12 m', 'growth', '%', 35, 0, 1.5, null, null, function (s) { return s.profitGrowthTtmPct; }],
    ['qs', 'Latest quarter/half sales vs year ago', 'growth', '%', 30, -5, 1.5, null, null, function (s) { return s.qSalesYoYPct; }],
    ['qp', 'Latest quarter/half profit vs year ago', 'growth', '%', 30, -10, 1, null, null, function (s) { return s.qProfitYoYPct; }],
    ['de', 'Debt / equity', 'strength', 'x', 0.1, 1.5, 2, null, null, function (s) { return s.debtEquity; }],
    ['cash', 'Cash conversion (3-yr CFO ÷ PAT)', 'strength', '%', 80, 0, 3, null, null, function (s) { return ok(s.cfo3yCr) && ok(s.pat3yCr) && s.pat3yCr > 0 ? s.cfo3yCr / s.pat3yCr * 100 : null; }],
    ['dd', 'Debtor days', 'strength', 'days', 45, 180, 1.5, null, null, function (s) { return s.debtorDays; }],
    ['wc', 'Working-capital days', 'strength', 'days', 40, 180, 1, null, null, function (s) { return s.wcDays; }],
    ['sales', 'Sales last 12 m (size)', 'strength', '₹ Cr', 100, 5, 0.5, null, null, function (s) { return s.salesTtmCr; }],
    ['prom', 'Promoter holding', 'ownership', '%', 65, 30, 1.5, null, null, function (s) { return s.promoterPct; }],
    ['promc', 'Promoter change in 1 yr', 'ownership', 'pts', 1, -5, 1.5, null, null, function (s) { return s.promoterChgPts; }],
    ['pledge', 'Promoter pledge', 'ownership', '%', 0, 20, 2, null, null, function (s) { return s.pledgePct; }],
    ['inst', 'FII + DII holding', 'ownership', '%', 10, 0, 0.5, null, null, function (s) { return ok(s.fiiPct) || ok(s.diiPct) ? (s.fiiPct || 0) + (s.diiPct || 0) : null; }],
    ['holders', 'Shareholder count change 1 yr', 'ownership', '%', 20, -20, 0.5, null, null, function (s) { return s.shareholdersChgPct; }],
    ['r1y', 'Price return 1 yr', 'momentum', '%', 30, -40, 1, null, null, function (s) { return s.ret1yPct; }],
    ['offhi', 'Below 52-week high', 'momentum', '%', 10, 60, 1, null, null, function (s) { return ok(s.high52) && ok(s.price) && s.high52 > 0 ? (s.high52 - s.price) / s.high52 * 100 : null; }],
    ['offlo', 'Above 52-week low', 'momentum', '%', 40, 0, 0.5, null, null, function (s) { return ok(s.low52) && ok(s.price) && s.low52 > 0 ? (s.price - s.low52) / s.low52 * 100 : null; }],
    ['flags', 'Red flags found', 'safety', 'count', 0, 7, 3, null, null, function (s) { return (s.flags || []).length; }]
  ];
  var GROUPS = { quality: 'Quality', growth: 'Growth', value: 'Value', strength: 'Financial strength', ownership: 'Ownership', momentum: 'Price trend', safety: 'Safety' };

  /* ── settings schema: [id, section, label, type, default, help] ── */
  var S = [];
  function add(id, sec, label, type, def, help, extra) { S.push(Object.assign({ id: id, sec: sec, label: label, type: type, def: def, help: help || '' }, extra || {})); }
  METRICS.forEach(function (m) {
    var sec = 'Parameter: ' + m[1];
    add('m_' + m[0] + '_min', sec, m[1] + ' — show only if at least', 'num', m[7], 'Empty = no lower limit (' + m[3] + ')');
    add('m_' + m[0] + '_max', sec, m[1] + ' — show only if at most', 'num', m[8], 'Empty = no upper limit (' + m[3] + ')');
    add('m_' + m[0] + '_good', sec, m[1] + ' — full marks at', 'num', m[4], 'Value that earns full points (' + m[3] + ')');
    add('m_' + m[0] + '_bad', sec, m[1] + ' — zero marks at', 'num', m[5], 'Value that earns no points (' + m[3] + ')');
    add('m_' + m[0] + '_w', sec, m[1] + ' — weight inside ' + GROUPS[m[2]], 'num', m[6], '0 = ignore this parameter', { min: 0, max: 10, step: 0.5 });
  });
  [['quality', 25], ['growth', 25], ['value', 15], ['strength', 15], ['ownership', 10], ['momentum', 5], ['safety', 5]].forEach(function (g) {
    add('g_' + g[0], 'Score weights', GROUPS[g[0]] + ' weight in total score', 'num', g[1], 'Relative weight (they are scaled to 100)', { min: 0, max: 100, step: 1 });
  });
  [['gp_growth', 'Growth record', 30], ['gp_quality', 'Return on capital (ROCE)', 20], ['gp_runway', 'Room to grow (small size)', 15], ['gp_accel', 'Growth speeding up', 10], ['gp_cash', 'Profits turning into cash', 10], ['gp_value', 'Price still reasonable', 10], ['gp_owner', 'Promoter commitment', 5], ['gp_margin', 'Healthy margins', 5]].forEach(function (g) {
    add(g[0], 'Growth potential score', g[1] + ' weight', 'num', g[2], 'Weights for the separate Growth Potential score (0–100)', { min: 0, max: 100, step: 1 });
  });
  [['p_years', 'Long horizon (years)', 3, 1, 5, 1], ['p_blend', 'Weight of profit growth vs sales growth', 0.5, 0, 1, 0.05], ['p_maxg', 'Highest yearly growth allowed (%)', 25, 5, 80, 1], ['p_ming', 'Lowest yearly growth allowed (%)', -15, -50, 0, 1], ['p_fade', 'Growth fade each year (0.25 = 25%)', 0.25, 0, 0.6, 0.05], ['p_qw', 'Weight of the latest quarter/half', 0.25, 0, 1, 0.05], ['p_peg', 'Fair P/E per 1% growth (PEG)', 0.8, 0.3, 2.5, 0.1], ['p_pefloor', 'Lowest fair P/E', 6, 2, 20, 1], ['p_pecap', 'Highest fair P/E', 22, 10, 80, 1], ['p_peup', 'P/E may rise at most (0.25 = 25%)', 0.25, 0, 1.5, 0.05], ['p_pedown', 'P/E may fall at most (0.4 = 40%)', 0.4, 0, 0.9, 0.05], ['p_conv1', 'Share of the P/E move reached in 1 year', 0.5, 0, 1, 0.05], ['p_bearg', 'Bear case: growth cut (0.6 = 60% lower)', 0.6, 0, 1.5, 0.05], ['p_bullg', 'Bull case: growth boost (0.4 = 40% higher)', 0.4, 0, 2, 0.05], ['p_bearpe', 'Bear case: P/E cut', 0.3, 0, 0.9, 0.05], ['p_bullpe', 'Bull case: P/E boost', 0.2, 0, 1.5, 0.05], ['p_cashpen', 'Growth cut when profits are not cash (0.3 = 30%)', 0.3, 0, 1, 0.05], ['p_dilute', 'Expected share dilution per year (%)', 2, 0, 20, 0.5]].forEach(function (p) {
    add(p[0], 'Future price model', p[1], 'num', p[2], '', { min: p[3], max: p[4], step: p[5] });
  });
  add('p_useq', 'Future price model', 'Use latest quarter/half growth', 'bool', true, 'Blends the newest results into the growth estimate');
  add('p_div', 'Future price model', 'Add dividends to the return', 'bool', true, '');
  add('p_flagpen', 'Future price model', 'Fair P/E cut per red flag (0.05 = 5%)', 'num', 0.05, 'Red flags make the market pay less for each rupee of profit', { min: 0, max: 0.2, step: 0.01 });
  [['c_sscore', 'STRONG GROWTH: minimum total score', 60], ['c_sgp', 'STRONG GROWTH: minimum growth potential', 60], ['c_sup', 'STRONG GROWTH: minimum 3-yr base return (%)', 40], ['c_spe', 'STRONG GROWTH: highest P/E', 35], ['c_sroce', 'STRONG GROWTH: lowest ROCE (%)', 15], ['c_sde', 'STRONG GROWTH: highest debt/equity', 1], ['c_sprom', 'STRONG GROWTH: lowest promoter holding (%)', 40], ['c_sflags', 'STRONG GROWTH: most red flags allowed', 3], ['c_wscore', 'WATCH: minimum total score', 45], ['c_avoid', 'AVOID: total score below', 32]].forEach(function (c) {
    add(c[0], 'Call rules', c[1], 'num', c[2], '');
  });
  add('c_scash', 'Call rules', 'STRONG GROWTH needs positive 3-yr operating cash flow', 'bool', true, '');
  add('c_sprofit', 'Call rules', 'STRONG GROWTH needs positive 3-yr profit growth', 'bool', true, '');
  add('r_surv', 'Safety rules', 'Exchange surveillance (ASM/GSM) = AVOID', 'bool', true, '');
  add('r_pledge', 'Safety rules', 'Pledge above this % = AVOID', 'num', 25, '');
  add('r_loss', 'Safety rules', 'Loss-making (no P/E) = AVOID', 'bool', true, '');
  add('r_negcash', 'Safety rules', 'Negative 3-yr cash flow caps the call at WATCH', 'bool', true, '');
  add('r_de', 'Safety rules', 'Debt/equity above this = AVOID', 'num', 2.5, '');
  add('r_prom', 'Safety rules', 'Promoter holding below this % = AVOID', 'num', 20, '');
  add('r_promcap', 'Safety rules', 'Promoter holding below this % caps at WATCH', 'num', 35, '');
  add('r_promsell', 'Safety rules', 'Promoter stake falling more than this (pts) = AVOID', 'num', 10, '');
  add('r_sales', 'Safety rules', 'Sales below ₹ Cr = AVOID (shell risk)', 'num', 5, '');
  add('r_pe', 'Safety rules', 'P/E above this = AVOID', 'num', 80, '');
  add('r_mcap', 'Safety rules', 'Market cap below ₹ Cr = AVOID', 'num', 5, '');
  add('r_flags', 'Safety rules', 'This many red flags or more = AVOID', 'num', 7, '');
  add('r_dd', 'Safety rules', 'Debtor days above this = AVOID', 'num', 300, '');
  add('r_run', 'Safety rules', '1-yr price rise above this % = AVOID (pump risk)', 'num', 400, '');
  add('r_missing', 'Safety rules', 'Missing more than this many parameters = AVOID', 'num', 12, '');
  add('r_crash', 'Safety rules', 'More than this % below 52-wk high adds a warning', 'num', 70, '');
  add('u_maxmcap', 'Which companies', 'Largest market cap (₹ Cr)', 'num', 50, 'The page opens on Below ₹50 Cr; the bracket buttons change this');
  add('u_minmcap', 'Which companies', 'Smallest market cap (₹ Cr)', 'num', 0, '');
  add('u_nse', 'Which companies', 'Include NSE main board', 'bool', true, '');
  add('u_bse', 'Which companies', 'Include BSE main board', 'bool', true, '');
  add('u_nsesme', 'Which companies', 'Include NSE SME (Emerge)', 'bool', true, '');
  add('u_bsesme', 'Which companies', 'Include BSE SME', 'bool', true, '');
  add('u_nofin', 'Which companies', 'Leave out finance / investment companies', 'bool', false, '');
  add('u_notrade', 'Which companies', 'Leave out pure trading / distribution companies', 'bool', false, '');
  add('u_profit', 'Which companies', 'Only profitable companies', 'bool', false, '');
  add('u_nosurv', 'Which companies', 'Hide stocks under exchange surveillance', 'bool', false, '');
  add('u_stale', 'Which companies', 'Hide data older than this many days', 'num', 45, '');
  add('u_data', 'Which companies', 'Need at least this % of parameters available', 'num', 50, '');
  add('d_sort', 'Display', 'Sort by', 'sel', 'gp', '', { opts: [['gp', 'Growth potential'], ['score', 'Total score'], ['up3', '3-yr base return'], ['up1', '1-yr base return'], ['mcap', 'Market cap (small first)'], ['pe', 'P/E (low first)'], ['roce', 'ROCE'], ['name', 'Name']] });
  add('d_desc', 'Display', 'Highest first', 'bool', true, '');
  add('d_cards', 'Display', 'Number of detail cards', 'num', 12, '', { min: 0, max: 60, step: 1 });
  add('d_strong', 'Display', 'Show STRONG GROWTH', 'bool', true, '');
  add('d_watch', 'Display', 'Show WATCH', 'bool', true, '');
  add('d_neutral', 'Display', 'Show NEUTRAL', 'bool', true, '');
  add('d_avoid', 'Display', 'Show AVOID', 'bool', true, '');
  add('d_chart', 'Display', 'Show future price chart', 'bool', true, '');
  add('d_table', 'Display', 'Show full table', 'bool', true, '');
  add('d_flags', 'Display', 'Show red flags on cards', 'bool', true, '');
  add('d_thesis', 'Display', 'Show growth story and risk', 'bool', true, '');
  add('d_src', 'Display', 'Show sources', 'bool', true, '');
  add('d_dec', 'Display', 'Decimals', 'num', 1, '', { min: 0, max: 2, step: 1 });
  add('d_pred', 'Display', 'Show bear / bull cases', 'bool', true, '');
  add('t_target', 'Track record', 'Count a pick as a hit at this gain (%)', 'num', 30, '');
  add('t_stop', 'Track record', 'Count a pick as failed at this loss (%)', 'num', -20, '');
  add('t_days', 'Track record', 'Grade picks older than this many days', 'num', 20, '');
  add('t_closed', 'Track record', 'Show hit/failed picks', 'bool', true, '');
  add('x_on', 'Sector tilt', 'Use sector tilt points', 'bool', true, 'Adds or removes points by sector, from experience');
  add('x_tech', 'Sector tilt', 'IT / software / AI / electronics (points)', 'num', 3, '');
  add('x_infra', 'Sector tilt', 'Defence / railways / power / infra EPC (points)', 'num', 3, '');
  add('x_health', 'Sector tilt', 'Healthcare / pharma / nutrition (points)', 'num', 2, '');
  add('x_mfg', 'Sector tilt', 'Manufacturing / engineering (points)', 'num', 2, '');
  add('x_trade', 'Sector tilt', 'Commodity trading / jewellery / metals (points)', 'num', -3, '');

  var DEFAULTS = {}; S.forEach(function (x) { DEFAULTS[x.id] = x.def; });
  var PRESETS = {
    'Balanced (my default)': {},
    'Best growth potential': { d_sort: 'gp', g_growth: 40, g_quality: 20, g_value: 10, gp_growth: 40, gp_accel: 15, d_avoid: false },
    'Quality compounders': { g_quality: 35, g_strength: 25, g_growth: 20, g_value: 10, m_roce_min: 20, m_de_max: 0.5, m_cash_min: 50, d_avoid: false },
    'Cheap and growing': { g_value: 30, g_growth: 30, m_pe_max: 15, m_sg3_min: 15, d_sort: 'up3', d_avoid: false },
    'Safe only': { u_nosurv: true, u_profit: true, m_flags_max: 2, m_cash_min: 30, m_prom_min: 50, m_de_max: 1, d_avoid: false },
    'Show everything': { u_stale: 9999, u_data: 0, u_maxmcap: 200 }
  };

  function num(v) { return v === '' || v === null || v === undefined ? null : +v; }
  function sub(v, good, bad) { if (!ok(v)) return null; if (good === bad) return v >= good ? 1 : 0; return clamp((v - bad) / (good - bad), 0, 1); }
  function sectorTilt(sec, P) {
    if (!P.x_on) return 0; var t = String(sec || '').toLowerCase();
    if (/jewel|gold|metal|copper|brass|alumin|trading|distribut|commodit/.test(t)) return +P.x_trade || 0;
    if (/software|it |it-| it$|^it|analytic|ai\b|electronic|tech/.test(t)) return +P.x_tech || 0;
    if (/defen|rail|power|epc|infra|pipeline|construct|transmission/.test(t)) return +P.x_infra || 0;
    if (/health|pharma|medic|nutra|ayurved|surgical/.test(t)) return +P.x_health || 0;
    if (/manufactur|engineer|industrial|wire|packag|textile|fabric/.test(t)) return +P.x_mfg || 0;
    return 0;
  }

  function predict(s, P) {
    if (!(ok(s.price) && ok(s.pe) && s.pe > 0)) return null;
    var eps0 = s.price / s.pe;
    var gp = ok(s.profitGrowth3yPct) ? Math.min(s.profitGrowth3yPct, 100) : null;
    var gs = ok(s.salesGrowth3yPct) ? s.salesGrowth3yPct : ok(s.salesGrowthTtmPct) ? s.salesGrowthTtmPct : null;
    var g = gp !== null && gs !== null ? P.p_blend * gp + (1 - P.p_blend) * gs : gp !== null ? gp : gs;
    if (g === null) return null;
    if (P.p_useq && ok(s.qSalesYoYPct)) g = (1 - P.p_qw) * g + P.p_qw * clamp(s.qSalesYoYPct, -50, 100);
    var cash = ok(s.cfo3yCr) && ok(s.pat3yCr) && s.pat3yCr > 0 ? s.cfo3yCr / s.pat3yCr : null;
    if (cash !== null && cash < 0.3) g = g * (1 - P.p_cashpen);
    g = clamp(g, P.p_ming, P.p_maxg) / 100;
    var fair = clamp(P.p_peg * Math.max(g * 100, 0), P.p_pefloor, P.p_pecap) * Math.max(0.5, 1 - (P.p_flagpen || 0) * (s.flags || []).length);
    if (cash !== null && cash < 0) fair *= (1 - P.p_cashpen / 2);
    var exitPe = clamp(fair, s.pe * (1 - P.p_pedown), s.pe * (1 + P.p_peup));
    var dil = (P.p_dilute || 0) / 100, dy = P.p_div && ok(s.divYieldPct) ? s.divYieldPct / 100 : 0;
    function path(gMul, peMul, years, conv) {
      var e = eps0, gg = g * gMul;
      for (var t = 1; t <= years; t++) { e *= (1 + gg * Math.pow(1 - P.p_fade, t - 1)) / (1 + dil); }
      var pe = (s.pe + (exitPe - s.pe) * conv) * peMul;
      return (e * pe * (1 + dy * years) / s.price - 1) * 100;
    }
    var Y = Math.round(P.p_years);
    return {
      growthPct: g * 100, fairPe: fair, exitPe: exitPe,
      up1: path(1, 1, 1, P.p_conv1), up1bear: path(1 - P.p_bearg, 1 - P.p_bearpe, 1, P.p_conv1), up1bull: path(1 + P.p_bullg, 1 + P.p_bullpe, 1, P.p_conv1),
      upL: path(1, 1, Y, 1), upLbear: path(1 - P.p_bearg, 1 - P.p_bearpe, Y, 1), upLbull: path(1 + P.p_bullg, 1 + P.p_bullpe, Y, 1), years: Y
    };
  }

  function evaluate(s, Pin) {
    var P = Object.assign({}, DEFAULTS, Pin || {});
    var gsum = {}, gw = {}, missing = 0, filtered = [], vals = {};
    METRICS.forEach(function (m) {
      var v = m[9](s); vals[m[0]] = ok(v) ? v : null;
      if (!ok(v)) { missing++; return; }
      var lo = num(P['m_' + m[0] + '_min']), hi = num(P['m_' + m[0] + '_max']);
      if (lo !== null && v < lo) filtered.push(m[1] + ' below ' + lo);
      if (hi !== null && v > hi) filtered.push(m[1] + ' above ' + hi);
      var w = +P['m_' + m[0] + '_w'] || 0; if (!w) return;
      var x = sub(v, +P['m_' + m[0] + '_good'], +P['m_' + m[0] + '_bad']); if (x === null) return;
      gsum[m[2]] = (gsum[m[2]] || 0) + x * w; gw[m[2]] = (gw[m[2]] || 0) + w;
    });
    var groups = {}, tot = 0, tw = 0;
    Object.keys(GROUPS).forEach(function (g) {
      groups[g] = gw[g] ? gsum[g] / gw[g] * 100 : null;
      var w = +P['g_' + g] || 0;
      if (groups[g] !== null && w) { tot += groups[g] * w; tw += w; }
    });
    var score = tw ? tot / tw : 0;
    if (s.surveillance) score -= 10;
    score = clamp(score + sectorTilt(s.sector, P), 0, 100);
    var pr = predict(s, P);
    // growth potential
    var gpParts = {
      gp_growth: groups.growth, gp_quality: sub(vals.roce, 35, 8), gp_runway: sub(s.mcapCr, 25, 250),
      gp_accel: ok(s.qSalesYoYPct) && ok(s.salesGrowth3yPct) ? sub(s.qSalesYoYPct - s.salesGrowth3yPct, 15, -25) : null,
      gp_cash: sub(vals.cash, 80, -20), gp_value: sub(vals.peg, 0.5, 2.5), gp_owner: sub(s.promoterPct, 70, 30), gp_margin: sub(s.opmPct, 22, 5)
    };
    var gs = 0, gws = 0;
    Object.keys(gpParts).forEach(function (k) { var v = gpParts[k]; if (v === null || v === undefined) return; if (k === 'gp_growth') v = v / 100; var w = +P[k] || 0; gs += v * w; gws += w; });
    var gpScore = gws ? gs / gws * 100 : 0;
    if ((s.flags || []).length >= 3) gpScore *= 0.85;
    // call
    var why = [], call;
    var cfoPos = ok(s.cfo3yCr) ? s.cfo3yCr > 0 : null, nflags = (s.flags || []).length;
    if (P.r_surv && s.surveillance) why.push('under exchange surveillance');
    if (ok(s.pledgePct) && s.pledgePct > P.r_pledge) why.push('pledge ' + s.pledgePct + '%');
    if (P.r_loss && !(ok(s.pe) && s.pe > 0)) why.push('no P/E (loss or missing)');
    if (ok(s.debtEquity) && s.debtEquity > P.r_de) why.push('debt/equity ' + s.debtEquity);
    if (ok(s.promoterPct) && s.promoterPct < P.r_prom) why.push('promoter only ' + s.promoterPct + '%');
    if (ok(s.promoterChgPts) && s.promoterChgPts < -P.r_promsell) why.push('promoters sold ' + (-s.promoterChgPts) + ' pts');
    if (ok(s.salesTtmCr) && s.salesTtmCr < P.r_sales) why.push('sales only ₹' + s.salesTtmCr + ' Cr');
    if (ok(s.pe) && s.pe > P.r_pe) why.push('P/E ' + s.pe);
    if (ok(s.mcapCr) && s.mcapCr < P.r_mcap) why.push('market cap below ₹' + P.r_mcap + ' Cr');
    if (nflags >= P.r_flags) why.push(nflags + ' red flags');
    if (ok(s.debtorDays) && s.debtorDays > P.r_dd) why.push('debtor days ' + Math.round(s.debtorDays));
    if (ok(s.ret1yPct) && s.ret1yPct > P.r_run) why.push('price up ' + s.ret1yPct + '% in a year');
    if (missing > P.r_missing) why.push(missing + ' parameters missing');
    var warn = [];
    if (ok(vals.offhi) && vals.offhi > P.r_crash) warn.push(Math.round(vals.offhi) + '% below 52-week high');
    if (why.length || score < P.c_avoid) call = 'AVOID';
    else {
      var strong = score >= P.c_sscore && gpScore >= P.c_sgp && pr && pr.upL >= P.c_sup && ok(s.pe) && s.pe <= P.c_spe &&
        ok(s.roce) && s.roce >= P.c_sroce && (!ok(s.debtEquity) || s.debtEquity <= P.c_sde) && ok(s.promoterPct) && s.promoterPct >= P.c_sprom &&
        nflags <= P.c_sflags && (!P.c_scash || cfoPos === true) && (!P.c_sprofit || (ok(s.profitGrowth3yPct) && s.profitGrowth3yPct > 0));
      call = strong ? 'STRONG GROWTH' : score >= P.c_wscore ? 'WATCH' : 'NEUTRAL';
      if (call !== 'NEUTRAL' && P.r_negcash && cfoPos === false) { call = 'WATCH'; warn.push('negative 3-yr operating cash flow caps the call at WATCH'); }
      if (call === 'STRONG GROWTH' && ok(s.promoterPct) && s.promoterPct < P.r_promcap) call = 'WATCH';
    }
    var have = METRICS.length - missing;
    var conf = have >= 26 && nflags <= 1 ? 'High' : have >= 20 && nflags <= 3 ? 'Medium' : 'Low';
    return { score: score, gp: gpScore, groups: groups, pred: pr, call: call, why: why, warn: warn, filteredBy: filtered, missing: missing, confidence: conf, vals: vals };
  }

  function visible(s, r, P) {
    P = Object.assign({}, DEFAULTS, P || {});
    var ex = s.exchange;
    if (ok(s.mcapCr) && (s.mcapCr > P.u_maxmcap || s.mcapCr < P.u_minmcap)) return false;
    if ((ex === 'NSE' && !P.u_nse) || (ex === 'BSE' && !P.u_bse) || (ex === 'NSE SME' && !P.u_nsesme) || (ex === 'BSE SME' && !P.u_bsesme)) return false;
    var sec = String(s.sector || '').toLowerCase();
    if (P.u_nofin && /financ|invest|nbfc|securit|consultancy/.test(sec)) return false;
    if (P.u_notrade && /trading|distribut/.test(sec)) return false;
    if (P.u_profit && !(ok(s.patTtmCr) ? s.patTtmCr > 0 : ok(s.pe) && s.pe > 0)) return false;
    if (P.u_nosurv && s.surveillance) return false;
    if (s.priceAsOf && P.u_stale < 9999) { var age = (Date.now() - Date.parse(s.priceAsOf)) / 864e5; if (age > P.u_stale) return false; }
    if ((METRICS.length - r.missing) / METRICS.length * 100 < P.u_data) return false;
    if (r.filteredBy.length) return false;
    var c = r.call;
    if ((c === 'STRONG GROWTH' && !P.d_strong) || (c === 'WATCH' && !P.d_watch) || (c === 'NEUTRAL' && !P.d_neutral) || (c === 'AVOID' && !P.d_avoid)) return false;
    return true;
  }

  var MCB = { version: 'microcap-brain v1', METRICS: METRICS.map(function (m) { return { key: m[0], label: m[1], group: m[2], unit: m[3] }; }), GROUPS: GROUPS, SETTINGS: S, DEFAULTS: DEFAULTS, PRESETS: PRESETS, evaluate: evaluate, predict: predict, visible: visible };
  if (typeof module === 'object' && module.exports) module.exports = MCB; else root.MCB = MCB;
})(typeof window !== 'undefined' ? window : this);
