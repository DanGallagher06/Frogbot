// Frogbot: Analyst mode's analysis (step 28). Pure: it takes the fact records (facts.js) and
// returns the expanded view's analysis sections. Comparison, Margins and ratios, Segments, GAAP
// vs non-GAAP, Guidance and Worth checking. It never touches the page.
//
// Everything is worked out only from figures on the page. Figures are combined only when they
// have the same period, the same basis (GAAP or reported, against non-GAAP or adjusted), the same
// measure (diluted, organic, constant currency...), the same currency and a known scale; anything
// that doesn't match is skipped, never guessed. A figure the page states itself always wins over
// a calculation, which is then only used to check it ("Worth checking"). Calculated figures are
// marked as calculated, carry their formula in plain words and the ids of the figures they come
// from, and never become fact records: they never reach the summaries, and the number checker
// never accepts them from an AI summary.
(() => {
  const Facts =
    (typeof window !== "undefined" && window.FrogbotFacts) ||
    (typeof require !== "undefined" ? require("./facts.js") : null);

  // ---------------------------------------------------------------------------
  // Periods
  // ---------------------------------------------------------------------------

  const ORDINAL = { first: 1, second: 2, third: 3, fourth: 4 };
  // A period's key: "Q3|2026", "Q2|FY2026", "H1|2026", "FY|2026", "|2026" (a year column), or
  // null when the text names no year (then only the same text matches it: "text:q1").
  function periodKey(text) {
    if (!text) return null;
    const t = String(text).toLowerCase().replace(/\s+/g, " ").trim();
    // A date ("September 30, 2026", a balance sheet's column) is its own period: only the same text.
    if (/\b(?:jan|feb|mar|apr|may|jun|jul|aug|sep|sept|oct|nov|dec)[a-z]*\.?\s+\d{1,2}\b|\b\d{1,2}\s+(?:jan|feb|mar|apr|may|jun|jul|aug|sep|sept|oct|nov|dec)[a-z]*\b|\b\d{1,2}\/\d{1,2}\/\d{2,4}\b/.test(t)) return null;
    const fiscal =
      t.match(/\bfy\s?['’]?(\d{4}|\d{2})\b/) ||
      t.match(/\bfiscal(?: year)?\s+(\d{4}|\d{2})\b/) ||
      t.match(/\bfiscal(?: year)?\s+['’](\d{2})\b/);
    const year = fiscal ? null : t.match(/\b((?:19|20)\d{2})\b/);
    let y = null;
    if (fiscal) y = `FY${fiscal[1].length === 2 ? `20${fiscal[1]}` : fiscal[1]}`;
    else if (year) y = year[1];
    const q = t.match(/\bq([1-4])\b/) || t.match(/\b(first|second|third|fourth)[\s-]quarter\b/) || t.match(/\bquarter\s?([1-4])\b/);
    const h = t.match(/\bh([12])\b/) || t.match(/\b(first|second) half\b/) || t.match(/\bhalf[\s-]year\b/);
    let part = "";
    if (q) part = `Q${ORDINAL[q[1]] || q[1]}`;
    else if (h) part = h[1] ? `H${ORDINAL[h[1]] || h[1]}` : "H";
    else if (/\bfull[\s-]year\b|\bfiscal year\b|\bannual\b|\bfy\b/.test(t)) part = "FY";
    else if (/\b(?:nine|six|three) months\b|\byear[\s-]to[\s-]date\b|\bytd\b/.test(t)) return null; // cumulative periods: only the same text
    if (!y) return null;
    return `${part}|${y}`;
  }
  // The same period a year earlier: "Q3|2026" -> "Q3|2025", "Q2|FY2026" -> "Q2|FY2025".
  function priorKey(key) {
    if (!key || key.startsWith("text:")) return null;
    const [part, y] = key.split("|");
    const m = y.match(/^(FY)?(\d{4})$/);
    return m ? `${part}|${m[1] || ""}${Number(m[2]) - 1}` : null;
  }
  // A key that matches only the same period: the period's key, else its own text.
  const matchKey = (text) => periodKey(text) || (text ? `text:${String(text).toLowerCase().replace(/\s+/g, " ").trim()}` : null);
  // A quarter or half written with no year at all ("Q1", "First Quarter" in a heading): its part.
  function bareQuarter(text) {
    const t = String(text || "").toLowerCase().replace(/\s+/g, " ").trim();
    const m = t.match(/^(?:the )?(?:q([1-4])|(first|second|third|fourth) quarter|h([12])|(first|second) half)$/);
    if (!m) return null;
    return m[1] || m[2] ? `Q${m[1] || ORDINAL[m[2]]}` : `H${m[3] || ORDINAL[m[4]]}`;
  }

  // ---------------------------------------------------------------------------
  // Figures: the facts analysis can use, with their basis, measure, segment and unit
  // ---------------------------------------------------------------------------

  const NON_GAAP_QUALIFIER = /^(?:non-gaap|adjusted|non-ifrs|underlying|comparable|core|alternative performance measure)$/i;
  const GAAP_QUALIFIER = /^(?:gaap|ifrs|reported|statutory)$/i;
  const isSegmentName = (q) => /^[A-Z]/.test(q) && !/^(?:GAAP|non-GAAP|IFRS|non-IFRS)$/i.test(q);
  const PER_SHARE = new Set(["EPS", "Dividend"]);
  const MARGIN_METRICS = new Set(["Gross margin", "Operating margin", "Net margin", "EBITDA margin"]);
  // How reliable a figure's period is: written with it, in its sentence, or in its table column.
  const FIRM_PERIOD = new Set(["clause", "sentence", "table"]);

  // "on a GAAP basis" / "on a non-GAAP basis" / "(non-GAAP)" after a figure in its clause.
  const BASIS_AFTER = /\bon an? (non-GAAP|GAAP|adjusted|reported|IFRS|non-IFRS|underlying|statutory) basis\b/i;
  const BASIS_RIGHT_AFTER = /^\s*\((non-GAAP|non-IFRS|adjusted)\)/i;
  // A figure's source, with its offsets pointing at the figure as written (found by its text when
  // the stored offsets don't point at it).
  function sourceOf(f) {
    const s = (f.sources || []).find((x) => x.matchStart === f.matchStart) || (f.sources || [])[0];
    if (!s) return { text: f.sentence || "", matchStart: 0, matchEnd: 0 };
    const text = String(s.text || "");
    const raw = String(f.raw || "");
    if (raw && s.kind !== "row" && text.slice(s.matchStart, s.matchStart + raw.length) !== raw) {
      const i = text.indexOf(raw);
      if (i >= 0) return { ...s, matchStart: i, matchEnd: i + raw.length };
    }
    return s;
  }
  function basisOf(f) {
    const qs = (f.qualifiers || []).map((q) => String(q));
    if (qs.some((q) => NON_GAAP_QUALIFIER.test(q))) return "non-GAAP";
    if (qs.some((q) => GAAP_QUALIFIER.test(q))) return "GAAP";
    if (/\b(?:non-GAAP|non-IFRS|adjusted)\b/i.test(f.label || "")) return "non-GAAP";
    const s = sourceOf(f);
    if (s.kind !== "row") {
      // In its own clause only ("…increased 32% on a GAAP basis, and was $36.4 billion…"); a
      // bracketed "(non-GAAP)" only right after the figure (else it names the next metric).
      const rest = String(s.text || "").slice(s.matchEnd, s.matchEnd + 160);
      const right = rest.match(BASIS_RIGHT_AFTER);
      if (right) return "non-GAAP";
      const clause = rest.split(/;|\.\s|,\s*(?:and|while|but|whereas|compared|versus)\s/i)[0];
      const m = clause.match(BASIS_AFTER);
      if (m) return /non|adjusted|underlying/i.test(m[1]) ? "non-GAAP" : "GAAP";
    }
    return "GAAP";
  }
  // The measure beyond the basis: "diluted", "organic", "constant currency"... (sorted).
  // A row header's own measure words: "Gross margin excluding H20 related charges" is not gross
  // margin ("excluding h20 related charges").
  const MEASURE_WORDS = /\b(?:excluding|excl\.?|ex\.|before|including|incl\.?|net of|adjusted for|at constant)\b.*$/i;
  function variantOf(f) {
    const parts = (f.qualifiers || [])
      .filter((q) => !isSegmentName(q) && !NON_GAAP_QUALIFIER.test(q) && !GAAP_QUALIFIER.test(q))
      .map((q) => q.toLowerCase().replace(/-/g, " "));
    const s = sourceOf(f);
    if (s.kind === "row") {
      const m = String(s.text || "").split(" | ")[0].match(MEASURE_WORDS);
      if (m) parts.push(m[0].toLowerCase().replace(/[^a-z0-9 ]+/g, " ").replace(/\s+/g, " ").trim());
    }
    return parts.sort().join("+");
  }
  const segmentOf = (f) => (f.qualifiers || []).find(isSegmentName) || null;
  function unitOf(f) {
    // A per-share metric written in millions isn't a per-share figure ("EPS ... $207 million").
    if (PER_SHARE.has(f.metric) && f.type === "money" && (f.scale || Math.abs(f.value) >= 1000)) return null;
    if (f.type === "money" || f.type === "perShare") return `${PER_SHARE.has(f.metric) || f.type === "perShare" ? "perShare" : "money"}:${f.currency || "?"}`;
    if (f.type === "percent") return "percent";
    return null;
  }
  // The gap between two neighbouring values as written: "$36.6 billion" -> 0.1 billion,
  // "$36,629" (in millions) -> 1 million, "43.5%" -> 0.1.
  function step(f) {
    const m = String(f.raw || "").replace(/,/g, "").match(/(\d+)(?:\.(\d+))?/);
    if (!m) return 0;
    const written = Number(`${m[1]}${m[2] ? `.${m[2]}` : ""}`);
    const decimals = m[2] ? m[2].length : 0;
    const v = f.low != null ? Math.abs(f.low) : Math.abs(f.value);
    const factor = written ? v / written : 1;
    return Math.pow(10, -decimals) * (Number.isFinite(factor) && factor > 0 ? factor : 1);
  }

  // The facts analysis can use. Left out: market figures, quotes, estimates and assumptions,
  // snippets (no metric), ranges (except guidance), figures whose period can't be told from the
  // table's other columns (several figures in one row with the same borrowed period), and figures
  // that name a segment the fact doesn't carry ("Garden Water's operating margin").
  function figures(facts) {
    const usable = facts.filter((f) => f && f.metric && !f.trade && !f.quote && f.topic !== "market" && f.topic !== "quotes" && f.role !== "estimate" && f.role !== "assumption");
    const segments = [...new Set(usable.map(segmentOf).filter(Boolean))].filter((s) => s.length >= 4);
    // Rows with several levels that share a period they didn't get from their own column.
    const rowCount = new Map();
    for (const f of usable) {
      const s = sourceOf(f);
      if (s.kind !== "row" || f.role !== "level" || FIRM_PERIOD.has(f.periodSource)) continue;
      const key = `${s.blockIndex}|${f.metric}|${f.period ? f.period.text : ""}`;
      rowCount.set(key, (rowCount.get(key) || 0) + 1);
    }
    // The page's own period ("first quarter of fiscal year 2027"), which gives a quarter written
    // with no year ("Q1" in a heading) its year, only when that's the same quarter. The year
    // comes from the page itself, never from a guess.
    const pageKeys = new Map();
    const pageText = new Map();
    for (const f of facts) {
      if (!f || f.periodSource !== "page" || !f.period) continue;
      const k = periodKey(f.period.text);
      if (k) pageKeys.set(k, (pageKeys.get(k) || 0) + 1);
      if (k && !pageText.has(k)) pageText.set(k, f.period.text);
    }
    const pageKey = pageKeys.size === 1 ? [...pageKeys.keys()][0] : null;
    const keyOf = (text) => {
      const k = matchKey(text);
      if (k && k.startsWith("text:") && pageKey && bareQuarter(text) === pageKey.split("|")[0]) return pageKey;
      return k;
    };
    const out = [];
    for (const f of usable) {
      const s = sourceOf(f);
      const ambiguous = s.kind === "row" && f.role === "level" && !FIRM_PERIOD.has(f.periodSource) && rowCount.get(`${s.blockIndex}|${f.metric}|${f.period ? f.period.text : ""}`) > 1;
      if (ambiguous) continue;
      const segment = segmentOf(f);
      if (!segment && s.kind !== "row") {
        const before = String(s.text || "").slice(0, s.matchStart);
        if (segments.some((name) => before.includes(name))) continue;
      }
      // "negative impacts of €0.1 billion": the size of an effect on the metric, not the metric.
      if (s.kind !== "row" && f.role === "level" && /\b(?:impacts?|effects?|charges?|benefits?|gains?|headwinds?|tailwinds?|costs?)\s+(?:each\s+)?(?:of\s+)?(?:about\s+|around\s+|approximately\s+|roughly\s+|c\.\s*)?$/i.test(String(s.text || "").slice(Math.max(0, s.matchStart - 60), s.matchStart))) continue;
      const unit = unitOf(f);
      if (!unit) continue;
      out.push({
        fact: f,
        id: f.id,
        metric: f.metric,
        basis: basisOf(f),
        variant: variantOf(f),
        segment,
        unit,
        value: f.value,
        low: f.low,
        high: f.high,
        step: step(f),
        // (A quarter given the page's year is shown with the page's own words for it.)
        period: f.period ? (keyOf(f.period.text) === pageKey && !periodKey(f.period.text) ? pageText.get(pageKey) : f.period.text) : null,
        key: keyOf(f.period ? f.period.text : null),
        firm: FIRM_PERIOD.has(f.periodSource),
        role: f.role,
        prior: Boolean(f.priorPeriod),
        currency: f.currency || null,
      });
    }
    return out;
  }

  // ---------------------------------------------------------------------------
  // Numbers: formatting, rounding, calculations
  // ---------------------------------------------------------------------------

  const symbol = (currency) => (Facts && Facts.symbol ? Facts.symbol(currency) : currency === "USD" || !currency ? "$" : `${currency} `);
  function money(v, currency, perShare) {
    const sign = v < 0 ? "−" : "";
    const a = Math.abs(v);
    const sym = symbol(currency);
    if (perShare) return `${sign}${sym}${a.toFixed(2)}`;
    const one = (x) => x.toFixed(1).replace(/\.0$/, "");
    if (a >= 1e12) return `${sign}${sym}${one(a / 1e12)}T`;
    if (a >= 1e9) return `${sign}${sym}${one(a / 1e9)}B`;
    if (a >= 1e6) return `${sign}${sym}${one(a / 1e6)}M`;
    return `${sign}${sym}${a.toLocaleString("en-US", { maximumFractionDigits: 2 })}`;
  }
  const pct = (v, signed = false) => `${signed && v > 0 ? "+" : v < 0 ? "−" : ""}${Math.abs(v).toFixed(1)}%`;
  const pts = (v) => `${v > 0 ? "+" : v < 0 ? "−" : ""}${Math.abs(v).toFixed(1)} pts`;
  const shown = (x) => x.fact.display;
  const shortPeriod = (text) => (Facts && Facts.shortPeriod && text ? Facts.shortPeriod(text) : text || "");
  function amount(v, like) {
    if (like.unit === "percent") return pts(v);
    const [kind, currency] = like.unit.split(":");
    return money(v, currency === "?" ? null : currency, kind === "perShare");
  }

  // Two figures are the same within rounding when they differ by less than half a step of each.
  const sameWithinRounding = (a, b) => Math.abs(a.value - b.value) <= (a.step + b.step) / 2 + 1e-9 * Math.max(Math.abs(a.value), Math.abs(b.value), 1);

  // A calculated figure: its value, as shown, the formula in plain words, and the figures used.
  function calc(value, display, formula, inputs, extra = {}) {
    return { calculated: true, value, display, formula, inputs: inputs.map((x) => x.id), note: `Calculated from ${inputs.map((x) => `${metricName(x)} ${shown(x)}${x.period ? ` (${shortPeriod(x.period)})` : ""}`).join(" and ")}`, ...extra };
  }
  const metricName = (x) => `${x.basis === "non-GAAP" ? "non-GAAP " : ""}${x.variant ? `${x.variant} ` : ""}${x.segment ? `${x.segment} ` : ""}${x.metric === "EPS" ? "EPS" : x.metric.toLowerCase()}`;
  // n ÷ d as a percentage, and how far rounding the inputs as written can move it.
  function ratio(n, d) {
    const value = (n.value / d.value) * 100;
    const err = 100 * ((n.step / 2) / Math.abs(d.value) + (Math.abs(n.value) * (d.step / 2)) / (d.value * d.value));
    return { value, err };
  }
  // Growth from p to c, in %, and its rounding error.
  function growth(c, p) {
    const value = (c.value / p.value - 1) * 100;
    const err = 100 * ((c.step / 2) / Math.abs(p.value) + (Math.abs(c.value) * (p.step / 2)) / (p.value * p.value));
    return { value, err };
  }

  // ---------------------------------------------------------------------------
  // One value per metric and period: the most precise, unless the page disagrees with itself
  // ---------------------------------------------------------------------------

  const groupKey = (x) => [x.metric, x.basis, x.variant, x.segment || "", x.key, x.unit].join("|");
  // Every level figure grouped by metric, basis, measure, segment, period and unit.
  function levelGroups(list) {
    const groups = new Map();
    for (const x of list) {
      if (x.role !== "level" || !x.key || x.low != null) continue;
      const k = groupKey(x);
      if (!groups.has(k)) groups.set(k, []);
      groups.get(k).push(x);
    }
    return groups;
  }
  // The group's value: the most precise figure, or null when its figures disagree beyond
  // rounding (then "Worth checking" lists them, and nothing is calculated from them).
  function settle(group) {
    if (!group || !group.length) return null;
    for (let i = 0; i < group.length; i++) for (let j = i + 1; j < group.length; j++) if (!sameWithinRounding(group[i], group[j])) return null;
    return group.slice().sort((a, b) => a.step - b.step || (b.firm ? 1 : 0) - (a.firm ? 1 : 0))[0];
  }

  // ---------------------------------------------------------------------------
  // The analysis
  // ---------------------------------------------------------------------------

  const ORDER = ["Revenue", "Gross profit", "Operating income", "EBITDA", "EBIT", "Net income", "EPS", "Gross margin", "Operating margin", "Net margin", "EBITDA margin", "Free cash flow", "Operating cash flow", "Operating expenses", "Capital expenditure", "Cash", "Net debt", "Debt"];
  const rank = (metric) => {
    const i = ORDER.indexOf(metric);
    return i < 0 ? ORDER.length : i;
  };
  const BASES = ["GAAP", "non-GAAP"];
  const BASIS_TITLE = { GAAP: "GAAP / reported", "non-GAAP": "Non-GAAP / adjusted" };

  // The stated change for a level: the one change figure in its own row or sentence (two, as in
  // "6% Q/Q | 56% Y/Y", and it isn't clear which is which: none).
  function statedChange(x, all) {
    const s = sourceOf(x.fact);
    // Every change figure in the same row or sentence for this metric, whatever its unit.
    const facts = (all.__facts || [])
      // (A percentage read as a level beside a money figure counts too: in "increased 30% (up 31%
      // in constant currency)" the facts can take 30% as a level, and 31% isn't the change.)
      .filter((f) => (f.role === "change" || (f.role === "level" && f.type === "percent" && x.unit !== "percent")) && f.metric === x.metric && (f.type === "percent" || f.type === "basisPoints" || f.type === "percentagePoints"))
      .filter((f) => {
        const c = sourceOf(f);
        return c.blockIndex === s.blockIndex && c.text === s.text && basisOf(f) === x.basis && variantOf(f) === x.variant && segmentOf(f) === x.segment;
      });
    if (x.fact.change && facts.length <= 1) return x.fact.change;
    if (facts.length === 1) return { display: facts[0].display, value: facts[0].value, type: facts[0].type, factId: facts[0].id };
    return null;
  }
  const YEAR_AGO = /\b(?:prior[\s-]year|previous year|year[\s-](?:earlier|ago)|last year|same (?:period|quarter) (?:last|a) year)\b/i;
  // A change as a signed number in % (or pts), from a stated change record.
  function changeValue(change, levelFact) {
    if (!change) return null;
    let v = Math.abs(change.value);
    if (change.type === "basisPoints") v /= 100;
    const dir = change.direction || levelFact.direction;
    if (dir === "down" || /^[−-]/.test(change.display)) v = -v;
    if (dir === "flat") v = 0;
    return v;
  }

  function analyse(facts, options = {}) {
    const list = figures(facts || []);
    list.__facts = facts || [];
    const levels = levelGroups(list);
    const settled = new Map();
    for (const [k, g] of levels) settled.set(k, settle(g));
    const get = (metric, basis, variant, segment, key, unit) => settled.get([metric, basis, variant, segment || "", key, unit].join("|")) || null;
    const checks = [];
    const calculated = []; // the calculated rows for the exports

    // ---- Worth checking: the same figure written with different values ----
    for (const g of levels.values()) {
      const firm = g.filter((x) => x.firm && x.key && !x.key.startsWith("text:"));
      // Two values in the same table row or sentence are different columns or measures (IFRS and
      // non-IFRS side by side), not the page disagreeing with itself.
      const where = (x) => { const s = sourceOf(x.fact); return `${s.blockIndex}|${s.text}`; };
      for (let i = 0; i < firm.length; i++) {
        const other = firm.slice(i + 1).find((y) => !sameWithinRounding(firm[i], y) && where(y) !== where(firm[i]));
        if (!other) continue;
        const x = firm[i];
        checks.push({
          kind: "conflict",
          text: `${capital(metricName(x))} for ${shortPeriod(x.period)} appears as ${shown(x)} and ${shown(other)}.`,
          factIds: [x.id, other.id],
        });
        break;
      }
    }

    // ---- 1. Comparison: current against the same period a year earlier ----
    const comparison = [];
    for (const basis of BASES) {
      const pairs = [];
      for (const x of settled.values()) {
        if (!x || x.basis !== basis || x.segment || x.prior || x.key.startsWith("text:")) continue;
        let p = get(x.metric, x.basis, x.variant, null, priorKey(x.key), x.unit);
        // The prior the page itself links to (a table's year-ago column), when its period has no key.
        if (!p && x.fact.prior && x.fact.prior.value != null) {
          const linked = list.find((y) => y.prior && y.metric === x.metric && y.basis === x.basis && y.variant === x.variant && !y.segment && y.unit === x.unit && Math.abs(y.value - x.fact.prior.value) < 1e-6 * Math.max(1, Math.abs(y.value)) && sourceOf(y.fact).blockIndex === sourceOf(x.fact).blockIndex);
          // Its period is the same period a year earlier, by its key or in so many words ("in the
          // prior year", "a year earlier", "the prior-year quarter").
          if (linked && (periodKey(linked.period) === priorKey(x.key) || YEAR_AGO.test(linked.period || ""))) p = linked;
        }
        if (!p || p.value === 0) continue;
        pairs.push([x, p]);
      }
      if (!pairs.length) continue;
      // The current period with the most comparisons (the latest when tied).
      const byKey = new Map();
      for (const pair of pairs) byKey.set(pair[0].key, [...(byKey.get(pair[0].key) || []), pair]);
      const [, chosen] = [...byKey.entries()].sort((a, b) => b[1].length - a[1].length || keyOrder(b[0]) - keyOrder(a[0]))[0];
      const rows = chosen
        .sort((a, b) => rank(a[0].metric) - rank(b[0].metric) || (a[0].variant > b[0].variant ? 1 : -1))
        .map(([x, p]) => {
          const stated = statedChange(x, list);
          let change;
          if (stated) change = { display: stated.display, calculated: false, factId: stated.factId || null };
          else if (x.unit === "percent") {
            const d = x.value - p.value;
            change = calc(d, pts(d), `${x.metric} ${shown(x)} minus ${shown(p)}, in percentage points`, [x, p]);
          } else {
            const g = growth(x, p);
            change = calc(g.value, pct(g.value, true), `(${shown(x)} ÷ ${shown(p)} − 1) × 100`, [x, p]);
          }
          if (change.calculated) calculated.push(exportRow(`${x.metric} change`, x, change, x.unit === "percent" ? "percentage_points" : "percent", "change"));
          return { metric: x.metric, label: rowLabel(x), current: { display: shown(x), id: x.id }, prior: { display: shown(p), id: p.id }, change };
        });
      comparison.push({ basis, title: BASIS_TITLE[basis], current: chosen[0][0].period, prior: chosen[0][1].period, currentKey: chosen[0][0].key, priorKey: chosen[0][1].key, rows });
    }

    // ---- 2. Margins and ratios ----
    const margins = [];
    const MARGINS = [["Gross margin", "Gross profit"], ["Operating margin", "Operating income"], ["Net margin", "Net income"], ["EBITDA margin", "EBITDA"]];
    for (const basis of BASES) {
      // The periods: the comparison's, else the latest with revenue.
      const table = comparison.find((c) => c.basis === basis);
      const revenueKeys = [...settled.values()].filter((x) => x && x.metric === "Revenue" && !x.segment && !x.variant && x.basis === basis).map((x) => x.key);
      let keys = table ? [table.currentKey, table.priorKey] : [revenueKeys.sort((a, b) => keyOrder(b) - keyOrder(a))[0]].filter(Boolean);
      keys = keys.filter(Boolean);
      if (!keys.length) continue;
      const periods = keys.map((k) => {
        const any = list.find((x) => x.key === k);
        return any ? any.period : k;
      });
      const rows = [];
      for (const [name, numerator] of MARGINS) {
        const cells = keys.map((key) => {
          const rev = [...settled.values()].find((x) => x && x.metric === "Revenue" && !x.segment && !x.variant && x.basis === basis && x.key === key && x.unit.startsWith("money"));
          const num = [...settled.values()].find((x) => x && x.metric === numerator && !x.segment && !x.variant && x.basis === basis && x.key === key && rev && x.unit === rev.unit);
          const stated = [...settled.values()].find((x) => x && x.metric === name && !x.segment && !x.variant && x.basis === basis && x.key === key && x.unit === "percent");
          let c = null;
          if (rev && num && rev.value) {
            const r = ratio(num, rev);
            c = calc(r.value, pct(r.value), `${capital(numerator.toLowerCase())} ${shown(num)} ÷ revenue ${shown(rev)} × 100`, [num, rev], { err: r.err });
          }
          if (stated) {
            if (c && stated.firm && Math.abs(stated.value - c.value) > c.err + stated.step / 2 + 1e-6) {
              checks.push({ kind: "margin", text: `${capital(metricName(stated))} for ${shortPeriod(stated.period)} is stated as ${shown(stated)}; from ${c.note.replace(/^Calculated from /, "")} it works out at ${c.display}.`, factIds: [stated.id, ...c.inputs] });
            }
            return { display: shown(stated), calculated: false, factId: stated.id, check: c };
          }
          if (c) calculated.push(exportRow(name, { ...num, metric: name, period: num.period }, c, "percent", "level"));
          return c;
        });
        if (cells.some(Boolean)) rows.push({ label: name, cells });
      }
      // Growth the page doesn't state: revenue and EPS (from the comparison).
      if (table) {
        for (const r of table.rows) {
          if ((r.metric === "Revenue" || r.metric === "EPS") && r.change.calculated) rows.push({ label: `${r.label} growth`, cells: [r.change, null] });
        }
      }
      // Stated growth checked against the calculated growth (one change in its row or sentence).
      if (rows.length) margins.push({ basis, title: BASIS_TITLE[basis], periods, rows });
    }
    for (const x of settled.values()) {
      if (!x || x.segment || x.prior || !x.firm || x.unit === "percent") continue;
      const stated = statedChange(x, list);
      const p = get(x.metric, x.basis, x.variant, null, priorKey(x.key), x.unit);
      if (!stated || !p || !p.value || stated.type !== "percent") continue;
      const g = growth(x, p);
      const v = changeValue(stated, x.fact);
      const statedStep = step({ raw: stated.display, value: stated.value });
      if (v != null && Math.abs(v - g.value) > g.err + statedStep / 2 + 1e-6) {
        checks.push({ kind: "growth", text: `${capital(metricName(x))} growth for ${shortPeriod(x.period)} is stated as ${stated.display}; ${shown(x)} against ${shown(p)} works out at ${pct(g.value, true)}.`, factIds: [x.id, p.id, stated.factId].filter(Boolean) });
      }
    }

    // ---- 3. Segments ----
    let segments = null;
    {
      const segs = [...settled.values()].filter((x) => x && x.segment && x.metric === "Revenue" && !x.variant && !x.prior && x.unit.startsWith("money") && x.value > 0);
      const byKey = new Map();
      for (const s of segs) byKey.set(s.key, [...(byKey.get(s.key) || []), s]);
      const best = [...byKey.entries()].sort((a, b) => b[1].length - a[1].length || keyOrder(b[0]) - keyOrder(a[0]))[0];
      if (best && best[1].length >= 2) {
        const [key, items] = best;
        const total = [...settled.values()].find((x) => x && x.metric === "Revenue" && !x.segment && !x.variant && x.key === key && x.unit === items[0].unit && x.basis === "GAAP") ||
          [...settled.values()].find((x) => x && x.metric === "Revenue" && !x.segment && !x.variant && x.key === key && x.unit === items[0].unit);
        const sameUnit = items.filter((s) => s.unit === items[0].unit);
        const rows = sameUnit
          .sort((a, b) => b.value - a.value)
          .map((s) => {
            let share = null;
            if (total && total.value) {
              const r = ratio(s, total);
              share = calc(r.value, pct(r.value), `${s.segment} revenue ${shown(s)} ÷ total revenue ${shown(total)} × 100`, [s, total]);
              calculated.push(exportRow(`${s.segment} share of revenue`, s, share, "percent", "level"));
            }
            const stated = statedChange(s, list);
            let change = stated ? { display: stated.display, calculated: false, factId: stated.factId || null } : null;
            if (!change) {
              const p = get("Revenue", s.basis, "", s.segment, priorKey(s.key), s.unit);
              if (p && p.value) {
                const g = growth(s, p);
                change = calc(g.value, pct(g.value, true), `(${shown(s)} ÷ ${shown(p)} − 1) × 100`, [s, p]);
                calculated.push(exportRow(`${s.segment} revenue change`, s, change, "percent", "change"));
              }
            }
            return { name: s.segment, revenue: { display: shown(s), id: s.id }, value: s.value, share, change };
          });
        let note = null;
        if (total && total.value) {
          const sum = rows.reduce((n, r) => n + r.value, 0);
          // Breakdowns that overlap (products and regions): the largest set that adds up to the
          // total is the breakdown, and the rest are listed after it.
          const exact = addingUp(rows, total);
          if (exact && exact.length < rows.length) {
            for (const r of rows) r.inBreakdown = exact.includes(r);
            const names = (list) => list.map((r) => r.name).join(list.length === 2 ? " and " : ", ");
            const apart = rows.filter((r) => !r.inBreakdown);
            note = `${names(exact)} add up to total revenue; ${names(apart)} ${apart.length === 1 ? "is" : "are"} a separate breakdown.`;
          } else if (!exact && Math.abs(sum - total.value) > 0.02 * total.value) {
            note = "Segments listed here don't add up to total revenue; the page may list only some of them.";
            checks.push({ kind: "segments", text: `Segment revenue listed for ${shortPeriod(total.period)} adds up to ${money(sum, total.currency)}, against total revenue of ${shown(total)}.`, factIds: [total.id, ...rows.map((r) => r.revenue.id)] });
          }
        }
        segments = { period: items[0].period, total: total ? { display: shown(total), id: total.id } : null, rows, note };
      }
    }

    // ---- 4. GAAP vs non-GAAP ----
    const pairs = [];
    for (const x of settled.values()) {
      if (!x || x.basis !== "GAAP" || x.segment || x.prior || x.key.startsWith("text:")) continue;
      const n = get(x.metric, "non-GAAP", x.variant, null, x.key, x.unit);
      if (!n || x.value === 0) continue;
      const gapValue = n.value - x.value;
      const gap = calc(gapValue, amount(gapValue, x), `${shown(n)} minus ${shown(x)}`, [n, x]);
      const share = x.unit === "percent" ? null : calc((gapValue / Math.abs(x.value)) * 100, pct((gapValue / Math.abs(x.value)) * 100, true), `(${shown(n)} − ${shown(x)}) ÷ ${shown(x)} × 100`, [n, x]);
      calculated.push(exportRow(`${x.metric} non-GAAP minus GAAP`, x, gap, x.unit === "percent" ? "percentage_points" : x.unit.startsWith("perShare") ? "per_share" : "money", "level"));
      pairs.push({ metric: x.metric, label: rowLabel(x), period: x.period, gaap: { display: shown(x), id: x.id }, nonGaap: { display: shown(n), id: n.id }, gap, share });
    }
    pairs.sort((a, b) => rank(a.metric) - rank(b.metric));
    // "EPS" and "Diluted EPS" with the same figures: the more specific one.
    for (let i = pairs.length - 1; i >= 0; i--) {
      const p = pairs[i];
      if (pairs.some((q) => q !== p && q.metric === p.metric && q.label !== p.label && q.label.length > p.label.length && q.gaap.display === p.gaap.display && q.nonGaap.display === p.nonGaap.display)) pairs.splice(i, 1);
    }
    const adjustments = adjustmentItems(facts || []);
    const oneOffs = oneOffItems(facts || []);
    const gaap = pairs.length || adjustments.length || oneOffs.length ? { pairs, adjustments, oneOffs } : null;

    // ---- 5. Guidance ----
    const guidance = guidanceTracker(facts || [], list, settled, checks);

    // ---- Worth checking: a headline figure with nothing to compare it with ----
    for (const metric of ["Revenue", "Net income", "EPS"]) {
      const heads = list.filter((x) => x.metric === metric && !x.segment && x.role === "level" && !x.prior && x.fact.showOnCard);
      if (!heads.length) continue;
      const compared = list.some((x) => x.metric === metric && !x.segment && (x.role === "change" || x.prior || x.fact.prior || x.fact.change)) ||
        new Set(list.filter((x) => x.metric === metric && !x.segment && x.role === "level" && x.key).map((x) => x.key)).size > 1;
      if (!compared) checks.push({ kind: "noComparison", text: `${capital(metricName(heads[0]))} (${shown(heads[0])}) has no prior period or change anywhere on the page.`, factIds: [heads[0].id] });
    }
    // ---- Worth checking: guidance with no period found beside it ----
    const unperiodic = (facts || []).filter((f) => f && f.role === "guidance" && !f.priorPeriod && !f.period && f.metric);
    if (unperiodic.length) {
      const named = unperiodic.map((f) => `${f.label.replace(/^Guidance:\s*/, "").replace(/^[A-Z](?=[a-z])/, (c) => c.toLowerCase())} ${f.display}`);
      checks.push({ kind: "guidancePeriod", text: `No period found with ${unperiodic.length === 1 ? "this guidance" : `${unperiodic.length} guidance figures`}: ${named.join("; ")}.`, factIds: unperiodic.map((f) => f.id) });
    }

    const result = {
      comparison,
      margins,
      segments,
      gaap,
      guidance,
      checks: dedupeChecks(checks),
      calculated,
    };
    result.sections = sectionKeys(result);
    return result;
  }

  // The largest set of segments (at least two) whose revenue adds up to the total within 1%.
  function addingUp(rows, total) {
    if (rows.length > 12) return null;
    let best = null;
    const n = rows.length;
    for (let mask = 1; mask < 1 << n; mask++) {
      const set = rows.filter((_, i) => mask & (1 << i));
      if (set.length < 2) continue;
      const sum = set.reduce((s, r) => s + r.value, 0);
      if (Math.abs(sum - total.value) <= 0.01 * total.value && (!best || set.length > best.length)) best = set;
    }
    return best;
  }

  // Adjustment items from reconciliation tables (and other table rows naming them): stock-based
  // compensation, amortisation, restructuring, impairments, acquisition-related and one-off items.
  const ADJUSTMENT = /\b(?:stock[\s-]based compensation|share[\s-]based (?:compensation|payment)|amorti[sz]ation|restructuring|impairments?|acquisition[\s-]related|integration costs?|litigation|severance|one[\s-](?:off|time)|non[\s-]?recurring|special items|legal settlements?|(?:gains?|loss(?:es)?) on (?:the )?(?:sale|disposal|investments?|equity|divestitures?)|write[\s-](?:down|off)s?)\b/i;
  function adjustmentItems(facts) {
    const rows = new Map();
    for (const f of facts) {
      if (!f || f.trade || (f.type !== "money" && f.type !== "perShare")) continue;
      const s = sourceOf(f);
      if (s.kind !== "row") continue;
      const head = String(s.text || "").split(" | ")[0];
      if (!ADJUSTMENT.test(head)) continue;
      const key = `${s.blockIndex}|${head}`;
      if (!rows.has(key)) rows.set(key, { label: head.trim(), figures: [], reconciliation: Boolean(f.reconciliation) });
      rows.get(key).figures.push({ display: f.display, period: f.periodSource === "table" && f.period ? f.period.text : null, id: f.id });
    }
    return [...rows.values()].filter((r) => r.reconciliation || r.figures.length).slice(0, 20);
  }
  // One-off items in the prose: "a $9.89 billion charge", "net gains on investments of $207 million".
  const ONE_OFF = /\b(?:charges?|impairments?|write[\s-]?(?:downs?|offs?)|restructuring|one[\s-](?:off|time)|non[\s-]?recurring|settlements?|net (?:gains?|losses)|(?:gains?|loss(?:es)?) on)\b/i;
  function oneOffItems(facts) {
    const out = [];
    for (const f of facts) {
      if (!f || f.trade || f.type !== "money" || f.role === "guidance" || f.role === "estimate") continue;
      const s = sourceOf(f);
      if (s.kind === "row") continue;
      const text = String(s.text || "");
      const near = text.slice(Math.max(0, s.matchStart - 70), Math.min(text.length, s.matchEnd + 50));
      if (!ONE_OFF.test(near)) continue;
      out.push({ display: f.display, text: clauseAround(text, s.matchStart, s.matchEnd), id: f.id });
    }
    return out.slice(0, 12);
  }
  function clauseAround(text, start, end) {
    const from = Math.max(text.lastIndexOf(". ", start) + 1, text.lastIndexOf("; ", start) + 1, 0);
    const stops = [text.indexOf(". ", end), text.indexOf("; ", end)].filter((i) => i >= 0);
    const to = stops.length ? Math.min(...stops) : text.length;
    const clause = text.slice(from, to).replace(/^[\s·•▪*–—-]+/, "").trim();
    return clause.length > 180 ? `${clause.slice(0, 177)}…` : clause;
  }

  // Guidance: each figure's new range, the previous one if the page states it, and a status
  // compared by the range's ends; and actual results against guidance for the same period.
  // A guidance range as the page writes it: both ends at the page's own precision ("$1.70B–$1.75B").
  function rangeText(f) {
    if (f.low == null || f.high == null || (f.type !== "money" && f.type !== "perShare")) return f.display;
    const places = Math.max(0, ...[...String(f.raw || "").matchAll(/\d+(?:\.(\d+))?/g)].map((m) => (m[1] ? m[1].length : 0)));
    const unit = (v) => (Math.abs(v) >= 1e12 ? [1e12, "T"] : Math.abs(v) >= 1e9 ? [1e9, "B"] : Math.abs(v) >= 1e6 ? [1e6, "M"] : [1, ""]);
    const [div, letter] = unit(f.high);
    if (f.type === "perShare" || !letter) return f.display;
    const sym = symbol(f.currency);
    const one = (v) => `${v < 0 ? "−" : ""}${sym}${(Math.abs(v) / div).toFixed(places)}${letter}`;
    return `${one(f.low)}–${one(f.high)}${String(f.display).match(/\s±.*$/) ? String(f.display).match(/\s±.*$/)[0] : ""}`;
  }
  function ends(f) {
    if (f.low != null && f.high != null) return [f.low, f.high];
    return [f.value, f.value];
  }
  const FORWARD = /\b(?:expects?|expected|expecting|outlook|guidance|forecasts?|anticipates?|anticipated|projects?|projected|will be|targets?|sees)\b/i;
  function guidanceTracker(facts, list, settled) {
    const guided = facts.filter((f) => f && f.role === "guidance" && f.metric && !f.priorPeriod);
    const out = [];
    for (const f of guided) {
      // The previous guidance: the prior the page links to (a guidance figure in the same sentence).
      // Only a prior that is earlier guidance ("from its previous range of …"), or one for the same
      // period: "(2025: €21.02 billion)" beside 2026 guidance is last year's result, not guidance.
      let previous = null;
      const priorText = f.prior ? String(f.prior.period || "") : "";
      const earlierGuidance = /\b(?:previous|prior|earlier|former|original)\b.*\b(?:guidance|outlook|range|forecast)\b|\bpreviously\b/i.test(priorText) ||
        (f.period && priorText && periodKey(priorText) && periodKey(priorText) === periodKey(f.period.text));
      if (f.prior && earlierGuidance) {
        previous = facts.find((p) => p && p.role === "guidance" && p.priorPeriod && p.metric === f.metric && p.display === f.prior.display && p.sentence === f.sentence) || { display: f.prior.display, value: f.prior.value, low: null, high: null, id: null };
      }
      let status = "New";
      if (previous) {
        const [l1, h1] = ends(f);
        const [l0, h0] = ends(previous);
        const tol = (a, b) => Math.abs(a - b) <= 1e-9 * Math.max(Math.abs(a), Math.abs(b), 1);
        if (tol(l1, l0) && tol(h1, h0)) status = "Held";
        else if (l1 >= l0 && h1 >= h0) status = "Raised";
        else if (l1 <= l0 && h1 <= h0) status = "Lowered";
        else status = h1 - l1 > h0 - l0 ? "Widened" : "Narrowed";
      }
      // The actual result for the same period, when the page gives one.
      const x = list.find((y) => y.id === f.id);
      let actual = null;
      if (x && x.key && !x.key.startsWith("text:")) {
        const result = [...settled.values()].find((y) => y && y.role === "level" && y.firm && !FORWARD.test(sourceOf(y.fact).text || "") && y.metric === x.metric && y.basis === x.basis && y.variant === x.variant && (y.segment || null) === (x.segment || null) && y.key === x.key && y.unit === x.unit);
        if (result) {
          const [lo, hi] = ends(f);
          const slack = result.step / 2;
          const where = result.value > hi + slack ? "above the range" : result.value < lo - slack ? "below the range" : "within the range";
          const point = lo === hi;
          const word = point ? (result.value > hi + slack ? "above guidance" : result.value < lo - slack ? "below guidance" : "in line with guidance") : where;
          actual = { display: shown(result), id: result.id, where: word, text: `${shortPeriod(result.period)} ${metricName(result)} ${shown(result)} vs guidance of ${rangeText(f)}: ${word}` };
        }
      }
      out.push({
        metric: f.metric,
        label: f.label.replace(/^Guidance:\s*/, ""),
        period: f.period ? f.period.text : null,
        current: { display: rangeText(f), id: f.id },
        previous: previous ? { display: previous.low != null ? rangeText(previous) : previous.display, id: previous.id || null } : null,
        status,
        actual,
      });
    }
    return out;
  }

  // ---------------------------------------------------------------------------
  // Helpers
  // ---------------------------------------------------------------------------

  const capital = (s) => (s ? s.charAt(0).toUpperCase() + s.slice(1) : s);
  const rowLabel = (x) => `${x.variant ? `${capital(x.variant)} ` : ""}${x.variant ? (x.metric === "EPS" ? "EPS" : x.metric.toLowerCase()) : x.metric}`;
  // How recent a key is (for the latest period): year, then quarter or half.
  function keyOrder(key) {
    if (!key || key.startsWith("text:")) return -Infinity;
    const [part, y] = key.split("|");
    const year = Number(String(y).replace(/^FY/, ""));
    const sub = /^Q(\d)/.test(part) ? Number(part.slice(1)) : /^H(\d)/.test(part) ? Number(part.slice(1)) * 2 : part === "FY" ? 5 : 0;
    return year * 10 + sub;
  }
  function dedupeChecks(checks) {
    const seen = new Set();
    return checks.filter((c) => {
      const k = `${c.kind}|${[...c.factIds].sort().join(",")}`;
      if (seen.has(k)) return false;
      seen.add(k);
      return true;
    });
  }
  // A calculated figure as an export row (CSV format v1: qualifier "calculated").
  function exportRow(metric, x, c, unit, role) {
    return {
      metric,
      qualifiers: ["calculated", ...(x.basis === "non-GAAP" ? ["non-GAAP"] : []), ...(x.variant ? [x.variant] : [])],
      display: c.display,
      value: c.value,
      unit,
      currency: unit === "money" || unit === "per_share" ? x.currency : null,
      role,
      period: x.period,
      formula: c.formula,
      inputs: c.inputs,
    };
  }
  // The sections with something in them, in the expanded view's order.
  function sectionKeys(r) {
    const keys = [];
    if (r.comparison.length) keys.push("comparison");
    if (r.margins.length) keys.push("margins");
    if (r.segments) keys.push("segments");
    if (r.gaap) keys.push("gaap");
    if (r.guidance.length) keys.push("guidance");
    if (r.checks.length) keys.push("checks");
    return keys;
  }
  const SECTION_TITLES = { comparison: "Comparison", margins: "Margins and ratios", segments: "Segments", gaap: "GAAP vs non-GAAP", guidance: "Guidance", checks: "Worth checking" };
  // Whether Analyst would add at least one section on this page (for Reader's "Switch to Analyst" line).
  const addsSections = (facts) => analyse(facts).sections.length > 0;

  // The sections as plain lines, for Copy as notes, the PDF brief and the Excel Overview:
  // [{ key, title, head: [column names] | null, rows: [[cells]], notes: [text] }].
  function tables(r) {
    const out = [];
    const mark = (c) => (c ? `${c.display}${c.calculated ? " (calculated)" : ""}` : "");
    for (const t of r.comparison) {
      out.push({ key: "comparison", title: `Comparison: ${t.title}`, head: ["Metric", shortPeriod(t.current), shortPeriod(t.prior), "Change"], rows: t.rows.map((row) => [row.label, row.current.display, row.prior.display, mark(row.change)]), notes: [] });
    }
    for (const t of r.margins) {
      out.push({ key: "margins", title: `Margins and ratios: ${t.title}`, head: ["Metric", ...t.periods.map(shortPeriod)], rows: t.rows.map((row) => [row.label, ...row.cells.slice(0, t.periods.length).map(mark)]), notes: [] });
    }
    if (r.segments) {
      const s = r.segments;
      out.push({
        key: "segments",
        title: `Segments (${shortPeriod(s.period)})`,
        head: ["Segment", "Revenue", "Share of total", "Change"],
        rows: s.rows.map((row) => [row.name, row.revenue.display, mark(row.share), row.change ? mark(row.change) : ""]),
        notes: [s.total ? `Total revenue ${s.total.display}` : "No total revenue for this period on the page, so no shares.", ...(s.note ? [s.note] : [])],
      });
    }
    if (r.gaap) {
      const g = r.gaap;
      if (g.pairs.length) out.push({ key: "gaap", title: "GAAP vs non-GAAP", head: ["Metric", "GAAP", "Non-GAAP", "Gap", "Gap % of GAAP"], rows: g.pairs.map((p) => [p.label, p.gaap.display, p.nonGaap.display, mark(p.gap), p.share ? mark(p.share) : ""]), notes: [] });
      if (g.adjustments.length) out.push({ key: "gaap", title: "Adjustment items", head: ["Item", "Figures"], rows: g.adjustments.map((a) => [a.label, a.figures.map((x) => `${x.display}${x.period ? ` (${shortPeriod(x.period)})` : ""}`).join(", ")]), notes: [] });
      if (g.oneOffs.length) out.push({ key: "gaap", title: "One-off items mentioned", head: ["Figure", "Where"], rows: g.oneOffs.map((o) => [o.display, o.text]), notes: [] });
    }
    if (r.guidance.length) {
      out.push({
        key: "guidance",
        title: "Guidance",
        head: ["Metric", "Period", "Guidance", "Previous", "Status"],
        rows: r.guidance.map((g) => [g.label, g.period ? shortPeriod(g.period) : "", g.current.display, g.previous ? g.previous.display : "", g.status]),
        notes: r.guidance.filter((g) => g.actual).map((g) => g.actual.text),
      });
    }
    if (r.checks.length) out.push({ key: "checks", title: "Worth checking", head: null, rows: r.checks.map((c) => [c.text]), notes: [] });
    return out;
  }

  const FrogbotAnalysis = { analyse, addsSections, tables, periodKey, priorKey, figures, basisOf, step, SECTION_TITLES, BASIS_TITLE };
  if (typeof window !== "undefined" && !window.FrogbotAnalysis) window.FrogbotAnalysis = FrogbotAnalysis;
  if (typeof module !== "undefined" && module.exports) module.exports = FrogbotAnalysis;
})();
