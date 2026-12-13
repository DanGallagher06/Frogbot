// Frogbot: reading quote pages, for Trade Analysis (step 26). Defines window.FrogbotQuote.
//
// Everything here comes from what is written on the page: label/value stats in any layout (tables,
// definition lists, key-stat grids, "label value" rows), the price and its change, the quote's own
// timestamp, and a price history table (date, open, high, low, close, volume). From that table it
// calculates period figures, each marked "Calculated from N rows of the table on this page".
// No live data feeds, no network requests, nothing read from chart images, no predictions and no
// buy/sell advice: wordingProblem() rejects such wording, in Frogbot's own lines and in any AI
// summary in this mode.
//
// The chart is only found so the frog can hop along it (decoration); nothing is read from it.
// The calculation and parsing functions are pure (tests/quote-cases.js runs them on hand-checked
// data); read() and the chart need the page.
(() => {
  const root = typeof window !== "undefined" ? window : globalThis;
  if (root.FrogbotQuote) return;

  const collapse = (s) => String(s == null ? "" : s).replace(/\s+/g, " ").trim();

  // ---------------------------------------------------------------------------
  // Numbers, ranges and dates as pages write them
  // ---------------------------------------------------------------------------

  const CURRENCY_SIGN = { "US$": "USD", "HK$": "HKD", "C$": "CAD", "A$": "AUD", $: "USD", "£": "GBP", "€": "EUR", "¥": "JPY", "₹": "INR" };
  const SCALE = { k: 1e3, m: 1e6, b: 1e9, bn: 1e9, t: 1e12, tn: 1e12, thousand: 1e3, million: 1e6, billion: 1e9, trillion: 1e12 };
  const SCALE_LETTER = { 1e3: "K", 1e6: "M", 1e9: "B", 1e12: "T" };
  // A number as a page writes it: an optional sign, currency, digits with separators, a scale
  // ("2.15T", "52.3M", "1.2 billion") and a unit word ("19.6M PAD"). Unicode minus and dashes count
  // as minus signs only directly before the digits.
  const NUMBER = /^([+\-−–]?)\s*(US\$|HK\$|C\$|A\$|[$£€¥₹])?\s*([+\-−–]?)\s*(\d[\d,.]*)\s*(k|m|b|bn|t|tn|thousand|million|billion|trillion)?(?:\s+([A-Za-z]{2,6}))?$/i;

  // The value of digits with separators: "1,234.56", "1.234,56", "1 234" (no), "12,5" (12.5).
  // Returns { value, decimals } or null when the separators don't make sense.
  function digitsValue(d) {
    const dot = d.lastIndexOf(".");
    const comma = d.lastIndexOf(",");
    let whole = d;
    let frac = "";
    const grouped = (s, sep) => {
      const groups = s.split(sep);
      return /^\d{1,3}$/.test(groups[0]) && groups.slice(1).every((g) => /^\d{3}$/.test(g)) ? groups.join("") : null;
    };
    if (dot >= 0 && comma >= 0) {
      const decimal = dot > comma ? "." : ",";
      const thousands = decimal === "." ? "," : ".";
      const at = Math.max(dot, comma);
      frac = d.slice(at + 1);
      whole = grouped(d.slice(0, at), thousands);
      if (whole == null || !/^\d+$/.test(frac)) return null;
    } else if (comma >= 0) {
      const g = grouped(d, ",");
      if (g != null) whole = g;
      else {
        const parts = d.split(",");
        if (parts.length !== 2 || !/^\d+$/.test(parts[0]) || !/^\d{1,2}$/.test(parts[1])) return null;
        whole = parts[0];
        frac = parts[1]; // a decimal comma ("12,5")
      }
    } else if (dot >= 0) {
      const parts = d.split(".");
      if (parts.length === 2) {
        whole = parts[0];
        frac = parts[1];
      } else {
        const g = grouped(d, ".");
        if (g == null) return null;
        whole = g;
      }
    }
    if (!/^\d+$/.test(whole) || (frac && !/^\d+$/.test(frac))) return null;
    return { value: Number(`${whole}${frac ? `.${frac}` : ""}`), decimals: frac.length };
  }

  // A number as written: { value, decimals, currency, scale, unitWord, sign } or null ("N/A", "--").
  function parseNumber(text) {
    const s = collapse(String(text == null ? "" : text).replace(/ /g, " "));
    if (!s || /^(?:n\/a|na|--?|—|–|-|∞)$/i.test(s)) return null;
    const m = s.match(NUMBER);
    if (!m) return null;
    const v = digitsValue(m[4]);
    if (!v) return null;
    const sign = m[1] || m[3] || "";
    const negative = /[-−–]/.test(sign);
    const scaleWord = (m[5] || "").toLowerCase();
    const scale = SCALE[scaleWord] || 1;
    const currency = m[2] ? CURRENCY_SIGN[m[2]] : null;
    return {
      value: (negative ? -1 : 1) * v.value * scale,
      decimals: v.decimals,
      currency,
      scale,
      unitWord: m[6] || null,
      sign: negative ? "-" : sign === "+" ? "+" : "",
    };
  }

  // "0.67%", "(+0.67%)", "-1.2 %": { value, decimals, sign } or null.
  function parsePercent(text) {
    const m = collapse(text).match(/^\(?\s*([+\-−–]?)\s*(\d[\d,.]*)\s*%\s*\)?$/);
    if (!m) return null;
    const v = digitsValue(m[2]);
    if (!v) return null;
    const negative = /[-−–]/.test(m[1]);
    return { value: (negative ? -1 : 1) * v.value, decimals: v.decimals, sign: negative ? "-" : m[1] === "+" ? "+" : "" };
  }

  // "182.10 - 186.40", "182.10–186.40", "$182.10 to $186.40": { low, high } or null.
  function parseRange(text) {
    const s = collapse(text);
    let parts = s.split(/\s+[-–—]\s+|\s*[–—]\s*|\s+to\s+/i);
    if (parts.length !== 2) {
      const m = s.match(/^([^-]*\d)-(\$?\d.*)$/); // "182.10-186.40"
      parts = m ? [m[1], m[2]] : [];
    }
    if (parts.length !== 2) return null;
    const a = parseNumber(parts[0]);
    const b = parseNumber(parts[1]);
    if (!a || !b) return null;
    const [low, high] = a.value <= b.value ? [a, b] : [b, a];
    return { low, high };
  }

  const MONTHS = ["jan", "feb", "mar", "apr", "may", "jun", "jul", "aug", "sep", "oct", "nov", "dec"];
  // A table's date: "Nov 20, 2026", "20 Nov 2026", "2026-11-20", "11/20/2026" (US order unless the
  // first number can't be a month). Returns UTC milliseconds, or null.
  function parseDate(text) {
    const s = collapse(text).replace(/(\d)(?:st|nd|rd|th)\b/g, "$1");
    let y;
    let mo;
    let d;
    let m;
    if ((m = s.match(/^(\d{4})-(\d{1,2})-(\d{1,2})(?:[T ].*)?$/))) [y, mo, d] = [m[1], m[2] - 1, m[3]];
    else if ((m = s.match(/^(?:[A-Za-z]{3,9},?\s+)?([A-Za-z]{3,9})\.?\s+(\d{1,2}),?\s+(\d{4})$/))) [mo, d, y] = [MONTHS.indexOf(m[1].slice(0, 3).toLowerCase()), m[2], m[3]];
    else if ((m = s.match(/^(?:[A-Za-z]{3,9},?\s+)?(\d{1,2})\s+([A-Za-z]{3,9})\.?,?\s+(\d{4})$/))) [d, mo, y] = [m[1], MONTHS.indexOf(m[2].slice(0, 3).toLowerCase()), m[3]];
    else if ((m = s.match(/^(\d{1,2})\/(\d{1,2})\/(\d{4}|\d{2})$/))) {
      const a = Number(m[1]);
      const b = Number(m[2]);
      [mo, d] = a > 12 ? [b - 1, a] : [a - 1, b];
      y = m[3].length === 2 ? 2000 + Number(m[3]) : m[3];
    } else return null;
    y = Number(y);
    mo = Number(mo);
    d = Number(d);
    if (!(mo >= 0 && mo <= 11) || !(d >= 1 && d <= 31) || !(y >= 1900 && y <= 2200)) return null;
    const t = Date.UTC(y, mo, d);
    return new Date(t).getUTCDate() === d ? t : null;
  }

  // "13 Nov 2026" for a UTC timestamp.
  const MONTH_NAMES = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"];
  function dayText(t) {
    if (t == null) return "";
    const d = new Date(t);
    return `${d.getUTCDate()} ${MONTH_NAMES[d.getUTCMonth()]} ${d.getUTCFullYear()}`;
  }
  // "3 Oct – 13 Nov 2026" (or with both years when they differ).
  function spanText(a, b) {
    const x = new Date(a);
    const y = new Date(b);
    if (x.getUTCFullYear() === y.getUTCFullYear()) return `${x.getUTCDate()} ${MONTH_NAMES[x.getUTCMonth()]} – ${dayText(b)}`;
    return `${dayText(a)} – ${dayText(b)}`;
  }

  // ---------------------------------------------------------------------------
  // Formatting (Frogbot's own figures: the calculated ones and the context lines)
  // ---------------------------------------------------------------------------

  const SYMBOL = { USD: "$", GBP: "£", EUR: "€", JPY: "¥", INR: "₹", CAD: "C$", AUD: "A$", HKD: "HK$" };
  const round = (v, d) => {
    const f = 10 ** d;
    return Math.round((v + Number.EPSILON * Math.sign(v)) * f) / f;
  };
  const grouped = (v, d) => Math.abs(v).toLocaleString("en-US", { minimumFractionDigits: d, maximumFractionDigits: d });
  // A price, with the page's decimals (at least 2) and its currency's symbol when known.
  function priceText(v, currency, decimals = 2, signed = false) {
    const d = Math.max(2, Math.min(decimals, 6));
    const sign = v < 0 ? "−" : signed && v > 0 ? "+" : "";
    return `${sign}${(currency && SYMBOL[currency]) || ""}${grouped(round(v, d), d)}`;
  }
  const percentText = (v, signed = true, d = 2) => `${v < 0 ? "−" : signed && v > 0 ? "+" : ""}${grouped(round(v, d), d)}%`;
  // 52,341,200 -> "52.34M"; under a million with separators.
  function countText(v) {
    const a = Math.abs(v);
    for (const s of [1e12, 1e9, 1e6]) if (a >= s) return `${v < 0 ? "−" : ""}${grouped(round(a / s, 2), 2)}${SCALE_LETTER[s]}`;
    return `${v < 0 ? "−" : ""}${grouped(Math.round(a), 0)}`;
  }

  // ---------------------------------------------------------------------------
  // Wording: never predictions, targets, signals or advice
  // ---------------------------------------------------------------------------

  const ADVICE = /\b(?:buy(?:s|ing)?|sell(?:s|ing)?|bull(?:s|ish)?|bear(?:s|ish)?|(?:price\s+)?targets?|forecast(?:s|ed|ing)?|predict(?:s|ed|ing|ion|ions)?|expect(?:s|ed|ing|ation|ations)?|signals?|recommend(?:s|ed|ing|ation|ations)?|outperform(?:s|ing)?|underperform(?:s|ing)?|overweight|underweight|upside|downside|breakout|break(?:s|ing)?\s+out|overbought|oversold|support\s+level|resistance(?:\s+level)?|undervalued|overvalued|bargain|cheap|opportunit(?:y|ies)|strong\s+(?:buy|sell)|accumulate|go(?:ing)?\s+(?:long|short)|entry\s+point|stop[\s-]loss|should|will\s+(?:likely\s+)?(?:rise|fall|climb|drop|rebound|recover|rally|crash|soar|plunge|go|continue|reach|hit|break))\b/i;
  // The first piece of advice or prediction wording in a text, or null.
  function wordingProblem(text) {
    const m = String(text || "").match(ADVICE);
    return m ? m[0] : null;
  }

  // ---------------------------------------------------------------------------
  // Price history: the calculations
  // ---------------------------------------------------------------------------

  const mean = (xs) => xs.reduce((a, b) => a + b, 0) / xs.length;
  // Sample standard deviation (n − 1).
  function stdev(xs) {
    if (xs.length < 2) return null;
    const m = mean(xs);
    return Math.sqrt(xs.reduce((a, x) => a + (x - m) ** 2, 0) / (xs.length - 1));
  }

  // rows: [{ date (UTC ms), open, high, low, close, adjClose, volume }] in any order, as the table
  // lists them (index = the table's own row order). Returns the period's figures:
  // [{ key, label, value, type, display, detail, rows (table row indexes used), formula, when }].
  // Daily changes compare each row with the one before it in date order: trading days, so weekends
  // and missing days are simply skipped. Rows without a close are left out (and counted).
  function historyStats(rows, options = {}) {
    const currency = options.currency || null;
    const decimals = options.decimals ?? 2;
    const usable = rows.map((r, index) => ({ ...r, index })).filter((r) => Number.isFinite(r.close) && r.date != null);
    const skipped = rows.length - usable.length;
    usable.sort((a, b) => a.date - b.date);
    const n = usable.length;
    const out = [];
    if (n < 2) return { stats: out, n, skipped, first: usable[0] || null, last: usable[n - 1] || null };
    const first = usable[0];
    const last = usable[n - 1];
    const price = (v, signed = false) => priceText(v, currency, decimals, signed);
    const span = spanText(first.date, last.date);
    const DAILY = "Each day's change is its close minus the previous row's close, divided by the previous row's close (rows in date order, so weekends and missing days are skipped)";

    // Change over the period shown.
    const change = last.close - first.close;
    const changePct = (change / first.close) * 100;
    out.push({
      key: "periodChange", label: "Change over the period", value: round(changePct, 2), type: "percent",
      display: percentText(changePct), detail: `${price(change, true)}, from ${price(first.close)} (${dayText(first.date)}) to ${price(last.close)} (${dayText(last.date)})`,
      rows: [first.index, last.index], when: span,
      formula: `(Last close − first close) ÷ first close × 100 = (${price(last.close)} − ${price(first.close)}) ÷ ${price(first.close)} × 100 = ${percentText(changePct)}.`,
    });

    // Highest high and lowest low (the close where there's no High or Low column).
    const hasHL = usable.every((r) => Number.isFinite(r.high) && Number.isFinite(r.low));
    const hi = usable.reduce((a, r) => ((hasHL ? r.high : r.close) > (hasHL ? a.high : a.close) ? r : a), usable[0]);
    const lo = usable.reduce((a, r) => ((hasHL ? r.low : r.close) < (hasHL ? a.low : a.close) ? r : a), usable[0]);
    const hiV = hasHL ? hi.high : hi.close;
    const loV = hasHL ? lo.low : lo.close;
    out.push({
      key: "periodHigh", label: hasHL ? "Highest high" : "Highest close", value: hiV, type: "money", display: price(hiV), detail: dayText(hi.date),
      rows: [hi.index], when: dayText(hi.date), formula: `The largest value in the ${hasHL ? "High" : "Close"} column, on ${dayText(hi.date)}.`,
    });
    out.push({
      key: "periodLow", label: hasHL ? "Lowest low" : "Lowest close", value: loV, type: "money", display: price(loV), detail: dayText(lo.date),
      rows: [lo.index], when: dayText(lo.date), formula: `The smallest value in the ${hasHL ? "Low" : "Close"} column, on ${dayText(lo.date)}.`,
    });

    // Daily changes.
    const daily = [];
    for (let i = 1; i < n; i++) daily.push({ pct: ((usable[i].close - usable[i - 1].close) / usable[i - 1].close) * 100, row: usable[i], prev: usable[i - 1] });
    const rise = daily.reduce((a, x) => (x.pct > 0 && (!a || x.pct > a.pct) ? x : a), null);
    const fall = daily.reduce((a, x) => (x.pct < 0 && (!a || x.pct < a.pct) ? x : a), null);
    if (rise) {
      out.push({
        key: "biggestRise", label: "Biggest daily rise", value: round(rise.pct, 2), type: "percent", display: percentText(rise.pct), detail: dayText(rise.row.date),
        rows: [rise.prev.index, rise.row.index], when: dayText(rise.row.date),
        formula: `${DAILY}. The largest rise: (${price(rise.row.close)} − ${price(rise.prev.close)}) ÷ ${price(rise.prev.close)} × 100 = ${percentText(rise.pct)}, on ${dayText(rise.row.date)}.`,
      });
    }
    if (fall) {
      out.push({
        key: "biggestFall", label: "Biggest daily fall", value: round(fall.pct, 2), type: "percent", display: percentText(fall.pct), detail: dayText(fall.row.date),
        rows: [fall.prev.index, fall.row.index], when: dayText(fall.row.date),
        formula: `${DAILY}. The largest fall: (${price(fall.row.close)} − ${price(fall.prev.close)}) ÷ ${price(fall.prev.close)} × 100 = ${percentText(fall.pct)}, on ${dayText(fall.row.date)}.`,
      });
    }
    const all = usable.map((r) => r.index);
    const avgMove = mean(daily.map((x) => Math.abs(x.pct)));
    out.push({
      key: "averageMove", label: "Average daily move", value: round(avgMove, 2), type: "percent", display: percentText(avgMove, false), rows: all, when: span,
      formula: `${DAILY}. The average size of the ${daily.length} daily changes, ignoring whether they were rises or falls.`,
    });
    const sd = stdev(daily.map((x) => x.pct));
    if (sd != null) {
      out.push({
        key: "volatility", label: "Volatility (daily)", value: round(sd, 2), type: "percent", display: percentText(sd, false), rows: all, when: span,
        formula: `${DAILY}. The standard deviation of the ${daily.length} daily % changes (sample standard deviation, dividing by ${daily.length - 1}).`,
      });
    }

    // Moving averages of the close.
    for (const k of [5, 20]) {
      if (n < k) continue;
      const lastK = usable.slice(-k);
      const ma = mean(lastK.map((r) => r.close));
      out.push({
        key: `ma${k}`, label: `${k}-day moving average`, value: round(ma, Math.max(2, decimals)), type: "money", display: price(ma), rows: lastK.map((r) => r.index),
        when: spanText(lastK[0].date, last.date), formula: `The average of the last ${k} closes (${dayText(lastK[0].date)} to ${dayText(last.date)}).`,
      });
    }

    // Up days and down days, and the current streak.
    const up = daily.filter((x) => x.pct > 0).length;
    const down = daily.filter((x) => x.pct < 0).length;
    const flat = daily.length - up - down;
    out.push({
      key: "upDown", label: "Up days vs down days", value: up, type: "count", display: `${up} up · ${down} down`, rows: all, when: span, extra: { up, down, flat },
      formula: `${DAILY}. Days whose close was above the previous row's close count as up (${up}), below it as down (${down})${flat ? `; ${flat} unchanged` : ""}.`,
    });
    const lastSign = Math.sign(daily[daily.length - 1].pct);
    if (lastSign !== 0) {
      let streak = 0;
      for (let i = daily.length - 1; i >= 0 && Math.sign(daily[i].pct) === lastSign; i--) streak += 1;
      const word = lastSign > 0 ? "up" : "down";
      const streakRows = usable.slice(-(streak + 1)).map((r) => r.index);
      out.push({
        key: "streak", label: "Current streak", value: streak, type: "count", display: `${word} ${streak} day${streak === 1 ? "" : "s"}`, direction: word, rows: streakRows,
        when: spanText(usable[n - 1 - streak].date, last.date),
        formula: `Counting back from the latest row (${dayText(last.date)}): ${streak} day${streak === 1 ? "" : "s"} in a row with the close ${lastSign > 0 ? "above" : "below"} the previous row's close.`,
      });
    }

    // The latest volume against the period's average (in the currency, when the table writes it as money).
    const vol = (v) => `${options.volumeCurrency && SYMBOL[options.volumeCurrency] ? SYMBOL[options.volumeCurrency] : ""}${countText(v)}`;
    if (usable.every((r) => Number.isFinite(r.volume)) && Number.isFinite(last.volume)) {
      const avg = mean(usable.map((r) => r.volume));
      if (avg > 0) {
        const ratio = last.volume / avg;
        out.push({
          key: "volumeRatio", label: "Latest volume vs period average", value: round(ratio, 2), type: "multiple", display: `${round(ratio, 1).toFixed(1)}×`,
          detail: `${vol(last.volume)} vs ${vol(avg)}`, rows: all, when: dayText(last.date),
          formula: `The latest row's volume (${vol(last.volume)}, ${dayText(last.date)}) ÷ the average volume of all ${n} rows (${vol(avg)}) = ${round(ratio, 2).toFixed(2)}×.`,
        });
      }
    }
    return { stats: out, n, skipped, first, last, daily };
  }

  // ---------------------------------------------------------------------------
  // Context lines: up to three factual lines from the figures (never predictions)
  // ---------------------------------------------------------------------------

  // q: { price, changePercent, week52: { low, high }, volume, avgVolume } (numbers), history (from
  // historyStats). Returns [{ text, key, raws: [figures as written in the text] }].
  function contextLines(q, history) {
    const lines = [];
    const price = q.price;
    if (Number.isFinite(price) && q.week52 && Number.isFinite(q.week52.high) && Number.isFinite(q.week52.low) && q.week52.high > q.week52.low) {
      const below = ((q.week52.high - price) / q.week52.high) * 100;
      const above = ((price - q.week52.low) / q.week52.low) * 100;
      if (price >= q.week52.high) lines.push({ key: "week52", text: "Trading at its 52-week high", raws: [] });
      else if (price <= q.week52.low) lines.push({ key: "week52", text: "Trading at its 52-week low", raws: [] });
      else if (below <= above) {
        const raw = percentText(below, false, 1);
        lines.push({ key: "week52", text: `Trading ${raw} below its 52-week high`, raws: [raw] });
      } else {
        const raw = percentText(above, false, 1);
        lines.push({ key: "week52", text: `Trading ${raw} above its 52-week low`, raws: [raw] });
      }
    }
    const daily = history && history.daily ? history.daily : [];
    if (Number.isFinite(q.changePercent) && q.changePercent !== 0 && daily.length >= 5) {
      const today = Math.abs(q.changePercent);
      const others = daily.map((x) => Math.abs(x.pct));
      const raw = percentText(q.changePercent, true, Math.max(1, Math.min(2, q.changeDecimals ?? 2)));
      const days = history.n;
      if (others.every((x) => today >= x - 0.005)) lines.push({ key: "move", text: `Today's move (${raw}) is the biggest in the ${days} days shown`, raws: [raw] });
      else if (others.every((x) => today <= x + 0.005)) lines.push({ key: "move", text: `Today's move (${raw}) is the smallest in the ${days} days shown`, raws: [raw] });
    }
    const ratio = history && history.stats ? history.stats.find((s) => s.key === "volumeRatio") : null;
    if (ratio && (ratio.value >= 1.25 || ratio.value <= 0.8)) {
      lines.push({ key: "volume", text: `Volume is ${ratio.display} the period average`, raws: [ratio.display] });
    } else if (!ratio && Number.isFinite(q.volume) && Number.isFinite(q.avgVolume) && q.avgVolume > 0) {
      const r = q.volume / q.avgVolume;
      if (r >= 1.25 || r <= 0.8) {
        const raw = `${round(r, 1).toFixed(1)}×`;
        lines.push({ key: "volume", text: `Volume is ${raw} its average volume`, raws: [raw] });
      }
    }
    const streak = history && history.stats ? history.stats.find((s) => s.key === "streak") : null;
    if (streak && streak.value >= 3) lines.push({ key: "streak", text: `Closed ${streak.direction} ${streak.value} days in a row`, raws: [String(streak.value)] });
    const period = history && history.stats ? history.stats.find((s) => s.key === "periodChange") : null;
    if (period) lines.push({ key: "period", text: `${period.value >= 0 ? "Up" : "Down"} ${percentText(Math.abs(period.value), false)} over the ${history.n} days shown`, raws: [percentText(Math.abs(period.value), false)] });
    return lines.filter((l) => !wordingProblem(l.text)).slice(0, 3);
  }

  // ---------------------------------------------------------------------------
  // Reading the page
  // ---------------------------------------------------------------------------

  // The stats Trade Analysis reads: key, name, label (a regular expression for the whole label,
  // without anchors), kind (how the value is read) and section (the expanded view's).
  const STATS = [
    ["price", "Price", String.raw`last(?:\s+(?:price|trade|sale|traded price))?|price|current price|share price|market price|price \((?:usd|gbp|eur)\)`, "price", "quote"],
    ["change", "Change", String.raw`change|chg\.?|net change|day'?s change|price change`, "change", "quote"],
    ["changePercent", "% change", String.raw`%\s*change|change\s*%|%\s*chg\.?|chg\.?\s*%|percent change|change \(%\)|24h change|24h %|24h % change|price change \(24h\)|change \(24h\)`, "percent", "quote"],
    ["previousClose", "Previous close", String.raw`prev(?:ious|\.)?\s*close`, "price", "quote"],
    ["open", "Open", String.raw`open|open price|opening price|today'?s open`, "price", "quote"],
    ["dayHigh", "Day's high", String.raw`day'?s high|day high|today'?s high|intraday high|high`, "price", "ranges"],
    ["dayLow", "Day's low", String.raw`day'?s low|day low|today'?s low|intraday low|low`, "price", "ranges"],
    ["dayRange", "Day's range", String.raw`day'?s\s+range|day range|today'?s range|intraday range|daily range|day'?s low\s*[-–/]\s*high`, "range", "ranges"],
    ["week52Range", "52-week range", String.raw`52[\s-]*(?:week|wk)\.?\s+range|52[\s-]*(?:week|wk)\.?\s+low\s*[-–/]\s*high`, "range", "ranges"],
    ["week52High", "52-week high", String.raw`52[\s-]*(?:week|wk)\.?\s+high`, "price", "ranges"],
    ["week52Low", "52-week low", String.raw`52[\s-]*(?:week|wk)\.?\s+low`, "price", "ranges"],
    ["range24h", "24h range", String.raw`24h range|24[\s-]?(?:hour|hr) range|24h low\s*[-–/]\s*high`, "range", "ranges"],
    ["high24h", "24h high", String.raw`24h high|24[\s-]?(?:hour|hr) high|high \(24h\)`, "price", "ranges"],
    ["low24h", "24h low", String.raw`24h low|24[\s-]?(?:hour|hr) low|low \(24h\)`, "price", "ranges"],
    ["volume", "Volume", String.raw`volume|vol\.?|today'?s volume|share volume`, "count", "quote"],
    ["avgVolume", "Average volume", String.raw`(?:avg\.?|average)\s*(?:daily\s+)?vol(?:ume|\.)?(?:\s*\((?:3m|3 ?mo|10d|10 ?day|30d|30 ?day|50d|65d|3 month)\))?`, "count", "quote"],
    ["volume24h", "24h volume", String.raw`24h (?:trading )?volume|24[\s-]?(?:hour|hr) (?:trading )?volume|volume \(24h\)|vol(?:ume)? 24h`, "amount", "quote"],
    ["marketCap", "Market cap", String.raw`market\s+cap(?:italization|italisation)?(?:\s*\((?:intraday|usd)\))?|mkt\.?\s*cap`, "money", "valuation"],
    ["pe", "P/E ratio", String.raw`(?:p\/e|pe|price[\s/-]*(?:to[\s-]*)?earnings)(?:\s+ratio)?(?:\s*\((?:ttm|trailing)\))?`, "number", "valuation"],
    ["eps", "EPS (TTM)", String.raw`eps(?:\s*\((?:ttm|diluted)\))?|earnings per share(?:\s*\(ttm\))?`, "perShare", "valuation"],
    ["dividendYield", "Dividend & yield", String.raw`(?:forward\s+)?div(?:idend|\.)?\s*(?:&|and|\/)\s*yield`, "dividendYield", "valuation"],
    ["dividend", "Dividend", String.raw`(?:annual\s+|forward\s+|quarterly\s+)?dividend(?:\s+per share|\s+\(annual\))?|div\.?`, "perShare", "valuation"],
    ["yield", "Dividend yield", String.raw`(?:dividend\s+|div\.?\s+)?yield(?:\s*\(%\))?`, "percent", "valuation"],
    ["beta", "Beta", String.raw`beta(?:\s*\((?:5y|3y)(?: monthly)?\))?`, "number", "valuation"],
    ["bid", "Bid", String.raw`bid(?: price)?`, "bidask", "quote"],
    ["ask", "Ask", String.raw`ask(?: price)?|offer`, "bidask", "quote"],
    ["supply", "Circulating supply", String.raw`circulating supply`, "count", "valuation"],
    // The page's own analysts' target (Yahoo's "1y Target Est"): shown as theirs, an estimate, in
    // the Valuation group only; never on the card's stats, in context lines or in any summary.
    ["target", "Analyst 1y target (from page)", String.raw`1y target est\.?|1[\s-]?y(?:ea)?r? target(?: est(?:imate)?)?|(?:analyst |mean |average |median )?(?:1[\s-]?y(?:ea)?r? )?price target`, "price", "valuation"],
    ["ath", "All-time high", String.raw`all[\s-]time high|ath`, "price", "ranges"],
    ["athDate", "All-time high date", String.raw`(?:all[\s-]time high|ath)\s+date|date of (?:the )?all[\s-]time high`, "date", "ranges"],
  ].map(([key, name, label, kind, section]) => ({
    key, name, kind, section,
    whole: new RegExp(`^(?:${label})$`, "i"),
    lead: new RegExp(`^(?:${label})\\s*:?\\s+(?=[-+−$£€¥₹\\d])`, "i"),
  }));
  const STAT = Object.fromEntries(STATS.map((s) => [s.key, s]));

  // A label as written: without a trailing colon, footnote marks or info icons.
  const labelText = (t) => collapse(t).replace(/\s*[:*†‡ⓘ?]+\s*$/, "").replace(/\s*\(\s*\)$/, "");
  const statFor = (label) => STATS.find((s) => s.whole.test(labelText(label))) || null;

  // Number-like pieces of a value's text, with their offsets: "182.10 - 186.40" has two.
  const TOKEN = /(?:US\$|HK\$|C\$|A\$|[$£€¥₹])?[+\-−]?(?:US\$|HK\$|C\$|A\$|[$£€¥₹])?\d[\d,.]*(?:\s?(?:[KMBT]|bn|tn)(?![A-Za-z]))?(?:\s?%)?/g;
  function tokens(text) {
    const out = [];
    TOKEN.lastIndex = 0;
    let m;
    while ((m = TOKEN.exec(text))) {
      // Not a sentence's full stop or comma after the number.
      const raw = m[0].replace(/[.,]+$/, "");
      if (/\d/.test(raw)) out.push({ raw, start: m.index, end: m.index + raw.length });
    }
    return out;
  }
  const DATE_IN = /\b(?:[A-Z][a-z]{2,8}\.?\s+\d{1,2},?\s+\d{4}|\d{1,2}\s+[A-Z][a-z]{2,8}\.?\s+\d{4}|\d{4}-\d{2}-\d{2}|\d{1,2}\/\d{1,2}\/\d{4})\b/;

  // A stat's value from its element's text: { kind, value?, low?, high?, percent?, parts: [{ start,
  // end, type }] (offsets in the text, to highlight), raw } or null.
  function readValue(stat, text) {
    const t = String(text || "");
    if (collapse(t).length > 64 || !/\d/.test(t)) return null;
    const toks = tokens(t);
    const num = (tok) => tok && parseNumber(tok.raw.replace(/%$/, ""));
    const part = (tok, type) => ({ start: tok.start, end: tok.end, type });
    const dates = [];
    for (const m of t.matchAll(new RegExp(DATE_IN.source, "g"))) dates.push([m.index, m.index + m[0].length]);
    const inDate = (x) => dates.some(([a, b]) => x.start >= a && x.end <= b) || /^\s*[a-z]/i.test(t.slice(x.end, x.end + 2)) && /^\d{1,2}$/.test(x.raw);
    const firstNumber = toks.find((x) => !/%\s*$/.test(x.raw) && !(stat.kind === "price" && inDate(x)));
    switch (stat.kind) {
      case "price":
      case "perShare":
      case "money":
      case "amount":
      case "count":
      case "number":
      case "bidask": {
        const tok = firstNumber;
        const n = num(tok);
        if (!n) return null;
        // Bid/ask: "184.10 x 800" (the size isn't the price).
        const type = stat.kind === "count" || stat.kind === "number" ? "count" : stat.kind === "amount" ? (n.currency ? "money" : "count") : stat.kind === "perShare" ? "perShare" : "money";
        // A unit word after the figure ("19.6M PAD").
        const word = t.slice(tok.end).match(/^\s+([A-Z]{2,6})(?![A-Za-z])/);
        const out = { kind: stat.kind, value: n.value, currency: n.currency, decimals: n.decimals, scale: n.scale, unitWord: n.unitWord || (word ? word[1] : null), raw: collapse(tok.raw), parts: [part(tok, type)], type };
        if (stat.key === "ath") {
          const d = collapse(t).match(DATE_IN);
          if (d) out.date = d[0];
        }
        return out;
      }
      case "percent": {
        const tok = toks.find((x) => /%\s*$/.test(x.raw));
        const p = tok && parsePercent(tok.raw);
        if (!p) return null;
        return { kind: "percent", value: p.value, decimals: p.decimals, sign: p.sign, raw: collapse(tok.raw), parts: [part(tok, "percent")], type: "percent" };
      }
      case "change": {
        // "+1.24 (+0.67%)", "-0.85", "▼ 0.85"
        const tok = firstNumber;
        const n = num(tok);
        if (!n) return null;
        const pctTok = toks.find((x) => /%\s*$/.test(x.raw));
        const p = pctTok ? parsePercent(pctTok.raw) : null;
        const arrow = /[▼↓]/.test(t) ? -1 : /[▲↑]/.test(t) ? 1 : 0;
        const value = arrow && !n.sign ? arrow * Math.abs(n.value) : n.value;
        const out = { kind: "change", value, decimals: n.decimals, currency: n.currency, signed: Boolean(n.sign || arrow), raw: collapse(tok.raw), parts: [part(tok, "money")], type: "money" };
        if (p) {
          out.percent = arrow && !p.sign ? arrow * Math.abs(p.value) : p.value;
          out.percentRaw = collapse(pctTok.raw).replace(/^\(|\)$/g, "");
          out.percentDecimals = p.decimals;
          out.parts.push(part(pctTok, "percent"));
        }
        return out;
      }
      case "range": {
        const nums = toks.filter((x) => !/%\s*$/.test(x.raw));
        if (nums.length < 2) return null;
        const between = t.slice(nums[0].end, nums[1].start);
        let second = nums[1];
        // "182.10-186.40": the second number's "-" is the separator.
        if (!/^\s*(?:[-–—]|to)\s*$/i.test(between)) {
          if (between.trim() === "" && /^[-−]/.test(second.raw)) second = { ...second, raw: second.raw.slice(1), start: second.start + 1 };
          else return null;
        }
        const a = num(nums[0]);
        const b = num(second);
        if (!a || !b) return null;
        const [lo, hi] = a.value <= b.value ? [[a, nums[0]], [b, second]] : [[b, second], [a, nums[0]]];
        return {
          kind: "range", low: lo[0].value, high: hi[0].value, currency: a.currency || b.currency, decimals: Math.max(a.decimals, b.decimals),
          raw: `${collapse(lo[1].raw)} – ${collapse(hi[1].raw)}`, parts: [part(nums[0], "money"), part(second, "money")], type: "money",
        };
      }
      case "dividendYield": {
        // "0.96 (0.52%)", or "N/A (N/A)"
        const tok = firstNumber;
        const n = num(tok);
        const pctTok = toks.find((x) => /%\s*$/.test(x.raw));
        const p = pctTok ? parsePercent(pctTok.raw) : null;
        if (!n && !p) return null;
        const out = { kind: "dividendYield", parts: [], type: "perShare" };
        if (n) Object.assign(out, { value: n.value, currency: n.currency, decimals: n.decimals, raw: collapse(tok.raw) }) && out.parts.push(part(tok, "perShare"));
        if (p) Object.assign(out, { percent: p.value, percentRaw: collapse(pctTok.raw).replace(/^\(|\)$/g, ""), percentDecimals: p.decimals }) && out.parts.push(part(pctTok, "percent"));
        return out;
      }
      case "date": {
        const d = collapse(t).match(DATE_IN);
        return d ? { kind: "date", raw: d[0], parts: [], type: "date" } : null;
      }
      default:
        return null;
    }
  }

  // Elements Frogbot never reads: its own, scripts, and hidden ones.
  const SKIP = "[data-frogbot], script, style, noscript, template, svg, canvas, button, select, option, input, textarea";
  const visible = (el) => Boolean(el && el.getClientRects && el.getClientRects().length) && getComputedStyle(el).visibility === "visible" && !el.closest("[aria-hidden='true']");

  // The stats on the page, in any layout: Map key -> { stat, value, label (element), el (value element) }.
  // The first of each found wins: tables, then definition lists, then grids, then "label value" rows.
  function readStats(scope) {
    const found = new Map();
    const consider = (labelEl, valueEl, how, text = null) => {
      if (!valueEl || valueEl.closest(SKIP) || !visible(valueEl)) return false;
      // A table's column headings are labels, never values ("Price" beside "52 Wk Change %" on a
      // markets board); nor is another label.
      if (valueEl.closest("th, thead") || statFor(valueEl.textContent)) return false;
      let stat = statFor(labelEl.textContent);
      if (!stat || found.has(stat.key)) return false;
      let value = readValue(stat, text == null ? valueEl.textContent : text);
      // "Dividend 0.32%" (Google Finance): the yield.
      if (!value && stat.key === "dividend" && !found.has("yield")) {
        value = readValue(STAT.yield, text == null ? valueEl.textContent : text);
        if (value) stat = STAT.yield;
      }
      if (!value) return false;
      found.set(stat.key, { stat, value, labelEl, el: valueEl, how, offset: text == null ? 0 : valueEl.textContent.indexOf(text) });
      return true;
    };
    // 1. Table rows: label | value (| label | value ...).
    for (const tr of scope.querySelectorAll("tr")) {
      if (tr.closest("thead") || tr.closest(SKIP)) continue;
      const cells = [...tr.children].filter((c) => c.tagName === "TD" || c.tagName === "TH");
      if (cells.length % 2 !== 0 || cells.length > 6) continue;
      for (let i = 0; i < cells.length; i += 2) consider(cells[i], cells[i + 1], "table");
    }
    // 2. Definition lists.
    for (const dt of scope.querySelectorAll("dt")) {
      let dd = dt.nextElementSibling;
      while (dd && dd.tagName !== "DD" && dd.tagName !== "DT") dd = dd.nextElementSibling;
      if (dd && dd.tagName === "DD") consider(dt, dd, "list");
    }
    // 3. Grids: an element that is only a label, then its value (the next element, or the next one
    //    after its wrapper).
    const candidates = scope.querySelectorAll("span, div, p, li, label, strong, b, small, h3, h4, h5, h6, abbr, em");
    let checked = 0;
    for (const el of candidates) {
      if (++checked > 8000) break;
      if (el.children.length > 2 || el.closest(SKIP)) continue;
      const t = collapse(el.textContent);
      if (!t || t.length > 40 || !statFor(t)) continue;
      if ([...el.children].some((c) => collapse(c.textContent) === t)) continue; // the innermost one
      let value = el.nextElementSibling;
      let wrapper = el;
      while (!value && wrapper.parentElement && wrapper.parentElement !== scope && collapse(wrapper.parentElement.textContent) === t) {
        wrapper = wrapper.parentElement;
        value = wrapper.nextElementSibling;
      }
      if (value && !consider(el, value, "grid")) {
        // A date on its own first ("Oct 06, 2025 (1y ago)", then "$126,198.07"): the figure is next.
        const dated = collapse(value.textContent).match(DATE_IN);
        const stat = statFor(t);
        let next = value;
        for (let up = 0; next && !next.nextElementSibling && up < 2; up++) next = next.parentElement;
        next = next ? next.nextElementSibling : null;
        if (dated && stat && stat.key === "ath" && collapse(value.textContent).replace(dated[0], "").replace(/\([^)]*\)/g, "").trim() === "" && consider(el, next, "grid")) {
          found.get("ath").value.date = dated[0];
        }
      }
    }
    // 4. "label value" rows: "Volume 52,341,200" in one element.
    for (const el of scope.querySelectorAll("li, p, div, span, td")) {
      if (el.closest(SKIP) || [...el.children].some((c) => /^(?:DIV|P|LI|UL|OL|TABLE|SECTION)$/.test(c.tagName))) continue;
      const t = collapse(el.textContent);
      if (!t || t.length > 72 || !/\d/.test(t)) continue;
      for (const stat of STATS) {
        if (found.has(stat.key)) continue;
        const m = t.match(stat.lead);
        if (!m) continue;
        // The value: the text after the label, found in the element's own text.
        const after = t.slice(m[0].length);
        const offset = el.textContent.lastIndexOf(after);
        if (offset < 0) continue;
        const value = readValue(stat, after);
        if (!value || !visible(el)) continue;
        found.set(stat.key, { stat, value, labelEl: el, el, how: "row", offset });
        break;
      }
    }
    return found;
  }

  // The quote's price when no label names it: elements the page marks as the price, else the
  // largest number on the page written on its own (only on a page with stats around it).
  const PRICE_HINTS = "[data-testid='qsp-price'], [itemprop='price'], [data-test='instrument-price-last'], [data-test='text-cdp-price-display'], [data-field='regularMarketPrice'], [data-symbol][data-field='price'], .price-current, .last-price";
  const OWN_PRICE = "[data-testid='qsp-price'], [itemprop='price'], [data-test='instrument-price-last'], [data-test='text-cdp-price-display']";
  const ALONE_PRICE = /^(?:US\$|HK\$|C\$|A\$|[$£€¥₹])?\s?\d[\d,]*(?:\.\d+)?(?:\s?(?:USD|GBP|EUR))?$/;
  function findPrice(scope, statsFound) {
    const hinted = [...scope.querySelectorAll(PRICE_HINTS)].filter((el) => !el.closest(SKIP) && visible(el));
    // A markets board or ticker strip marks many prices (one per symbol): none of them is the
    // page's quote.
    const symbols = new Set(hinted.map((el) => el.getAttribute("data-symbol")).filter(Boolean));
    const board = symbols.size > 2 || (!symbols.size && hinted.length > 2);
    for (const el of board ? hinted.filter((x) => x.matches(OWN_PRICE)) : hinted) {
      const v = readValue(STAT.price, el.textContent);
      if (v) return { value: v, el, how: "hint", offset: 0 };
    }
    if (statsFound < 2) return null;
    let best = null;
    let checked = 0;
    for (const el of scope.querySelectorAll("span, div, p, strong, b, h2, h3, data, fin-streamer")) {
      if (++checked > 6000) break;
      if (el.children.length || el.closest(SKIP) || el.closest("table")) continue;
      const t = collapse(el.textContent);
      if (!ALONE_PRICE.test(t) || !visible(el)) continue;
      const size = parseFloat(getComputedStyle(el).fontSize) || 0;
      if (size < 22) continue;
      if (!best || size > best.size) best = { el, size };
    }
    if (!best) return null;
    const v = readValue(STAT.price, best.el.textContent);
    return v ? { value: v, el: best.el, how: "size", offset: 0 } : null;
  }

  // The change beside the price ("+1.24 (+0.67%)", or the two apart), from the elements after it.
  const CHANGE_TEXT = /^(?:[▲▼↑↓]\s*)?[+\-−]?\s*(?:US\$|[$£€¥₹])?\d[\d,]*(?:\.\d+)?\s*(?:\(\s*[+\-−]?\d[\d.,]*\s*%\s*\))?$|^\(?\s*(?:[▲▼↑↓]\s*)?[+\-−]?\d[\d.,]*\s*%\s*\)?$/;
  // The direction a page gives a figure without a sign: its own or a parent's data attribute or
  // class ("data-change=down", "txt-negative", "PercentageChange--up"). -1, 1 or 0.
  const DOWN = /(?:^|[\s_-])(?:down|negative|neg|loss|decrease|red)(?:$|[\s_-])/i;
  const UP = /(?:^|[\s_-])(?:up|positive|pos|gain|increase|green)(?:$|[\s_-])/i;
  function directionOf(el) {
    for (let n = el, i = 0; n && i < 3; n = n.parentElement, i++) {
      const said = [n.getAttribute("data-change"), n.getAttribute("data-trend"), n.getAttribute("data-direction"), n.getAttribute("color"), typeof n.className === "string" ? n.className : ""].filter(Boolean).join(" ");
      if (DOWN.test(said)) return -1;
      if (UP.test(said)) return 1;
    }
    return 0;
  }
  const PERIOD_AFTER = /\s*(?:\(\s*(?:24h|1d|today)\s*\)|24h|today)\s*$/i;

  function findChange(priceEl) {
    let scope = priceEl;
    for (let up = 0; up < 3 && scope.parentElement; up++) {
      scope = scope.parentElement;
      const text = (el) => collapse(el.textContent).replace(PERIOD_AFTER, "").replace(/^\S*(?:arrow|caret)\S*\s*/i, "");
      // The innermost elements after the price holding a change figure (with an arrow icon, or
      // "(24h)", beside it).
      const holders = [...scope.querySelectorAll("*")].filter((el) => !el.closest(SKIP) && el !== priceEl && !el.contains(priceEl) &&
        (priceEl.compareDocumentPosition(el) & Node.DOCUMENT_POSITION_FOLLOWING) && text(el).length <= 30 && CHANGE_TEXT.test(text(el)));
      const near = holders.filter((el) => !holders.some((o) => o !== el && el.contains(o))).slice(0, 2);
      if (!near.length) continue;
      const signed = (el) => /^[▲▼↑↓+\-−(]/.test(collapse(el.textContent)) || directionOf(el) !== 0;
      if (!near.some(signed)) continue;
      const result = { parts: [] };
      for (const el of near) {
        const t = el.textContent;
        if (/%/.test(t) && !/\d\s*\(/.test(t)) {
          const p = readValue({ kind: "percent" }, t);
          if (p && result.percent == null) {
            const arrow = /[▼↓]/.test(t) ? -1 : /[▲↑]/.test(t) ? 1 : directionOf(el);
            result.percent = arrow && !p.sign ? arrow * Math.abs(p.value) : p.value;
            result.percentRaw = p.raw.replace(/^\(|\)$/g, "");
            result.percentDecimals = p.decimals;
            result.parts.push({ el, parts: p.parts });
          }
        } else {
          const c = readValue({ kind: "change" }, t);
          if (c && result.value == null) {
            Object.assign(result, { value: c.value, raw: c.raw, decimals: c.decimals, signed: c.signed });
            if (c.percent != null && result.percent == null) Object.assign(result, { percent: c.percent, percentRaw: c.percentRaw, percentDecimals: c.percentDecimals });
            result.parts.push({ el, parts: c.parts });
          }
        }
      }
      if (result.value != null || result.percent != null) return result;
    }
    return null;
  }

  // The quote's own time ("At close: 4:00 PM EST", "As of 10:32 AM"), near the price first.
  const QUOTE_TIME = /\b(?:at close|as of close|closed|after[\s-]hours|pre[\s-]?market|as of|last updated|updated|delayed|real[\s-]?time)\b[:\s]*(?:[^|\n.]{0,40}?)\b\d{1,2}:\d{2}(?::\d{2})?\s*(?:[AaPp]\.?\s?[Mm]\.?)?(?:\s*\(?\b(?:E[SD]T|C[SD]T|M[SD]T|P[SD]T|ET|GMT(?:[+-]\d{1,2})?|UTC(?:[+-]\d{1,2})?|BST|CET|CEST|JST|HKT|SGT|AEST|AEDT)\b\)?)?/i;
  function findQuoteTime(priceEl, scope) {
    let node = priceEl;
    for (let up = 0; node && up < 5; up++, node = node.parentElement) {
      const m = collapse(node.innerText || node.textContent).slice(0, 1500).match(QUOTE_TIME);
      if (m) return collapse(m[0]);
    }
    const m = collapse(scope.innerText || scope.textContent).slice(0, 5000).match(QUOTE_TIME);
    return m ? collapse(m[0]) : null;
  }

  const EXCHANGE = /\b(Nasdaq(?:GS|GM|CM)?|NASDAQ|NYSEARCA|NYSE(?:\s+(?:American|Arca))?|LSE|London Stock Exchange|TSX(?:-V)?|ASX|Euronext(?:\s+(?:Paris|Amsterdam|Brussels))?|XETRA|HKEX|NSE|BSE|Cboe|Coinbase|Binance|Kraken|CCC)\b/;
  const CURRENCY_LINE = /(?:\b(?:currency in|prices? (?:are )?in|quoted in|in)|[•·])\s+(USD|GBP|EUR|JPY|INR|CAD|AUD|HKD|GBX|GBp)\b/;
  // The exchange and currency written in the quote's header (the h1's surroundings), if any.
  function findHeader(id = identity()) {
    const h1 = document.querySelector("h1");
    let scope = h1;
    for (let up = 0; h1 && up < 8 && scope.parentElement; up++) {
      if (collapse(scope.parentElement.innerText || "").length > 400) break;
      scope = scope.parentElement;
    }
    let head = scope ? collapse(scope.innerText || scope.textContent) : "";
    // Also the lines just around the heading inside a bigger container ("NasdaqGS · Currency in
    // USD" under it).
    if (h1 && h1.parentElement && scope === h1) {
      const around = collapse(h1.parentElement.innerText || "");
      const at = Math.max(0, around.indexOf(collapse(h1.innerText || h1.textContent)));
      head = around.slice(Math.max(0, at - 150), at + 250);
    }
    const top = document.body ? collapse(document.body.innerText || "").slice(0, 4000) : "";
    let ex = head.match(EXCHANGE);
    if (!ex && id.ticker) {
      const tag = top.match(new RegExp(`\\b${id.ticker.replace(/[.^$*+?()[\]{}|\\]/g, "\\$&")}\\s*:\\s*([A-Z]{2,12})\\b`));
      if (tag) ex = tag[1].match(EXCHANGE) || [tag[1], tag[1]];
    }
    const cur = head.match(CURRENCY_LINE) || top.match(/\b(?:currency in|prices? (?:are )?in|quoted in)\s+(USD|GBP|EUR|JPY|INR|CAD|AUD|HKD|GBX|GBp)\b/);
    const currency = cur ? cur[1].toUpperCase().replace("GBX", "GBP") : id.currency;
    return { exchange: ex ? ex[1] : null, currency: currency || null };
  }

  // The quote's ticker and name from the page's title or heading: "Meta Platforms, Inc. (META) ...",
  // "META $649.34 (▼ 0.28%) Meta Platforms Inc - Google Finance", "Bitcoin price today, BTC to USD
  // ...". Only for Trade Analysis's card when the page's own details don't name them.
  function identity() {
    const title = collapse(document.title || "");
    const h1 = document.querySelector("h1");
    const heading = h1 ? collapse(h1.textContent) : "";
    let m;
    if ((m = heading.match(/^(.{2,80}?)\s*\(([A-Z][A-Z0-9.\-]{0,9})(?::\s*[A-Z]+)?\)$/)) || (m = title.match(/^(.{2,80}?)\s*\(([A-Z][A-Z0-9.\-]{0,9})(?::\s*[A-Z]+)?\)/))) return { company: m[1], ticker: m[2], currency: null };
    if ((m = title.match(/^([A-Z][A-Z0-9.\-]{0,9})\s+\S*\d[\d,.]*\s*\([^)]*%\)\s+(.{2,80}?)(?:\s+[-|–]\s+.*)?$/))) return { company: m[2], ticker: m[1], currency: null };
    if ((m = title.match(/^(.{2,40}?)\s+price today,\s+([A-Z0-9]{2,10})\s+to\s+([A-Z]{3})\b/i))) return { company: m[1], ticker: m[2], currency: m[3].toUpperCase() };
    return { company: null, ticker: null, currency: null };
  }


  // A price history table: date plus open/high/low/close columns (volume and adjusted close
  // optional). Returns { table, columns, rows: [{ date, dateText, open, high, low, close, adjClose,
  // volume, el }], skipped, order } or null.
  const COLUMN = {
    date: /^date$/i,
    open: /^open\b/i,
    high: /^high\b/i,
    low: /^low\b/i,
    adjClose: /^adj(?:usted|\.)?\s*close\b/i,
    close: /^(?:close|close price|closing price|last|price)\b/i,
    volume: /^vol(?:ume|\.)?\b/i,
  };
  function headerColumns(cells) {
    const columns = {};
    cells.forEach((c, i) => {
      const t = labelText(c.textContent).replace(/\*+$/, "");
      for (const [key, re] of Object.entries(COLUMN)) {
        if (key === "close" && COLUMN.adjClose.test(t)) continue;
        if (re.test(t) && columns[key] == null) {
          columns[key] = i;
          break;
        }
      }
    });
    return columns;
  }
  function findHistory(scope) {
    for (const table of scope.querySelectorAll("table")) {
      if (table.closest(SKIP) || !visible(table)) continue;
      const headRow = table.querySelector("thead tr") || table.querySelector("tr");
      if (!headRow) continue;
      const columns = headerColumns([...headRow.children]);
      if (columns.date == null || columns.close == null || columns.high == null || columns.low == null) continue;
      const bodyRows = [...table.querySelectorAll("tbody tr")].filter((tr) => tr !== headRow);
      const rows = [];
      let skipped = 0;
      for (const tr of bodyRows.length ? bodyRows : [...table.querySelectorAll("tr")].slice(1)) {
        const cells = [...tr.children];
        const cell = (k) => (columns[k] != null && cells[columns[k]] ? cells[columns[k]].textContent : "");
        const date = parseDate(cell("date"));
        const value = (k) => {
          const n = parseNumber(cell(k));
          return n ? n.value : null;
        };
        const close = value("close");
        if (date == null || close == null) {
          skipped += 1; // a dividend or split line, or a row with no prices
          continue;
        }
        const decimals = (parseNumber(cell("close")) || {}).decimals || 2;
        const volume = parseNumber(cell("volume"));
        rows.push({ date, dateText: collapse(cell("date")), open: value("open"), high: value("high"), low: value("low"), close, adjClose: value("adjClose"), volume: volume ? volume.value : null, volumeCurrency: volume ? volume.currency : null, el: tr, decimals });
      }
      if (rows.length < 3) continue;
      const order = rows[0].date > rows[rows.length - 1].date ? "descending" : "ascending";
      return { table, columns, rows, skipped, order };
    }
    return null;
  }

  // The price chart, for the frog's ride only (step 27). Decoration: nothing read here reaches a
  // fact, the card, the context lines, a summary or an export, and the line's shape is never data.
  // The main chart is chosen by findChart below: an SVG with a price line, or a canvas; failing
  // those, the box of anything that says it's a chart (the frog then hops across its top).
  const MIN_CHART = { w: 240, h: 100 };
  const RIDE_MAX = 12; // landings, the start and end included
  const RIDE_MIN = 6; // on a traced line with few turning points, more landings along it

  function chartBox(el) {
    const r = el.getBoundingClientRect();
    if (r.width < MIN_CHART.w || r.height < MIN_CHART.h || r.height > 900) return null;
    const cs = getComputedStyle(el);
    if (cs.display === "none" || cs.visibility !== "visible" || Number(cs.opacity) === 0) return null;
    if (r.bottom + scrollY < 0 || r.right + scrollX < 0) return null;
    return r;
  }

  // Points along an SVG shape (document coordinates), `count` + 1 of them, evenly by length.
  function svgSamples(shape, count) {
    const total = shape.getTotalLength();
    const ctm = shape.getScreenCTM();
    const svg = shape.ownerSVGElement;
    if (!total || !ctm || !svg) return [];
    const pt = svg.createSVGPoint();
    const out = [];
    for (let i = 0; i <= count; i++) {
      const p = shape.getPointAtLength((total * i) / count);
      pt.x = p.x;
      pt.y = p.y;
      const s = pt.matrixTransform(ctm);
      out.push({ x: s.x + scrollX, y: s.y + scrollY });
    }
    return out;
  }

  // A shape as (part of) a price line: points inside the chart running one way (put left to right),
  // across at least a sixth of it, not flat, with a score for how prominent it is (span × stroke
  // width; dashed, filled or faint shapes count for less). null for grid lines, axes and frames
  // (they run outside the chart, or straight), volume bars and filled areas' outlines (they come back
  // along the bottom) and anything not stroked.
  function svgLine(shape, r) {
    const style = getComputedStyle(shape);
    if (style.stroke === "none" || /rgba\(.*,\s*0\)$/.test(style.stroke) || style.visibility !== "visible" || style.display === "none") return null;
    const opacity = (Number(style.strokeOpacity) || 1) * (Number(style.opacity) || 1);
    if (opacity < 0.2) return null;
    let pts;
    try {
      pts = svgSamples(shape, 160);
    } catch {
      return null;
    }
    if (pts.length < 2) return null;
    let fwd = 0;
    let back = 0;
    for (let i = 1; i < pts.length; i++) {
      const dx = pts[i].x - pts[i - 1].x;
      if (dx > 0) fwd += dx;
      else back -= dx;
    }
    const xs = pts.map((p) => p.x);
    const ys = pts.map((p) => p.y);
    const span = Math.max(...xs) - Math.min(...xs);
    const rise = Math.max(...ys) - Math.min(...ys);
    const inside = pts.every((p) => p.x >= r.left + scrollX - 2 && p.x <= r.right + scrollX + 2 && p.y >= r.top + scrollY - 2 && p.y <= r.bottom + scrollY + 2);
    if (!inside || span < r.width / 6 || Math.min(fwd, back) > Math.max(4, span * 0.05) || rise < Math.max(4, r.height * 0.04)) return null;
    const open = style.fill === "none" || style.fill === "transparent" || /rgba\(.*,\s*0\)$/.test(style.fill) || Number(style.fillOpacity) === 0;
    const dashed = style.strokeDasharray && style.strokeDasharray !== "none";
    const width = Math.min(Math.max(parseFloat(style.strokeWidth) || 1, 0.5), 4);
    if (back > fwd) pts.reverse();
    return { shape, score: span * width * opacity * (open ? 1 : 0.5) * (dashed ? 0.3 : 1), reversed: back > fwd, start: pts[0], end: pts[pts.length - 1], span };
  }

  // A chart's price line: its line shapes, with pieces that carry on from one another (a session's
  // line and the after-hours line, drawn separately) joined up, and the most prominent of those
  // that cross at least half the chart. [{ shape, reversed }] left to right, or null.
  function svgPriceLine(svg, r) {
    const parts = [];
    for (const shape of svg.querySelectorAll("path, polyline")) {
      const line = svgLine(shape, r);
      if (line) parts.push(line);
    }
    parts.sort((a, b) => a.start.x - b.start.x);
    const chains = [];
    for (const part of parts) {
      const next = chains.find((c) => {
        const end = c[c.length - 1].end;
        return Math.abs(part.start.x - end.x) <= 4 && Math.abs(part.start.y - end.y) <= 8;
      });
      if (next) next.push(part);
      else chains.push([part]);
    }
    let best = null;
    let bestScore = 0;
    for (const chain of chains) {
      const span = chain[chain.length - 1].end.x - chain[0].start.x;
      const score = chain.reduce((sum, p) => sum + p.score, 0);
      if (span >= r.width * 0.5 && score > bestScore) [best, bestScore] = [chain, score];
    }
    return best ? best.map((p) => ({ shape: p.shape, reversed: p.reversed })) : null;
  }

  // The main price chart: the one the user is looking at, not simply the largest. Candidates are
  // drawn charts (an SVG with a price line, a canvas; stacked canvases of the same size count as
  // one) and, for a chart that isn't drawn yet, the box of anything that says it's a chart. Mini
  // charts (sparklines, a fifth of the largest's area or less) and history widgets ("all-time",
  // "lifetime", "history", "compare", from the chart's labels or its nearest heading) are left out
  // when anything else is there. Then, in order: a chart linked to a time-range control (1D, 7D,
  // 1M, 1Y, All tabs, in its section), whatever range is selected; the chart nearest the page's
  // price (within 200px counts as equally near); the chart most visible in the window; the larger.
  // A drawn chart beats a box unless only the box has the range control (the main chart, still
  // loading). Returns the chart with `choice` ({ reason, candidates }) for debug mode.
  const RANGE_LABEL = /^(?:1\s?d|24\s?h|5\s?d|7\s?d|1\s?w|1\s?m|3\s?m|6\s?m|ytd|1\s?y|3\s?y|5\s?y|10\s?y|all|max)$/i;
  const HISTORY_WIDGET = /all[\s-]?time|life\s?time|price history|historical|\bhistory\b|compar(?:e|ison)/i;
  const SELECTED = (e) => e.getAttribute("aria-selected") === "true" || e.getAttribute("aria-pressed") === "true" || e.getAttribute("aria-checked") === "true" ||
    (e.getAttribute("aria-current") && e.getAttribute("aria-current") !== "false") || e.getAttribute("data-state") === "active" ||
    /(?:^|[\s_-])(?:active|selected|current|checked|is-active)(?:$|[\s_-])/i.test(typeof e.className === "string" ? e.className : "");

  // A time-range control in the chart's section (up to 8 levels up): at least three range labels
  // that aren't inside the chart itself. { labels, selected, level, first } or null. (findChart
  // gives a control to the chart nearest it, so a chart further down the same page doesn't share it.)
  function rangeControl(el) {
    let a = el.parentElement;
    for (let i = 0; a && i < 8 && a !== document.body; i++, a = a.parentElement) {
      const items = [];
      for (const e of a.querySelectorAll("button, a, li, span, div, label, [role=tab], [role=radio], [role=button]")) {
        if (el.contains(e) || e.children.length > 1) continue;
        const t = collapse(e.textContent);
        if (t.length <= 4 && RANGE_LABEL.test(t)) items.push([t, e]);
      }
      const labels = [...new Set(items.map(([t]) => t.toUpperCase()))];
      if (labels.length >= 3) {
        const on = items.find(([, e]) => SELECTED(e) || (e.parentElement && e.parentElement.children.length === 1 && SELECTED(e.parentElement)));
        return { labels, selected: on ? on[0] : null, level: i, first: items[0][1] };
      }
    }
    return null;
  }

  // A history widget: its own labels (aria-label, title, class, id: the chart's and its nearest
  // containers') or the nearest heading before it say all-time, lifetime, history or compare.
  function historyWidget(el, headings) {
    let a = el;
    for (let i = 0; a && i < 5 && a !== document.body; i++, a = a.parentElement) {
      const words = [a.getAttribute("aria-label"), a.getAttribute("title"), a.id, typeof a.className === "string" ? a.className : ""].filter(Boolean).join(" ").replace(/[_-]+/g, " ");
      if (HISTORY_WIDGET.test(words)) return true;
    }
    let heading = null;
    for (const h of headings) {
      if (h.compareDocumentPosition(el) & Node.DOCUMENT_POSITION_FOLLOWING) heading = h;
      else break;
    }
    return Boolean(heading && HISTORY_WIDGET.test(collapse(heading.textContent)));
  }

  function findChart(scope, options = {}) {
    const found = [];
    for (const svg of scope.querySelectorAll("svg")) {
      if (svg.closest("[data-frogbot]") || svg.ownerSVGElement) continue;
      const r = chartBox(svg);
      if (!r) continue;
      const parts = svgPriceLine(svg, r);
      if (parts) found.push({ kind: "svg", el: svg, line: parts[0].shape, parts, r });
    }
    const canvases = [];
    for (const canvas of scope.querySelectorAll("canvas")) {
      if (canvas.closest("[data-frogbot]")) continue;
      const r = chartBox(canvas);
      if (r) canvases.push({ kind: "canvas", el: canvas, r });
    }
    // Stacked canvases (the line on one, the crosshair on another): one chart, traced layer by layer.
    for (const c of canvases.sort((a, b) => b.r.width * b.r.height - a.r.width * a.r.height)) {
      const same = found.find((f) => f.kind === "canvas" && Math.abs(f.r.left - c.r.left) < 4 && Math.abs(f.r.top - c.r.top) < 4 && Math.abs(f.r.width - c.r.width) < 8 && Math.abs(f.r.height - c.r.height) < 8);
      if (same) same.layers.push(c.el);
      else found.push({ ...c, layers: [c.el] });
    }
    const drawn = found.map((f) => f.el);
    const boxes = [];
    for (const el of scope.querySelectorAll("[class*='chart' i], [id*='chart' i], [aria-label*='chart' i], [role='img'][aria-label*='price' i]")) {
      if (el.closest("[data-frogbot]") || el instanceof SVGElement || el.tagName === "CANVAS" || drawn.some((d) => el.contains(d) || d.contains(el))) continue;
      const r = chartBox(el);
      // A box over a drawn chart (a hover or crosshair layer) is that chart, not another one.
      const over = (f) => Math.max(0, Math.min(f.r.right, r.right) - Math.max(f.r.left, r.left)) * Math.max(0, Math.min(f.r.bottom, r.bottom) - Math.max(f.r.top, r.top));
      if (r && !found.some((f) => over(f) > 0.5 * Math.min(f.r.width * f.r.height, r.width * r.height))) boxes.push({ kind: "box", el, r });
    }
    // Of nested chart boxes, the innermost (the chart's own box, not the section around it).
    const inner = boxes.filter((b) => !boxes.some((o) => o !== b && b.el.contains(o.el)));
    const all = [...found, ...inner];
    if (!all.length) return null;

    const headings = [...document.querySelectorAll("h1, h2, h3, h4, [role=heading]")];
    const near = options.near && options.near.isConnected ? options.near.getBoundingClientRect() : null;
    const maxArea = Math.max(...all.map((c) => c.r.width * c.r.height));
    for (const c of all) {
      const { r } = c;
      c.area = r.width * r.height;
      c.range = rangeControl(c.el);
      c.history = historyWidget(c.el, headings);
      c.mini = c.area <= maxArea * 0.2 || r.height < 120;
      c.distance = near ? Math.hypot(r.left + r.width / 2 - (near.left + near.width / 2), Math.max(0, r.top - near.bottom, near.top - r.bottom)) : null;
      const w = Math.max(0, Math.min(r.right, innerWidth) - Math.max(r.left, 0));
      const h = Math.max(0, Math.min(r.bottom, innerHeight) - Math.max(r.top, 0));
      c.visible = w * h;
    }
    for (const c of all) {
      if (c.range && all.some((o) => o !== c && o.range && o.range.first === c.range.first && o.range.level < c.range.level)) c.range = null;
    }
    let pool = all.filter((c) => !c.mini && !c.history);
    let reason = "the main chart";
    if (!pool.length) {
      pool = all.filter((c) => !c.mini);
      if (!pool.length) pool = all;
      reason = "the only charts are mini or history charts";
    }
    const ranged = pool.filter((c) => c.range);
    if (ranged.length) {
      pool = ranged;
      reason = "linked to a time-range control";
    }
    if (pool.some((c) => c.kind !== "box")) pool = pool.filter((c) => c.kind !== "box");
    else if (ranged.length) reason = "linked to a time-range control (not drawn yet)";
    const bucket = (c) => (c.distance == null ? 0 : Math.floor(c.distance / 200));
    pool.sort((a, b) => bucket(a) - bucket(b) || b.visible - a.visible || b.area - a.area);
    const best = pool[0];
    if (pool.length > 1 && !ranged.length) reason = near && bucket(pool[0]) < bucket(pool[1]) ? "nearest the price" : best.visible > pool[1].visible ? "most visible" : "the largest";
    const describe = (c) => ({
      kind: c.kind, box: [Math.round(c.r.left), Math.round(c.r.top + scrollY), Math.round(c.r.width), Math.round(c.r.height)],
      range: c.range ? `${c.range.labels.join("/")}${c.range.selected ? ` (${c.range.selected} selected)` : ""}` : null,
      history: c.history, mini: c.mini, distance: c.distance == null ? null : Math.round(c.distance), visible: Math.round(c.visible),
    });
    best.choice = { reason, chosen: describe(best), candidates: all.map(describe) };
    best.areaPx = best.area;
    return best;
  }

  // The turning points (local peaks and dips) of a line given as values, ignoring wiggles smaller
  // than `tolerance`, with its first and last points: indices, in order. Over `max`, the least
  // prominent go first: the neighbouring peak and dip with the smallest swing between them (so the
  // rest still alternate, and each is still the highest or lowest between its neighbours), or a
  // turning point next to the start or end with the smallest swing from it.
  function turningPoints(values, tolerance = 0, max = RIDE_MAX) {
    const n = values.length;
    if (n < 2) return n ? [0] : [];
    const turns = [];
    let trend = 0;
    let ext = 0;
    for (let i = 1; i < n; i++) {
      const v = values[i];
      if (trend === 0) {
        if (v - values[0] >= tolerance && v !== values[0]) [trend, ext] = [1, i];
        else if (values[0] - v >= tolerance && v !== values[0]) [trend, ext] = [-1, i];
      } else if (trend === 1) {
        if (v >= values[ext]) ext = i;
        else if (values[ext] - v >= tolerance && values[ext] > v) {
          turns.push(ext);
          [trend, ext] = [-1, i];
        }
      } else if (v <= values[ext]) ext = i;
      else if (v - values[ext] >= tolerance && v > values[ext]) {
        turns.push(ext);
        [trend, ext] = [1, i];
      }
    }
    const points = [0, ...turns.filter((i) => i > 0 && i < n - 1), n - 1];
    const swing = (a, b) => Math.abs(values[points[a]] - values[points[b]]);
    while (points.length > Math.max(2, max)) {
      let drop = null;
      let least = Infinity;
      const last = points.length - 1;
      for (let j = 1; j < last - 1; j++) {
        if (j + 1 <= last - 1 && swing(j, j + 1) < least) [least, drop] = [swing(j, j + 1), [j, 2]];
      }
      if (swing(0, 1) < least) [least, drop] = [swing(0, 1), [1, 1]];
      if (swing(last - 1, last) < least) [least, drop] = [swing(last - 1, last), [last - 1, 1]];
      points.splice(drop[0], drop[1]);
    }
    return points;
  }

  // A canvas's line, traced from its pixels: about 60 evenly spaced columns, each scanned for the
  // line's colour. The colour is found, not given: of the colours that aren't the background, the
  // one that makes the best line (in most columns, thin, moving smoothly from column to column, not
  // flat like a grid line, not standing on a baseline like volume bars). Read through a copy, so
  // the page's own canvas isn't touched. { points } (document coordinates, left to right), or
  // { reason } when it can't be used: "unreadable" (a cross-origin canvas), "blank", "several
  // lines" (two equally good ones), "broken" (gaps or jumps).
  const TRACE_COLUMNS = 60;
  function traceCanvas(canvas) {
    const r = canvas.getBoundingClientRect();
    const W = Math.min(canvas.width, 4000);
    const H = Math.min(canvas.height, 2000);
    if (!W || !H || !r.width || !r.height) return { reason: "blank" };
    let ctx;
    const columns = [];
    try {
      const copy = document.createElement("canvas");
      copy.width = W;
      copy.height = H;
      ctx = copy.getContext("2d", { willReadFrequently: true });
      ctx.drawImage(canvas, 0, 0);
      for (let c = 0; c < TRACE_COLUMNS; c++) {
        const x = Math.min(W - 1, Math.round(W * (0.02 + (0.96 * c) / (TRACE_COLUMNS - 1))));
        columns.push({ x, data: ctx.getImageData(x, 0, 1, H).data });
      }
    } catch {
      return { reason: "unreadable" };
    }
    // The background: the commonest colour (transparent counts as one).
    const key = (d, i) => (d[i + 3] < 100 ? -1 : ((d[i] >> 4) << 8) | ((d[i + 1] >> 4) << 4) | (d[i + 2] >> 4));
    const counts = new Map();
    for (const { data } of columns) for (let i = 0; i < data.length; i += 4) {
      const k = key(data, i);
      counts.set(k, (counts.get(k) || 0) + 1);
    }
    const bg = [...counts.entries()].sort((a, b) => b[1] - a[1])[0][0];
    const unpack = (k) => [((k >> 8) & 15) * 16 + 8, ((k >> 4) & 15) * 16 + 8, (k & 15) * 16 + 8];
    const bgRgb = bg < 0 ? null : unpack(bg);
    const near = (d, i, rgb, tol) => Math.abs(d[i] - rgb[0]) + Math.abs(d[i + 1] - rgb[1]) + Math.abs(d[i + 2] - rgb[2]) <= tol;
    // Candidate colours: in at least half the columns, not the background.
    const seen = new Map();
    columns.forEach(({ data }, c) => {
      for (let i = 0; i < data.length; i += 4) {
        const k = key(data, i);
        if (k < 0 || k === bg || (bgRgb && near(data, i, bgRgb, 36))) continue;
        let s = seen.get(k);
        if (!s) seen.set(k, (s = { cols: new Set(), n: 0, sum: [0, 0, 0] }));
        s.cols.add(c);
        s.n += 1;
        s.sum[0] += data[i];
        s.sum[1] += data[i + 1];
        s.sum[2] += data[i + 2];
      }
    });
    const candidates = [...seen.values()].filter((s) => s.cols.size >= TRACE_COLUMNS * 0.5).sort((a, b) => b.cols.size - a.cols.size || b.n - a.n).slice(0, 8);
    if (!candidates.length) return { reason: "blank" };
    const thick = Math.max(8 * (H / r.height), H * 0.06);
    const traces = candidates.map((s) => {
      const rgb = s.sum.map((v) => v / s.n);
      // Each column's runs of this colour (thin ones only: thick ones are bars or filled areas).
      const runs = columns.map(({ data }) => {
        const out = [];
        let start = -1;
        for (let y = 0; y <= H; y++) {
          const on = y < H && data[y * 4 + 3] >= 100 && near(data, y * 4, rgb, 90);
          if (on && start < 0) start = y;
          if (!on && start >= 0) {
            if (y - start <= thick) out.push({ y: (start + y - 1) / 2, bottom: y - 1 });
            start = -1;
          }
        }
        return out;
      });
      // Followed from a column with a single run, both ways, taking the run nearest the last.
      const ys = new Array(TRACE_COLUMNS).fill(null);
      const bottoms = new Array(TRACE_COLUMNS).fill(null);
      const seed = runs.findIndex((list) => list.length === 1);
      if (seed < 0) return null;
      for (const step of [1, -1]) {
        let prev = runs[seed][0].y;
        for (let c = seed; c >= 0 && c < TRACE_COLUMNS; c += step) {
          if (!runs[c].length) continue;
          const run = runs[c].reduce((a, b) => (Math.abs(b.y - prev) < Math.abs(a.y - prev) ? b : a));
          ys[c] = run.y;
          bottoms[c] = run.bottom;
          prev = run.y;
        }
      }
      const got = ys.map((y, c) => [c, y]).filter(([, y]) => y != null);
      const coverage = got.length / TRACE_COLUMNS;
      let jumps = 0;
      for (let i = 1; i < got.length; i++) if (Math.abs(got[i][1] - got[i - 1][1]) > H * 0.3) jumps += 1;
      const range = Math.max(...got.map(([, y]) => y)) - Math.min(...got.map(([, y]) => y));
      // Volume bars stand on a baseline: their bottoms line up.
      const bs = bottoms.filter((b) => b != null).sort((a, b) => a - b);
      const median = bs[Math.floor(bs.length / 2)];
      const onBaseline = bs.filter((b) => Math.abs(b - median) <= 2 * (H / r.height)).length / Math.max(1, bs.length);
      const grey = Math.max(...rgb) - Math.min(...rgb) < 24;
      const flat = range < H * 0.04;
      const score = flat || onBaseline > 0.6 ? 0 : coverage * Math.max(0, 1 - jumps / 6) * Math.min(1, range / (H * 0.15)) * (grey ? 0.7 : 1);
      return { ys, coverage, jumps, score, rgb };
    }).filter((t) => t && t.score > 0).sort((a, b) => b.score - a.score);
    if (!traces.length) return { reason: "blank" };
    const best = traces[0];
    // Two different lines as good as each other: no telling which is the price.
    const differ = (a, b) => {
      const both = a.ys.map((y, c) => [y, b.ys[c]]).filter(([p, q]) => p != null && q != null);
      return !both.length || both.reduce((s, [p, q]) => s + Math.abs(p - q), 0) / both.length > H * 0.05;
    };
    if (traces.slice(1).some((t) => t.score >= best.score * 0.85 && differ(best, t))) return { reason: "several lines" };
    if (best.coverage < 0.7 || best.jumps > 3) return { reason: "broken" };
    const sx = r.width / canvas.width;
    const sy = r.height / canvas.height;
    const points = [];
    best.ys.forEach((y, c) => {
      if (y != null) points.push({ x: r.left + scrollX + (columns[c].x + 0.5) * sx, y: r.top + scrollY + (y + 0.5) * sy });
    });
    return { points, colour: `rgb(${best.rgb.map((v) => Math.round(v)).join(", ")})` };
  }

  // The fallback: FALLBACK_HOPS small hops, left to right, along a gentle wave across the top third
  // of the chart's box (never one big bounce).
  const FALLBACK_HOPS = 7;
  function chartPath(r, count = FALLBACK_HOPS) {
    const points = [];
    for (let i = 0; i < count; i++) {
      const t = i / (count - 1);
      points.push({ x: r.left + scrollX + r.width * (0.08 + 0.84 * t), y: r.top + scrollY + r.height * (0.2 + 0.035 * Math.sin(2 * Math.PI * t)) });
    }
    return points;
  }

  // The frog's ride along the chart: { kind: "svg" | "canvas" (the line traced) | "path" (the
  // fallback: small hops across the top third), reason (why the fallback), line (the points followed), landings (document
  // coordinates, left to right: the start, the turning points, the end; at most RIDE_MAX), flat
  // (px: a smaller rise or fall between landings counts as flat) }.
  function chartRide(chart) {
    const r = chart.el.getBoundingClientRect();
    let line = null;
    let reason = null;
    if (chart.kind === "svg" && chart.parts && chart.parts.every((p) => p.shape.isConnected)) {
      try {
        line = [];
        for (const part of chart.parts) {
          const total = part.shape.getTotalLength();
          const pts = svgSamples(part.shape, Math.max(60, Math.min(600, Math.round(total / 1.5))));
          if (part.reversed) pts.reverse();
          line.push(...pts);
        }
        if (!line.length || !line.every((p) => p.x >= r.left + scrollX - 2 && p.x <= r.right + scrollX + 2 && p.y >= r.top + scrollY - 2 && p.y <= r.bottom + scrollY + 2)) {
          line = null;
          reason = "line outside the chart";
        }
      } catch {
        line = null;
        reason = "line unreadable";
      }
    } else if (chart.kind === "canvas") {
      for (const layer of chart.layers || [chart.el]) {
        const t = traceCanvas(layer);
        if (t.points) {
          line = t.points;
          reason = null;
          break;
        }
        reason = reason && reason !== "blank" ? reason : t.reason;
      }
    } else {
      reason = /loading|please wait/i.test(collapse(chart.el.textContent)) ? "chart not drawn yet" : chart.kind === "box" ? "no line drawn in the chart's box" : "not a line chart";
    }
    if (!line) return { kind: "path", reason, line: null, landings: chartPath(r), flat: Infinity, maxHeight: 14 };
    const ys = line.map((p) => p.y);
    const range = Math.max(...ys) - Math.min(...ys);
    const idx = turningPoints(ys, Math.max(3, range * 0.04), RIDE_MAX);
    // A line with few turning points (a long steady climb): more landings along it, in its widest
    // gaps, so the ride follows the line rather than leaping it in a bound or two.
    while (idx.length < RIDE_MIN && line.length > RIDE_MIN * 2) {
      let gap = 0;
      for (let k = 1; k < idx.length; k++) if (line[idx[k]].x - line[idx[k - 1]].x > line[idx[gap + 1]].x - line[idx[gap]].x) gap = k - 1;
      const mid = Math.round((idx[gap] + idx[gap + 1]) / 2);
      if (mid === idx[gap] || mid === idx[gap + 1]) break;
      idx.splice(gap + 1, 0, mid);
    }
    return { kind: chart.kind, reason: null, line, landings: idx.map((i) => ({ x: line[i].x, y: line[i].y })), turning: idx, flat: Math.max(2, range * 0.03) };
  }

  // DOM ranges for [start, end) of an element's text (its text nodes, in order).
  function rangesIn(el, start, end) {
    const ranges = [];
    const walker = document.createTreeWalker(el, NodeFilter.SHOW_TEXT);
    let at = 0;
    let node;
    while ((node = walker.nextNode())) {
      const len = node.data.length;
      const s = Math.max(start, at);
      const e = Math.min(end, at + len);
      if (s < e && node.data.slice(s - at, e - at).trim()) {
        const r = document.createRange();
        // Trim whitespace at the ends of the piece.
        let a = s - at;
        let b = e - at;
        while (a < b && /\s/.test(node.data[a])) a++;
        while (b > a && /\s/.test(node.data[b - 1])) b--;
        r.setStart(node, a);
        r.setEnd(node, b);
        ranges.push(r);
      }
      at += len;
      if (at >= end) break;
    }
    return ranges.length ? ranges : null;
  }

  // Reads the quote from the page. options.scope: where to look (default: the whole body).
  // Returns { found, stats (Map), price, change, time, exchange, currency, history, chart, regions,
  // covers(el) }.
  function read(options = {}) {
    const scope = options.scope || document.body;
    const stats = readStats(scope);
    const id = identity();
    const head = findHeader(id);
    let price = null;
    if (stats.has("price")) {
      const s = stats.get("price");
      price = { value: s.value, el: s.el, how: s.how, offset: s.offset };
    } else price = findPrice(scope, stats.size);
    let change = null;
    if (stats.has("change") || stats.has("changePercent")) {
      const c = stats.get("change");
      const p = stats.get("changePercent");
      change = { parts: [] };
      if (c) {
        Object.assign(change, { value: c.value.value, raw: c.value.raw, decimals: c.value.decimals, signed: c.value.signed });
        if (c.value.percent != null) Object.assign(change, { percent: c.value.percent, percentRaw: c.value.percentRaw, percentDecimals: c.value.percentDecimals });
        change.parts.push({ el: c.el, parts: c.value.parts, offset: c.offset });
      }
      if (p && change.percent == null) {
        Object.assign(change, { percent: p.value.value, percentRaw: p.value.raw, percentDecimals: p.value.decimals });
        change.parts.push({ el: p.el, parts: p.value.parts, offset: p.offset });
      }
    } else if (price) change = findChange(price.el);
    const currency = head.currency || (price && price.value.currency) || null;
    const history = options.history === false ? null : findHistory(scope);
    const chart = options.chart === false ? null : findChart(scope, { near: price && price.el });
    const time = price ? findQuoteTime(price.el, scope) : null;
    // The page's parts that are the quote itself (its stats and history table): the frog doesn't
    // catch them again as figures in the text.
    const regions = new Set();
    for (const s of stats.values()) {
      regions.add(s.el);
      regions.add(s.labelEl);
      const row = s.el.closest("tr, dd, li");
      if (row) regions.add(row);
    }
    if (price) regions.add(price.el);
    if (change) for (const p of change.parts) regions.add(p.el);
    if (history) regions.add(history.table);
    const covers = (el) => {
      if (!el) return false;
      for (const r of regions) if (r === el || r.contains(el) || el.contains(r)) return true;
      return false;
    };
    const found = Boolean(price) || stats.size >= 3 || Boolean(history);
    return { found, stats, price, change, time, exchange: head.exchange, currency, history, chart, regions, covers, identity: id };
  }

  // ---------------------------------------------------------------------------
  // Fact records (the card, the expanded view and the exports read these)
  // ---------------------------------------------------------------------------

  // Facts this calculator made: the number checker accepts calculated figures only from here.
  const issued = new WeakSet();
  const isCalculated = (f) => Boolean(f && f.trade && f.trade.calc && issued.has(f));

  // The order on the card and in the exports.
  const ORDER = ["price", "change", "previousClose", "open", "dayRange", "week52Range", "range24h", "volume", "avgVolume", "volume24h", "marketCap", "pe", "eps", "dividend", "yield", "beta", "target", "bid", "ask", "supply", "ath",
    "periodChange", "periodHigh", "periodLow", "biggestRise", "biggestFall", "averageMove", "volatility", "ma5", "ma20", "upDown", "streak", "volumeRatio"];
  const UNIT_OF = { money: "money", perShare: "per_share", percent: "percent", count: "count", multiple: "multiple" };

  // q (from read()), page ({ company, ticker }), options { capturedAt (Date) }. Returns { facts,
  // marks: [{ fact, el, start, end, type }], lines (context lines), history (historyStats) }.
  function facts(q, page = {}, options = {}) {
    const out = [];
    const marks = [];
    const currency = q.currency;
    const quoteTime = q.time;
    const add = (key, fields, places = []) => {
      const id = `q${out.length + 1}`;
      const f = {
        id, label: fields.label, metric: fields.metric || fields.label, topic: "trade", qualifiers: fields.qualifiers || [],
        value: fields.value ?? null, low: fields.low ?? null, high: fields.high ?? null, type: fields.type, currency: fields.type === "percent" || fields.type === "count" || fields.type === "multiple" ? null : currency,
        scale: null, display: fields.display, raw: fields.raw || fields.display, role: fields.role || "level", period: fields.period ? { text: fields.period } : null, periodSource: null,
        sentence: fields.sentence || `${fields.label}: ${fields.display}`, blockIndex: 0, matchStart: ORDER.indexOf(key) >= 0 ? ORDER.indexOf(key) : 99, matchEnd: 0,
        sources: [{ blockIndex: `q${out.length + 1}`, kind: "quote", text: fields.sentence || "", matchStart: 0, matchEnd: 0 }],
        labelConfidence: "high", periodConfidence: fields.period ? "high" : null, confidence: "high", periodInferred: false, showOnCard: true, score: null,
        direction: fields.direction || null, directionSource: fields.direction ? "sign" : null, sentiment: fields.direction ? (fields.direction === "up" ? "good" : fields.direction === "down" ? "bad" : "neutral") : null,
        vsEstimate: null, tolerance: null, priorPeriod: false, prior: null, measure: null, listed: false, change: fields.change || null,
        unit: fields.unit || UNIT_OF[fields.type] || "number", periodEnd: null, company: page.company || null, ticker: page.ticker || null,
        trade: { key, section: fields.section, order: ORDER.indexOf(key), scaled: Boolean(fields.scaled), calc: fields.calc || null, extra: fields.extra || null },
      };
      out.push(f);
      for (const p of places) for (const part of p.parts || []) marks.push({ fact: f, el: p.el, start: (p.offset || 0) + part.start, end: (p.offset || 0) + part.end, type: part.type === "perShare" ? "perShare" : part.type });
      if (f.trade.calc) issued.add(f);
      return f;
    };
    const s = (key) => q.stats.get(key);
    const place = (x) => (x ? [{ el: x.el, parts: x.value.parts, offset: x.offset }] : []);
    const sourceOf = (x, label) => (x ? `${label}: ${collapse(x.el === x.labelEl ? x.el.textContent : `${x.labelEl.textContent} ${x.el.textContent}`)}` : label);

    // Price and change.
    let priceFact = null;
    if (q.price) {
      const v = q.price.value;
      const ch = q.change;
      const dir = ch && (ch.value != null ? Math.sign(ch.value) : ch.percent != null ? Math.sign(ch.percent) : 0);
      const direction = ch && (ch.signed !== false || ch.percent != null) ? (dir > 0 ? "up" : dir < 0 ? "down" : "flat") : null;
      priceFact = add("price", {
        label: "Price", value: v.value, type: "money", display: v.raw, raw: v.raw, section: "quote", period: quoteTime,
        sentence: collapse(q.price.el.textContent), direction,
        change: ch && ch.percent != null ? { value: Math.abs(ch.percent), type: "percent", display: `${ch.percent < 0 ? "−" : "+"}${Math.abs(ch.percent).toFixed(ch.percentDecimals ?? 2)}%`, factId: null, direction } : null,
      }, [{ el: q.price.el, parts: v.parts, offset: q.price.offset }]);
      if (ch && ch.value != null) {
        const abs = Math.abs(ch.value).toFixed(ch.decimals ?? 2);
        add("change", {
          label: "Change", value: ch.value, type: "money", display: `${ch.value < 0 ? "−" : ch.value > 0 ? "+" : ""}${abs}${ch.percent != null ? ` (${ch.percent < 0 ? "−" : "+"}${Math.abs(ch.percent).toFixed(ch.percentDecimals ?? 2)}%)` : ""}`,
          raw: ch.raw, section: "quote", period: quoteTime, direction, sentence: ch.parts.map((p) => collapse(p.el.textContent)).join(" "),
          extra: { percent: ch.percent ?? null },
        }, ch.parts);
      } else if (ch && ch.percent != null) {
        add("change", { label: "% change", value: ch.percent, type: "percent", display: `${ch.percent < 0 ? "−" : "+"}${Math.abs(ch.percent).toFixed(ch.percentDecimals ?? 2)}%`, raw: ch.percentRaw, section: "quote", period: quoteTime, direction, extra: { percent: ch.percent } }, ch.parts);
      }
    }
    const simple = (key, label, section, type, opts = {}) => {
      const x = s(key);
      if (!x || x.value.value == null) return null;
      const v = x.value;
      // As the page writes it ("52,341,200", "2.15T"), with a unit word ("19.6M PAD").
      return add(opts.as || key, {
        label, value: v.value, type: v.type === "money" && type === "count" ? "money" : type, display: `${v.raw}${opts.unit && v.unitWord ? ` ${v.unitWord}` : ""}`, raw: v.raw, section,
        period: opts.timed ? quoteTime : null, sentence: sourceOf(x, label), scaled: v.scale > 1,
      }, place(x));
    };
    simple("previousClose", "Previous close", "quote", "money");
    simple("open", "Open", "quote", "money");
    // Ranges: written as one, or as a high and a low.
    const range = (key, highKey, lowKey, label) => {
      const x = s(key);
      if (x) return add(key, { label, low: x.value.low, high: x.value.high, type: "money", display: x.value.raw, section: "ranges", sentence: sourceOf(x, label) }, place(x));
      const h = s(highKey);
      const l = s(lowKey);
      if (h && l && h.value.value != null && l.value.value != null) {
        return add(key, { label, low: l.value.value, high: h.value.value, type: "money", display: `${l.value.raw} – ${h.value.raw}`, section: "ranges", sentence: `${sourceOf(l, `${label} low`)}; ${sourceOf(h, "high")}` }, [...place(l), ...place(h)]);
      }
      return null;
    };
    // A coin trades around the clock: its "Low" and "High" (CoinMarketCap's, under "24h") are the
    // last 24 hours'.
    const crypto = ["supply", "volume24h", "range24h", "high24h", "low24h"].some((k) => q.stats.has(k));
    const dayRange = crypto && !s("range24h") && !s("dayRange") ? null : range("dayRange", "dayHigh", "dayLow", "Day's range");
    if (crypto && !dayRange && !s("high24h") && !s("low24h")) range("range24h", "dayHigh", "dayLow", "24h range");
    const week52 = range("week52Range", "week52High", "week52Low", "52-week range");
    const r24 = range("range24h", "high24h", "low24h", "24h range");
    simple("volume", "Volume", "quote", "count", { timed: true });
    simple("avgVolume", "Average volume", "quote", "count");
    simple("volume24h", "24h volume", "quote", "count");
    simple("marketCap", "Market cap", "valuation", "money");
    simple("pe", "P/E ratio", "valuation", "multiple");
    simple("eps", s("eps") && /ttm|trailing/i.test(s("eps").labelEl.textContent) ? "EPS (TTM)" : "EPS", "valuation", "perShare");
    const dy = s("dividendYield");
    if (dy) {
      if (dy.value.value != null) add("dividend", { label: "Dividend", value: dy.value.value, type: "perShare", display: dy.value.raw, section: "valuation", sentence: sourceOf(dy, "Dividend & yield") }, [{ el: dy.el, parts: dy.value.parts.filter((p) => p.type !== "percent"), offset: dy.offset }]);
      if (dy.value.percent != null) add("yield", { label: "Dividend yield", value: dy.value.percent, type: "percent", display: dy.value.percentRaw, section: "valuation", sentence: sourceOf(dy, "Dividend & yield") }, [{ el: dy.el, parts: dy.value.parts.filter((p) => p.type === "percent"), offset: dy.offset }]);
    }
    if (!out.some((f) => f.trade.key === "dividend")) simple("dividend", s("dividend") && /quarterly/i.test(s("dividend").labelEl.textContent) ? "Quarterly dividend" : "Dividend", "valuation", "perShare");
    if (!out.some((f) => f.trade.key === "yield")) simple("yield", "Dividend yield", "valuation", "percent");
    const beta = s("beta");
    if (beta && beta.value.value != null) add("beta", { label: "Beta", value: beta.value.value, type: "count", unit: "number", display: beta.value.raw, section: "valuation", sentence: sourceOf(beta, "Beta") }, place(beta));
    const target = s("target");
    if (target && target.value.value != null) {
      add("target", { label: "Analyst 1y target (from page)", value: target.value.value, type: "money", display: target.value.raw, section: "valuation", role: "estimate", sentence: sourceOf(target, "1y Target Est") }, place(target));
    }
    simple("bid", "Bid", "quote", "money", { timed: true });
    simple("ask", "Ask", "quote", "money", { timed: true });
    simple("supply", "Circulating supply", "valuation", "count", { unit: true });
    const ath = s("ath");
    if (ath && ath.value.value != null) {
      const athDate = ath.value.date || (s("athDate") ? s("athDate").value.raw : null);
      add("ath", { label: "All-time high", value: ath.value.value, type: "money", display: ath.value.raw, section: "ranges", period: athDate, sentence: sourceOf(ath, "All-time high") }, [...place(ath), ...(s("athDate") ? [] : [])]);
    }

    // The price history table's figures, each calculated from its rows.
    let hist = null;
    if (q.history) {
      const decimals = Math.max(2, ...q.history.rows.map((r) => r.decimals || 2));
      hist = historyStats(q.history.rows, { currency, decimals, volumeCurrency: (q.history.rows.find((r) => r.volumeCurrency) || {}).volumeCurrency || null });
      const n = hist.n;
      const qualifier = "calculated";
      for (const st of hist.stats) {
        add(st.key, {
          label: st.label, value: st.value, type: st.type, display: st.display, section: "history", period: st.when, qualifiers: [qualifier],
          sentence: `Calculated from ${n} rows of the table on this page. ${st.formula}`, direction: st.key === "periodChange" ? (st.value > 0 ? "up" : st.value < 0 ? "down" : "flat") : null,
          calc: { n, formula: st.formula, rows: st.rows.map((i) => q.history.rows[i].el), detail: st.detail || null, note: `Calculated from ${n} rows of the table on this page` },
          extra: st.extra || null,
        });
      }
    }

    // Context lines.
    const lines = contextLines({
      price: priceFact ? priceFact.value : null,
      changePercent: q.change ? q.change.percent : null,
      changeDecimals: q.change ? q.change.percentDecimals : null,
      week52: week52 ? { low: week52.low, high: week52.high } : null,
      volume: s("volume") ? s("volume").value.value : null,
      avgVolume: s("avgVolume") ? s("avgVolume").value.value : null,
    }, hist);
    void dayRange;
    void r24;
    return { facts: out, marks, lines, history: hist };
  }

  // The context lines as a summary ({ kind, sentences }) for the expanded view and the exports.
  function summaryOf(lines) {
    if (!lines || !lines.length) return null;
    return { kind: "rules", sentences: lines.map((l) => ({ text: `${l.text}.`, numbers: [] })) };
  }

  // A stat line per fact ("Price: 185.20"): what an AI summary in this mode is written from.
  const sourceLines = (list) => list.filter((f) => f.trade && !f.trade.calc && f.trade.key !== "target").map((f) => `${f.label}: ${f.display}.`);

  // "Captured 10:33 AM, your time".
  function capturedText(date = new Date()) {
    return `Captured ${date.toLocaleTimeString([], { hour: "numeric", minute: "2-digit" })}, your time`;
  }

  root.FrogbotQuote = {
    STATS, ORDER,
    parseNumber, parsePercent, parseRange, parseDate, digitsValue, readValue, statFor, tokens, identity, directionOf,
    historyStats, contextLines, wordingProblem, ADVICE,
    read, readStats, findHistory, findChart, chartRide, traceCanvas, turningPoints, rangesIn, RIDE_MAX,
    facts, summaryOf, sourceLines, capturedText, isCalculated,
    priceText, percentText, countText, dayText,
  };
  if (typeof module !== "undefined" && module.exports) module.exports = root.FrogbotQuote;
})();
