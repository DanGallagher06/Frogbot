// Frogbot: the stat card (milestone 2, step 12). The figures the frog caught, delivered at the
// end of a run. Rendered inside a shadow root, so the page's CSS can't change it and its CSS
// can't leak out. Defines a single global, window.FrogbotCard.
(() => {
  if (window.FrogbotCard) return;

  const DROP_MS = 250;
  const ARROW = { up: "▲", down: "▼", flat: "▬" };
  const DIRECTION_WORD = { up: "up", down: "down", flat: "flat" };
  const DOT = { money: "gold", perShare: "gold", percent: "blue", basisPoints: "blue", percentagePoints: "blue" };

  const STYLE = `
    :host { all: initial; }
    * { box-sizing: border-box; }
    .card {
      --accent: #1f6b4a;
      --accent-dark: #24784f;
      --primary-bg: #24784f;
      --primary-fg: #ffffff;
      --primary-hover: #1a5c3f;
      --bg: #ffffff;
      --fg: #1c2a1e;
      --muted: #6b766d;
      --line: #e5ebe6;
      --row-hover: #f4f8f4;
      --good: #1a8a3a;
      --bad: #d0342c;
      --neutral: #8a9089;
      --gold: #f2b300;
      --blue: #3d8fe0;
      --grey: #9e9e9e;
      position: fixed;
      right: 16px;
      /* --lift: room left for a cookie bar or sticky footer along the bottom of the window. */
      bottom: calc(16px + var(--lift, 0px));
      width: 360px;
      max-width: calc(100vw - 32px);
      max-height: min(60vh, calc(100vh - 32px - var(--lift, 0px)));
      display: flex;
      flex-direction: column;
      overflow: hidden;
      border-radius: 12px;
      background: var(--bg);
      color: var(--fg);
      box-shadow: 0 10px 30px rgba(0, 0, 0, 0.18), 0 2px 6px rgba(0, 0, 0, 0.12);
      font: 13px/1.4 system-ui, -apple-system, "Segoe UI", Roboto, sans-serif;
      text-align: left;
      pointer-events: auto;
    }
    .card.measuring { visibility: hidden; }
    .card.away { display: none; }
    /* The mode label in the headers ("Reader ▾") and its menu (step 25); shared with the panel. */
    .subline { display: flex; align-items: center; gap: 6px; margin: 2px 0 0; min-width: 0; }
    .subline .company { flex: 0 1 auto; min-width: 0; margin: 0; }
    /* The company line: the name shrinks (with an ellipsis), the ticker never does. */
    .who { display: flex; min-width: 0; white-space: nowrap; }
    .who-name { flex: 0 1 auto; min-width: 0; overflow: hidden; text-overflow: ellipsis; }
    .who-ticker { flex: none; white-space: pre; }
    .mode-pick { display: inline-flex; align-items: center; gap: 3px; }
    .mode-pick-icon { display: none; }
    .mode-pick-icon svg { display: block; width: 14px; height: 14px; }
    .mode-pick.compact { padding: 0 5px; }
    .mode-pick.compact .mode-pick-icon { display: block; }
    .mode-pick.compact .mode-pick-name { display: none; }
    .mode-pick {
      flex: none;
      margin: 0;
      padding: 0 7px;
      border: 1px solid rgba(255, 255, 255, 0.6);
      border-radius: 999px;
      background: transparent;
      color: #ffffff;
      font-size: 11.5px;
      font-weight: 600;
      line-height: 17px;
      white-space: nowrap;
    }
    .mode-pick:hover, .mode-pick[aria-expanded="true"] { background: rgba(255, 255, 255, 0.16); }
    .mode-pick:focus-visible { outline: 2px solid #ffffff; outline-offset: 1px; }
    .mode-menu {
      position: absolute;
      z-index: 6;
      width: 260px;
      margin: 0;
      padding: 4px;
      list-style: none;
      border: 1px solid var(--line);
      border-radius: 8px;
      background: var(--bg);
      color: var(--fg);
      box-shadow: 0 8px 24px rgba(0, 0, 0, 0.2);
    }
    .mode-menu[hidden] { display: none; }
    .mode-item {
      display: flex;
      align-items: flex-start;
      gap: 9px;
      width: 100%;
      padding: 7px 8px;
      border: 0;
      border-radius: 6px;
      background: transparent;
      color: inherit;
      text-align: left;
    }
    .mode-item:hover { background: var(--row-hover); }
    .mode-item:focus-visible { outline: 2px solid var(--accent-dark); outline-offset: -2px; background: var(--row-hover); }
    .mode-icon { flex: none; width: 20px; height: 20px; margin-top: 1px; color: var(--accent-dark); }
    .mode-icon svg { display: block; width: 20px; height: 20px; }
    .mode-name { display: block; font-size: 13px; font-weight: 650; }
    .mode-desc { display: block; font-size: 12px; line-height: 1.35; color: var(--muted); }
    .mode-item[aria-checked="true"] .mode-name::after { content: " ✓"; color: var(--accent-dark); }
    /* A better mode for this page (only modes that exist are ever suggested). */
    .suggest { margin: 8px 12px 2px; padding: 7px 10px; border-radius: 8px; background: var(--row-hover); color: var(--fg); font-size: 12px; line-height: 1.4; }
    .foot .offer-analysis { margin: 6px 0 0; padding: 5px 8px; font-size: 11.5px; }
    .suggest button { margin: 0; padding: 0; border: 0; background: transparent; color: var(--accent-dark); font-weight: 650; text-decoration: underline; text-underline-offset: 2px; }
    .head {
      display: flex;
      align-items: center;
      gap: 8px;
      flex: none;
      padding: 9px 8px 9px 40px;
      background: var(--accent);
      color: #ffffff;
    }
    .icon { flex: none; width: 24px; height: 24px; }
    .icon svg { display: block; width: 24px; height: 24px; }
    .titles { flex: 1; min-width: 0; }
    .title { margin: 0; font-size: 14px; font-weight: 650; line-height: 1.3; }
    .company { margin: 1px 0 0; font-size: 12px; line-height: 1.3; opacity: 0.9; }
    button {
      font: inherit;
      color: inherit;
      cursor: pointer;
    }
    button:focus-visible, summary:focus-visible { outline: 2px solid var(--accent); outline-offset: 2px; }
    .close {
      flex: none;
      width: 28px;
      height: 28px;
      padding: 0;
      border: 0;
      border-radius: 6px;
      background: transparent;
      font-size: 20px;
      line-height: 28px;
    }
    .close:hover { background: var(--accent-dark); }
    .close:focus-visible { outline-color: #ffffff; outline-offset: -2px; }
    .expand { flex: none; width: 28px; height: 28px; padding: 0; border: 0; border-radius: 6px; background: transparent; }
    .expand svg { display: block; width: 16px; height: 16px; margin: 6px; }
    .expand:hover { background: var(--accent-dark); }
    .expand:focus-visible { outline-color: #ffffff; outline-offset: -2px; }
    .see-all {
      display: block;
      margin: 6px 14px 2px;
      padding: 0;
      border: 0;
      background: transparent;
      color: var(--accent-dark);
      font-size: 12px;
      font-weight: 600;
      text-decoration: underline;
      text-underline-offset: 2px;
    }
    .see-all:hover { color: var(--accent); }
    .body { flex: 1; min-height: 0; overflow-y: auto; padding: 0 0 6px; }
    table { width: 100%; border-collapse: collapse; font-variant-numeric: tabular-nums; }
    /* The header stays put while the rows scroll under it: solid card background (also painted
       a little above it, so nothing shows through), above the rows, with a line under it. */
    th {
      position: sticky;
      top: 0;
      z-index: 1;
      padding: 6px 8px 4px;
      background: var(--bg);
      box-shadow: 0 -8px 0 var(--bg), inset 0 -1px 0 var(--line);
      color: var(--muted);
      font-size: 11px;
      font-weight: 600;
      text-transform: uppercase;
      letter-spacing: 0.03em;
      text-align: left;
      white-space: nowrap;
    }
    td { padding: 6px 8px; border-top: 1px solid var(--line); vertical-align: top; }
    tbody tr:hover td { background: var(--row-hover); }
    th:first-child, td:first-child { padding-left: 14px; }
    th:last-child, td:last-child { padding-right: 14px; }
    .num { text-align: right; white-space: nowrap; }
    .metric { min-width: 7.5em; overflow-wrap: anywhere; }
    .dot {
      display: inline-block;
      width: 7px;
      height: 7px;
      margin-right: 5px;
      border-radius: 50%;
      vertical-align: 1px;
      background: var(--grey);
    }
    .dot.gold { background: var(--gold); }
    .dot.blue { background: var(--blue); }
    .change.good { color: var(--good); }
    .change.bad { color: var(--bad); }
    .change.neutral { color: var(--neutral); }
    .period { color: var(--fg); }
    .period.inferred { color: var(--muted); font-style: italic; opacity: 0.8; }
    tr.extra { display: none; }
    .expanded tr.extra { display: table-row; }
    .more {
      display: block;
      margin: 6px 14px 2px;
      padding: 4px 10px;
      border: 1px solid var(--line);
      border-radius: 6px;
      background: transparent;
      color: var(--accent-dark);
      font-size: 12px;
      font-weight: 600;
    }
    .more:hover { background: var(--row-hover); }
    .empty { margin: 14px 14px 10px; color: var(--muted); font-size: 13px; }
    .open-quotes { margin: 0 14px 10px; }
    /* The summary: short bullets above the table, its numbers linked to their figures. */
    .summary { margin: 4px 14px 6px; padding-bottom: 6px; border-bottom: 1px solid var(--line); }
    .summary-toggle {
      display: flex;
      align-items: baseline;
      gap: 6px;
      width: 100%;
      padding: 4px 0;
      border: 0;
      background: transparent;
      color: var(--muted);
      font-size: 11px;
      font-weight: 600;
      text-align: left;
    }
    .summary-toggle .name { text-transform: uppercase; letter-spacing: 0.03em; }
    .summary-toggle .kind { font-weight: 500; }
    .summary-toggle .chev { margin-left: auto; transition: transform 150ms ease-out; }
    .summary.collapsed .chev { transform: rotate(-90deg); }
    .summary.collapsed .summary-list { display: none; }
    .summary-list { margin: 2px 0 2px; padding-left: 18px; font-size: 13px; line-height: 1.45; }
    .summary-list li { margin: 3px 0; }
    .num-link {
      padding: 0;
      border: 0;
      background: none;
      color: inherit;
      font: inherit;
      cursor: pointer;
      text-decoration: underline dotted var(--grey);
      text-decoration-thickness: 1.5px;
      text-underline-offset: 2px;
      font-variant-numeric: tabular-nums;
    }
    .num-link.gold { text-decoration-color: var(--gold); }
    .num-link.blue { text-decoration-color: var(--blue); }
    .num-link:hover { background: var(--row-hover); }
    .num-link:focus-visible { outline: 2px solid var(--accent); outline-offset: 1px; border-radius: 2px; }
    .summary.collapsed .ai-status { display: none; }
    .ai-note { margin: 4px 0 0; color: var(--muted); font-size: 11px; }
    .ai-writing::before { content: "✎ "; }
    .ai-dropped { cursor: help; }
    .ai-get {
      margin: 6px 0 2px;
      padding: 3px 9px;
      border: 1px solid var(--line);
      border-radius: 6px;
      background: transparent;
      color: var(--accent-dark);
      font-size: 11px;
      font-weight: 600;
    }
    .ai-get:hover { background: var(--row-hover); }
    .ai-get:focus-visible { outline: 2px solid var(--accent); outline-offset: 2px; }
    .ai-progress { height: 3px; margin: 6px 0 0; overflow: hidden; border-radius: 2px; background: var(--line); }
    .ai-progress-fill { height: 100%; background: var(--accent); transition: width 200ms linear; }
    @media (prefers-reduced-motion: reduce) { .ai-progress-fill { transition: none; } }
    @media (prefers-reduced-motion: reduce) { .summary-toggle .chev { transition: none; } }
    details { margin: 8px 14px 0; border-top: 1px solid var(--line); padding-top: 6px; }
    summary { cursor: pointer; color: var(--muted); font-size: 12px; font-weight: 600; padding: 2px 0; }
    details ul { margin: 4px 0 2px; padding: 0; list-style: none; }
    details li {
      display: flex;
      justify-content: space-between;
      gap: 10px;
      padding: 3px 0;
      color: var(--muted);
      font-size: 12px;
      font-variant-numeric: tabular-nums;
    }
    details li .fig { color: var(--fg); white-space: nowrap; }
    /* Rows are buttons: they jump to their figure on the page. */
    tr[role="button"], li[role="button"] { cursor: pointer; }
    tr[role="button"]:focus-visible, li[role="button"]:focus-visible { outline: 2px solid var(--accent); outline-offset: -2px; }
    details li[role="button"] { margin: 0 -6px; padding: 3px 6px; border-radius: 4px; }
    details li[role="button"]:hover { background: var(--row-hover); }
    .count {
      margin-left: 5px;
      padding: 0 4px;
      border-radius: 4px;
      background: var(--line);
      color: var(--muted);
      font-size: 10px;
      font-weight: 600;
    }
    .coverage { margin: 0 0 3px; }
    .foot {
      flex: none;
      padding: 8px 14px 9px;
      border-top: 1px solid var(--line);
      color: var(--muted);
      font-size: 11px;
    }
    .actions { display: flex; flex-wrap: wrap; gap: 6px; margin-bottom: 7px; }
    .action {
      padding: 4px 10px;
      border: 1px solid var(--line);
      border-radius: 6px;
      background: transparent;
      color: var(--accent-dark);
      font-size: 12px;
      font-weight: 600;
    }
    .action:hover { background: var(--row-hover); }
    .action.primary { border-color: var(--primary-bg); background: var(--primary-bg); color: var(--primary-fg); }
    .action.primary:hover { background: var(--primary-hover); }
    .action.secondary { padding: 4px 6px; border-color: transparent; font-size: 11px; font-weight: 500; text-decoration: underline; text-underline-offset: 2px; }
    @media (prefers-color-scheme: dark) {
      .card {
        --bg: #1d2420;
        --fg: #e7eee8;
        --muted: #9eaba1;
        --line: #33403a;
        --row-hover: #26302b;
        --good: #6cc595;
        --bad: #ff7b6e;
        --neutral: #a3aaa5;
        --accent-dark: #4fae7f;
        --primary-bg: #4fae7f;
        --primary-fg: #0d1a11;
        --primary-hover: #6cc595;
        box-shadow: 0 10px 30px rgba(0, 0, 0, 0.5), 0 2px 6px rgba(0, 0, 0, 0.4);
      }
      .close:hover, .expand:hover { background: #24784f; }
    }
    /* Narrow windows: a full-width bottom sheet. */
    @media (max-width: 479.98px) {
      .card {
        left: 0;
        right: 0;
        bottom: var(--lift, 0px);
        width: auto;
        max-width: none;
        border-radius: 12px 12px 0 0;
      }
    }
  `;

  // The header mark (step 24): the geometric frog, top-down, pale on the green strip. The same
  // drawing as assets/icon.svg. (FACE_SVG keeps its old name for the expanded view's kit.)
  const MARK = {
    legs: ["8.6,8.4 5.8,7.2 5.3,4.8", "15.4,8.4 18.2,7.2 18.7,4.8", "8.6,15.4 3.6,12.5 4.1,17.8 1.9,19.7", "15.4,15.4 20.4,12.5 19.9,17.8 22.1,19.7"],
    pale: "#E8F3EC",
    green: "#1F6B4A",
    line: "#2F8A60",
  };
  const FACE_SVG = `<svg viewBox="0 0 24 24" fill="none" focusable="false">
    <g stroke="${MARK.pale}" stroke-width="2" stroke-linecap="round" stroke-linejoin="round">${MARK.legs.map((p) => `<polyline points="${p}"/>`).join("")}</g>
    <ellipse cx="12" cy="12.2" rx="5.3" ry="6.4" fill="${MARK.pale}"/>
    <circle cx="9.2" cy="7.3" r="2.2" fill="${MARK.pale}"/><circle cx="14.8" cy="7.3" r="2.2" fill="${MARK.pale}"/>
    <line x1="12" y1="10.2" x2="12" y2="16.8" stroke="${MARK.line}" stroke-width="0.9" stroke-linecap="round"/>
    <circle cx="9.2" cy="7.3" r="1.2" fill="${MARK.green}"/><circle cx="14.8" cy="7.3" r="1.2" fill="${MARK.green}"/></svg>`;
  // The mark on a rounded green square, built node by node (for the PDF brief, whose frame
  // takes no HTML strings).
  function markNode(doc, size) {
    const NS = "http://www.w3.org/2000/svg";
    const node = (tag, attrs) => {
      const n = doc.createElementNS(NS, tag);
      for (const [k, v] of Object.entries(attrs)) n.setAttribute(k, v);
      return n;
    };
    const svg = node("svg", { viewBox: "0 0 24 24", width: size, height: size, "aria-hidden": "true" });
    svg.appendChild(node("rect", { x: "0", y: "0", width: "24", height: "24", rx: "5.5", fill: MARK.green }));
    const g = node("g", { transform: "translate(2.4 2.4) scale(0.8)" });
    const legs = node("g", { fill: "none", stroke: MARK.pale, "stroke-width": "2", "stroke-linecap": "round", "stroke-linejoin": "round" });
    for (const p of MARK.legs) legs.appendChild(node("polyline", { points: p }));
    g.append(legs, node("ellipse", { cx: "12", cy: "12.2", rx: "5.3", ry: "6.4", fill: MARK.pale }),
      node("circle", { cx: "9.2", cy: "7.3", r: "2.2", fill: MARK.pale }), node("circle", { cx: "14.8", cy: "7.3", r: "2.2", fill: MARK.pale }),
      node("circle", { cx: "9.2", cy: "7.3", r: "1.2", fill: MARK.green }), node("circle", { cx: "14.8", cy: "7.3", r: "1.2", fill: MARK.green }));
    svg.appendChild(g);
    return svg;
  }

  const EXPAND_SVG = `<svg viewBox="0 0 20 20" fill="none" stroke="#ffffff" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round">
    <path d="M12 3h5v5M8 17H3v-5M17 3l-6 6M3 17l6-6"/></svg>`;

  let host = null;
  let card = null;
  // The expanded view (expanded.js): built on first use, kept while the card is up.
  let panel = null; // { root, focus, escape, slideIn, isFullWindow, setWidth }
  let expanded = false;
  let current = null; // { facts, options, rows, also }: what the card was shown with
  // The remembered view and panel width (chrome.storage.local), read when the card is shown.
  const VIEW_KEY = "expandedView";
  const WIDTH_KEY = "expandedWidth";
  let prefs = Promise.resolve({ [VIEW_KEY]: false, [WIDTH_KEY]: null });

  function el(tag, className, text) {
    const node = document.createElement(tag);
    if (className) node.className = className;
    if (text != null) node.textContent = text;
    return node;
  }

  const metricText = (f) => f.label.replace(/^Guidance:\s*/, "Guidance · ");

  // Clicking (or Enter / Space on) a row jumps to its figure on the page. A fact caught in
  // several places goes to its best source first, then cycles through the others, with a
  // "1/2" badge beside the figure.
  // Where a fact was caught best: the source its own record came from.
  const bestSource = (f) => Math.max(0, f.sources.findIndex((s) => s.blockIndex === f.blockIndex && s.matchStart === f.matchStart));

  function jumpable(node, f, figureEl, onJump) {
    node.tabIndex = 0;
    node.setAttribute("role", "button");
    node.setAttribute("aria-label", `${metricText(f)} ${f.display}: show on the page`);
    const count = f.sources.length;
    const best = bestSource(f);
    let current = -1;
    const go = () => {
      current = current < 0 ? best : (current + 1) % count;
      if (count > 1) {
        let badge = figureEl.querySelector(".count");
        if (!badge) badge = figureEl.appendChild(el("span", "count"));
        badge.textContent = `${((current - best + count) % count) + 1}/${count}`;
      }
      if (onJump) onJump(f, current);
    };
    node.addEventListener("click", go);
    node.addEventListener("keydown", (event) => {
      if (event.key !== "Enter" && event.key !== " ") return;
      event.preventDefault();
      go();
    });
  }

  function row(f, onJump) {
    const tr = el("tr");
    tr.dataset.factId = f.id;
    tr.appendChild(el("td", "metric", metricText(f)));

    const figure = el("td", "num figure");
    figure.appendChild(el("span", `dot ${DOT[f.type] || "grey"}`));
    figure.appendChild(document.createTextNode(f.display));
    tr.appendChild(figure);

    // The arrow, plus the linked change's figure (its sign is the arrow's job).
    const change = el("td", `num change ${f.sentiment || "neutral"}`);
    if (f.direction) {
      const text = f.change ? `${ARROW[f.direction]} ${f.change.display.replace(/^[+\-−]/, "")}` : ARROW[f.direction];
      change.textContent = text;
      change.setAttribute("aria-label", `${DIRECTION_WORD[f.direction]}${f.change ? ` ${f.change.display.replace(/^[+\-−]/, "")}` : ""}`);
    }
    // The earlier table column it's compared with.
    if (f.prior) change.title = `vs ${f.prior.display}${f.prior.period ? ` in ${f.prior.period}` : ""}`;
    tr.appendChild(change);

    const period = el("td", "period", f.period ? f.period.text : "");
    if (f.period && f.periodInferred) {
      period.classList.add("inferred");
      period.title = "Period inferred from the page";
    }
    tr.appendChild(period);
    jumpable(tr, f, figure, onJump);
    return tr;
  }

  // The summary section: a toggle, one bullet per sentence, and a status line for the AI summary
  // (writing, the download button, download progress, removed sentences). Each number linked to a
  // fact is a button that jumps to its figure. Open by default; open/closed is remembered.
  const SUMMARY_KIND = { rules: "Summary · built from page figures", ai: "AI summary · every number checked" };
  const OPEN_KEY = "summaryOpen";
  function store() {
    try {
      return globalThis.chrome && chrome.storage && chrome.storage.local ? chrome.storage.local : null;
    } catch {
      return null;
    }
  }

  // The summary shows on the card and in the expanded view; AI updates reach both.
  let summaryViews = []; // [{ section, kind, list, status, facts, onJump, onGetAI, summary }]
  let currentSummary = null; // the summary showing: the AI one once accepted, else the rules one
  let lastAI = null; // the AI summary's latest progress, for a view built later

  function fillSummary(view, summary) {
    const byId = new Map(view.facts.map((f) => [f.id, f]));
    view.summary = summary;
    currentSummary = summary;
    const [name, ...rest] = SUMMARY_KIND[summary.kind].split(" · ");
    view.name.textContent = name;
    view.kind.textContent = `· ${rest.join(" · ")}`;
    view.list.replaceChildren();
    for (const sentence of summary.sentences) {
      const li = el("li");
      let at = 0;
      for (const n of sentence.numbers) {
        const i = sentence.text.indexOf(n.raw, at);
        const fact = byId.get(n.factId);
        if (i < 0 || !fact) continue;
        li.appendChild(document.createTextNode(sentence.text.slice(at, i)));
        const link = el("button", `num-link ${DOT[fact.type] || "grey"}`, n.raw);
        link.type = "button";
        link.dataset.factId = fact.id;
        link.setAttribute("aria-label", `${n.raw}: show ${metricText(fact)} on the page`);
        link.addEventListener("click", () => view.onJump && view.onJump(fact, bestSource(fact)));
        li.appendChild(link);
        at = i + n.raw.length;
      }
      li.appendChild(document.createTextNode(sentence.text.slice(at)));
      view.list.appendChild(li);
    }
  }

  // The status line under the summary, for the AI summary's progress: { phase, progress }.
  // phase: "writing", "downloadable" (the download button), "downloading", or anything else for
  // nothing. An accepted AI summary also notes how many sentences the checker removed.
  function fillStatus(view, ai) {
    const status = view.status;
    status.replaceChildren();
    const dropped = view.summary && view.summary.kind === "ai" ? view.summary.dropped || [] : [];
    if (dropped.length) {
      // Why: figures not on the page, and (Trade Analysis) advice or prediction wording.
      const worded = dropped.filter((d) => /^advice or prediction wording/.test(d.reason || "")).length;
      const why = !worded ? "figure not on the page" : worded === dropped.length ? "advice or prediction wording" : "figure not on the page, or advice wording";
      const note = el("p", "ai-note ai-dropped", `${dropped.length} sentence${dropped.length === 1 ? "" : "s"} removed (${why})`);
      note.title = dropped.map((d) => d.text).join("\n");
      status.appendChild(note);
    }
    if (!ai) return;
    if (ai.phase === "writing") {
      status.appendChild(el("p", "ai-note ai-writing", "Writing AI summary…"));
    } else if (ai.phase === "downloadable") {
      const get = el("button", "ai-get", "Get AI summaries (one-time download)");
      get.type = "button";
      // This click is the user activation the browser needs before it downloads the model.
      get.addEventListener("click", () => view.onGetAI && view.onGetAI());
      status.appendChild(get);
    } else if (ai.phase === "downloading") {
      const percent = Math.round((ai.progress || 0) * 100);
      const bar = el("div", "ai-progress");
      bar.setAttribute("role", "progressbar");
      bar.setAttribute("aria-label", "Downloading the on-device model");
      bar.setAttribute("aria-valuemin", "0");
      bar.setAttribute("aria-valuemax", "100");
      bar.setAttribute("aria-valuenow", String(percent));
      const fill = el("div", "ai-progress-fill");
      fill.style.width = `${percent}%`;
      bar.appendChild(fill);
      status.append(bar, el("p", "ai-note ai-downloading", `Downloading the on-device model… ${percent}%`));
    }
  }

  function summarySection(summary, facts, options) {
    const section = el("section", "summary");
    const toggle = el("button", "summary-toggle");
    toggle.type = "button";
    toggle.setAttribute("aria-expanded", "true");
    const name = el("span", "name");
    const kind = el("span", "kind");
    const chev = el("span", "chev", "▾");
    chev.setAttribute("aria-hidden", "true");
    toggle.append(name, kind, chev);
    const list = el("ul", "summary-list");
    const status = el("div", "ai-status");
    const view = { section, name, kind, list, status, facts, onJump: options.onJump, onGetAI: options.onGetAI, summary: null };
    fillSummary(view, currentSummary || summary);
    fillStatus(view, options.ai);
    const setOpen = (open) => {
      section.classList.toggle("collapsed", !open);
      toggle.setAttribute("aria-expanded", String(open));
    };
    toggle.addEventListener("click", () => {
      const open = section.classList.contains("collapsed");
      setOpen(open);
      const s = store();
      if (s) Promise.resolve(s.set({ [OPEN_KEY]: open })).catch(() => {});
    });
    const s = store();
    if (s) {
      Promise.resolve(s.get({ [OPEN_KEY]: true }))
        .then((got) => setOpen(got && got[OPEN_KEY] !== false))
        .catch(() => {});
    }
    section.append(toggle, list, status);
    summaryViews.push(view);
    return section;
  }

  const summaryText = (summary) => summary.sentences.map((x) => x.text).join("\n") + "\n";

  // ---- Modes (step 25) ----

  // The open mode menu (one at a time), so Escape and outside clicks can close it.
  let openPicker = null;

  // The header's mode label ("Reader ▾") and its menu of modes; picking another one reruns
  // Frogbot in it (options.onMode). null without options.mode, modes and onMode.
  function modePicker(options) {
    const { mode, modes, onMode } = options;
    if (!mode || !modes || !onMode) return null;
    // "Reader ▾", or (folded, when the header is short of room) the mode's icon and "▾".
    const button = el("button", "mode-pick");
    const icon = el("span", "mode-pick-icon");
    Frogbot.setArt(icon, mode.icon); // Frogbot's own artwork (shared/modes.js)
    button.append(icon, el("span", "mode-pick-name", mode.name), " ▾");
    button.type = "button";
    button.title = "Change mode";
    button.setAttribute("aria-haspopup", "menu");
    button.setAttribute("aria-expanded", "false");
    button.setAttribute("aria-label", `Mode: ${mode.name}. Change mode`);
    const menu = el("ul", "mode-menu");
    menu.setAttribute("role", "menu");
    menu.setAttribute("aria-label", "Modes");
    menu.hidden = true;
    const picker = {
      button,
      menu,
      isOpen: () => !menu.hidden,
      // Folded to the icon: the mode's name becomes its tooltip (the label says it too).
      setCompact(on) {
        button.classList.toggle("compact", on);
        button.title = on ? mode.name : "Change mode";
      },
      open() {
        // Under the label, inside the card or panel (whose box it's positioned in).
        const holder = menu.parentNode;
        const b = button.getBoundingClientRect();
        const h = holder.getBoundingClientRect();
        menu.style.top = `${Math.round(b.bottom - h.top + 4)}px`;
        menu.style.left = `${Math.round(Math.max(6, Math.min(b.left - h.left, h.width - 266)))}px`;
        menu.hidden = false;
        button.setAttribute("aria-expanded", "true");
        if (openPicker && openPicker !== picker) openPicker.close(false);
        openPicker = picker;
        (menu.querySelector('[aria-checked="true"]') || menu.querySelector("button")).focus();
      },
      close(focus = true) {
        if (menu.hidden) return;
        menu.hidden = true;
        button.setAttribute("aria-expanded", "false");
        if (openPicker === picker) openPicker = null;
        if (focus) button.focus();
      },
    };
    for (const m of modes) {
      const li = el("li");
      li.setAttribute("role", "none");
      const item = el("button", "mode-item");
      item.type = "button";
      item.setAttribute("role", "menuitemradio");
      item.setAttribute("aria-checked", String(m.id === mode.id));
      item.dataset.mode = m.id;
      const icon = el("span", "mode-icon");
      Frogbot.setArt(icon, m.icon); // Frogbot's own artwork (shared/modes.js)
      const text = el("span", "mode-text");
      text.append(el("span", "mode-name", m.name), el("span", "mode-desc", m.description));
      item.append(icon, text);
      item.addEventListener("click", () => {
        picker.close(m.id === mode.id);
        if (m.id !== mode.id) onMode(m.id);
      });
      li.appendChild(item);
      menu.appendChild(li);
    }
    button.addEventListener("click", () => (picker.isOpen() ? picker.close() : picker.open()));
    menu.addEventListener("keydown", (event) => {
      const items = [...menu.querySelectorAll("button")];
      const i = items.indexOf(event.target);
      if (event.key === "ArrowDown") items[(i + 1) % items.length].focus();
      else if (event.key === "ArrowUp") items[(i - 1 + items.length) % items.length].focus();
      else if (event.key === "Home") items[0].focus();
      else if (event.key === "End") items[items.length - 1].focus();
      else if (event.key === "Tab") picker.close(false);
      else return;
      if (event.key !== "Tab") event.preventDefault();
    });
    // A click anywhere else in the card or panel closes it.
    queueMicrotask(() => {
      const holder = button.closest(".card, .panel");
      if (holder) holder.addEventListener("click", (event) => {
        if (picker.isOpen() && !event.composedPath().some((n) => n === menu || n === button)) picker.close(false);
      });
    });
    return picker;
  }

  // The company and ticker as an element: the name (which may shrink, with an ellipsis) and the
  // ticker (which never does). Same text as companyText().
  function companyNode(page, tag, className) {
    const node = el(tag, `${className} who`);
    if (!page || !(page.company || page.ticker)) return node;
    if (page.company && page.ticker) {
      node.append(el("span", "who-name", page.company), el("span", "who-ticker", ` (${page.ticker})`));
      node.title = companyText(page);
    } else node.appendChild(el("span", page.company ? "who-name" : "who-ticker", page.company || page.ticker));
    return node;
  }

  // Keeps the header's line (company, ticker and mode label) fitting: the name shrinks first;
  // once it's down to a few characters, the mode label folds to its icon and "▾".
  const MIN_NAME = 56; // px of the company's name still worth showing
  function fitHeader(line, picker) {
    if (!picker || typeof ResizeObserver === "undefined") return;
    const fit = () => {
      if (!line.isConnected) return;
      const name = line.querySelector(".who-name");
      picker.setCompact(false);
      if (name && name.clientWidth < Math.min(name.scrollWidth, MIN_NAME)) picker.setCompact(true);
    };
    new ResizeObserver(fit).observe(line);
  }

  // "This looks like a quote page. Switch to Trade Analysis?" with a one-click rerun, when the
  // run found a better mode for the page (options.suggestion). Never switches by itself.
  function suggestionLine(options) {
    const s = options.suggestion;
    if (!s || !s.mode || !options.onMode) return null;
    const line = el("p", "suggest");
    const a = /^[aeiou]/i.test(s.typeName) ? "an" : "a";
    line.append(`This looks like ${a} ${s.typeName} page. `);
    const button = el("button", "switch-mode", `Switch to ${s.mode.name}?`);
    button.type = "button";
    button.dataset.mode = s.mode.id;
    button.addEventListener("click", () => options.onMode(s.mode.id));
    line.appendChild(button);
    return line;
  }

  // "Want margins, segments and comparisons? Switch to Analyst" at the bottom of Reader's card,
  // when Analyst would add at least one section on this page (options.offerAnalysis, set by the
  // run only when mode suggestions are on). One click reruns in Analyst.
  function analysisOffer(options) {
    const o = options.offerAnalysis;
    if (!o || !o.mode || !options.onMode) return null;
    const line = el("p", "suggest offer-analysis");
    line.append("Want margins, segments and comparisons? ");
    const button = el("button", "switch-mode", `Switch to ${o.mode.name}`);
    button.type = "button";
    button.dataset.mode = o.mode.id;
    button.addEventListener("click", () => options.onMode(o.mode.id));
    line.appendChild(button);
    return line;
  }

  // Analyst's calculated figures (content/analysis.js) as rows the exports can write: qualifier
  // "calculated", the formula as the source text. None outside Analyst.
  function calculatedFacts() {
    const a = current && current.options && current.options.analysis;
    if (!a || !a.calculated) return [];
    return a.calculated.map((c) => ({
      metric: c.metric,
      label: c.metric,
      qualifiers: c.qualifiers,
      display: c.display,
      value: c.value,
      low: null,
      high: null,
      unit: c.unit,
      type: c.unit === "money" ? "money" : c.unit === "per_share" ? "perShare" : c.unit === "percentage_points" ? "percentagePoints" : "percent",
      currency: c.currency,
      role: c.role,
      period: c.period ? { text: c.period } : null,
      periodEnd: null,
      periodInferred: false,
      labelConfidence: null,
      periodConfidence: null,
      direction: null,
      change: null,
      prior: null,
      vsEstimate: null,
      sentence: c.formula,
      company: null,
      ticker: null,
      calculated: true,
    }));
  }
  // The analysis sections as tables (title, head, rows, notes), or none.
  function analysisTables() {
    const a = current && current.options && current.options.analysis;
    return a && window.FrogbotAnalysis ? window.FrogbotAnalysis.tables(a) : [];
  }

  // The mode's name for the exports ("Mode: Reader"), or null when the card has no mode.
  const modeName = () => (current && current.options.mode ? current.options.mode.name : null);

  // Whether opening or closing the expanded view is remembered as the preferred view: only in
  // modes that end on the card (Reader); Analyst always opens the expanded view.
  const rememberView = () => !(current && current.options.mode && current.options.mode.result.view !== "card");

  function build(facts, options) {
    const { onClose, onJump, summary } = options;
    const hasSummary = Boolean(summary && summary.sentences && summary.sentences.length);
    // Row order and the "Also caught" list come from facts.js, shared with the summary.
    const { rows, also } = window.FrogbotFacts.cardRows(facts);
    const root = el("div", "card measuring");
    root.setAttribute("role", "dialog");
    root.setAttribute("aria-label", "Figures Frogbot caught on this page");

    const head = el("div", "head");
    const icon = el("span", "icon");
    icon.setAttribute("aria-hidden", "true");
    Frogbot.setArt(icon, FACE_SVG);
    head.appendChild(icon);
    const titles = el("div", "titles");
    // The figures the frog itself caught (listed ones are counted by the coverage line).
    const caught = facts.filter((f) => !f.listed).length;
    titles.appendChild(el("h2", "title", `Frogbot caught ${caught} figure${caught === 1 ? "" : "s"}`));
    const who = companyText(options.page);
    const picker = modePicker(options);
    if (picker) {
      const line = el("div", "subline");
      if (who) line.appendChild(companyNode(options.page, "p", "company"));
      line.appendChild(picker.button);
      titles.appendChild(line);
      fitHeader(line, picker);
    } else if (who) titles.appendChild(companyNode(options.page, "p", "company"));
    head.appendChild(titles);
    const expandButton = el("button", "expand");
    expandButton.type = "button";
    Frogbot.setArt(expandButton, EXPAND_SVG);
    expandButton.title = "See everything (E)";
    expandButton.setAttribute("aria-label", "See everything Frogbot caught");
    expandButton.addEventListener("click", () => window.FrogbotCard.expand());
    head.appendChild(expandButton);
    const close = el("button", "close", "×");
    close.type = "button";
    close.setAttribute("aria-label", "Close");
    close.addEventListener("click", () => onClose && onClose());
    head.appendChild(close);
    root.appendChild(head);
    if (picker) root.appendChild(picker.menu);

    const body = el("div", "body");
    const suggest = suggestionLine(options);
    if (suggest) body.appendChild(suggest);
    if (hasSummary) body.appendChild(summarySection(summary, facts, options));
    if (rows.length) {
      const table = el("table");
      const thead = el("thead");
      const headRow = el("tr");
      [
        ["Metric", ""],
        ["Figure", "num"],
        ["Change", "num"],
        ["Period", ""],
      ].forEach(([text, cls]) => {
        const th = el("th", cls, text);
        th.scope = "col";
        headRow.appendChild(th);
      });
      thead.appendChild(headRow);
      table.appendChild(thead);
      const tbody = el("tbody");
      for (const r of rows) {
        const tr = row(r.fact, onJump);
        if (!r.visible) tr.classList.add("extra");
        tbody.appendChild(tr);
      }
      table.appendChild(tbody);
      body.appendChild(table);
      if (rows.some((r) => !r.visible)) {
        const more = el("button", "more", `Show all (${rows.length})`);
        more.type = "button";
        more.setAttribute("aria-expanded", "false");
        more.addEventListener("click", () => {
          const open = body.classList.toggle("expanded");
          more.textContent = open ? "Show less" : `Show all (${rows.length})`;
          more.setAttribute("aria-expanded", String(open));
        });
        body.appendChild(more);
      }
    } else {
      // Only quotes caught (a quote board like Yahoo's): say how many, and open straight to them.
      const quotes = facts.filter((f) => f.quote).length;
      if (quotes) {
        body.appendChild(el("p", "empty", `${quotes} quote${quotes === 1 ? "" : "s"} found`));
        const open = el("button", "action primary open-quotes", "Open expanded view");
        open.type = "button";
        open.addEventListener("click", () => window.FrogbotCard.expand({ section: "quotes" }));
        body.appendChild(open);
      } else body.appendChild(el("p", "empty", "No headline figures here"));
    }
    const seeAll = el("button", "see-all", "See everything");
    seeAll.type = "button";
    seeAll.addEventListener("click", () => window.FrogbotCard.expand());
    body.appendChild(seeAll);

    if (also.length) {
      const details = el("details", "also");
      details.appendChild(el("summary", null, `Also caught (${also.length})`));
      const list = el("ul");
      for (const f of also) {
        const li = el("li");
        li.dataset.factId = f.id;
        const estimate = f.role === "estimate" && !/ vs estimates$/.test(f.label) ? " (estimate)" : "";
        const label = f.labelConfidence === "low" ? `“${f.label}”` : `${metricText(f)}${estimate}`;
        li.appendChild(el("span", "label", label));
        const fig = li.appendChild(el("span", "fig", f.display));
        jumpable(li, f, fig, onJump);
        list.appendChild(li);
      }
      details.appendChild(list);
      body.appendChild(details);
    }
    root.appendChild(body);

    const foot = el("div", "foot");
    const actions = el("div", "actions");
    const copy = el("button", "action copy", "Copy table");
    copy.type = "button";
    copy.addEventListener("click", async () => {
      const ok = await copyText(tableText(rows, options.page), root);
      copy.textContent = ok ? "Copied ✓" : "Copy failed";
      copy.focus();
      setTimeout(() => (copy.textContent = "Copy table"), 1500);
    });
    const excel = el("button", "action primary xlsx", "Download Excel");
    excel.type = "button";
    const exported = window.FrogbotFacts.exportRows(facts);
    excel.addEventListener("click", () => downloadXlsx(exported.rows, exported.also, root, options.page, facts));
    const download = el("button", "action secondary csv", "Download CSV");
    download.type = "button";
    download.addEventListener("click", () => downloadCsv(exported.rows, exported.also, root, options.page));
    actions.appendChild(excel);
    actions.appendChild(copy);
    if (hasSummary) {
      const copySummary = el("button", "action copy-summary", "Copy summary");
      copySummary.type = "button";
      copySummary.addEventListener("click", async () => {
        // Whichever summary is showing: the AI one once it's accepted, else the rules one.
        const ok = await copyText(summaryText(currentSummary || summary), root);
        copySummary.textContent = ok ? "Copied ✓" : "Copy failed";
        copySummary.focus();
        setTimeout(() => (copySummary.textContent = "Copy summary"), 1500);
      });
      actions.appendChild(copySummary);
    }
    actions.appendChild(download);
    foot.appendChild(actions);
    if (options.coverage) foot.appendChild(el("div", "coverage", window.FrogbotFacts.coverageLine(options.coverage)));
    foot.appendChild(el("div", "note", "Figures taken directly from this page · Not financial advice"));
    const offer = analysisOffer(options);
    if (offer) foot.appendChild(offer);
    root.appendChild(foot);
    root.addEventListener("keydown", (event) => {
      if ((event.key === "e" || event.key === "E") && !event.ctrlKey && !event.metaKey && !event.altKey && !/^(?:INPUT|TEXTAREA|SELECT)$/.test(event.target.tagName)) {
        event.preventDefault();
        window.FrogbotCard.expand();
      }
    });
    return root;
  }

  // ---- Export ----

  const collapse = (s) => (s || "").replace(/\s+/g, " ").trim();
  const changeText = (f) => (f.direction && f.change ? f.change.display.replace(/^[+\-−]/, "") : "");

  // "NVIDIA (NVDA)", "NVIDIA", "NVDA" or "": the page's company, for the card's subtitle.
  function companyText(page) {
    if (!page) return "";
    if (page.company && page.ticker) return `${page.company} (${page.ticker})`;
    return page.company || page.ticker || "";
  }

  // The main table (with the "Show all" rows) as tab-separated text, values as displayed, with
  // each row's company first.
  function tableText(rows, page) {
    const cell = (v) => collapse(String(v ?? "")).replace(/\t/g, " ");
    const lines = [["Company", "Metric", "Figure", "Change", "Direction", "Period"]];
    for (const { fact: f } of rows) {
      const company = f.company || f.ticker ? companyText(f) : companyText(page);
      lines.push([company, metricText(f), f.display, changeText(f), f.direction || "", f.period ? f.period.text : ""]);
    }
    return lines.map((line) => line.map(cell).join("\t")).join("\n") + "\n";
  }

  // The clipboard API first; where it's refused (some file:// pages), a hidden textarea and
  // execCommand("copy"). The textarea lives in the card's shadow root, not the page.
  async function copyText(text, container) {
    try {
      await navigator.clipboard.writeText(text);
      return true;
    } catch {
      // Fall back below.
    }
    const area = el("textarea");
    area.value = text;
    area.setAttribute("readonly", "");
    area.style.cssText = "position: fixed; left: -9999px; top: 0; opacity: 0;";
    container.appendChild(area);
    area.select();
    let ok = false;
    try {
      ok = document.execCommand("copy");
    } catch {
      ok = false;
    }
    area.remove();
    return ok;
  }

  // CSV format version 1, documented column by column in docs/export-format.md. Columns are only
  // ever added at the end, and a change in meaning bumps format_version.
  const CSV_VERSION = "1";
  const CSV_COLUMNS = [
    "format_version", "company", "ticker", "metric", "qualifiers", "figure", "value", "unit", "currency",
    "low", "high", "role", "period", "period_end_date", "period_inferred", "label_confidence",
    "period_confidence", "change_value", "change_unit", "direction", "prior_value", "prior_period",
    "vs_estimate", "source_text", "page_url", "published_date", "captured_at",
  ];
  const UNIT = {
    money: "money", percent: "percent", basisPoints: "basis_points", percentagePoints: "percentage_points",
    perShare: "per_share", multiple: "multiple", count: "count",
  };

  // A plain number Excel reads as a number: no symbols, separators or exponent noise
  // (482600000, 14.2, 1.24, -3).
  function plainNumber(v) {
    if (v == null || v === "" || !Number.isFinite(Number(v))) return "";
    const n = Number(Number(v).toPrecision(15));
    if (Math.abs(n) >= 1e21 || (n !== 0 && Math.abs(n) < 1e-6)) return n.toFixed(10).replace(/\.?0+$/, "");
    return String(n);
  }

  // Quote a field holding a comma, quote or line break, doubling any quotes.
  function csvField(value) {
    const s = value == null ? "" : String(value);
    return /[",\r\n]/.test(s) ? `"${s.replace(/"/g, '""')}"` : s;
  }

  // One CSV record for a fact. A change's value is signed by its direction (a 3% fall is -3).
  function csvRecord(f, page, capturedAt) {
    const change = f.direction && f.change ? f.change : null;
    let changeValue = change ? Math.abs(change.value) : null;
    if (change && f.direction === "down") changeValue = -changeValue;
    if (change && f.direction === "flat") changeValue = 0;
    const own = f.company || f.ticker;
    const company = own ? f.company : page && page.company;
    return {
      format_version: CSV_VERSION,
      company,
      ticker: own ? f.ticker : page && page.ticker,
      metric: f.metric,
      // The company has its own column ("Meta Platforms earnings" is qualified by nothing).
      qualifiers: (f.qualifiers || []).filter((q) => q !== company).join(";"),
      figure: f.display,
      // A range's midpoint never appears on the page, so a range has only low and high.
      value: f.low != null && f.high != null ? "" : plainNumber(f.value),
      unit: f.unit || UNIT[f.type] || f.type,
      currency: f.currency,
      low: plainNumber(f.low),
      high: plainNumber(f.high),
      role: f.role,
      period: f.period ? f.period.text : "",
      period_end_date: f.periodEnd,
      period_inferred: f.periodInferred ? "true" : "false",
      label_confidence: f.labelConfidence,
      period_confidence: f.periodConfidence,
      change_value: plainNumber(changeValue),
      change_unit: change ? UNIT[change.type] || change.type : "",
      direction: f.direction,
      prior_value: f.prior && f.prior.value != null ? plainNumber(f.prior.value) : "",
      prior_period: f.prior ? f.prior.period : "",
      vs_estimate: f.vsEstimate,
      source_text: collapse(f.sentence).slice(0, 200),
      page_url: location.href,
      published_date: page && page.publishedDate,
      captured_at: capturedAt,
    };
  }

  // Every row (main, "Show all" and "Also caught") as CSV, with a UTF-8 BOM so Excel reads
  // £, € and – correctly.
  function csvText(rows, also, page) {
    const capturedAt = new Date().toISOString();
    const records = [...rows.map((r) => r.fact), ...also, ...calculatedFacts()].map((f) => csvRecord(f, page, capturedAt));
    const lines = [CSV_COLUMNS.join(","), ...records.map((r) => CSV_COLUMNS.map((c) => csvField(r[c])).join(","))];
    return "\uFEFF" + lines.join("\r\n") + "\r\n";
  }

  // ---- Excel export ----

  // The Excel sheet has the CSV's columns in the same order, apart from "figure": its "value"
  // column holds the number, with a number format that displays it as the card does ($482.6M,
  // 14.2%, 40 bps, $1.24, 2.5x). Ranges show low and high, each formatted, with value blank.
  const XLSX_COLUMNS = CSV_COLUMNS.filter((c) => c !== "figure");
  const MAX_WIDTH = 40;
  const WIDE = { source_text: 60 }; // wrapped, at this width
  const MONEY_SCALE = [
    [1e12, ",,,,", "T"],
    [1e9, ",,,", "B"],
    [1e6, ",,", "M"],
  ];

  const quoted = (s) => `"${s}"`;
  // The decimal places a displayed figure uses ("$54.0B" -> 1, "$1.24" -> 2, "14%" -> 0).
  const decimalsIn = (text) => {
    const m = String(text || "").match(/\d[\d,]*(?:\.(\d+))?/);
    return m && m[1] ? m[1].length : 0;
  };
  const digits = (decimals) => (decimals ? `0.${"0".repeat(decimals)}` : "0");

  // An Excel cell for a number in a unit, formatted like `shown` (how the card displays it):
  // { value, format, text }. Negative numbers show the card's "−"; "+" stays where it's shown.
  function formattedCell(value, unit, currency, shown, scaled = false) {
    if (value == null || !Number.isFinite(Number(value))) return null;
    if (scaled && unit === "count") {
      // A count written with a scale letter ("52.3M", "19.6M PAD"): the same scale in Excel.
      const scale = MONEY_SCALE.find(([at]) => Math.abs(Number(value)) >= at);
      const word = String(shown || "").match(/\s([A-Za-z]+)$/);
      const pos = `${scale ? `#,##${digits(decimalsIn(shown))}${scale[1]}"${scale[2]}"` : "#,##0"}${word ? `" ${word[1]}"` : ""}`;
      return { value: Number(Number(value).toPrecision(15)), format: `${pos};"−"${pos};${pos}`, text: String(shown || value) };
    }
    const d = digits(decimalsIn(shown));
    const sym = quoted(window.FrogbotFacts.symbol(currency) || "");
    let v = Number(value);
    let pos;
    if (unit === "money") {
      const scale = MONEY_SCALE.find(([at]) => Math.abs(v) >= at);
      pos = scale ? `${sym}#,##${d}${scale[1]}"${scale[2]}"` : `${sym}#,##${d}`;
    } else if (unit === "per_share") pos = `${sym}#,##${digits(Math.max(2, decimalsIn(shown)))}`;
    else if (unit === "percent") {
      v /= 100; // Excel keeps percentages as fractions
      pos = `${d}%`;
    } else if (unit === "basis_points") pos = `${d}" bps"`;
    else if (unit === "percentage_points") {
      // Points are a change, so a rise always shows its sign: "+1.4 pts".
      const points = `${d}" pts"`;
      return { value: Number(v.toPrecision(15)), format: `"+"${points};"−"${points};${points}`, text: String(shown || value) };
    }
    else if (unit === "multiple") pos = `${d}"x"`;
    else {
      // Counts: with separators when the card shows them ("486,000"), and a unit ("13.7 GWh").
      const unitWord = String(shown || "").match(/\s([A-Za-z]+)$/);
      pos = `${/,/.test(String(shown || "")) ? "#,##" : ""}${d}${unitWord ? `" ${unitWord[1]}"` : ""}`;
    }
    const plus = /^\+/.test(String(shown || "").trim()) ? '"+"' : "";
    const format = `${plus}${pos};"−"${pos};${pos}`;
    return { value: Number(v.toPrecision(15)), format, text: String(shown || value) };
  }

  // A range's display split into its ends ("$505M–$525M" -> ["$505M", "$525M"]).
  const rangeEnds = (display) => String(display || "").split(/\s*[–—]\s*|\s+to\s+/);
  // The figure alone, without a guidance tolerance ("$54.0B ±2%" -> "$54.0B").
  const figureOnly = (display) => String(display || "").split(/\s+±/)[0];

  function xlsxRow(f, page, capturedAt) {
    const r = csvRecord(f, page, capturedAt);
    const unit = r.unit;
    const range = f.low != null && f.high != null;
    const [lowShown, highShown] = rangeEnds(f.display);
    const change = f.direction && f.change ? f.change : null;
    const cells = {
      format_version: Number(CSV_VERSION),
      value: range ? null : formattedCell(f.value, unit, f.currency, figureOnly(f.display), Boolean(f.trade && f.trade.scaled)),
      low: range ? formattedCell(f.low, unit, f.currency, lowShown) : null,
      high: range ? formattedCell(f.high, unit, f.currency, highShown) : null,
      change_value: change && r.change_value !== "" ? formattedCell(Number(r.change_value), r.change_unit, f.currency, change.display) : null,
      prior_value: f.prior && r.prior_value !== "" ? formattedCell(f.prior.value, f.prior.unit || unit, f.currency, f.prior.display) : null,
      period_end_date: r.period_end_date ? { date: r.period_end_date, text: r.period_end_date } : null,
      published_date: r.published_date ? { date: r.published_date, text: r.published_date } : null,
      captured_at: { dateTime: r.captured_at, text: "2026-01-01 00:00:00" },
    };
    return XLSX_COLUMNS.map((c) => (c in cells ? cells[c] : r[c] == null || r[c] === "" ? null : String(r[c])));
  }

  // ---- Copy as notes (step 22 part 2) ----

  // The pieces both the notes and the PDF brief use: title, dates, the headline period, the
  // summary, key figures and guidance (the card's main rows), each with its change, prior and period.
  function takeaway() {
    const { facts, options, rows } = current;
    const page = options.page || {};
    const short = window.FrogbotFacts.shortPeriod;
    const main = rows.filter((r) => r.primary && r.fact.labelConfidence !== "low").map((r) => r.fact);
    const periods = new Map();
    for (const f of main) if (f.period && f.role !== "guidance") periods.set(f.period.text, (periods.get(f.period.text) || 0) + 1);
    const period = [...periods.entries()].sort((a, b) => b[1] - a[1])[0];
    const published = page.publishedDate ? new Date(`${page.publishedDate}T00:00:00Z`).toLocaleDateString("en-GB", { day: "numeric", month: "short", year: "numeric", timeZone: "UTC" }) : null;
    const name = (f) => f.label.replace(/^Guidance:\s*/, "");
    const detail = (f) => {
      const parts = [];
      const move = f.direction ? `${ARROW[f.direction]}${f.change ? f.change.display.replace(/^[+\-−]/, "") : ""}` : "";
      const prior = f.prior ? `vs ${f.prior.display}` : "";
      if (move || prior) parts.push([move, prior].filter(Boolean).join(" "));
      if (f.period) parts.push(short(f.period.text));
      return parts.join(", ");
    };
    const line = (f) => `${name(f)}: ${f.display}${detail(f) ? ` (${detail(f)})` : ""}`;
    return {
      title: [companyText(page), page.title || document.title].filter(Boolean).join(" – ") || "Frogbot",
      meta: [published && `Published ${published}`, period && short(period[0]), location.href].filter(Boolean),
      summary: (currentSummary || options.summary || { sentences: [] }).sentences.map((s) => s.text),
      key: main.filter((f) => f.role !== "guidance"),
      guidance: main.filter((f) => f.role === "guidance"),
      line,
      facts,
      options,
    };
  }

  // An analysis row as one line: "Revenue: Q3 2026 $482.6M · Q3 2025 $422.6M · Change +14.2%".
  function analysisLine(a, r) {
    if (!a.head) return r[0];
    return `${r[0]}: ${r.slice(1).map((c, i) => (c ? `${a.head[i + 1]} ${c}` : "")).filter(Boolean).join(" · ")}`;
  }

  // Plain text with a little markdown ("- " bullets), which pastes cleanly anywhere.
  function notesText() {
    const t = takeaway();
    const out = [t.title, t.meta.join(" · "), ""];
    if (t.summary.length) out.push("Summary", ...t.summary.map((s) => `- ${s}`), "");
    if (t.key.length) out.push("Key figures", ...t.key.map((f) => `- ${t.line(f)}`), "");
    if (t.guidance.length) out.push("Guidance", ...t.guidance.map((f) => `- ${t.line(f)}`), "");
    for (const a of analysisTables()) out.push(a.title, ...a.rows.map((r) => `- ${analysisLine(a, r)}`), ...a.notes.map((n) => `- ${n}`), "");
    if (modeName()) out.push(`Mode: ${modeName()}`);
    out.push("Figures taken directly from this page via Frogbot");
    return out.join("\n") + "\n";
  }

  // The same notes as simple HTML, for editors that paste formatting (Word, Docs, OneNote, email).
  function notesHtml() {
    const t = takeaway();
    const esc = (s) => String(s).replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;");
    const list = (items) => `<ul>${items.map((s) => `<li>${esc(s)}</li>`).join("")}</ul>`;
    const parts = [`<p><b>${esc(t.title)}</b><br>${t.meta.map(esc).join(" · ")}</p>`];
    if (t.summary.length) parts.push(`<p><b>Summary</b></p>${list(t.summary)}`);
    if (t.key.length) parts.push(`<p><b>Key figures</b></p>${list(t.key.map(t.line))}`);
    if (t.guidance.length) parts.push(`<p><b>Guidance</b></p>${list(t.guidance.map(t.line))}`);
    for (const a of analysisTables()) parts.push(`<p><b>${esc(a.title)}</b></p>${list([...a.rows.map((r) => analysisLine(a, r)), ...a.notes])}`);
    if (modeName()) parts.push(`<p>Mode: ${esc(modeName())}</p>`);
    parts.push("<p><i>Figures taken directly from this page via Frogbot</i></p>");
    return `<div>${parts.join("")}</div>`;
  }

  // Copies plain text and HTML together (rich editors take the HTML); falls back to plain text.
  async function copyRich(text, html, container) {
    try {
      if (navigator.clipboard && window.ClipboardItem) {
        await navigator.clipboard.write([
          new ClipboardItem({ "text/plain": new Blob([text], { type: "text/plain" }), "text/html": new Blob([html], { type: "text/html" }) }),
        ]);
        return true;
      }
    } catch {
      // Fall back to plain text below.
    }
    return copyText(text, container);
  }

  // ---- Save as PDF (step 22 part 2): a printable brief ----

  const BRIEF_CSS = `
    @page { size: A4; margin: 16mm 14mm; }
    * { box-sizing: border-box; }
    html, body { margin: 0; background: #ffffff; color: #111111; font: 10.5pt/1.45 "Segoe UI", system-ui, Arial, sans-serif; }
    h1 { margin: 0 0 2pt; font-size: 17pt; line-height: 1.2; }
    h1 svg { vertical-align: -3pt; margin-right: 3pt; }
    .meta { margin: 0; color: #444444; font-size: 9.5pt; }
    .url { margin: 2pt 0 0; color: #444444; font-size: 8.5pt; overflow-wrap: anywhere; }
    .band { margin: 0 0 12pt; padding: 0 0 8pt; border-bottom: 2pt solid #1f6b4a; }
    h2 { margin: 14pt 0 5pt; font-size: 11pt; text-transform: uppercase; letter-spacing: 0.04em; color: #1a5c3f; break-after: avoid; }
    ul { margin: 0; padding-left: 14pt; }
    li { margin: 1.5pt 0; }
    .tiles { display: grid; grid-template-columns: repeat(3, 1fr); gap: 6pt; }
    .tile { padding: 6pt 8pt; border: 0.75pt solid #9aa59c; border-radius: 4pt; break-inside: avoid; }
    .tile .m { color: #444444; font-size: 8.5pt; font-weight: 600; }
    .tile .f { font-size: 14pt; font-weight: 700; }
    .tile .d { color: #333333; font-size: 8.5pt; }
    table { width: 100%; border-collapse: collapse; font-size: 9.5pt; font-variant-numeric: tabular-nums; }
    thead { display: table-header-group; }
    th { text-align: left; font-size: 8.5pt; color: #444444; border-bottom: 1pt solid #111111; padding: 3pt 4pt; }
    td { border-bottom: 0.5pt solid #c8cfc9; padding: 3pt 4pt; vertical-align: top; }
    tr { break-inside: avoid; }
    td.n, th.n { text-align: right; white-space: nowrap; }
    .section { break-inside: auto; }
    .foot { margin-top: 14pt; padding-top: 6pt; border-top: 0.75pt solid #9aa59c; color: #444444; font-size: 8.5pt; }
  `;

  // Builds the brief into a document: header block, coverage, summary, key figure tiles, the
  // sections as tables, the source and date, and the not-financial-advice note.
  function buildBrief(doc) {
    const t = takeaway();
    const short = window.FrogbotFacts.shortPeriod;
    const h = (tag, cls, text) => {
      const node = doc.createElement(tag);
      if (cls) node.className = cls;
      if (text != null) node.textContent = text;
      return node;
    };
    doc.title = `Frogbot – ${t.title}`;
    const body = doc.body;
    body.replaceChildren();
    const band = body.appendChild(h("header", "band"));
    const title = h("h1", null);
    title.append(markNode(doc, 22), doc.createTextNode(t.title));
    band.appendChild(title);
    if (modeName()) band.appendChild(h("p", "meta mode", `Mode: ${modeName()}`));
    band.appendChild(h("p", "meta", t.meta.filter((m) => m !== location.href).join(" · ")));
    const coverage = t.options.coverage;
    if (coverage) band.appendChild(h("p", "meta", window.FrogbotFacts.coverageLine(coverage)));
    band.appendChild(h("p", "url", location.href));
    if (t.summary.length) {
      body.appendChild(h("h2", null, "Summary"));
      const ul = body.appendChild(h("ul"));
      for (const s of t.summary) ul.appendChild(h("li", null, s));
    }
    const tiles = t.key.concat(t.guidance).slice(0, 6);
    if (tiles.length) {
      body.appendChild(h("h2", null, "Key figures"));
      const grid = body.appendChild(h("div", "tiles"));
      for (const f of tiles) {
        const tile = grid.appendChild(h("div", "tile"));
        const detail = [f.direction ? `${ARROW[f.direction]} ${f.change ? f.change.display.replace(/^[+\-−]/, "") : DIRECTION_WORD[f.direction]}` : "", f.period ? short(f.period.text) : "", f.prior ? `vs ${f.prior.display}` : ""].filter(Boolean).join(" · ");
        tile.append(h("div", "m", metricText(f)), h("div", "f", f.display), h("div", "d", detail));
      }
    }
    for (const a of analysisTables()) {
      const sec = body.appendChild(h("section", "section analysis"));
      sec.appendChild(h("h2", null, a.title));
      if (a.head) {
        const table = sec.appendChild(h("table"));
        const head = table.appendChild(h("thead")).appendChild(h("tr"));
        a.head.forEach((text, i) => head.appendChild(h("th", i ? "n" : "", text)));
        const tbody = table.appendChild(h("tbody"));
        for (const r of a.rows) {
          const tr = tbody.appendChild(h("tr"));
          r.forEach((c, i) => tr.appendChild(h("td", i ? "n" : "", c || "")));
        }
      } else {
        const ul = sec.appendChild(h("ul"));
        for (const r of a.rows) ul.appendChild(h("li", null, r[0]));
      }
      if (a.notes.length) {
        const ul = sec.appendChild(h("ul"));
        for (const n of a.notes) ul.appendChild(h("li", null, n));
      }
    }
    for (const g of window.FrogbotFacts.viewGroups(t.facts)) {
      const sec = body.appendChild(h("section", "section"));
      sec.appendChild(h("h2", null, `${g.title} (${g.facts.length})`));
      const table = sec.appendChild(h("table"));
      const head = table.appendChild(h("thead")).appendChild(h("tr"));
      [["Metric", ""], ["Figure", "n"], ["Change", "n"], ["Prior", "n"], ["Period", ""]].forEach(([text, cls]) => head.appendChild(h("th", cls, text)));
      const tbody = table.appendChild(h("tbody"));
      for (const f of g.facts) {
        const tr = tbody.appendChild(h("tr"));
        const name = f.labelConfidence === "low" ? `“${f.label}”` : f.label.replace(/^Guidance:\s*/, "");
        const change = f.direction ? `${ARROW[f.direction]} ${f.change ? f.change.display.replace(/^[+\-−]/, "") : ""}`.trim() : "";
        tr.append(h("td", null, name), h("td", "n", f.display), h("td", "n", change), h("td", "n", f.prior ? f.prior.display : ""), h("td", null, f.period ? short(f.period.text) : ""));
      }
    }
    const foot = body.appendChild(h("footer", "foot"));
    const captured = new Date().toLocaleString("en-GB", { day: "numeric", month: "short", year: "numeric", hour: "2-digit", minute: "2-digit" });
    foot.append(h("div", null, `Source: ${location.href}`), h("div", null, `Captured ${captured} by Frogbot · Figures taken directly from this page · Not financial advice`));
    return doc;
  }

  // The brief as a standalone HTML page (for checks and samples).
  function briefHtml() {
    const doc = document.implementation.createHTMLDocument("Frogbot");
    buildBrief(doc);
    return `<!doctype html>\n<html lang="en"><head><meta charset="utf-8"><title>${doc.title.replace(/</g, "&lt;")}</title><style>${BRIEF_CSS}</style></head>${doc.body.outerHTML}</html>`;
  }

  // Opens the print dialog on the brief, in a hidden frame of its own (so only the brief prints;
  // the user picks "Save as PDF"). The frame is styled with a constructed style sheet, which the
  // page's content security policy can't block, and removed after printing.
  function printBrief(container) {
    const frame = el("iframe");
    frame.setAttribute("aria-hidden", "true");
    frame.tabIndex = -1;
    frame.style.cssText = "position: fixed; right: 0; bottom: 0; width: 794px; height: 1123px; border: 0; opacity: 0; pointer-events: none;";
    container.appendChild(frame);
    try {
      const win = frame.contentWindow;
      const doc = frame.contentDocument;
      // The new frame's own empty document (html, head and body), filled in place: no HTML string is
      // written, so pages that enforce Trusted Types (inherited by the frame) allow it.
      if (!doc.body) doc.documentElement.appendChild(doc.createElement("body"));
      doc.documentElement.lang = "en";
      const charset = doc.createElement("meta");
      charset.setAttribute("charset", "utf-8");
      (doc.head || doc.documentElement).appendChild(charset);
      const sheet = new win.CSSStyleSheet();
      sheet.replaceSync(BRIEF_CSS);
      doc.adoptedStyleSheets = [sheet];
      buildBrief(doc);
      const done = () => setTimeout(() => frame.remove(), 0);
      win.addEventListener("afterprint", done, { once: true });
      win.focus();
      win.print();
      setTimeout(() => frame.isConnected && frame.remove(), 60000);
      return true;
    } catch {
      frame.remove();
      return false;
    }
  }

  // The "Overview" sheet, laid out like the expanded view: a title block, the summary, then one
  // table per section (Metric, Figure, Change, Prior, Period), figures formatted as on the card.
  const OVERVIEW_COLUMNS = ["Metric", "Figure", "Change", "Prior", "Period"];
  function overviewSheet(facts, page, summary, capturedAt) {
    const rows = [];
    const title = companyText(page) || "Frogbot";
    rows.push([{ string: title, bold: true }]);
    const pageTitle = (page && page.title) || document.title;
    if (pageTitle) rows.push([collapse(pageTitle)]);
    rows.push([location.href]);
    rows.push([[page && page.publishedDate ? `Published ${page.publishedDate}` : null, `Captured ${capturedAt.slice(0, 10)}`].filter(Boolean).join(" · ")]);
    const coverage = current && current.options.coverage;
    if (coverage) rows.push([window.FrogbotFacts.coverageLine(coverage)]);
    if (modeName()) rows.push([`Mode: ${modeName()}`]);
    rows.push([]);
    if (summary && summary.sentences && summary.sentences.length) {
      rows.push([{ string: summary.kind === "ai" ? "AI summary (every number checked)" : "Summary (built from page figures)", bold: true }]);
      for (const s of summary.sentences) rows.push([`• ${s.text}`]);
      rows.push([]);
    }
    const widths = OVERVIEW_COLUMNS.map((c) => c.length + 2);
    const fit = (i, cell) => {
      const text = cell == null ? "" : typeof cell === "object" ? cell.text || cell.string || "" : String(cell);
      widths[i] = Math.max(widths[i], Math.min(i === 0 ? 45 : 30, text.length + 2));
    };
    for (const a of analysisTables()) {
      rows.push([{ string: a.title, bold: true }]);
      if (a.head) rows.push(a.head.map((c) => ({ string: c, bold: true })));
      for (const r of a.rows) {
        r.forEach((c, i) => i < widths.length && fit(i, c));
        rows.push(r.map((c) => c || null));
      }
      for (const n of a.notes) rows.push([n]);
      rows.push([]);
    }
    for (const g of window.FrogbotFacts.viewGroups(facts)) {
      rows.push([{ string: `${g.title} (${g.facts.length})`, bold: true }]);
      rows.push(OVERVIEW_COLUMNS.map((c) => ({ string: c, bold: true })));
      for (const f of g.facts) {
        const r = csvRecord(f, page, capturedAt);
        const range = f.low != null && f.high != null;
        const change = f.direction && f.change ? f.change : null;
        const metric = f.labelConfidence === "low" ? `“${f.label}”` : f.label.replace(/^Guidance:\s*/, "");
        const cells = [
          metric,
          range ? f.display : formattedCell(f.value, r.unit, f.currency, figureOnly(f.display), Boolean(f.trade && f.trade.scaled)) || f.display,
          change && r.change_value !== "" ? formattedCell(Number(r.change_value), r.change_unit, f.currency, change.display) : null,
          f.prior ? (f.prior.value != null ? formattedCell(f.prior.value, f.prior.unit || r.unit, f.currency, f.prior.display) : null) || f.prior.display : null,
          f.period ? f.period.text : null,
        ];
        cells.forEach((c, i) => fit(i, c));
        rows.push(cells);
      }
      rows.push([]);
    }
    rows.push(["Figures taken directly from this page · Not financial advice"]);
    return { sheet: "Overview", layout: "free", columns: widths.map((width) => ({ width })), rows: rows.map((row) => row.map(stripText)) };
  }

  // Every row (main, "Show all" and "Also caught") as an .xlsx file's bytes: the Overview sheet,
  // then "All data" (the full export, the CSV's columns).
  function xlsxBytes(rows, also, page, facts, summary) {
    const capturedAt = new Date().toISOString();
    const data = [...rows.map((r) => r.fact), ...also, ...calculatedFacts()].map((f) => xlsxRow(f, page, capturedAt));
    // Widths fitted to the longest text in each column (and the header, plus room for its
    // filter button), up to a maximum; source_text wraps at a fixed width.
    const columns = XLSX_COLUMNS.map((header, i) => {
      const longest = data.reduce((most, row) => {
        const cell = row[i];
        const text = cell == null ? "" : typeof cell === "object" ? cell.text : String(cell);
        return Math.max(most, text.length);
      }, header.length + 3);
      if (WIDE[header]) return { header, width: Math.min(WIDE[header], longest + 2), wrap: true };
      return { header, width: Math.min(MAX_WIDTH, Math.max(8, longest + 2)) };
    });
    const allData = { sheet: "All data", columns, rows: data.map((row) => row.map(stripText)) };
    const sheets = facts ? [overviewSheet(facts, page, summary, capturedAt), allData] : [allData];
    return window.FrogbotXlsx.build({ sheets });
  }
  const stripText = (cell) => (cell && typeof cell === "object" && cell.string == null ? Object.fromEntries(Object.entries(cell).filter(([k]) => k !== "text")) : cell);

  // frogbot-<site>-<yyyy-mm-dd>.<ext>
  function exportName(ext) {
    const site = (location.hostname.replace(/^www\./, "") || "local").replace(/[^a-z0-9.-]+/gi, "-");
    const now = new Date();
    const pad = (n) => String(n).padStart(2, "0");
    return `frogbot-${site}-${now.getFullYear()}-${pad(now.getMonth() + 1)}-${pad(now.getDate())}.${ext}`;
  }

  function downloadXlsx(rows, also, container, page, facts) {
    const bytes = xlsxBytes(rows, also, page, facts, currentSummary);
    save(new Blob([bytes], { type: window.FrogbotXlsx.MIME }), exportName("xlsx"), container);
  }

  // frogbot-<site>-<yyyy-mm-dd>.csv.
  function downloadCsv(rows, also, container, page) {
    save(new Blob([csvText(rows, also, page)], { type: "text/csv;charset=utf-8" }), exportName("csv"), container);
  }

  // Saves a Blob with a temporary download link.
  function save(blob, name, container) {
    const url = URL.createObjectURL(blob);
    const link = el("a");
    link.href = url;
    link.download = name;
    link.style.display = "none";
    container.appendChild(link);
    link.click();
    link.remove();
    setTimeout(() => URL.revokeObjectURL(url), 1000);
  }

  // The host is a zero-size fixed box, so only the card itself takes clicks. Inline
  // !important styles beat anything the page's CSS says about it.
  function makeHost() {
    const node = document.createElement("div");
    node.className = "frogbot-card-host";
    node.setAttribute("data-frogbot", "");
    const styles = [
      ["all", "initial"],
      ["display", "block"],
      ["position", "fixed"],
      ["top", "0"],
      ["left", "0"],
      ["width", "0"],
      ["height", "0"],
      ["margin", "0"],
      ["padding", "0"],
      ["border", "0"],
      ["transform", "none"],
      ["filter", "none"],
      ["opacity", "1"],
      ["visibility", "visible"],
      ["pointer-events", "none"],
      ["z-index", "2147482995"],
    ];
    for (const [name, value] of styles) node.style.setProperty(name, value, "important");
    return node;
  }

  // ---- Keeping clear of bars along the bottom of the window ----

  // How far up the card must sit to clear fixed or sticky elements along the bottom of the
  // window under it (cookie bars, sticky footers). Anything taller than half the window is a
  // full-screen dialog: the card waits underneath it, as before. Frogbot's own elements are
  // skipped.
  const MAX_BAR = 0.5;
  function bottomBars() {
    if (!card || !host) return 0;
    const box = visibleBox();
    const lift = parseFloat(box.style.getPropertyValue("--lift")) || 0;
    const r = box.getBoundingClientRect();
    // The visible area, without a horizontal scrollbar (innerHeight includes it).
    const h = document.documentElement.clientHeight || window.innerHeight;
    const w = document.documentElement.clientWidth || window.innerWidth;
    let top = h;
    const checked = new Set();
    for (const fx of [0.05, 0.3, 0.5, 0.7, 0.95]) {
      const x = Math.min(w - 1, Math.max(0, r.left + r.width * fx));
      // From the bottom edge up to where the card's bottom would be without any lift.
      for (const y of [h - 2, h - 12, h - 30, h - 60, h - 100, h - 160]) {
        if (y < r.bottom + lift - h * MAX_BAR) break;
        for (const el of document.elementsFromPoint(x, y)) {
          if (el === host || el.closest("[data-frogbot], .frogbot-card-host")) continue;
          for (let e = el; e && e !== document.documentElement; e = e.parentElement) {
            if (checked.has(e)) break;
            checked.add(e);
            const style = getComputedStyle(e);
            if (style.position !== "fixed" && style.position !== "sticky") continue;
            if (style.visibility === "hidden" || Number(style.opacity) === 0) break;
            const b = e.getBoundingClientRect();
            if (b.height > h * MAX_BAR || b.width === 0 || b.height === 0) break; // a full-screen dialog
            if (b.bottom < h - 4) break; // not along the bottom
            top = Math.min(top, b.top);
            break;
          }
        }
      }
    }
    return Math.max(0, Math.round(h - top));
  }

  let watch = null;
  // Moves the card up (or back down) to clear bottom bars; true if it moved.
  function placeAboveBars() {
    if (!card) return false;
    const now = parseFloat(visibleBox().style.getPropertyValue("--lift")) || 0;
    const lift = bottomBars();
    if (Math.abs(lift - now) < 2) return false;
    card.style.setProperty("--lift", `${lift}px`);
    if (panel) panel.root.style.setProperty("--lift", `${lift}px`);
    return true;
  }
  // The card, or the expanded view when it's open.
  const visibleBox = () => (expanded && panel ? panel.root : card);

  // ---- The expanded view ----

  function storeSet(values) {
    const s = store();
    if (s) Promise.resolve(s.set(values)).catch(() => {});
  }

  // The helpers the expanded view and the trader card build with. box(): the element downloads
  // and copies happen in (the panel, or the card).
  function kitFor(options, box) {
    const { facts, rows } = current;
    const jump = (f) => {
      // A full-window panel would hide the figure: back to the card first.
      if (panel && panel.isFullWindow()) window.FrogbotCard.collapse({ focus: false });
      // A calculated figure (Trade Analysis): its explanation and the rows it used.
      if (f.trade && f.trade.calc && options.onExplain) return options.onExplain(f);
      if (f.otherNumber) {
        if (options.onJumpNumber) options.onJumpNumber(f.otherNumber);
      } else if (options.onJump) options.onJump(f, bestSource(f));
    };
    return {
      el, FACE_SVG, EXPAND_SVG, ARROW, DIRECTION_WORD, DOT, metricText, companyText, companyNode,
      modePicker: () => modePicker(options),
      suggestionLine: () => suggestionLine(options),
      summarySection: (summary, all, opts) => summarySection(summary, all, opts),
      sectionOf: (f) => window.FrogbotFacts.viewSection(f),
      jump,
      explain: (f) => options.onExplain && options.onExplain(f),
      explainFacts: (ids) => {
        if (panel && panel.isFullWindow()) window.FrogbotCard.collapse({ focus: false });
        if (options.onExplainFacts) options.onExplainFacts(ids);
      },
      expand: (opts) => window.FrogbotCard.expand(opts),
      collapse: () => window.FrogbotCard.collapse(),
      close: () => options.onClose && options.onClose(),
      recapture: options.onRecapture ? () => options.onRecapture() : null,
      actions: {
        excel: () => downloadXlsx(current.exportRows.rows, current.exportRows.also, box(), options.page, facts),
        csv: () => downloadCsv(current.exportRows.rows, current.exportRows.also, box(), options.page),
        copyTable: () => copyText(tableText(rows, options.page), box()),
        copySummary: () => copyText(summaryText(currentSummary || options.summary), box()),
        copyNotes: () => copyRich(notesText(), notesHtml(), box()),
        savePdf: () => printBrief(box()),
      },
    };
  }

  // Builds the panel (once) beside the card in the shadow root.
  function makePanel(width) {
    const { facts, options } = current;
    const kit = kitFor(options, () => panel.root);
    const built = window.FrogbotExpanded.build(facts, {
      ...options,
      ai: lastAI || options.ai,
      width,
      onWidth: (w) => storeSet({ [WIDTH_KEY]: w }),
      onLayout: () => expanded && options.onMove && options.onMove(),
    }, kit);
    built.root.hidden = true;
    card.parentNode.appendChild(built.root);
    built.root.style.setProperty("--lift", card.style.getPropertyValue("--lift") || "0px");
    return built;
  }

  window.FrogbotCard = {
    // Renders the card. options.hidden: lay it out invisibly (to measure where the frog
    // should land) until reveal(). options.onClose: the × button. options.onJump(fact,
    // sourceIndex): a row or a summary number was clicked. options.summary: { kind, sentences }
    // from summary.js, shown above the table. options.ai: the AI summary's progress ({ phase,
    // progress }), and options.onGetAI(): the download button was clicked. options.onMove():
    // the card moved to clear (or stop clearing) a bar along the bottom of the window.
    show(facts, options = {}) {
      this.hide();
      host = makeHost();
      const shadow = host.attachShadow({ mode: "open" });
      const style = el("style");
      style.textContent = STYLE;
      shadow.appendChild(style);
      if (window.FrogbotExpanded) {
        const panelStyle = el("style");
        panelStyle.textContent = window.FrogbotExpanded.STYLE;
        shadow.appendChild(panelStyle);
      }
      // Trade Analysis ends on the trader card (trader.js).
      const trader = options.mode && options.mode.result && options.mode.result.view === "trader" && window.FrogbotTrader ? window.FrogbotTrader : null;
      if (trader) {
        const traderStyle = el("style");
        traderStyle.textContent = trader.STYLE;
        shadow.appendChild(traderStyle);
      }
      current = { facts, options, ...window.FrogbotFacts.cardRows(facts) };
      // The exports list every figure, the listed ones included (after the card's own rows).
      current.exportRows = window.FrogbotFacts.exportRows(facts);
      const s = store();
      prefs = s ? Promise.resolve(s.get({ [VIEW_KEY]: false, [WIDTH_KEY]: null })).catch(() => ({})) : Promise.resolve({});
      card = trader ? trader.build(facts, options, kitFor(options, () => card)) : build(facts, options);
      shadow.appendChild(card);
      document.documentElement.appendChild(host);
      if (options.recaptured && card._focusRecapture) card._focusRecapture();
      // Clear any cookie bar or sticky footer now, then again whenever the window resizes or a
      // bar comes or goes; options.onMove() is told so the frog can follow.
      placeAboveBars();
      const recheck = () => {
        // The expanded view's size follows the window, so the frog follows it too.
        if ((placeAboveBars() || expanded) && options.onMove) options.onMove();
      };
      watch = { timer: setInterval(recheck, 700), recheck };
      window.addEventListener("resize", recheck);
      if (!options.hidden) this.reveal(options);
      return card;
    },

    // The box of whichever view is showing (the card, or the expanded view), in the window.
    rect() {
      return card ? visibleBox().getBoundingClientRect() : null;
    },

    // Opens the expanded view in place of the card, and remembers that choice.
    async expand({ animate = true, focus = true, remember = rememberView(), section = null } = {}) {
      if (!card || expanded || !window.FrogbotExpanded) return;
      if (!panel) {
        const saved = await prefs;
        if (!card) return; // closed meanwhile
        panel = makePanel(saved && saved[WIDTH_KEY]);
      }
      expanded = true;
      card.classList.add("away");
      panel.root.hidden = false;
      placeAboveBars();
      panel.slideIn(animate && !matchMedia("(prefers-reduced-motion: reduce)").matches);
      if (focus) panel.focus();
      if (section) panel.openSection(section);
      if (remember) storeSet({ [VIEW_KEY]: true });
      if (current.options.onMove) current.options.onMove();
    },

    // Back to the small card.
    collapse({ focus = true, remember = rememberView() } = {}) {
      if (!card || !expanded) return;
      expanded = false;
      panel.root.hidden = true;
      card.classList.remove("away");
      placeAboveBars();
      if (focus) card.querySelector(".expand").focus();
      if (remember) storeSet({ [VIEW_KEY]: false });
      if (current.options.onMove) current.options.onMove();
    },

    isExpanded() {
      return Boolean(card && expanded);
    },

    // The notes and the PDF brief as they'd be copied or printed (read-only; for checks).
    notes() {
      return card ? { text: notesText(), html: notesHtml() } : null;
    },
    briefHtml() {
      return card ? briefHtml() : null;
    },

    // Escape: closes the export menu, else collapses the expanded view. False when there was
    // nothing to do (then Escape closes Frogbot, as before).
    escape() {
      if (openPicker) {
        openPicker.close();
        return true;
      }
      // The trader card's export menu.
      if (card && !expanded && card._escape && card._escape()) return true;
      if (!card || !expanded) return false;
      if (panel.escape()) return true;
      this.collapse();
      return true;
    },

    // Opens the expanded view if that's how the user last left it. Call once the card is in.
    async restoreView({ animate = true } = {}) {
      const saved = await prefs;
      if (card && saved && saved[VIEW_KEY] && !expanded) await this.expand({ remember: false, animate });
    },

    // Shows a card laid out with show(facts, { hidden: true }). options.origin ({x, y} in
    // the window): where the drop animation grows from. options.animate: false for none.
    // Resolves once the card is fully in.
    async reveal(options = {}) {
      if (!card) return;
      card.classList.remove("measuring");
      if (options.animate === false || !options.origin) return;
      const r = card.getBoundingClientRect();
      card.style.transformOrigin = `${options.origin.x - r.left}px ${options.origin.y - r.top}px`;
      const drop = card.animate(
        [
          { transform: "scale(0.08)", opacity: 0 },
          { transform: "scale(1)", opacity: 1 },
        ],
        { duration: DROP_MS, easing: "cubic-bezier(0.2, 0.8, 0.2, 1)" }
      );
      try {
        await drop.finished;
      } catch {
        // Cancelled by hide(); nothing to wait for.
      }
    },

    // The AI summary's progress changed: { phase, progress, summary }. An accepted AI summary
    // (phase "done") replaces the rules summary.
    updateAI(ai) {
      if (!card) return;
      lastAI = ai;
      for (const view of summaryViews) {
        if (!view.section.isConnected) continue;
        if (ai.phase === "done" && ai.summary && ai.summary.sentences.length) fillSummary(view, ai.summary);
        fillStatus(view, ai);
      }
    },

    isShowing() {
      return Boolean(host && host.isConnected);
    },

    hide() {
      if (watch) {
        clearInterval(watch.timer);
        window.removeEventListener("resize", watch.recheck);
        watch = null;
      }
      summaryViews = [];
      openPicker = null;
      currentSummary = null;
      lastAI = null;
      panel = null;
      expanded = false;
      current = null;
      if (host) host.remove();
      host = null;
      card = null;
    },
  };
})();
