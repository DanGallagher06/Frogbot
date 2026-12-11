// Frogbot: the trader card, Trade Analysis's result view (step 26). Built by card.js (inside the
// same shadow root, with the same kit of helpers) when the mode's result.view is "trader".
// Defines window.FrogbotTrader.
//
// The quote's price with its change and time, the day's and 52-week ranges as bars, the key stats,
// the price history figures (each calculated from the page's own table, with its formula a click
// away), up to three factual context lines, and the footer: "Figures from this page · Not financial
// advice", Export and Recapture (rereads the stats now; never automatically).
(() => {
  if (window.FrogbotTrader) return;

  const STYLE = `
    .card.trader { width: 380px; }
    .trader .titles .title.who { display: flex; align-items: baseline; gap: 6px; min-width: 0; white-space: nowrap; }
    .trader .t-sym { flex: none; font-size: 15px; font-weight: 750; letter-spacing: 0.01em; }
    .trader .title .who-name { font-weight: 500; opacity: 0.92; }
    .trader .exchange { flex: 0 1 auto; min-width: 0; overflow: hidden; text-overflow: ellipsis; white-space: nowrap; font-size: 12px; opacity: 0.9; }
    .trader .body { padding: 0 0 8px; }
    .trader section { margin: 0 14px; padding: 10px 0; border-bottom: 1px solid var(--line); }
    .trader section:last-child { border-bottom: 0; }
    .trader h3 { margin: 0 0 6px; color: var(--muted); font-size: 11px; font-weight: 650; text-transform: uppercase; letter-spacing: 0.03em; }
    /* Buttons that read as text; the rules below (with .trader) set their own size and padding. */
    .trader .linkish { padding: 0; border: 0; background: none; color: inherit; font: inherit; text-align: left; cursor: pointer; border-radius: 4px; }
    .trader .linkish:hover { background: var(--row-hover); }
    .trader .linkish:focus-visible { outline: 2px solid var(--accent); outline-offset: 2px; }
    .price-row { display: flex; align-items: baseline; flex-wrap: wrap; gap: 4px 10px; }
    .trader .price { font-size: 30px; font-weight: 750; line-height: 1.1; font-variant-numeric: tabular-nums; letter-spacing: -0.01em; }
    .trader .pill { display: inline-block; padding: 2px 8px; border-radius: 999px; font-size: 12.5px; font-weight: 650; font-variant-numeric: tabular-nums; white-space: nowrap; background: var(--row-hover); color: var(--neutral); }
    .pill.up { color: var(--good); background: color-mix(in srgb, var(--good) 13%, transparent); }
    .pill.down { color: var(--bad); background: color-mix(in srgb, var(--bad) 12%, transparent); }
    .times { margin: 5px 0 0; color: var(--muted); font-size: 11.5px; line-height: 1.4; }
    .noprice { margin: 2px 0; color: var(--muted); font-size: 13px; }
    .trader .range { display: block; width: 100%; margin: 0 0 9px; padding: 2px 4px; }
    .range:last-child { margin-bottom: 0; }
    .r-name { display: block; margin-bottom: 4px; color: var(--muted); font-size: 11.5px; font-weight: 600; }
    .r-line { display: flex; align-items: center; gap: 8px; font-size: 12px; font-variant-numeric: tabular-nums; }
    .r-low, .r-high { flex: none; min-width: 3.2em; }
    .r-high { text-align: right; }
    .r-track { position: relative; flex: 1; height: 4px; border-radius: 2px; background: var(--line); }
    .r-fill { position: absolute; left: 0; top: 0; bottom: 0; border-radius: 2px; background: color-mix(in srgb, var(--accent-dark) 45%, transparent); }
    .r-marker { position: absolute; top: 50%; width: 10px; height: 10px; margin: -5px 0 0 -5px; border-radius: 50%; background: var(--accent-dark); box-shadow: 0 0 0 2px var(--bg); }
    .r-marker.none { display: none; }
    .stats { display: grid; grid-template-columns: 1fr 1fr; gap: 2px 12px; margin: 0; }
    .trader .stat { display: flex; flex-direction: column; min-width: 0; padding: 4px 4px; }
    .stat .s-label { color: var(--muted); font-size: 11.5px; }
    .stat .s-value { font-size: 14px; font-weight: 650; font-variant-numeric: tabular-nums; overflow-wrap: anywhere; }
    .stat .s-sub { color: var(--muted); font-size: 11px; font-variant-numeric: tabular-nums; }
    .calc-note { margin: -2px 0 6px; color: var(--muted); font-size: 11.5px; }
    .hist { margin: 0; padding: 0; list-style: none; }
    .hist li { margin: 0; }
    .trader .h-row { display: flex; align-items: baseline; gap: 8px; width: 100%; padding: 4px 4px; }
    .h-label { flex: 1; min-width: 0; font-size: 12.5px; }
    .h-value { flex: none; font-size: 13px; font-weight: 650; font-variant-numeric: tabular-nums; }
    .h-detail { display: block; color: var(--muted); font-size: 11px; font-weight: 400; }
    .h-row .calc-mark { color: var(--muted); font-size: 10px; margin-left: 4px; }
    .explain { margin: 2px 4px 8px; padding: 8px 10px; border-radius: 8px; background: var(--row-hover); font-size: 12px; line-height: 1.45; }
    .explain[hidden] { display: none; }
    .explain .x-note { margin: 0 0 4px; font-weight: 650; }
    .explain .x-formula { margin: 0; }
    .explain .x-rows { margin: 4px 0 0; color: var(--muted); font-size: 11px; }
    .context-list { margin: 0; padding-left: 18px; font-size: 13px; line-height: 1.45; }
    .context-list li { margin: 2px 0; }
    .intext { margin: 0; padding: 0; list-style: none; }
    .intext li { display: flex; justify-content: space-between; gap: 10px; padding: 3px 4px; font-size: 12.5px; }
    .intext li .fig { white-space: nowrap; font-variant-numeric: tabular-nums; }
    .trader .foot .actions { align-items: center; position: relative; }
    .trader .xmenu { position: absolute; bottom: 100%; left: 0; z-index: 6; min-width: 180px; margin: 0 0 6px; padding: 4px; list-style: none; border: 1px solid var(--line); border-radius: 8px; background: var(--bg); box-shadow: 0 8px 24px rgba(0, 0, 0, 0.2); }
    .trader .xmenu[hidden] { display: none; }
    .trader .xmenu button { display: block; width: 100%; padding: 6px 10px; border: 0; border-radius: 6px; background: transparent; color: var(--fg); font-size: 12.5px; text-align: left; }
    .trader .xmenu button:hover, .trader .xmenu button:focus-visible { background: var(--row-hover); outline: none; }
    .trader .status { color: var(--muted); font-size: 11px; }
  `;

  // The figures by their quote key ("price", "dayRange", "periodChange").
  const byKey = (facts) => new Map(facts.filter((f) => f.trade).map((f) => [f.trade.key, f]));

  function build(facts, options, kit) {
    const { el } = kit;
    const page = options.page || {};
    const q = options.quote || {};
    const keyed = byKey(facts);
    const root = el("div", "card trader measuring");
    root.setAttribute("role", "dialog");
    root.setAttribute("aria-label", "Trade Analysis: the quote Frogbot read on this page");

    // ---- Header: ticker and name, exchange, mode label ----
    const head = el("div", "head");
    const icon = el("span", "icon");
    icon.setAttribute("aria-hidden", "true");
    Frogbot.setArt(icon, kit.FACE_SVG);
    head.appendChild(icon);
    const titles = el("div", "titles");
    const title = el("h2", "title who");
    if (page.ticker) title.appendChild(el("span", "who-ticker t-sym", page.ticker));
    if (page.company) title.appendChild(el("span", "who-name", page.company));
    if (!page.ticker && !page.company) title.appendChild(el("span", "who-name", "Trade Analysis"));
    title.title = kit.companyText(page) || "Trade Analysis";
    titles.appendChild(title);
    const line = el("div", "subline");
    const where = [q.exchange, q.currency].filter(Boolean).join(" · ");
    if (where) line.appendChild(el("span", "exchange", where));
    const picker = kit.modePicker();
    if (picker) line.appendChild(picker.button);
    titles.appendChild(line);
    head.appendChild(titles);
    const expandButton = el("button", "expand");
    expandButton.type = "button";
    Frogbot.setArt(expandButton, kit.EXPAND_SVG);
    expandButton.title = "See everything (E)";
    expandButton.setAttribute("aria-label", "See everything Frogbot caught");
    expandButton.addEventListener("click", () => kit.expand());
    const close = el("button", "close", "×");
    close.type = "button";
    close.setAttribute("aria-label", "Close");
    close.addEventListener("click", () => kit.close());
    head.append(expandButton, close);
    root.appendChild(head);
    if (picker) root.appendChild(picker.menu);

    const body = el("div", "body");
    root.appendChild(body);
    const suggest = kit.suggestionLine();
    if (suggest) body.appendChild(suggest);

    // A figure that jumps to its place on the page when clicked.
    const jumper = (node, f) => {
      node.dataset.factId = f.id;
      node.addEventListener("click", () => kit.jump(f));
      return node;
    };

    // ---- Price, change, times ----
    const quote = body.appendChild(el("section", "quote-main"));
    const price = keyed.get("price");
    const change = keyed.get("change");
    if (price) {
      const row = quote.appendChild(el("div", "price-row"));
      const p = jumper(el("button", "linkish price", price.display), price);
      p.type = "button";
      p.setAttribute("aria-label", `Price ${price.display}: show on the page`);
      row.appendChild(p);
      const pct = change && change.trade.extra ? change.trade.extra.percent : null;
      if (change) {
        const dir = change.direction || (change.value > 0 ? "up" : change.value < 0 ? "down" : "flat");
        const arrow = kit.ARROW[dir] || "";
        const amount = change.type === "percent" ? "" : Math.abs(change.value).toFixed(Math.max(2, ((String(change.raw).split(".")[1] || "").replace(/\D/g, "")).length));
        const pctText = pct != null ? `${pct < 0 ? "−" : "+"}${String(change.display).match(/\(([^)]*)\)/) ? String(change.display).match(/\(([^)]*)\)/)[1].replace(/^[+\-−]/, "") : Math.abs(pct).toFixed(2) + "%"}` : "";
        const text = amount ? [`${arrow} ${amount}`, pctText].filter(Boolean).join(" / ") : `${arrow} ${pctText || change.display}`;
        const pill = jumper(el("button", `linkish pill ${dir}`, text.trim()), change);
        pill.type = "button";
        pill.setAttribute("aria-label", `${kit.DIRECTION_WORD[dir] || ""} ${amount}${pctText ? `, ${pctText}` : ""}: show on the page`.trim());
        row.appendChild(pill);
      }
      const times = [q.time, q.captured].filter(Boolean).join(" · ");
      if (times) quote.appendChild(el("p", "times", times));
    } else {
      quote.appendChild(el("p", "noprice", "No price found on this page."));
      if (q.captured) quote.appendChild(el("p", "times", q.captured));
    }

    // ---- Ranges: day and 52-week (24h for crypto, when there's no day range) ----
    const ranges = [keyed.get("dayRange") || keyed.get("range24h"), keyed.get("week52Range")].filter(Boolean);
    if (ranges.length) {
      const sec = body.appendChild(el("section", "ranges"));
      sec.appendChild(el("h3", null, "Ranges"));
      for (const f of ranges) {
        const bar = jumper(el("button", "linkish range"), f);
        bar.type = "button";
        const [lowShown, highShown] = String(f.display).split(/\s*[–—]\s*/);
        const at = price && f.high > f.low ? Math.max(0, Math.min(1, (price.value - f.low) / (f.high - f.low))) : null;
        bar.appendChild(el("span", "r-name", f.label));
        const lineEl = bar.appendChild(el("span", "r-line"));
        lineEl.appendChild(el("span", "r-low", lowShown || ""));
        const track = lineEl.appendChild(el("span", "r-track"));
        const fill = track.appendChild(el("span", "r-fill"));
        const marker = track.appendChild(el("span", `r-marker${at == null ? " none" : ""}`));
        if (at != null) {
          fill.style.width = `${(at * 100).toFixed(1)}%`;
          marker.style.left = `${(at * 100).toFixed(1)}%`;
        }
        lineEl.appendChild(el("span", "r-high", highShown || ""));
        bar.setAttribute("aria-label", `${f.label}: ${lowShown} to ${highShown}${at != null ? `; price ${price.display}, ${Math.round(at * 100)}% of the way from low to high` : ""}. Show on the page`);
        sec.appendChild(bar);
      }
    }

    // ---- Key stats (only those found) ----
    const STAT_KEYS = ["volume", "volume24h", "marketCap", "pe", "eps", "yield", "beta", "supply", "ath"];
    const statFacts = STAT_KEYS.map((k) => keyed.get(k)).filter(Boolean);
    if (statFacts.length) {
      const sec = body.appendChild(el("section", "keystats"));
      sec.appendChild(el("h3", null, "Key stats"));
      const grid = sec.appendChild(el("div", "stats"));
      for (const f of statFacts) {
        const item = jumper(el("button", "linkish stat"), f);
        item.type = "button";
        item.dataset.key = f.trade.key;
        item.appendChild(el("span", "s-label", f.label));
        item.appendChild(el("span", "s-value", f.display));
        let sub = "";
        if (f.trade.key === "volume" && keyed.get("avgVolume")) sub = `Avg ${keyed.get("avgVolume").display}`;
        if (f.trade.key === "yield" && keyed.get("dividend")) sub = `${keyed.get("dividend").label} ${keyed.get("dividend").display}`;
        if (f.trade.key === "ath" && f.period) sub = f.period.text;
        if (sub) item.appendChild(el("span", "s-sub", sub));
        item.setAttribute("aria-label", `${f.label} ${f.display}${sub ? `, ${sub}` : ""}: show on the page`);
        grid.appendChild(item);
      }
    }

    // ---- Price history (calculated from the page's table) ----
    const calc = facts.filter((f) => f.trade && f.trade.calc);
    if (calc.length) {
      const sec = body.appendChild(el("section", "history"));
      sec.appendChild(el("h3", null, "Price history"));
      sec.appendChild(el("p", "calc-note", calc[0].trade.calc.note));
      const list = sec.appendChild(el("ul", "hist"));
      let open = null;
      for (const f of calc) {
        const li = list.appendChild(el("li"));
        const row = li.appendChild(el("button", "linkish h-row"));
        row.type = "button";
        row.dataset.factId = f.id;
        row.dataset.key = f.trade.key;
        row.setAttribute("aria-expanded", "false");
        const label = row.appendChild(el("span", "h-label", f.label));
        const detail = f.trade.calc.detail || (f.trade.key === "periodChange" ? null : null);
        if (detail) label.appendChild(el("span", "h-detail", detail));
        const value = row.appendChild(el("span", "h-value", f.display));
        value.appendChild(el("span", "calc-mark", "ƒ")).setAttribute("aria-hidden", "true");
        const box = li.appendChild(el("div", "explain"));
        box.hidden = true;
        box.appendChild(el("p", "x-note", f.trade.calc.note));
        box.appendChild(el("p", "x-formula", f.trade.calc.formula));
        const n = f.trade.calc.rows.length;
        box.appendChild(el("p", "x-rows", `${n} row${n === 1 ? "" : "s"} used, highlighted on the page`));
        row.setAttribute("aria-label", `${f.label} ${f.display}, calculated: show how`);
        row.addEventListener("click", () => {
          const opening = box.hidden;
          if (open && open.box !== box) {
            open.box.hidden = true;
            open.row.setAttribute("aria-expanded", "false");
          }
          box.hidden = !opening;
          row.setAttribute("aria-expanded", String(opening));
          open = opening ? { box, row } : null;
          kit.explain(opening ? f : null);
        });
      }
    }

    // ---- Context lines (facts, never predictions) ----
    if (q.lines && q.lines.length) {
      const sec = body.appendChild(el("section", "context"));
      sec.appendChild(el("h3", null, "Context"));
      const ul = sec.appendChild(el("ul", "context-list"));
      for (const l of q.lines) ul.appendChild(el("li", null, l.text));
    }

    // ---- Market figures in the text, and quote boards ----
    const inText = facts.filter((f) => !f.trade && !f.listed && !f.quote && kit.sectionOf(f) === "market" && f.showOnCard);
    const boards = facts.filter((f) => f.quote).length;
    if (inText.length || boards) {
      const sec = body.appendChild(el("section", "in-text"));
      sec.appendChild(el("h3", null, `Market figures in the text${inText.length ? ` (${inText.length})` : ""}`));
      if (inText.length) {
        const ul = sec.appendChild(el("ul", "intext"));
        for (const f of inText.slice(0, 5)) {
          const li = jumper(el("li"), f);
          li.tabIndex = 0;
          li.setAttribute("role", "button");
          li.append(el("span", "label", kit.metricText(f)), el("span", "fig", f.display));
          li.addEventListener("keydown", (event) => {
            if (event.key !== "Enter" && event.key !== " ") return;
            event.preventDefault();
            kit.jump(f);
          });
          ul.appendChild(li);
        }
      }
      if (boards) {
        const b = sec.appendChild(el("button", "see-all", `${boards} quote${boards === 1 ? "" : "s"} in tables: open the expanded view`));
        b.type = "button";
        b.addEventListener("click", () => kit.expand({ section: "quotes" }));
      }
    }
    if (!body.querySelector("section:not(.quote-main)") && !price) body.appendChild(el("p", "empty", "Nothing to read as a quote here."));

    // ---- Footer: Export, Recapture, the note ----
    const foot = el("div", "foot");
    const actions = foot.appendChild(el("div", "actions"));
    const exportBtn = el("button", "action primary export", "Export ▾");
    exportBtn.type = "button";
    exportBtn.setAttribute("aria-haspopup", "menu");
    exportBtn.setAttribute("aria-expanded", "false");
    const menu = el("ul", "xmenu");
    menu.setAttribute("role", "menu");
    menu.hidden = true;
    const status = el("span", "status");
    status.setAttribute("aria-live", "polite");
    const setMenu = (openIt) => {
      menu.hidden = !openIt;
      exportBtn.setAttribute("aria-expanded", String(openIt));
      if (openIt) menu.querySelector("button").focus();
    };
    const items = [
      ["xlsx", "Download Excel", () => kit.actions.excel()],
      ["csv", "Download CSV", () => kit.actions.csv()],
      ["copy", "Copy table", () => kit.actions.copyTable()],
      ["copy-notes", "Copy as notes", () => kit.actions.copyNotes()],
      ["pdf", "Save as PDF", () => kit.actions.savePdf()],
    ];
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
    // Recapture: reads the stats again now (for pages that update live). Never automatic.
    const recapture = el("button", "action recapture", "Recapture");
    recapture.type = "button";
    recapture.title = "Read the quote on this page again now";
    recapture.addEventListener("click", () => kit.recapture && kit.recapture());
    actions.append(exportBtn, recapture, status, menu);
    if (options.recaptured) status.textContent = `Recaptured ✓`;
    foot.appendChild(el("div", "note", "Figures from this page · Not financial advice"));
    root.appendChild(foot);

    root.addEventListener("keydown", (event) => {
      if ((event.key === "e" || event.key === "E") && !event.ctrlKey && !event.metaKey && !event.altKey && !/^(?:INPUT|TEXTAREA|SELECT)$/.test(event.target.tagName)) {
        event.preventDefault();
        kit.expand();
      }
    });
    // Escape closes the export menu first (card.js asks).
    root._escape = () => {
      if (menu.hidden) return false;
      setMenu(false);
      exportBtn.focus();
      return true;
    };
    root._focusRecapture = () => recapture.focus();
    return root;
  }

  window.FrogbotTrader = { build, STYLE };
})();
