// Frogbot: the expanded view (step 21). Everything Frogbot caught, in a panel docked to the right
// of the window: the summary, key figure tiles, and every figure grouped into sections, with
// search, filters, sorting, and each figure's source. Built inside the card's shadow root by
// card.js, which owns opening, closing and the exports. Defines window.FrogbotExpanded.
(() => {
  if (window.FrogbotExpanded) return;

  const MIN_WIDTH = 420;
  const MAX_SHARE = 0.6; // of the window's width
  const DEFAULT_WIDTH = 560;
  const FULL_BELOW = 900; // narrower windows: the panel covers the whole window
  const MAX_TILES = 6;
  const SLIDE_MS = 200;

  const STYLE = `
    .panel {
      --accent: #1f6b4a;
      --accent-dark: #24784f;
      --primary-bg: #24784f;
      --primary-fg: #ffffff;
      --primary-hover: #1a5c3f;
      --bg: #ffffff;
      --surface: #f6faf6;
      --fg: #1c2a1e;
      --muted: #6b766d;
      --line: #e5ebe6;
      --row-hover: #f4f8f4;
      --tag-bg: #eef2ef;
      --mark: #fff1b8;
      --good: #1a8a3a;
      --good-bg: #e3f4e8;
      --bad: #d0342c;
      --bad-bg: #fde8e6;
      --neutral: #6f776f;
      --neutral-bg: #eef0ee;
      --gold: #f2b300;
      --blue: #3d8fe0;
      --grey: #9e9e9e;
      position: fixed;
      top: 0;
      right: 0;
      bottom: var(--lift, 0px);
      width: clamp(${MIN_WIDTH}px, var(--w, ${DEFAULT_WIDTH}px), ${MAX_SHARE * 100}vw);
      display: flex;
      flex-direction: column;
      background: var(--bg);
      color: var(--fg);
      border-left: 1px solid var(--line);
      box-shadow: -8px 0 30px rgba(0, 0, 0, 0.16);
      font: 13px/1.45 system-ui, -apple-system, "Segoe UI", Roboto, sans-serif;
      text-align: left;
      pointer-events: auto;
    }
    .panel[hidden] { display: none; }
    .grip {
      position: absolute;
      top: 0;
      bottom: 0;
      left: -4px;
      width: 8px;
      cursor: ew-resize;
      z-index: 3;
      touch-action: none;
    }
    .grip::after {
      content: "";
      position: absolute;
      top: 50%;
      left: 2px;
      width: 4px;
      height: 40px;
      margin-top: -20px;
      border-radius: 2px;
      background: var(--line);
      opacity: 0;
      transition: opacity 120ms;
    }
    .grip:hover::after, .grip:focus-visible::after, .grip.dragging::after { opacity: 1; background: var(--accent); }
    .grip:focus-visible { outline: none; }
    .phead {
      display: flex;
      align-items: flex-start;
      gap: 10px;
      flex: none;
      padding: 12px 10px 12px 48px;
      background: var(--accent);
      color: #ffffff;
    }
    .phead .icon { flex: none; width: 26px; height: 26px; margin-top: 2px; }
    .phead .icon svg { display: block; width: 26px; height: 26px; }
    .ptitles { flex: 1; min-width: 0; }
    .ptitle { margin: 0; font-size: 16px; font-weight: 650; line-height: 1.3; overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }
    .ptitle.who { display: flex; }
    .ppage { margin: 2px 0 0; font-size: 12.5px; opacity: 0.92; overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }
    .pmeta { margin: 2px 0 0; font-size: 12px; opacity: 0.85; }
    .pcoverage { margin: 1px 0 0; font-size: 12px; opacity: 0.85; }
    .subhead { margin: 0; padding: 8px 16px 3px; color: var(--muted); font-size: 11px; font-weight: 650; text-transform: uppercase; letter-spacing: 0.04em; }
    .subgroup[hidden] { display: none; }
    .hbtn {
      flex: none;
      width: 30px;
      height: 30px;
      padding: 0;
      border: 0;
      border-radius: 6px;
      background: transparent;
      color: #ffffff;
      font: 20px/30px system-ui, sans-serif;
      cursor: pointer;
    }
    .hbtn svg { display: block; width: 18px; height: 18px; margin: 6px; }
    .hbtn:hover { background: var(--accent-dark); }
    .hbtn:focus-visible { outline: 2px solid #ffffff; outline-offset: -3px; }
    .pbody { flex: 1; min-height: 0; overflow-y: auto; padding: 4px 0 12px; }
    .pbody .summary { margin: 8px 16px 4px; }
    h3.block {
      margin: 16px 16px 8px;
      color: var(--muted);
      font-size: 11px;
      font-weight: 650;
      text-transform: uppercase;
      letter-spacing: 0.04em;
    }
    /* Key figures */
    .tiles { display: grid; grid-template-columns: repeat(auto-fill, minmax(148px, 1fr)); gap: 8px; margin: 0 16px; }
    .tile {
      display: flex;
      flex-direction: column;
      gap: 3px;
      min-width: 0;
      padding: 10px 11px 9px;
      border: 1px solid var(--line);
      border-radius: 10px;
      background: var(--surface);
      color: var(--fg);
      font: inherit;
      text-align: left;
      cursor: pointer;
    }
    .tile { position: relative; }
    .tile:hover { border-color: var(--accent); }
    .tile:focus-visible { outline: 2px solid var(--accent); outline-offset: 1px; }
    .t-src {
      position: absolute;
      top: 6px;
      right: 6px;
      width: 22px;
      height: 22px;
      padding: 0;
      border: 0;
      border-radius: 6px;
      background: transparent;
      color: var(--muted);
      font: 700 15px/22px system-ui, sans-serif;
      text-align: center;
      cursor: pointer;
    }
    .t-src:hover { background: var(--row-hover); color: var(--fg); }
    .t-src:focus-visible { outline: 2px solid var(--accent); outline-offset: 0; }
    .t-src .chev-glyph { display: inline-block; transition: transform 150ms ease-out; }
    .t-src[aria-expanded="true"] .chev-glyph { transform: rotate(90deg); }
    .t-metric { padding-right: 18px; }
    .t-metric { color: var(--muted); font-size: 12px; font-weight: 600; overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }
    .t-fig { font-size: 21px; font-weight: 700; line-height: 1.2; font-variant-numeric: tabular-nums; overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }
    .t-fig.long { font-size: 16px; line-height: 25px; }
    .t-line { display: flex; align-items: center; gap: 6px; flex-wrap: wrap; min-height: 20px; }
    .t-period { color: var(--muted); font-size: 12px; }
    .t-prior { color: var(--muted); font-size: 11.5px; overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }
    .pill {
      display: inline-block;
      padding: 1px 7px;
      border-radius: 999px;
      background: var(--neutral-bg);
      color: var(--neutral);
      font-size: 12px;
      font-weight: 650;
      white-space: nowrap;
      font-variant-numeric: tabular-nums;
    }
    .pill.good { background: var(--good-bg); color: var(--good); }
    .pill.bad { background: var(--bad-bg); color: var(--bad); }
    /* Analysis (Analyst mode) */
    .an { margin: 0 0 4px; }
    .an-sub { margin: 10px 16px 4px; color: var(--fg); font-size: 12px; font-weight: 650; }
    .an-wrap { margin: 0 16px; overflow-x: auto; }
    .an-table { width: 100%; border-collapse: collapse; font-variant-numeric: tabular-nums; }
    .an-table th { padding: 4px 6px; border-bottom: 1px solid var(--line); color: var(--muted); font-size: 11px; font-weight: 600; text-align: left; white-space: nowrap; }
    .an-table td { padding: 4px 6px; border-bottom: 1px solid var(--line); vertical-align: top; }
    .an-table .n { text-align: right; white-space: nowrap; }
    .an-name { color: var(--fg); }
    .an-fig, .an-calc {
      padding: 1px 4px;
      border: 0;
      border-radius: 4px;
      background: transparent;
      color: var(--fg);
      font: inherit;
      font-variant-numeric: tabular-nums;
      cursor: pointer;
    }
    .an-fig:hover, .an-calc:hover { background: var(--row-hover); }
    .an-fig:focus-visible, .an-calc:focus-visible { outline: 2px solid var(--accent); outline-offset: 0; }
    .an-calc { border-bottom: 1px dashed var(--muted); border-radius: 4px 4px 0 0; }
    .an-calc[aria-expanded="true"] { background: var(--mark); }
    .an-tag { margin-left: 4px; padding: 0 4px; border-radius: 3px; background: var(--tag-bg); color: var(--muted); font-size: 10px; font-weight: 600; vertical-align: 1px; }
    .an-explain { margin: 6px 16px 2px; padding: 8px 10px; border-radius: 8px; background: var(--surface); }
    .an-explain[hidden] { display: none; }
    .an-explain .r-where, .an-explain .r-quote { margin: 0 0 6px; }
    .an-note { margin: 6px 16px 0; color: var(--muted); font-size: 12px; }
    .an-list { margin: 4px 16px 0; padding-left: 18px; }
    .an-list li { margin: 3px 0; }
    .an-where { color: var(--muted); }
    .an-item { color: var(--fg); }
    .an-checks { padding-left: 0; list-style: none; }
    .an-checks li { display: flex; align-items: flex-start; gap: 8px; padding: 6px 0; border-bottom: 1px solid var(--line); }
    .an-check-text { flex: 1; }
    .an-show { flex: none; padding: 2px 10px; font-size: 12px; }
    .an-status { padding: 1px 7px; border-radius: 999px; background: var(--neutral-bg); color: var(--neutral); font-size: 11.5px; font-weight: 600; }
    /* Tools */
    .tools { display: flex; flex-wrap: wrap; align-items: center; gap: 8px; margin: 18px 16px 4px; }
    .search {
      flex: 1 1 180px;
      min-width: 0;
      padding: 6px 10px;
      border: 1px solid var(--line);
      border-radius: 8px;
      background: var(--bg);
      color: var(--fg);
      font: inherit;
    }
    .search:focus-visible { outline: 2px solid var(--accent); outline-offset: 0; }
    .sort {
      padding: 5px 6px;
      border: 1px solid var(--line);
      border-radius: 8px;
      background: var(--bg);
      color: var(--fg);
      font: inherit;
    }
    .sort:focus-visible { outline: 2px solid var(--accent); outline-offset: 0; }
    .chips { display: flex; flex-wrap: wrap; gap: 6px; margin: 4px 16px 2px; }
    .chip {
      padding: 3px 10px;
      border: 1px solid var(--line);
      border-radius: 999px;
      background: transparent;
      color: var(--fg);
      font: inherit;
      font-size: 12px;
      cursor: pointer;
    }
    .chip:hover { background: var(--row-hover); }
    .chip[aria-pressed="true"] { border-color: var(--primary-bg); background: var(--primary-bg); color: var(--primary-fg); }
    .chip:focus-visible { outline: 2px solid var(--accent); outline-offset: 2px; }
    .nomatch { margin: 14px 16px; color: var(--muted); }
    /* Sections */
    .sec { margin: 10px 0 0; }
    .sec[hidden] { display: none; }
    .sec-toggle {
      display: flex;
      align-items: center;
      gap: 8px;
      width: 100%;
      padding: 8px 16px 6px;
      border: 0;
      border-bottom: 1px solid var(--line);
      background: transparent;
      color: var(--fg);
      font: inherit;
      font-size: 14px;
      font-weight: 650;
      text-align: left;
      cursor: pointer;
    }
    .sec-toggle:focus-visible { outline: 2px solid var(--accent); outline-offset: -2px; }
    .sec-count {
      padding: 0 6px;
      border-radius: 6px;
      background: var(--tag-bg);
      color: var(--muted);
      font-size: 11px;
      font-weight: 650;
    }
    .sec-chev { margin-left: auto; color: var(--muted); transition: transform 150ms ease-out; }
    .sec.collapsed .sec-chev { transform: rotate(-90deg); }
    .sec.collapsed .sec-rows { display: none; }
    /* Rows: one line (metric, figure, change, period), plus the prior value under it. */
    .row { border-bottom: 1px solid var(--line); cursor: pointer; }
    .row[hidden] { display: none; }
    .row:hover { background: var(--row-hover); }
    .row:focus-visible { outline: 2px solid var(--accent); outline-offset: -2px; }
    .row { position: relative; }
    .r-main {
      display: grid;
      grid-template-columns: minmax(0, 1fr) auto auto var(--pw, 5.6em) 12px;
      align-items: baseline;
      gap: 10px;
      padding: 7px 12px 0 16px;
    }
    /* Every row that opens shows a chevron (› closed, ⌄ open), and "Show source" on hover or focus. */
    .r-chev { color: var(--muted); font-weight: 700; font-size: 14px; line-height: 1; text-align: center; transition: transform 150ms ease-out; }
    .row.open .r-chev { transform: rotate(90deg); color: var(--fg); }
    .hint {
      position: absolute;
      top: 5px;
      right: 30px;
      padding: 1px 7px;
      border-radius: 5px;
      background: var(--fg);
      color: var(--bg);
      font-size: 11px;
      font-weight: 600;
      white-space: nowrap;
      opacity: 0;
      pointer-events: none;
      transition: opacity 100ms;
    }
    .row:hover:not(.open) > .hint, .row:focus-visible:not(.open) > .hint, .t-src:hover .hint, .t-src:focus-visible .hint { opacity: 1; }
    .t-src .hint { top: 0; right: 26px; font-family: system-ui, sans-serif; }
    .row:not(.has-sub) .r-main { padding-bottom: 7px; }
    .r-name { min-width: 0; overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }
    .r-label { font-weight: 550; }
    .tag {
      display: inline-block;
      margin-left: 5px;
      padding: 0 5px;
      border-radius: 4px;
      background: var(--tag-bg);
      color: var(--muted);
      font-size: 10.5px;
      font-weight: 600;
      vertical-align: 1px;
    }
    .r-fig { text-align: right; white-space: nowrap; font-weight: 650; font-variant-numeric: tabular-nums; }
    .r-fig .dot { display: inline-block; width: 7px; height: 7px; margin-right: 5px; border-radius: 50%; vertical-align: 1px; background: var(--grey); }
    .r-fig .dot.gold { background: var(--gold); }
    .r-fig .dot.blue { background: var(--blue); }
    .r-change { text-align: right; white-space: nowrap; }
    /* The period column fits the page's longest short period; anything longer wraps at a space,
       never mid-word. */
    .r-period { color: var(--muted); font-size: 12px; overflow-wrap: normal; word-break: keep-all; hyphens: none; }
    .r-sub { padding: 0 34px 7px 16px; color: var(--muted); font-size: 11.5px; overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }
    .q {
      display: inline-block;
      width: 14px;
      height: 14px;
      margin-left: 3px;
      border-radius: 50%;
      background: var(--tag-bg);
      color: var(--muted);
      font-size: 10px;
      font-weight: 700;
      line-height: 14px;
      text-align: center;
      cursor: help;
    }
    .r-source { display: none; margin: 2px 16px 10px; padding: 9px 11px; border-radius: 8px; background: var(--surface); border: 1px solid var(--line); cursor: auto; }
    .row.open .r-source { display: block; }
    .row.open { background: var(--row-hover); }
    .r-quote { margin: 0 0 8px; color: var(--fg); font-size: 12.5px; line-height: 1.5; overflow-wrap: anywhere; }
    .r-quote mark { padding: 0 2px; border-radius: 3px; background: var(--mark); color: inherit; }
    .r-where { color: var(--muted); font-size: 11px; margin: -4px 0 8px; }
    .btn {
      padding: 4px 11px;
      border: 1px solid var(--line);
      border-radius: 6px;
      background: transparent;
      color: var(--accent-dark);
      font: inherit;
      font-size: 12px;
      font-weight: 600;
      cursor: pointer;
    }
    .btn:hover { background: var(--row-hover); }
    .btn:focus-visible { outline: 2px solid var(--accent); outline-offset: 2px; }
    .btn.primary { border-color: var(--primary-bg); background: var(--primary-bg); color: var(--primary-fg); }
    .btn.primary:hover { background: var(--primary-hover); }
    /* Footer */
    .pfoot {
      position: relative;
      display: flex;
      align-items: center;
      gap: 10px;
      flex: none;
      padding: 9px 16px 10px;
      border-top: 1px solid var(--line);
      color: var(--muted);
      font-size: 11.5px;
    }
    .pfoot .note { margin-left: auto; text-align: right; }
    .menu {
      position: absolute;
      bottom: calc(100% - 4px);
      left: 16px;
      min-width: 180px;
      margin: 0;
      padding: 5px;
      list-style: none;
      border: 1px solid var(--line);
      border-radius: 10px;
      background: var(--bg);
      box-shadow: 0 8px 24px rgba(0, 0, 0, 0.18);
      z-index: 4;
    }
    .menu[hidden] { display: none; }
    .menu button {
      display: block;
      width: 100%;
      padding: 6px 10px;
      border: 0;
      border-radius: 6px;
      background: transparent;
      color: var(--fg);
      font: inherit;
      text-align: left;
      cursor: pointer;
    }
    .menu button:hover, .menu button:focus-visible { background: var(--row-hover); outline: none; }
    .status { color: var(--accent-dark); font-weight: 600; }
    @media (prefers-color-scheme: dark) {
      .panel {
        --bg: #1d2420;
        --surface: #232b26;
        --fg: #e7eee8;
        --muted: #9eaba1;
        --line: #33403a;
        --row-hover: #26302b;
        --tag-bg: #2c3631;
        --mark: #5c4a0c;
        --good: #6cc595;
        --good-bg: #1f3a28;
        --bad: #ff7b6e;
        --bad-bg: #432421;
        --neutral: #b0b8b2;
        --neutral-bg: #2c3631;
        --accent-dark: #4fae7f;
        --primary-bg: #4fae7f;
        --primary-fg: #0d1a11;
        --primary-hover: #6cc595;
        box-shadow: -8px 0 30px rgba(0, 0, 0, 0.5);
      }
      .hbtn:hover { background: #24784f; }
    }
    /* Narrow windows: the panel covers the whole window. */
    @media (max-width: ${FULL_BELOW - 0.02}px) {
      .panel { left: 0; width: auto; border-left: 0; box-shadow: none; }
      .grip { display: none; }
      /* The frog perches inside the header here, so the header makes room for it. */
      .phead { padding-left: 74px; }
    }
    @media (prefers-reduced-motion: reduce) {
      .sec-chev, .grip::after, .r-chev, .t-src .chev-glyph, .hint { transition: none; }
    }
  `;

  const COLLAPSE_SVG = `<svg viewBox="0 0 20 20" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round">
    <path d="M8 3v5H3M12 17v-5h5M8 8 3 3M12 12l5 5"/></svg>`;

  // Why a figure has a "?": an inferred period, or a guessed label.
  const PERIOD_FROM = {
    sentence: "Period taken from elsewhere in the sentence",
    listIntro: "Period taken from the line introducing the list",
    heading: "Period taken from the section heading",
    page: "Period taken from the page's main reporting period",
    table: "Period taken from the table's column heading",
  };
  function doubts(f) {
    const why = [];
    if (f.labelConfidence === "low") why.push("Label guessed from the words near the figure");
    if (f.period && f.periodInferred) why.push(`${PERIOD_FROM[f.periodSource] || "Period inferred from the page"}, not stated next to the figure`);
    else if (f.period && f.periodConfidence === "low") why.push(PERIOD_FROM[f.periodSource] || "Period uncertain");
    return why;
  }

  const lowConfidence = (f) => f.labelConfidence === "low" || f.confidence === "low";
  // A change with a direction: what the arrow pill shows.
  const hasChange = (f) => Boolean(f.direction);
  const isGaap = (f) => (f.qualifiers || []).includes("GAAP") || /^GAAP\b/.test(f.label);
  const isNonGaap = (f) => (f.qualifiers || []).includes("non-GAAP") || /^Non-GAAP\b/i.test(f.label);
  // A change's size in percent, for "Biggest change" (other kinds of change sort last).
  function changeSize(f) {
    if (!f.direction) return -1; // as the pill: a change needs a direction
    const c = f.change || (f.role === "change" ? f : null);
    if (!c || typeof c.value !== "number") return -1;
    if (c.type === "percent" || c.type === "percentagePoints") return Math.abs(c.value);
    if (c.type === "basisPoints") return Math.abs(c.value) / 100;
    return -1;
  }
  const pageOrder = (a, b) => (a.blockIndex ?? 0) - (b.blockIndex ?? 0) || (a.matchStart ?? 0) - (b.matchStart ?? 0);
  const SORTS = {
    page: pageOrder,
    change: (a, b) => changeSize(b) - changeSize(a) || pageOrder(a, b),
    az: (a, b) => rowName(a).localeCompare(rowName(b), undefined, { sensitivity: "base" }) || pageOrder(a, b),
  };

  // A row's name: the metric without its qualifiers (they're tags), or a guessed label in quotes.
  function rowName(f) {
    if (f.otherNumber) return f.label;
    if (f.labelConfidence === "low") return `“${f.label}”`;
    return (f.metric || f.label).replace(/^Guidance:\s*/, "");
  }
  function rowTags(f) {
    const company = f.company;
    const tags = (f.qualifiers || []).filter((q) => q && q !== company && !rowName(f).toLowerCase().includes(q.toLowerCase()));
    if (f.vsEstimate) tags.push(`${f.vsEstimate} estimates`);
    else if (f.role === "estimate") tags.push("estimate");
    if (f.role === "assumption") tags.push("assumption");
    return tags;
  }

  // "Other numbers on this page", by type.
  const OTHER_TYPES = {
    money: "Money",
    perShare: "Per share",
    percent: "Percentages",
    basisPoints: "Basis points",
    percentagePoints: "Percentage points",
    multiple: "Multiples",
    count: "Counts",
  };
  // A number no fact caught, as a row: named by up to five words before it in its sentence.
  function otherRow(entry, i) {
    const text = String(entry.text || "");
    const at = text.indexOf(entry.raw);
    const before = (at > 0 ? text.slice(0, at) : "").replace(/[|]/g, " ").trim().split(/\s+/).filter(Boolean).slice(-5).join(" ");
    return {
      id: `other-${i}`,
      otherNumber: entry,
      label: before ? `…${before}` : "(no words before it)",
      metric: null,
      qualifiers: [],
      display: entry.raw,
      raw: entry.raw,
      type: entry.type,
      sentence: text,
      period: null,
      role: "other",
      labelConfidence: "high",
      blockIndex: entry.blockIndex,
      matchStart: entry.start,
    };
  }

  function formatDate(iso) {
    if (!iso) return "";
    const d = new Date(`${String(iso).slice(0, 10)}T00:00:00Z`);
    return Number.isNaN(d.getTime()) ? "" : d.toLocaleDateString("en-GB", { day: "numeric", month: "short", year: "numeric", timeZone: "UTC" });
  }

  // Builds the panel. kit: helpers shared with the card (el, FACE_SVG, ARROW, DIRECTION_WORD, DOT,
  // metricText, companyText, summarySection, jump(fact), collapse(), close(), and actions
  // { excel, csv, copyTable, copySummary }). Returns { root, focus(), escape(), layout() }.
  function build(facts, options, kit) {
    const { el } = kit;
    const Facts = window.FrogbotFacts;
    const short = Facts.shortPeriod;
    const root = el("aside", "panel");
    root.setAttribute("role", "dialog");
    root.setAttribute("aria-label", "Everything Frogbot caught on this page");

    // ---- Resizing: drag the left edge (or arrow keys on it) ----
    const grip = el("div", "grip");
    grip.tabIndex = 0;
    grip.setAttribute("role", "separator");
    grip.setAttribute("aria-orientation", "vertical");
    grip.setAttribute("aria-label", "Resize the panel");
    const clampWidth = (w) => Math.round(Math.min(Math.max(MIN_WIDTH, w), Math.max(MIN_WIDTH, innerWidth * MAX_SHARE)));
    const setWidth = (w, save) => {
      const width = clampWidth(w);
      root.style.setProperty("--w", `${width}px`);
      grip.setAttribute("aria-valuenow", String(width));
      if (save && options.onWidth) options.onWidth(width);
      if (options.onLayout) options.onLayout();
      return width;
    };
    setWidth(options.width || DEFAULT_WIDTH, false);
    grip.addEventListener("pointerdown", (event) => {
      if (event.button !== 0) return;
      event.preventDefault();
      grip.setPointerCapture(event.pointerId);
      grip.classList.add("dragging");
      // The panel's right edge is the page's (left of any scrollbar).
      const right = root.getBoundingClientRect().right;
      const move = (e) => setWidth(right - e.clientX, false);
      const up = (e) => {
        grip.releasePointerCapture(e.pointerId);
        grip.classList.remove("dragging");
        grip.removeEventListener("pointermove", move);
        grip.removeEventListener("pointerup", up);
        grip.removeEventListener("pointercancel", up);
        setWidth(root.getBoundingClientRect().width, true);
      };
      grip.addEventListener("pointermove", move);
      grip.addEventListener("pointerup", up);
      grip.addEventListener("pointercancel", up);
    });
    grip.addEventListener("keydown", (event) => {
      const step = event.shiftKey ? 60 : 20;
      if (event.key !== "ArrowLeft" && event.key !== "ArrowRight") return;
      event.preventDefault();
      setWidth(root.getBoundingClientRect().width + (event.key === "ArrowLeft" ? step : -step), true);
    });
    root.appendChild(grip);

    // ---- 1. Header ----
    const head = el("header", "phead");
    const icon = el("span", "icon");
    icon.setAttribute("aria-hidden", "true");
    Frogbot.setArt(icon, kit.FACE_SVG);
    const titles = el("div", "ptitles");
    const page = options.page || {};
    // The company (its name shrinks, never its ticker), or "Frogbot".
    if (kit.companyText(page)) titles.appendChild(kit.companyNode(page, "h2", "ptitle"));
    else titles.appendChild(el("h2", "ptitle", "Frogbot"));
    const pageTitle = page.title || document.title || "";
    if (pageTitle) {
      const p = titles.appendChild(el("p", "ppage", pageTitle));
      p.title = pageTitle;
    }
    const published = formatDate(page.publishedDate);
    const caught = facts.filter((f) => !f.listed).length;
    const count = `${caught} figure${caught === 1 ? "" : "s"} caught`;
    titles.appendChild(el("p", "pmeta", published ? `Published ${published} · ${count}` : count));
    const coverage = options.coverage || null;
    if (coverage) titles.appendChild(el("p", "pcoverage", Facts.coverageLine(coverage)));
    const collapse = el("button", "hbtn collapse");
    collapse.type = "button";
    Frogbot.setArt(collapse, COLLAPSE_SVG);
    collapse.title = "Back to the small card (Esc)";
    collapse.setAttribute("aria-label", "Back to the small card");
    collapse.addEventListener("click", () => kit.collapse());
    const close = el("button", "hbtn close", "×");
    close.type = "button";
    close.title = "Close Frogbot";
    close.setAttribute("aria-label", "Close");
    close.addEventListener("click", () => kit.close());
    // The mode label ("Analyst ▾") and its menu (step 25).
    const picker = kit.modePicker ? kit.modePicker() : null;
    if (picker) titles.appendChild(el("div", "subline")).appendChild(picker.button);
    head.append(icon, titles, collapse, close);
    root.appendChild(head);
    if (picker) root.appendChild(picker.menu);

    const body = el("div", "pbody");
    root.appendChild(body);
    const suggest = kit.suggestionLine ? kit.suggestionLine() : null;
    if (suggest) body.appendChild(suggest);

    // ---- 2. Summary (shared with the card: AI updates reach both) ----
    if (options.summary && options.summary.sentences && options.summary.sentences.length) {
      body.appendChild(kit.summarySection(options.summary, facts, options));
    }

    // ---- 3. Key figures ----
    function pill(f) {
      if (!f.direction) return null;
      // The linked change's size; a change on its own (a market move) is the figure itself.
      const amount = f.change ? f.change.display.replace(/^[+\-−]/, "") : "";
      const word = kit.DIRECTION_WORD[f.direction];
      const node = el("span", `pill ${f.sentiment || "neutral"}`, `${kit.ARROW[f.direction]} ${amount || word}`);
      node.setAttribute("aria-label", amount ? `${word} ${amount}` : word);
      return node;
    }
    const priorText = (f) => (f.prior ? `vs ${f.prior.display}${f.prior.period ? ` in ${short(f.prior.period)}` : ""}` : "");

    const { rows } = Facts.cardRows(facts);
    const tileChevrons = new Map(); // fact -> its tile's chevron
    const headline = rows.filter((r) => r.primary && r.fact.labelConfidence !== "low").slice(0, MAX_TILES).map((r) => r.fact);
    if (headline.length) {
      body.appendChild(el("h3", "block", "Key figures"));
      const tiles = el("div", "tiles");
      for (const f of headline) {
        const tile = el("div", "tile");
        tile.tabIndex = 0;
        tile.setAttribute("role", "button");
        tile.dataset.factId = f.id;
        tile.setAttribute("aria-label", `${kit.metricText(f)} ${f.display}: show on the page`);
        const metric = tile.appendChild(el("span", "t-metric", kit.metricText(f)));
        metric.title = kit.metricText(f);
        const fig = tile.appendChild(el("span", "t-fig", f.display));
        if (f.display.length > 9) fig.classList.add("long"); // ranges: "$505M–$525M"
        fig.title = f.display;
        const line = el("span", "t-line");
        const p = pill(f);
        if (p) line.appendChild(p);
        if (f.period) {
          const period = line.appendChild(el("span", "t-period", short(f.period.text)));
          period.title = f.period.text;
        }
        tile.appendChild(line);
        if (f.prior) tile.appendChild(el("span", "t-prior", priorText(f))).title = priorText(f);
        tile.addEventListener("click", () => kit.jump(f));
        tile.addEventListener("keydown", (event) => {
          if (event.target !== tile || (event.key !== "Enter" && event.key !== " ")) return;
          event.preventDefault();
          kit.jump(f);
        });
        // The chevron opens the figure's row below, with its source.
        const src = el("button", "t-src");
        src.type = "button";
        src.setAttribute("aria-label", `Show the source of ${kit.metricText(f)}`);
        src.setAttribute("aria-expanded", "false");
        src.append(el("span", "chev-glyph", "›"), el("span", "hint", "Show source"));
        src.addEventListener("click", (event) => {
          event.stopPropagation();
          showSource(f);
        });
        tile.appendChild(src);
        tileChevrons.set(f, src);
        tiles.appendChild(tile);
      }
      body.appendChild(tiles);
    }

    // ---- 3b. Analysis (Analyst mode, content/analysis.js): Comparison, Margins and ratios,
    // Segments, GAAP vs non-GAAP, Guidance, Worth checking. Sections with nothing are left out.
    // A page figure jumps to its place on the page; a calculated one opens its explanation (what
    // it's calculated from, the formula) with a button that highlights the figures it used.
    const analysis = options.analysis || null;
    if (analysis && analysis.sections && analysis.sections.length) {
      const byId = new Map(facts.map((f) => [f.id, f]));
      const titles = window.FrogbotAnalysis.SECTION_TITLES;
      const section = (key) => {
        const sec = el("section", "an");
        sec.dataset.analysis = key;
        sec.setAttribute("aria-label", titles[key]);
        sec.appendChild(el("h3", "block", titles[key]));
        body.appendChild(sec);
        return sec;
      };
      // One explanation box per table, under it.
      const explainer = (host) => {
        const box = el("div", "an-explain");
        box.hidden = true;
        host.appendChild(box);
        let shownFor = null;
        return (c, button) => {
          if (shownFor === button && !box.hidden) {
            box.hidden = true;
            button.setAttribute("aria-expanded", "false");
            shownFor = null;
            return;
          }
          if (shownFor) shownFor.setAttribute("aria-expanded", "false");
          box.replaceChildren(el("p", "r-where", c.note), el("p", "r-quote r-formula", c.formula));
          const show = el("button", "btn primary show", "Show the figures");
          show.type = "button";
          show.addEventListener("click", () => kit.explainFacts(c.inputs));
          box.appendChild(show);
          box.hidden = false;
          button.setAttribute("aria-expanded", "true");
          shownFor = button;
        };
      };
      // A cell: a calculated figure (marked), a page figure (jumps to it), or plain text.
      const cell = (value, explain, extraClass = "") => {
        const td = el("td", `n ${extraClass}`.trim());
        if (!value) return td;
        if (value.calculated) {
          const b = el("button", "an-calc");
          b.type = "button";
          b.append(document.createTextNode(value.display), el("span", "an-tag", "calc"));
          b.title = `${value.note}. ${value.formula}`;
          b.setAttribute("aria-label", `${value.display}, calculated: show how`);
          b.setAttribute("aria-expanded", "false");
          b.addEventListener("click", () => explain(value, b));
          td.appendChild(b);
          return td;
        }
        const id = value.id || value.factId;
        const f = id ? byId.get(id) : null;
        if (!f) {
          td.textContent = value.display;
          return td;
        }
        const b = el("button", "an-fig", value.display);
        b.type = "button";
        b.title = "Show on the page";
        b.setAttribute("aria-label", `${value.display}: show on the page`);
        b.addEventListener("click", () => kit.jump(f));
        td.appendChild(b);
        return td;
      };
      const table = (host, head, rows) => {
        const wrap = el("div", "an-wrap");
        const t = el("table", "an-table");
        const tr = el("tr");
        head.forEach((h, i) => tr.appendChild(el("th", i ? "n" : null, h)));
        t.appendChild(el("thead")).appendChild(tr);
        const tbody = t.appendChild(el("tbody"));
        wrap.appendChild(t);
        host.appendChild(wrap);
        const explain = explainer(host);
        for (const r of rows) {
          const row = el("tr");
          row.appendChild(el("td", "an-name", r[0]));
          for (const v of r.slice(1)) row.appendChild(typeof v === "string" || v == null ? el("td", "n", v || "") : cell(v, explain));
          tbody.appendChild(row);
        }
        return t;
      };
      const sub = (host, text) => host.appendChild(el("p", "an-sub", text));
      const note = (host, text) => host.appendChild(el("p", "an-note", text));
      for (const key of analysis.sections) {
        const sec = section(key);
        if (key === "comparison") {
          for (const t of analysis.comparison) {
            sub(sec, t.title);
            table(sec, ["Metric", short(t.current), short(t.prior), "Change"], t.rows.map((r) => [r.label, r.current, r.prior, r.change]));
          }
        } else if (key === "margins") {
          for (const t of analysis.margins) {
            sub(sec, t.title);
            table(sec, ["Metric", ...t.periods.map(short)], t.rows.map((r) => [r.label, ...r.cells.slice(0, t.periods.length)]));
          }
        } else if (key === "segments") {
          const s = analysis.segments;
          sub(sec, short(s.period));
          table(sec, ["Segment", "Revenue", "Share of total", "Change"], s.rows.map((r) => [r.name, r.revenue, r.share, r.change]));
          note(sec, s.total ? `Total revenue ${s.total.display}` : "No total revenue for this period on the page, so no shares.");
          if (s.note) note(sec, s.note);
        } else if (key === "gaap") {
          const g = analysis.gaap;
          if (g.pairs.length) table(sec, ["Metric", "GAAP", "Non-GAAP", "Gap", "% of GAAP"], g.pairs.map((p) => [p.label, p.gaap, p.nonGaap, p.gap, p.share]));
          if (g.adjustments.length) {
            sub(sec, "Adjustment items");
            const list = sec.appendChild(el("ul", "an-list"));
            for (const a of g.adjustments) {
              const li = list.appendChild(el("li"));
              li.appendChild(el("span", "an-item", `${a.label}: `));
              a.figures.forEach((x, i) => {
                if (i) li.appendChild(document.createTextNode(", "));
                const f = byId.get(x.id);
                const b = el("button", "an-fig", `${x.display}${x.period ? ` (${short(x.period)})` : ""}`);
                b.type = "button";
                if (f) b.addEventListener("click", () => kit.jump(f));
                li.appendChild(b);
              });
            }
          }
          if (g.oneOffs.length) {
            sub(sec, "One-off items mentioned");
            const list = sec.appendChild(el("ul", "an-list"));
            for (const o of g.oneOffs) {
              const li = list.appendChild(el("li"));
              const f = byId.get(o.id);
              const b = el("button", "an-fig", o.display);
              b.type = "button";
              if (f) b.addEventListener("click", () => kit.jump(f));
              li.append(b, el("span", "an-where", ` · ${o.text}`));
            }
          }
        } else if (key === "guidance") {
          const t = table(sec, ["Metric", "Period", "Guidance", "Previous", "Status"], analysis.guidance.map((g) => [g.label, g.period ? short(g.period) : "", g.current, g.previous, g.status]));
          for (const [i, g] of analysis.guidance.entries()) {
            const statusCell = t.tBodies[0].rows[i].cells[4];
            statusCell.replaceChildren(el("span", `an-status ${g.status.toLowerCase()}`, g.status));
          }
          for (const g of analysis.guidance) if (g.actual) note(sec, g.actual.text);
        } else if (key === "checks") {
          const list = sec.appendChild(el("ul", "an-list an-checks"));
          for (const c of analysis.checks) {
            const li = list.appendChild(el("li"));
            li.dataset.check = c.kind;
            li.appendChild(el("span", "an-check-text", c.text));
            const b = el("button", "btn an-show", "Show");
            b.type = "button";
            b.setAttribute("aria-label", `Show the figures: ${c.text}`);
            b.addEventListener("click", () => kit.explainFacts(c.factIds));
            li.appendChild(b);
          }
        }
      }
    }

    // ---- 4. All figures ----
    // The mode's sections (all of them unless it names some, in its order).
    const wanted = options.mode && options.mode.catch && options.mode.catch.groups;
    const viewGroups = Facts.viewGroups(facts);
    // The mode's own names for sections (Trade Analysis: "Market figures in the text").
    const sectionNames = (options.mode && options.mode.result && options.mode.result.sectionTitles) || {};
    const groups = (wanted ? wanted.map((key) => viewGroups.find((g) => g.key === key)).filter(Boolean) : viewGroups).map((g) => (sectionNames[g.key] ? { ...g, title: sectionNames[g.key] } : g));
    const all = groups.flatMap((g) => g.facts);
    // Numbers no fact caught, as rows of their own (named by the words before them), shown with
    // "Show all numbers" in a last section grouped by type.
    const others = (coverage ? coverage.others : []).map((entry, i) => otherRow(entry, i));
    if (others.length) groups.push({ key: "other", title: "Other numbers on this page", facts: others });
    // "Show all numbers" starts on in modes that want every number (Analyst).
    const showAllFirst = Boolean(options.mode && options.mode.result && options.mode.result.showAllNumbers);
    const state = { query: "", gaap: null, change: false, hideLow: false, sort: "page", showAll: showAllFirst };
    let tools = null;
    let resetFilters = () => {};
    if (all.length) {
      body.appendChild(el("h3", "block", "All figures"));
      tools = el("div", "tools");
      const search = el("input", "search");
      search.type = "search";
      search.placeholder = "Search figures";
      search.setAttribute("aria-label", "Search figures by metric, figure or source text");
      search.addEventListener("input", () => {
        state.query = search.value.trim().toLowerCase();
        apply();
      });
      const sort = el("select", "sort");
      sort.setAttribute("aria-label", "Sort");
      for (const [value, text] of [["page", "Page order"], ["change", "Biggest change"], ["az", "Metric A–Z"]]) {
        const o = el("option", null, text);
        o.value = value;
        sort.appendChild(o);
      }
      sort.addEventListener("change", () => {
        state.sort = sort.value;
        apply();
      });
      tools.append(search, sort);
      body.appendChild(tools);

      const chips = el("div", "chips");
      chips.setAttribute("role", "group");
      chips.setAttribute("aria-label", "Filters");
      const chip = (key, text) => {
        const b = el("button", "chip", text);
        b.type = "button";
        b.dataset.chip = key;
        b.setAttribute("aria-pressed", "false");
        chips.appendChild(b);
        return b;
      };
      const allChip = chip("all", "All");
      const both = all.some(isGaap) && all.some(isNonGaap);
      const gaapChip = both ? chip("gaap", "GAAP") : null;
      const nonGaapChip = both ? chip("non-gaap", "Non-GAAP") : null;
      const changeChip = chip("change", "Has change");
      const lowChip = chip("low", "Hide low confidence");
      const allNumbersChip = others.length ? chip("numbers", "Show all numbers") : null;
      const syncChips = () => {
        allChip.setAttribute("aria-pressed", String(!state.gaap && !state.change && !state.hideLow));
        if (gaapChip) gaapChip.setAttribute("aria-pressed", String(state.gaap === "gaap"));
        if (nonGaapChip) nonGaapChip.setAttribute("aria-pressed", String(state.gaap === "non-gaap"));
        changeChip.setAttribute("aria-pressed", String(state.change));
        lowChip.setAttribute("aria-pressed", String(state.hideLow));
        if (allNumbersChip) allNumbersChip.setAttribute("aria-pressed", String(state.showAll));
      };
      chips.addEventListener("click", (event) => {
        const b = event.target.closest(".chip");
        if (!b) return;
        const key = b.dataset.chip;
        if (key === "all") Object.assign(state, { gaap: null, change: false, hideLow: false });
        else if (key === "gaap" || key === "non-gaap") state.gaap = state.gaap === key ? null : key;
        else if (key === "change") state.change = !state.change;
        else if (key === "low") state.hideLow = !state.hideLow;
        else if (key === "numbers") state.showAll = !state.showAll;
        syncChips();
        apply();
      });
      syncChips();
      body.appendChild(chips);
      resetFilters = () => {
        Object.assign(state, { query: "", gaap: null, change: false, hideLow: false });
        search.value = "";
        syncChips();
        apply();
      };
    }

    // One row per figure, built once; filtering hides rows and sorting reorders them.
    let openRow = null;
    const factOfRow = new Map(); // row -> fact
    function setRowOpen(row, open) {
      row.classList.toggle("open", open);
      row.setAttribute("aria-expanded", String(open));
      row.title = open ? "" : "Show source";
      const chev = tileChevrons.get(factOfRow.get(row));
      if (chev) chev.setAttribute("aria-expanded", String(open));
    }
    // A tile's chevron: open that figure's row (clearing filters that hide it) and bring it into view.
    function showSource(f) {
      const s = sections.find((x) => x.rowsByFact.has(f));
      if (!s) return;
      const row = s.rowsByFact.get(f);
      if (row.classList.contains("open")) {
        row._toggle(false);
        return;
      }
      if (row.hidden) resetFilters();
      s.open(true);
      row._toggle(true);
      row.scrollIntoView({ block: "nearest", behavior: matchMedia("(prefers-reduced-motion: reduce)").matches ? "auto" : "smooth" });
    }
    function sourceBlock(f) {
      const box = el("div", "r-source");
      // A calculated figure (Trade Analysis): how it was worked out, and the rows it used.
      if (f.trade && f.trade.calc) {
        box.appendChild(el("p", "r-where", f.trade.calc.note));
        box.appendChild(el("p", "r-quote r-formula", f.trade.calc.formula));
        const rowsBtn = el("button", "btn primary show", "Show the rows");
        rowsBtn.type = "button";
        rowsBtn.addEventListener("click", (event) => {
          event.stopPropagation();
          kit.jump(f);
        });
        box.appendChild(rowsBtn);
        box.addEventListener("click", (event) => event.stopPropagation());
        return box;
      }
      const quote = el("p", "r-quote");
      const text = String(f.sentence || "").replace(/\s+/g, " ").trim();
      const raw = String(f.raw || "").replace(/\s+/g, " ");
      const at = raw ? text.indexOf(raw) : -1;
      if (at >= 0) {
        quote.append(document.createTextNode(text.slice(0, at)), el("mark", null, raw), document.createTextNode(text.slice(at + raw.length)));
      } else quote.textContent = text;
      box.appendChild(quote);
      if (/\s\|\s/.test(text)) box.appendChild(el("p", "r-where", "From a table row"));
      const show = el("button", "btn primary show", "Show on page");
      show.type = "button";
      show.addEventListener("click", (event) => {
        event.stopPropagation();
        kit.jump(f);
      });
      box.appendChild(show);
      box.addEventListener("click", (event) => event.stopPropagation());
      return box;
    }
    function buildRow(f) {
      const row = el("div", "row");
      row.dataset.factId = f.id;
      row.tabIndex = 0;
      row.setAttribute("role", "button");
      row.setAttribute("aria-expanded", "false");
      const main = el("div", "r-main");
      const name = el("span", "r-name");
      name.appendChild(el("span", "r-label", rowName(f)));
      for (const t of rowTags(f)) name.appendChild(el("span", "tag", t));
      name.title = [rowName(f), ...rowTags(f)].join(" · ");
      const fig = el("span", "r-fig");
      fig.appendChild(el("span", `dot ${kit.DOT[f.type] || "grey"}`));
      fig.appendChild(document.createTextNode(f.display));
      const change = el("span", "r-change");
      const p = pill(f);
      if (p) change.appendChild(p);
      const period = el("span", "r-period");
      if (f.period) {
        period.appendChild(document.createTextNode(short(f.period.text)));
        period.title = f.period.text;
      }
      const why = doubts(f);
      if (why.length) {
        const q = el("span", "q", "?");
        q.title = why.join("\n");
        q.setAttribute("aria-label", why.join(". "));
        period.appendChild(q);
      }
      const chev = el("span", "r-chev", "›");
      chev.setAttribute("aria-hidden", "true");
      main.append(name, fig, change, period, chev);
      row.appendChild(main);
      row.appendChild(el("span", "hint", "Show source")).setAttribute("aria-hidden", "true");
      row.title = "Show source";
      if (f.prior) {
        row.classList.add("has-sub");
        row.appendChild(el("div", "r-sub", priorText(f))).title = priorText(f);
      }
      row.setAttribute("aria-label", `${rowName(f)} ${f.display}${f.period ? `, ${f.period.text}` : ""}: show the source`);
      const source = sourceBlock(f);
      row.appendChild(source);
      const toggle = (force) => {
        const open = typeof force === "boolean" ? force : !row.classList.contains("open");
        if (openRow && openRow !== row) setRowOpen(openRow, false);
        setRowOpen(row, open);
        openRow = open ? row : null;
      };
      row._toggle = toggle;
      row.addEventListener("click", toggle);
      row.addEventListener("keydown", (event) => {
        if (event.target !== row || (event.key !== "Enter" && event.key !== " ")) return;
        event.preventDefault();
        toggle();
      });
      return row;
    }

    const sections = groups.map((g) => {
      const sec = el("section", "sec");
      sec.dataset.section = g.key;
      const toggle = el("button", "sec-toggle");
      toggle.type = "button";
      const title = el("span", "sec-title", g.title);
      const countEl = el("span", "sec-count", String(g.facts.length));
      const chev = el("span", "sec-chev", "▾");
      chev.setAttribute("aria-hidden", "true");
      toggle.append(title, countEl, chev);
      const list = el("div", "sec-rows");
      const rowsByFact = new Map(g.facts.map((f) => [f, buildRow(f)]));
      for (const [f, r] of rowsByFact) factOfRow.set(r, f);
      // Other numbers: grouped by type under small headings.
      const subgroups = new Map();
      if (g.key === "other") {
        for (const [f, r] of rowsByFact) {
          const type = OTHER_TYPES[f.type] ? f.type : "count";
          if (!subgroups.has(type)) subgroups.set(type, el("div", "subgroup"));
          r._list = subgroups.get(type);
        }
      }
      // Reported results: growth drivers ("4% currency tailwind") in a group of their own, after
      // the figures themselves.
      if (g.key === "results" && g.facts.some((f) => f.topic === "drivers")) {
        const figures = el("div", "subgroup");
        figures.dataset.type = "figures";
        const drivers = el("div", "subgroup");
        drivers.dataset.type = "drivers";
        drivers.appendChild(el("h4", "subhead", "Growth drivers"));
        for (const [f, r] of rowsByFact) r._list = f.topic === "drivers" ? drivers : figures;
        list.append(figures, drivers);
      }
      if (subgroups.size) {
        for (const type of Object.keys(OTHER_TYPES)) {
          const box = subgroups.get(type);
          if (!box) continue;
          box.dataset.type = type;
          box.appendChild(el("h4", "subhead", OTHER_TYPES[type]));
          list.appendChild(box);
        }
      }
      for (const r of rowsByFact.values()) (r._list || list).appendChild(r);
      const setOpen = (open) => {
        sec.classList.toggle("collapsed", !open);
        toggle.setAttribute("aria-expanded", String(open));
      };
      setOpen(!["also", "other", "quotes"].includes(g.key)); // "Also caught", quotes and other numbers start collapsed
      toggle.addEventListener("click", () => setOpen(sec.classList.contains("collapsed")));
      const h = el("h3", "sec-head");
      h.style.margin = "0";
      h.appendChild(toggle);
      sec.append(h, list);
      body.appendChild(sec);
      return { g, sec, list, countEl, rowsByFact, open: setOpen, subgroups };
    });
    const longest = Math.max(0, ...all.map((f) => (f.period ? short(f.period.text).length : 0) + (doubts(f).length ? 2 : 0)));
    root.style.setProperty("--pw", `${Math.min(Math.max(longest * 0.6 + 0.4, 4), 9.5).toFixed(1)}em`);
    const nomatch = el("p", "nomatch", "No figures match.");
    nomatch.hidden = true;
    body.appendChild(nomatch);

    function matches(f) {
      if (state.query) {
        const hay = [rowName(f), f.label, f.display, f.sentence, ...(f.qualifiers || []), f.period ? f.period.text : ""].join(" ").toLowerCase();
        if (!hay.includes(state.query)) return false;
      }
      if (state.gaap === "gaap" && !isGaap(f)) return false;
      if (state.gaap === "non-gaap" && !isNonGaap(f)) return false;
      if (state.change && !hasChange(f)) return false;
      if (state.hideLow && lowConfidence(f)) return false;
      return true;
    }
    function apply() {
      let shown = 0;
      for (const s of sections) {
        const order = [...s.rowsByFact.keys()].sort(SORTS[state.sort]);
        let n = 0;
        for (const f of order) {
          const row = s.rowsByFact.get(f);
          const ok = matches(f);
          row.hidden = !ok;
          if (!ok && row === openRow) {
            setRowOpen(row, false);
            openRow = null;
          }
          (row._list || s.list).appendChild(row); // in sort order
          if (ok) n++;
        }
        for (const box of s.list.querySelectorAll(":scope > .subgroup")) box.hidden = ![...box.querySelectorAll(".row")].some((r) => !r.hidden);
        s.countEl.textContent = String(n);
        const extra = s.g.key === "other";
        s.sec.hidden = n === 0 || (extra && !state.showAll);
        if (!extra) shown += n;
      }
      nomatch.hidden = shown > 0 || !all.length;
    }
    apply();

    // ---- 5. Footer ----
    const foot = el("footer", "pfoot");
    const exportBtn = el("button", "btn primary export", "Export ▾");
    exportBtn.type = "button";
    exportBtn.setAttribute("aria-haspopup", "menu");
    exportBtn.setAttribute("aria-expanded", "false");
    const menu = el("ul", "menu");
    menu.setAttribute("role", "menu");
    menu.hidden = true;
    const status = el("span", "status");
    status.setAttribute("aria-live", "polite");
    const setMenu = (open) => {
      menu.hidden = !open;
      exportBtn.setAttribute("aria-expanded", String(open));
      if (open) menu.querySelector("button").focus();
    };
    const items = [
      ["xlsx", "Download Excel", () => kit.actions.excel()],
      ["csv", "Download CSV", () => kit.actions.csv()],
      ["copy", "Copy table", () => kit.actions.copyTable()],
    ];
    if (options.summary && options.summary.sentences && options.summary.sentences.length) items.push(["copy-summary", "Copy summary", () => kit.actions.copySummary()]);
    items.push(["copy-notes", "Copy as notes", () => kit.actions.copyNotes()], ["pdf", "Save as PDF", () => kit.actions.savePdf()]);
    // The mode's favourite export first (Analyst: Copy as notes).
    const first = options.mode && options.mode.result && options.mode.result.exportFirst;
    const at = first ? items.findIndex(([key]) => key === first) : -1;
    if (at > 0) items.unshift(...items.splice(at, 1));
    for (const [key, text, run] of items) {
      const li = el("li");
      li.setAttribute("role", "none");
      const b = el("button", key, text);
      b.type = "button";
      b.setAttribute("role", "menuitem");
      b.addEventListener("click", async () => {
        setMenu(false);
        exportBtn.focus();
        const result = await run();
        if (key.startsWith("copy")) status.textContent = result ? "Copied ✓" : "Copy failed";
        else if (key === "pdf") status.textContent = result ? "" : "Couldn't open the print dialog";
        else status.textContent = "Downloaded ✓";
        setTimeout(() => (status.textContent = ""), 1600);
      });
      li.appendChild(b);
      menu.appendChild(li);
    }
    menu.addEventListener("keydown", (event) => {
      const buttons = [...menu.querySelectorAll("button")];
      const i = buttons.indexOf(event.target);
      if (event.key === "ArrowDown") buttons[(i + 1) % buttons.length].focus();
      else if (event.key === "ArrowUp") buttons[(i - 1 + buttons.length) % buttons.length].focus();
      else return;
      event.preventDefault();
    });
    exportBtn.addEventListener("click", () => setMenu(menu.hidden));
    root.addEventListener("click", (event) => {
      if (!menu.hidden && !event.composedPath().some((n) => n === menu || n === exportBtn)) setMenu(false);
    });
    foot.append(exportBtn, status, el("span", "note", "Figures taken directly from this page · Not financial advice"), menu);
    root.appendChild(foot);

    return {
      root,
      focus() {
        collapse.focus();
      },
      // Escape inside the panel: closes the export menu first. True if it did.
      escape() {
        if (!menu.hidden) {
          setMenu(false);
          exportBtn.focus();
          return true;
        }
        return false;
      },
      slideIn(animate) {
        if (!animate || innerWidth < FULL_BELOW) return;
        try {
          root.animate([{ transform: "translateX(40px)", opacity: 0 }, { transform: "none", opacity: 1 }], { duration: SLIDE_MS, easing: "ease-out" });
        } catch {
          // No Web Animations: no slide.
        }
      },
      isFullWindow: () => innerWidth < FULL_BELOW,
      // Opens a section ("quotes") and brings it to the top of the panel.
      openSection(key) {
        const s = sections.find((x) => x.g.key === key);
        if (!s) return;
        s.open(true);
        body.scrollTop = Math.max(0, s.sec.offsetTop - 8);
      },
      setWidth: (w) => setWidth(w, false),
    };
  }

  window.FrogbotExpanded = { build, STYLE, MIN_WIDTH, MAX_SHARE, DEFAULT_WIDTH, FULL_BELOW };
})();
