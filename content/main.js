// Frogbot: entry point, injected after shared/modes.js, frog.js, highlight.js, extract.js, score.js,
// facts.js, summary.js, ai-summary.js, quote.js, xlsx.js, analysis.js, expanded.js, trader.js and card.js each
// time "Release the frog" is clicked. The
// release sets the window.__frogbot* flags first (debug, AI, speed, mode, suggestions).
// window.FrogbotRun() runs the frog once; switching modes on the card runs it again in the new mode.
window.FrogbotRun = (quoteWaited = null) => {
  const Frogbot = window.Frogbot;
  const Highlight = window.FrogbotHighlight;
  const Extract = window.FrogbotExtract;
  const Score = window.FrogbotScore;
  const Facts = window.FrogbotFacts;
  const Card = window.FrogbotCard;
  const Summary = window.FrogbotSummary;
  const AI = window.FrogbotAI;
  const Modes = window.FrogbotModes;
  const Quote = window.FrogbotQuote;
  const Analysis = window.FrogbotAnalysis;

  // One run at a time: releasing again mid-run does nothing. Once a run has finished, its
  // frog, card and highlights make way for the new run.
  if (!Frogbot || !Highlight || !Extract || !Score || !Facts || !Summary || !AI || !Card || !Modes) return;
  if (Frogbot.isShowing()) {
    if (window.__frogbotRunning) return;
    Frogbot.remove();
  }
  window.__frogbotRunning = true;

  const debug = window.__frogbotDebug === true;
  // The mode (shared/modes.js): what to catch, how the frog moves and how the run ends. Every
  // difference between modes comes from its definition.
  const mode = Modes.get(window.__frogbotMode);

  // Trade Analysis on a quote page that's still building itself (pages like Google Finance draw
  // the quote with their own scripts, after loading): when the title or heading names a ticker but
  // no price is there yet, wait for one, up to QUOTE_WAIT_MS, then run with whatever is there. Other
  // pages (no ticker named) run at once.
  const QUOTE_WAIT_MS = 4000;
  if (quoteWaited === null && mode.quote && Quote) {
    const priceShown = () => {
      try {
        return Boolean(Quote.read({ history: false, chart: false }).price);
      } catch {
        return false;
      }
    };
    if (!priceShown() && Quote.identity().ticker) {
      const began = performance.now();
      const poll = () => {
        const waited = performance.now() - began;
        if (priceShown() || waited >= QUOTE_WAIT_MS) {
          window.__frogbotRunning = false;
          // A moment more for the rest of the quote (stats, chart) to be drawn with the price.
          setTimeout(() => window.FrogbotRun(Math.round(performance.now() - began)), waited >= QUOTE_WAIT_MS ? 0 : 300);
        } else setTimeout(poll, 150);
      };
      if (debug) console.log("Frogbot: no price on this quote page yet; waiting for it");
      setTimeout(poll, 150);
      return;
    }
  }
  Frogbot.setPace(mode.motion.pace);
  const FROG_SIZE = 46;
  const MAX_FLICKS_PER_TARGET = 3;
  const EXTRA_FLICK_PAUSE_MS = 120;
  // The chart ride (Trade Analysis): about 2 seconds whatever the chart's width; Quick hop 0.8.
  const RIDE_MS = 2000;
  const RIDE_QUICK_MS = 800;
  const RIPPLE_MS = 400;
  // Tests recording the ride slow it down (window.__frogbotRideSlowdown, with __frogbotTestMode) to
  // capture more frames, then play it back at real speed. Never honoured in the real extension, where
  // a page's globals aren't visible to the content scripts (see ai-summary.js).
  function testHooks() {
    let inExtension = false;
    try {
      inExtension = Boolean(typeof chrome !== "undefined" && chrome.runtime && chrome.runtime.id);
    } catch {
      inExtension = false;
    }
    return !inExtension && window.__frogbotTestMode === true;
  }
  function rideSlowdown() {
    const n = Number(window.__frogbotRideSlowdown);
    return testHooks() && n > 1 && n <= 10 ? n : 1;
  }
  const START_CLEARANCE = 10; // gap between the frog's bottom edge and the first block
  const MAX_ABOVE_CONTAINER = 80; // how far above the main container the frog may start
  const SEARCH_STEP = 20; // grid spacing when looking for a clear start spot
  const SITE_HEADERS = "header, [role='banner']";
  const CARD_PERCH = { dx: 6, dy: -12 }; // the frog's spot relative to the card's top-left corner

  let cancelled = false;
  const sleep = (ms) => new Promise((resolve) => setTimeout(resolve, ms));
  const reducedMotion = () => matchMedia("(prefers-reduced-motion: reduce)").matches;
  // "Quick hop": pauses QUICK_PAUSE times shorter (the ones that only let a catch sink in are
  // skipped: pause(ms, true)), and the results come straight away.
  const quickHop = () => window.__frogbotSpeed === "quick" && !reducedMotion();
  const QUICK_PAUSE = 6;
  // The mode's pace shortens the pauses too (Reader's is 1: the full show).
  const pause = (ms, skippable = false) =>
    quickHop() && skippable ? Promise.resolve() : sleep(quickHop() ? ms / QUICK_PAUSE : reducedMotion() ? ms : ms / mode.motion.pace);
  // Each caught figure's marks, by "blockIndex:offset" (the same key as a fact's sources), so
  // the stat card can jump back to them.
  const markIndex = new Map();
  const figureKey = (blockIndex, offset) => `${blockIndex}:${offset}`;

  function docRect(el) {
    const r = el.getBoundingClientRect();
    return {
      left: r.left + scrollX,
      top: r.top + scrollY,
      right: r.right + scrollX,
      bottom: r.bottom + scrollY,
      width: r.width,
      height: r.height,
    };
  }

  const overlaps = (a, b) =>
    a.left < b.right && a.right > b.left && a.top < b.bottom && a.bottom > b.top;

  const frogRectAt = (spot) => ({
    left: spot.x - FROG_SIZE / 2,
    top: spot.y - FROG_SIZE / 2,
    right: spot.x + FROG_SIZE / 2,
    bottom: spot.y + FROG_SIZE / 2,
  });

  // Score sentences and table rows, pick the best, and turn them into hop targets:
  // one per block or table row, in page order. Each target keeps the units (sentences or
  // row) it was chosen for, for exact-number highlighting later.
  function scoreAndPick(blocks) {
    const started = performance.now();
    const units = Extract.buildUnits(blocks, Score);
    const totalWords = blocks.reduce((sum, b) => sum + b.text.split(/\s+/).length, 0);
    const { maxTargets, wordsPerTarget, maxRowsPerTable, listingScore } = mode.catch;
    const { chosen } = Score.rankUnits(units, { totalWords, maxTargets, wordsPerTarget, maxRowsPerTable });
    const byElement = new Map();
    for (const unit of chosen) {
      if (!byElement.has(unit.element)) {
        byElement.set(unit.element, { element: unit.element, highlight: unit.highlight, units: [] });
      }
      byElement.get(unit.element).units.push(unit);
    }
    // Units the frog won't hop to but whose figures are worth listing (scored at least
    // WEIGHTS.listingScore): their facts go to the expanded view's sections and the exports.
    const listed = Score.listedUnits(units, chosen, blocks, { listingScore }).map((u) => ({ element: u.element, highlight: u.highlight, units: [u], listed: true }));
    return { units, targets: [...byElement.values()], listed, ms: performance.now() - started };
  }

  // With ?frogbot-fixed in the URL, test pages use their hand-placed data-frogbot-target
  // elements instead of scoring (handy for checking the hop animation on its own).
  // A test hook: ?frogbot-fixed hops to the elements marked data-frogbot-target, in order. Only
  // for the test suites, which inject these scripts straight into the page; running as the
  // extension (chrome.runtime.id is set in its isolated world) a page can't trigger it.
  function fixedTargets() {
    let inExtension = false;
    try {
      inExtension = Boolean(typeof chrome !== "undefined" && chrome.runtime && chrome.runtime.id);
    } catch {
      inExtension = false;
    }
    if (inExtension || !new URLSearchParams(location.search).has("frogbot-fixed")) return null;
    const marked = [...document.querySelectorAll("[data-frogbot-target]")];
    if (!marked.length) return null;
    return marked
      .sort((a, b) => Number(a.dataset.frogbotTarget) - Number(b.dataset.frogbotTarget))
      .map((el) => ({ element: el, highlight: el, units: [] }));
  }

  // ---- Exact-number highlighting ----

  // The figures to catch at a target, as tongue flicks: each flick aims at a key figure and
  // reveals it (with any period attached to it). Up to MAX_FLICKS_PER_TARGET flicks; the last
  // one also reveals any figures beyond that. All marks are placed (hidden) up front.
  // fallback is true if any figure couldn't be mapped to the page; the whole block or row is
  // then highlighted too.
  function planFigures(target) {
    const groups = []; // [{ items: [{ block, start, end, type, raw }], key }]
    for (const unit of target.units) {
      // Offsets as facts record them: within the block's text for sentences, the row's text for rows.
      const base = unit.kind === "row" || !unit.sentence ? 0 : unit.sentence.start;
      for (const group of Score.figureGroups(unit.numbers || [], unit.text)) {
        const figure = locate(unit, group.figure);
        const items = [figure, ...group.extras.map((n) => locate(unit, n))].filter(Boolean);
        if (items.length) groups.push({ items, figure, key: figureKey(unit.blockIndexes[0], base + group.figure.start) });
      }
    }
    if (!groups.length) return { flicks: [], fallback: false };

    const flat = groups.flatMap((g) => g.items);
    const marks = Highlight.prepare(
      flat.map((item) => ({ ranges: Extract.rangesFor(item.block, item.start, item.end), type: item.type }))
    );
    let fallback = false;
    flat.forEach((item, i) => {
      item.marks = marks[i];
      if (!marks[i]) {
        fallback = true;
        if (debug) console.log(`Frogbot: couldn't map "${item.raw}" to the page; highlighting the whole block`, item.block.element);
      }
    });

    for (const group of groups) {
      if (group.figure && group.figure.marks) markIndex.set(group.key, group.figure.marks);
    }

    const flicks = [];
    groups.forEach((group, i) => {
      const els = group.items.flatMap((item) => item.marks || []);
      if (!els.length) return;
      if (flicks.length < MAX_FLICKS_PER_TARGET) flicks.push({ aim: els[0], marks: els });
      else flicks[flicks.length - 1].marks.push(...els);
    });
    return { flicks, fallback };
  }

  // Where a unit's number sits: the block (or table cell) text it came from, and its position.
  function locate(unit, n) {
    if (unit.kind === "row") {
      const cell = (unit.cells || []).find((c) => n.start >= c.start && n.start < c.end);
      if (!cell) return null;
      return {
        block: { element: cell.element, text: cell.text },
        start: n.start - cell.start,
        end: n.end - cell.start,
        type: n.type,
        raw: n.raw,
      };
    }
    const offset = unit.sentence ? unit.sentence.start : 0;
    return {
      block: { element: unit.element, text: unit.blockText || unit.text },
      start: offset + n.start,
      end: offset + n.end,
      type: n.type,
      raw: n.raw,
    };
  }

  // ---- Start position ----

  // Site headers: <header>/banner elements outside the article itself
  // (Wikipedia's title bar is a <header> inside <main>, and that's fine to sit on).
  function siteHeaderRects(container) {
    return [...document.querySelectorAll(SITE_HEADERS)]
      .filter((h) => !container.contains(h) && !h.closest("main, article, [role='main']"))
      .map(docRect)
      .filter((r) => r.width > 0 && r.height > 0);
  }

  // Does any visible text (not just extracted blocks) fall inside this document rect?
  // Samples a grid of points with elementsFromPoint and measures the text nodes found.
  // Only possible on screen; off-screen spots rely on the block check alone.
  function coversText(rect) {
    const view = {
      left: rect.left - scrollX,
      top: rect.top - scrollY,
      right: rect.right - scrollX,
      bottom: rect.bottom - scrollY,
    };
    const checked = new Set();
    const range = document.createRange();
    for (const fx of [0.1, 0.5, 0.9]) {
      for (const fy of [0.1, 0.5, 0.9]) {
        const x = view.left + (view.right - view.left) * fx;
        const y = view.top + (view.bottom - view.top) * fy;
        if (x < 0 || y < 0 || x >= innerWidth || y >= innerHeight) continue;
        for (const el of document.elementsFromPoint(x, y)) {
          if (checked.has(el) || el === document.body || el === document.documentElement) continue;
          checked.add(el);
          for (const node of el.childNodes) {
            if (node.nodeType !== Node.TEXT_NODE || !node.data.trim()) continue;
            range.selectNodeContents(node);
            for (const r of range.getClientRects()) {
              if (r.width > 0 && overlaps(r, view)) return true;
            }
          }
        }
      }
    }
    return false;
  }

  // The frog should never start on top of text or the site header.
  // 1. Bottom edge START_CLEARANCE above the first block, centred on the main container
  //    (allowed up to MAX_ABOVE_CONTAINER above the container).
  // 2. Otherwise just left of the first block, using the same rules as hopping.
  // 3. Otherwise the nearest clear spot to (1) above or left of the first block.
  function startPosition(container, blocks) {
    if (!blocks.length) return undefined;
    const box = docRect(container);
    const first = docRect(blocks[0].element);
    const headers = siteHeaderRects(container);
    const blockRects = blocks.map((b) => docRect(b.element));
    const highestTop = Math.max(box.top - MAX_ABOVE_CONTAINER, 0);
    const lowestY = first.top - START_CLEARANCE - FROG_SIZE / 2;

    const isClear = (spot) => {
      const rect = frogRectAt(spot);
      return (
        rect.top >= 0 &&
        rect.left >= 0 &&
        !headers.some((h) => overlaps(rect, h)) &&
        !blockRects.some((b) => overlaps(rect, b)) &&
        !coversText(rect)
      );
    };

    const above = { x: box.left + box.width / 2, y: lowestY };
    const aboveAllowed = above.y - FROG_SIZE / 2 >= highestTop;
    if (aboveAllowed && isClear(above)) return above;

    const left = Frogbot.landingSpotFor(blocks[0].element);
    const leftIsBeside = left.x < first.left;
    if (leftIsBeside && isClear(left)) return left;

    // Search: a grid across the container above the first block, plus a row
    // stretching left of it, nearest to the preferred spot first.
    const spots = [];
    for (let y = lowestY; y - FROG_SIZE / 2 >= highestTop; y -= SEARCH_STEP / 2) {
      for (let x = box.left + FROG_SIZE / 2; x <= box.right - FROG_SIZE / 2; x += SEARCH_STEP) {
        spots.push({ x, y });
      }
    }
    for (let x = first.left - FROG_SIZE / 2 - 30; x >= FROG_SIZE / 2; x -= SEARCH_STEP) {
      spots.push({ x, y: first.top + Math.min(first.height, FROG_SIZE) / 2 });
    }
    const distance = (s) => Math.hypot(s.x - above.x, s.y - above.y);
    spots.sort((a, b) => distance(a) - distance(b));
    const clear = spots.find(isClear);
    if (clear) return clear;

    // Nothing is clear: prefer the spec'd spots anyway, header permitting.
    if (aboveAllowed && !headers.some((h) => overlaps(frogRectAt(above), h))) return above;
    return leftIsBeside ? left : above;
  }

  function addDebugBox(el, className, label) {
    const rect = docRect(el);
    const box = document.createElement("div");
    box.className = `frogbot-debug-box ${className}`;
    box.setAttribute("data-frogbot", "");
    box.setAttribute("aria-hidden", "true");
    box.style.translate = `${rect.left}px ${rect.top}px`;
    box.style.width = `${rect.width}px`;
    box.style.height = `${rect.height}px`;
    if (label) {
      const tag = document.createElement("span");
      tag.className = "frogbot-debug-label";
      tag.textContent = label;
      box.appendChild(tag);
    }
    document.documentElement.appendChild(box);
  }

  function showDebug(container, blocks, ms, scoring) {
    addDebugBox(container, "frogbot-debug-container", "main container");
    // Each block's best unit score; chosen targets get a solid outline.
    const best = new Map();
    for (const unit of scoring.units) {
      for (const i of unit.blockIndexes) best.set(i, Math.max(best.get(i) ?? -Infinity, unit.score));
    }
    const chosenElements = new Set(scoring.targets.map((t) => t.element));
    for (const b of blocks) {
      const chosen = chosenElements.has(b.element) || [...chosenElements].some((el) => el.contains(b.element));
      const score = best.has(b.index) ? ` · ${best.get(b.index)}` : "";
      addDebugBox(
        b.element,
        `frogbot-debug-${b.type}${chosen ? " frogbot-debug-chosen" : ""}`,
        `${b.index} ${b.type}${score}`
      );
    }
    console.table(
      blocks.map((b) => ({
        index: b.index,
        type: b.type,
        text: b.text.slice(0, 60),
        chars: b.text.length,
      }))
    );
    console.log(`Frogbot: extracted ${blocks.length} blocks in ${ms.toFixed(1)} ms`, container);
    logNumbers(blocks);
    console.table(
      scoring.units.map((u, index) => ({
        index,
        score: u.finalScore ?? u.score,
        chosen: u.chosen ? "yes" : "no",
        reasons: u.reasons.join(", "),
        text: u.text.slice(0, 80),
      }))
    );
    console.log(
      `Frogbot: scored ${scoring.units.length} units and chose ${scoring.targets.length} targets in ${scoring.ms.toFixed(1)} ms`
    );
  }

  // Debug only: what detectNumbers finds across the page (no visual changes yet).
  function logNumbers(blocks) {
    const started = performance.now();
    const counts = {};
    let junk = 0;
    let total = 0;
    for (const block of blocks) {
      // Table cells read bracketed amounts as negatives ("($1.2 million)").
      for (const match of Score.detectNumbers(block.text, { inTable: block.type === "table" })) {
        total += 1;
        if (match.junk) {
          junk += 1;
          continue;
        }
        counts[match.type] = (counts[match.type] || 0) + 1;
      }
    }
    const ms = performance.now() - started;
    const rows = Object.entries(counts)
      .sort((a, b) => b[1] - a[1])
      .map(([type, count]) => ({ type, count }));
    rows.push({ type: "junk", count: junk });
    console.table(rows);
    console.log(`Frogbot: found ${total} numbers (${junk} junk) in ${blocks.length} blocks in ${ms.toFixed(1)} ms`);
  }

  async function run(targets) {
    await Frogbot.bringIntoView();
    // Scrolling can shift the page (lazy-loaded images, collapsing banners), so check
    // the start spot again now that the page is still, and nudge the frog if it moved.
    const settled = startPosition(container, blocks);
    if (settled) Frogbot.placeAt(settled);
    // Trade Analysis always ends on its card (which says when there's no quote, and can suggest
    // a better mode for the page).
    if (!targets.length && !trade) {
      Frogbot.say("Nothing to catch here");
      await sleep(3000);
      if (!cancelled) Frogbot.remove();
      return;
    }

    await pause(500);
    if (trade) await catchQuote();
    if (cancelled) return;
    let previous = null;
    for (const target of targets) {
      if (cancelled) return;
      if (previous && closeBy(previous, target)) {
        // Close to the last target (the mode's cluster distance): turn and flick from here.
        const r = target.element.getBoundingClientRect();
        await Frogbot.faceTowards(r.left + scrollX + r.width / 2, r.top + scrollY + r.height / 2);
        stats.flicksInPlace += 1;
        if (cancelled) return;
        await pause(EXTRA_FLICK_PAUSE_MS, true);
      } else {
        await Frogbot.hopTo(target.element);
        stats.hops += 1;
        if (cancelled) return;
        await pause(200, true);
      }
      if (cancelled) return;
      previous = target;
      const plan = planFigures(target);
      if (!plan.flicks.length) {
        // Nothing to catch exactly (or ?frogbot-fixed targets): the whole block or row.
        await Frogbot.tongueTo(target.element, () => Highlight.mark(target.highlight));
      }
      for (let i = 0; i < plan.flicks.length; i++) {
        if (cancelled) return;
        const flick = plan.flicks[i];
        if (i > 0) await pause(EXTRA_FLICK_PAUSE_MS);
        if (cancelled) return;
        await Frogbot.tongueTo(
          flick.aim,
          () => {
            Highlight.reveal(flick.marks);
            if (i === 0 && plan.fallback) Highlight.mark(target.highlight);
          },
          { quick: i > 0 }
        );
        stats.flicks += 1;
      }
      if (cancelled) return;
      markRead(lastBlockOf(target));
      await pause(400, true);
    }
    markRead(Infinity);
    if (debug) logFacts(facts);
    // With figures caught, the frog delivers the stat card; otherwise it stays at the last
    // target. Highlights stay until Escape.
    if (trade || facts.some((f) => !f.listed && !f.promoted)) await deliverCard();
    // (A run that was cancelled, by Escape or a mode switch, has already said so; a new run may
    // be going.)
    if (!cancelled) window.__frogbotRunning = false;
  }

  // Is this target close enough to the last one to catch without hopping? In the same block (a
  // table or list), or within the mode's cluster distance of it, and in the window already.
  function closeBy(previous, target) {
    const distance = mode.motion.cluster;
    if (!distance || !previous.element.isConnected || !target.element.isConnected) return false;
    const a = previous.element.getBoundingClientRect();
    const b = target.element.getBoundingClientRect();
    if (b.top < 0 || b.bottom > innerHeight || b.left < 0 || b.right > innerWidth || !b.width) return false;
    const blockOf = (el) => el.closest("table, ul, ol, dl");
    const sameBlock = Boolean(blockOf(previous.element)) && blockOf(previous.element) === blockOf(target.element);
    const gap = Math.max(0, b.top - a.bottom, a.top - b.bottom);
    if (!sameBlock && gap > distance) return false;
    // Within the tongue's comfortable reach of the frog's mouth.
    const mouth = Frogbot.mouthPosition();
    const mx = mouth.x - scrollX;
    const my = mouth.y - scrollY;
    const dx = Math.max(b.left - mx, 0, mx - b.right);
    const dy = Math.max(b.top - my, 0, my - b.bottom);
    return Math.hypot(dx, dy) <= distance + 110;
  }

  // ---- Trade Analysis: the chart, the quote's stats and the price history table ----

  const tradeMarks = new Map(); // quote fact id -> its marks on the page
  const revealed = new Set(); // quote fact ids shown
  // Places every stat's marks (hidden), so each catch only has to reveal them.
  function prepareTradeMarks() {
    const specs = trade.marks.filter((m) => m.el.isConnected);
    const prepared = Highlight.prepare(specs.map((m) => ({ ranges: Quote.rangesIn(m.el, m.start, m.end), type: m.type })));
    specs.forEach((m, i) => {
      if (!prepared[i]) return;
      const list = tradeMarks.get(m.fact.id) || [];
      list.push(...prepared[i]);
      tradeMarks.set(m.fact.id, list);
      markIndex.set(figureKey(m.fact.sources[0].blockIndex, m.fact.sources[0].matchStart), list);
    });
  }
  function revealFacts(list) {
    for (const f of list) {
      Highlight.reveal(tradeMarks.get(f.id));
      revealed.add(f.id);
    }
  }
  const tradeFact = (key) => trade.facts.find((f) => f.trade.key === key) || null;
  const elementOf = (f) => {
    const m = trade.marks.find((x) => x.fact === f && x.el.isConnected);
    return m ? m.el : null;
  };

  // Is this element in the window and within the tongue's reach of where the frog sits?
  function inReach(el, reach) {
    const b = el.getBoundingClientRect();
    if (!b.width || b.top < 0 || b.bottom > innerHeight || b.left < 0 || b.right > innerWidth) return false;
    const mouth = Frogbot.mouthPosition();
    const mx = mouth.x - scrollX;
    const my = mouth.y - scrollY;
    const dx = Math.max(b.left - mx, 0, mx - b.right);
    const dy = Math.max(b.top - my, 0, my - b.bottom);
    return Math.hypot(dx, dy) <= reach;
  }

  // Catches figures at an element: a flick from where the frog sits if it's close, else a hop first.
  async function catchAt(el, list, quick, hop = false) {
    if (cancelled || !el || !el.isConnected) return;
    if (!hop && stats.hops + stats.chartHops > 0 && inReach(el, 240)) {
      const r = el.getBoundingClientRect();
      await Frogbot.faceTowards(r.left + scrollX + r.width / 2, r.top + scrollY + r.height / 2);
      stats.flicksInPlace += 1;
    } else {
      await Frogbot.hopTo(el);
      stats.hops += 1;
      if (cancelled) return;
      await pause(150, true);
    }
    if (cancelled) return;
    await Frogbot.tongueTo(el, () => revealFacts(list), { quick });
    stats.flicks += 1;
  }

  async function catchQuote() {
    prepareTradeMarks();
    // 1. The chart ride (step 27): along the line from left to right, landing on its turning
    //    points. Decoration only: nothing is read from the chart, nothing on the card, in the
    //    context lines, the summary or the exports refers to it, and the line's shape is never used
    //    as data. No chart, no ride; reduced motion skips it.
    let rode = false;
    if (quote.chart && quote.chart.el.isConnected) {
      if (reducedMotion()) stats.ride = { kind: "skipped", reason: "reduced motion", landings: [], ms: 0, ripples: [], angles: [], frog: [] };
      else {
        await Frogbot.scrollToShow(quote.chart.el);
        if (cancelled) return;
        const ride = Quote.chartRide(quote.chart);
        const round = (v) => Math.round(v * 10) / 10;
        if (debug) {
          console.log("Frogbot: chart chosen:", quote.chart.choice ? quote.chart.choice.reason : "", quote.chart.choice ? quote.chart.choice.chosen : quote.chart.kind,
            "candidates:", quote.chart.choice ? quote.chart.choice.candidates : []);
          console.log("Frogbot: chart ride:", ride.kind, ride.kind === "path" ? `(fallback: ${ride.reason})` : "(traced)", `${ride.landings.length} landings`);
        }
        stats.ride = {
          kind: ride.kind, reason: ride.reason, landings: ride.landings.map((p) => [round(p.x), round(p.y)]), turning: ride.turning || null,
          line: ride.line ? ride.line.length : 0, chart: quote.chart.choice || null, ms: 0, ripples: [], angles: [], frog: [], finish: null,
        };
        const started = performance.now();
        try {
          await Frogbot.ride(ride.landings, {
            totalMs: (quickHop() ? RIDE_QUICK_MS : RIDE_MS) * rideSlowdown(), rippleMs: RIPPLE_MS * rideSlowdown(), flat: ride.flat, maxHeight: ride.maxHeight,
            onLand: (i, at) => {
              stats.chartHops += 1;
              stats.ride.ripples.push(at.ripple);
              stats.ride.angles.push(Math.round(at.angle * 10) / 10);
              stats.ride.frog.push([round(at.x), round(at.y)]);
            },
          });
        } finally {
          stats.ride.ms = Math.round(performance.now() - started);
        }
        rode = stats.chartHops > 0;
      }
    }
    // 2. The price (with its change): after a ride, a last hop off the end of the line onto it and
    //    a flick; then the day's range and the 52-week range, with tongue flicks; then the other
    //    stats in one quick flick.
    const steps = [[tradeFact("price"), tradeFact("change")], [tradeFact("dayRange") || tradeFact("range24h")], [tradeFact("week52Range")]]
      .map((list) => list.filter((f) => f && tradeMarks.has(f.id)))
      .filter((list) => list.length);
    for (const [i, list] of steps.entries()) {
      if (cancelled) return;
      if (i) await pause(EXTRA_FLICK_PAUSE_MS, true);
      const finish = rode && i === 0 && list[0].trade.key === "price";
      await catchAt(elementOf(list[0]), list, i > 0, finish);
      if (finish && stats.ride) {
        const p = Frogbot.position();
        stats.ride.finish = { key: "price", frog: [Math.round(p.x), Math.round(p.y)] };
      }
    }
    if (cancelled) return;
    const rest = trade.facts.filter((f) => !f.trade.calc && !revealed.has(f.id) && tradeMarks.has(f.id));
    if (rest.length) {
      await pause(EXTRA_FLICK_PAUSE_MS, true);
      await catchAt(elementOf(rest[0]), rest, true);
    }
    stats.statsCaught = revealed.size;
    // 3. The price history table: quick flicks down it, a band of rows at a time (not one per row).
    if (quote.history && !cancelled) await workHistory();
    if (!cancelled) await pause(300, true);
  }

  async function workHistory() {
    const rows = quote.history.rows.map((r) => r.el).filter((el) => el.isConnected);
    if (!rows.length) return;
    const bands = Math.min(5, Math.max(1, Math.ceil(rows.length / 6)));
    const size = Math.ceil(rows.length / bands);
    for (let b = 0; b < bands; b++) {
      if (cancelled) return;
      const band = rows.slice(b * size, (b + 1) * size);
      if (!band.length) break;
      const aim = band[Math.floor(band.length / 2)];
      if (b > 0 && inReach(aim, 200)) {
        const r = aim.getBoundingClientRect();
        await Frogbot.faceTowards(r.left + scrollX + r.width / 2, r.top + scrollY + r.height / 2);
      } else {
        await Frogbot.hopTo(aim);
        stats.hops += 1;
      }
      if (cancelled) return;
      await Frogbot.tongueTo(aim, () => Highlight.pulse(band, { outline: reducedMotion() }), { quick: true });
      stats.historyFlicks += 1;
      await pause(EXTRA_FLICK_PAUSE_MS, true);
    }
  }

  // A calculated figure was clicked: the rows it was worked out from, highlighted on the page (until
  // another one is shown, or Frogbot closes). null clears them.
  let explained = [];
  function explain(f) {
    Highlight.unmark(explained);
    explained = [];
    if (cancelled || !f || !f.trade || !f.trade.calc) return;
    const rows = f.trade.calc.rows.filter((r) => r.isConnected).sort((a, b) => (a.compareDocumentPosition(b) & Node.DOCUMENT_POSITION_FOLLOWING ? -1 : 1));
    if (!rows.length) return;
    for (const r of rows) Highlight.mark(r);
    explained = rows;
    focusOn(rows[0], rows);
  }

  // Recapture (the trader card's button): reads the quote again now, with no frog animation, for
  // pages that update live. Never automatic.
  function recapture() {
    if (cancelled || !trade) return;
    Highlight.unwrap([...tradeMarks.values()].flat());
    for (const f of trade.facts) markIndex.delete(figureKey(f.sources[0].blockIndex, f.sources[0].matchStart));
    tradeMarks.clear();
    revealed.clear();
    Highlight.unmark(explained);
    explained = [];
    quote = Quote.read(quoteOptions);
    capturedAt = new Date();
    trade = Quote.facts(quote, page, {});
    facts = [...trade.facts, ...facts.filter((f) => !f.trade)];
    rulesSummary = Quote.summaryOf(trade.lines);
    prepareTradeMarks();
    revealFacts(trade.facts);
    const wasExpanded = Card.isExpanded();
    Card.show(facts, cardOptions({ hidden: false, recaptured: true }));
    if (wasExpanded) Card.expand({ animate: false, remember: false, focus: false });
    if (perched) Frogbot.placeAt(perchOn(Card.rect()));
    stats.recaptures += 1;
  }

  // What the trader card shows beside the figures.
  const quoteView = () => ({ exchange: quote.exchange, currency: quote.currency, time: quote.time, captured: Quote.capturedText(capturedAt), lines: trade.lines });

  // ---- Coverage marks (the mode's marks.coverage): a check in the margin by each block read ----

  const CHECK_SVG = `<svg viewBox="0 0 12 12" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" focusable="false"><path d="M2.2 6.4l2.4 2.4 5.2-5.4"/></svg>`;
  const readMarks = new Map(); // block index -> { el, block, anchor }
  const markedAnchors = new Set(); // one mark per table row (its cells are blocks of their own)
  let markBlocks = [];

  // The blocks to mark: all of them, or above marks.maxBlocks only those with scored figures.
  function setUpMarks() {
    if (!mode.marks.coverage) return;
    const scored = new Set(scoring.units.filter((u) => (u.score ?? 0) > 0).flatMap((u) => u.blockIndexes || []));
    markBlocks = blocks.length > mode.marks.maxBlocks ? blocks.filter((b) => scored.has(b.index)) : blocks.slice();
    window.addEventListener("resize", placeMarks);
  }

  // The last block a target's figures came from (blocks above it have been read by then).
  const lastBlockOf = (target) => Math.max(-1, ...target.units.flatMap((u) => u.blockIndexes || []));

  // What a block's mark sits beside: its table row (one mark per row), else the block itself.
  const anchorOf = (block) => block.element.closest("tr") || block.element;

  function placeMark(mark) {
    const r = mark.anchor.getBoundingClientRect();
    const box = container.getBoundingClientRect();
    // In the left margin (of the block, or of the main content if that's further left), beside
    // the first line; never off the page.
    const x = Math.max(2, Math.min(r.left, box.left) + scrollX - 18);
    const y = r.top + scrollY + Math.min(r.height, 22) / 2 - 6;
    mark.el.style.translate = `${x}px ${y}px`;
  }

  function placeMarks() {
    for (const mark of readMarks.values()) if (mark.block.element.isConnected) placeMark(mark);
  }

  // Marks every block up to (and including) this block index that hasn't been marked yet.
  function markRead(upTo) {
    if (cancelled || !markBlocks.length) return;
    for (const block of markBlocks) {
      if (block.index > upTo || readMarks.has(block.index) || !block.element.isConnected) continue;
      const anchor = anchorOf(block);
      if (markedAnchors.has(anchor)) continue; // that row is marked already
      const r = block.element.getBoundingClientRect();
      if (!r.width || !r.height) continue; // hidden
      const el = document.createElement("div");
      el.className = "frogbot-read-mark";
      el.setAttribute("data-frogbot", "");
      el.setAttribute("aria-hidden", "true");
      Frogbot.setArt(el, CHECK_SVG);
      const mark = { el, block, anchor };
      readMarks.set(block.index, mark);
      markedAnchors.add(anchor);
      placeMark(mark);
      document.documentElement.appendChild(el);
    }
  }

  // The frog hops to the bottom-right corner, perches on the card's top-left corner and
  // drops the card from its mouth. Both stay put while the page scrolls.
  function perchOn(rect) {
    if (Card.isExpanded()) {
      return { x: Math.max(rect.left - FROG_SIZE / 3, FROG_SIZE / 2 + 4), y: rect.top + FROG_SIZE / 2 + 10 };
    }
    return {
      x: Math.max(rect.left + CARD_PERCH.dx, FROG_SIZE / 2 + 4),
      y: Math.max(rect.top + CARD_PERCH.dy, FROG_SIZE / 2 + 4),
    };
  }

  // The card sits above cookie bars and sticky footers; if it moves, the frog moves with it.
  const onMove = () => perched && Frogbot.placeAt(perchOn(Card.rect()));
  // The card's options. The rules summary first; the AI summary replaces it if (and when) it
  // passes the checker.
  function cardOptions(extra = {}) {
    const summary = ai.phase === "done" && ai.summary ? ai.summary : rulesSummary;
    return {
      hidden: true, onClose: () => Frogbot.remove(), onJump: jumpTo, onJumpNumber: jumpToNumber, summary, ai: { ...ai }, onGetAI: getAI, page, onMove, coverage: cover,
      mode, modes: Modes.list(), onMode: switchMode, suggestion, analysis, offerAnalysis, onExplainFacts: explainFacts,
      ...(trade ? { quote: quoteView(), onExplain: explain, onRecapture: recapture } : {}),
      ...extra,
    };
  }

  async function deliverCard() {
    if (cancelled) return;
    if (debug && rulesSummary) console.log("Frogbot: summary\n" + Summary.plainText(rulesSummary));
    Card.show(facts, cardOptions());
    if (mode.result.view === "expanded") {
      // Straight to the expanded view (not remembered as the preferred view: that's Reader's
      // choice), then the frog hops onto its edge.
      await Card.expand({ animate: !reducedMotion() && !quickHop(), remember: false, focus: true });
      await Card.reveal({ animate: false });
      if (cancelled) return;
      const spot = perchOn(Card.rect());
      await Frogbot.hopToFixed(spot);
      if (cancelled) return;
      await Frogbot.faceTowards(spot.x, spot.y + FROG_SIZE);
      if (cancelled) return;
      perched = true;
      onMove();
      return;
    }
    if (quickHop()) {
      // The card straight away (modes that end on the card always do, whatever view was used
      // last); then the frog hops onto it.
      await Card.reveal({ animate: false });
      if (cancelled) return;
      const spot = perchOn(Card.rect());
      await Frogbot.hopToFixed(spot);
      if (cancelled) return;
      await Frogbot.faceTowards(spot.x, spot.y + FROG_SIZE); // face down onto the results
      if (cancelled) return;
      perched = true;
      onMove();
      return;
    }
    const perch = perchOn(Card.rect());
    await Frogbot.hopToFixed(perch);
    if (cancelled) return;
    await Frogbot.faceTowards(perch.x, perch.y + FROG_SIZE); // face down onto the card
    if (cancelled) return;
    await Card.reveal({ origin: Frogbot.mouthPosition(), animate: !reducedMotion() });
    perched = true;
    // Modes that end on the card (Reader) always end there, even if the expanded view was used
    // last; it still opens from the card.
  }

  // ---- The on-device AI summary ----

  // Its progress, shown on the card: phase "none", "writing", "downloadable", "downloading" or
  // "done" (with the accepted summary).
  const ai = { phase: "none", progress: 0, summary: null };
  const aiAbort = new AbortController();
  let perched = false;

  function setAI(update) {
    Object.assign(ai, update);
    if (cancelled || !Card.isShowing()) return;
    Card.updateAI({ ...ai });
    // The card grows or shrinks from the bottom; keep the frog on its corner.
    if (perched) Frogbot.placeAt(perchOn(Card.rect()));
  }

  // Starts as soon as the targets are picked, so the summary is usually ready when the card drops.
  async function startAI() {
    if (!rulesSummary) return; // nothing on the card to summarise
    const state = await AI.availability();
    if (debug) console.log(`Frogbot: on-device AI is ${state}`);
    if (cancelled) return;
    if (state === "available") writeAI(false);
    else if (state === "downloadable") setAI({ phase: "downloadable" });
    else if (state === "downloading") writeAI(true);
  }

  // The card's "Get AI summaries" button. Runs inside the click, which is the user activation
  // the browser needs to download the model.
  function getAI() {
    if (ai.phase !== "downloadable") return;
    writeAI(true);
  }

  function writeAI(download) {
    setAI({ phase: download ? "downloading" : "writing", progress: 0 });
    AI.generate({
      sources,
      facts: trade ? facts.filter((f) => !(f.trade && f.trade.key === "target")) : facts,
      // Trade Analysis: no advice or prediction wording, and calculated figures only from Frogbot's
      // own calculator.
      check: trade ? { wording: Quote.wordingProblem, calculated: Quote.isCalculated } : undefined,
      context: trade ? AI.TRADE_CONTEXT : undefined,
      signal: aiAbort.signal,
      onProgress: download ? (fraction) => setAI({ phase: fraction < 1 ? "downloading" : "writing", progress: fraction }) : undefined,
    }).then((result) => {
      if (cancelled) return;
      if (result.status === "accepted") {
        if (debug) console.log("Frogbot: AI summary accepted\n" + Summary.plainText(result.summary), result.checked.dropped);
        setAI({ phase: "done", summary: result.summary });
      } else {
        if (debug) console.log(`Frogbot: AI summary not used (${result.status}${result.reason ? `: ${result.reason}` : ""})`, result.checked || "");
        setAI({ phase: "none" });
      }
    });
  }

  // A row on the card was clicked: scroll one of the fact's sources to the middle of the
  // window and pulse its figure, with the frog turning to look. If its marks have gone (the
  // site re-rendered), outline the block it came from instead.
  function jumpTo(fact, index) {
    if (cancelled) return;
    const found = targetOf(fact, index);
    if (found) focusOn(found.target, found.marks);
  }
  // Where a fact's figure is on the page: { target, marks }, or null.
  function targetOf(fact, index) {
    const source = fact.sources[index] || fact.sources[0];
    if (!source) return null;
    const key = figureKey(source.blockIndex, source.matchStart);
    const marks = (markIndex.get(key) || []).filter((m) => m.isConnected);
    let target = marks[0];
    if (!target) {
      // A source the frog never highlighted (a listed figure, or another place the same figure
      // was listed) is highlighted when first asked for. Marks that existed and are gone (the
      // site re-rendered) get the block outlined instead.
      const entry = !markIndex.has(key) && cover.numbers.find((x) => x.key === key);
      if (entry) return numberTarget(entry);
      const block = blocks[source.blockIndex];
      target = block && block.element.isConnected ? block.element : null;
      if (debug) console.log(`Frogbot: the highlight for ${fact.label} ${fact.display} has gone; outlining its block instead`, target);
      if (!target) return null;
    }
    return { target, marks };
  }

  // A calculated figure (Analyst's analysis): the figures it was worked out from, all highlighted
  // on the page together, the first in view.
  function explainFacts(ids) {
    if (cancelled || !ids) return;
    const targets = [];
    const marks = [];
    for (const id of ids) {
      const fact = facts.find((f) => f.id === id);
      if (!fact) continue;
      const found = targetOf(fact, 0);
      if (!found) continue;
      targets.push(found.target);
      marks.push(...found.marks);
    }
    if (!targets.length) return;
    targets.sort((a, b) => (a === b ? 0 : a.compareDocumentPosition(b) & Node.DOCUMENT_POSITION_FOLLOWING ? -1 : 1));
    focusOn(targets[0], marks.length ? marks : targets);
  }

  // A number the facts didn't catch ("Other numbers on this page"): highlighted when first
  // asked for (the marks go with everything else on Escape), then jumped to like a fact.
  function jumpToNumber(entry) {
    if (cancelled || !entry) return;
    const found = numberTarget(entry);
    if (found) focusOn(found.target, found.marks);
  }
  function numberTarget(entry) {
    let marks = (markIndex.get(entry.key) || []).filter((m) => m.isConnected);
    if (!marks.length) {
      const where = locate(entry.unit, entry.n);
      const els = where ? Highlight.markNumber(where.block, where) : null;
      if (els && els.length) {
        markIndex.set(entry.key, els);
        marks = els;
      }
    }
    let target = marks[0];
    if (!target) {
      const block = blocks[entry.blockIndex];
      target = block && block.element.isConnected ? block.element : null;
      if (!target) return null;
    }
    return { target, marks };
  }

  // Scrolls a figure (or its block) to the middle of the window and pulses it, the frog looking on.
  function focusOn(target, marks) {
    // scrollIntoView also scrolls any inner container the figure sits in.
    target.scrollIntoView({ behavior: reducedMotion() ? "auto" : "smooth", block: "center", inline: "nearest" });
    Highlight.endPulses(); // one figure at a time
    Highlight.pulse(marks.length ? marks : [target], { outline: reducedMotion() || !marks.length });
    const r = target.getBoundingClientRect();
    Frogbot.faceTowards(r.left + r.width / 2, innerHeight / 2).catch(() => {});
  }

  // ---- Switching modes (the card's mode menu) ----

  // Cleans up this run completely (frog, highlights, card, marks) and runs again on this page in
  // the new mode, which also becomes the remembered one.
  function switchMode(id) {
    if (!Modes.exists(id)) return;
    Modes.choose(id, location.href).catch(() => {});
    Frogbot.remove();
    window.__frogbotMode = id;
    window.FrogbotRun();
  }

  // Debug only: the fact records built from this run's targets.
  function logFacts(list) {
    console.table(
      list.map((f) => ({
        label: f.label,
        display: f.display,
        role: f.role,
        period: f.period ? `${f.period.text} (${f.periodSource})` : `none`,
        labelConfidence: f.labelConfidence,
        periodConfidence: f.periodConfidence || "none",
        showOnCard: f.showOnCard,
        direction: f.direction ? `${f.direction} (${f.directionSource})` : "none",
        sentiment: f.sentiment || "none",
        vsEstimate: f.vsEstimate || "none",
        sources: f.sources.length,
      }))
    );
    console.log(`Frogbot: ${list.length} facts`);
  }

  function onKeyDown(event) {
    // Escape: first back from the expanded view to the card, then closes Frogbot.
    if (event.key === "Escape" && !Card.escape()) Frogbot.remove();
  }

  if (debug) console.log("Frogbot here");

  const started = performance.now();
  const container = Extract.findMainContainer();
  const blocks = Extract.getBlocks(container);
  const extractMs = performance.now() - started;

  const scoring = scoreAndPick(blocks);
  let targets = fixedTargets() || scoring.targets;
  // What the run did, for checks: hops, flicks, and targets caught without hopping (and in Trade
  // Analysis, its hops along the chart, the stats caught and the flicks down the history table).
  const stats = { mode: mode.id, targets: targets.length, hops: 0, flicks: 0, flicksInPlace: 0, chartHops: 0, ride: null, statsCaught: 0, historyFlicks: 0, recaptures: 0, quoteWaitMs: quoteWaited || 0 };
  window.__frogbotStats = stats;
  // One record per caught figure, the data behind the stat card (milestone 2).
  // The page's own title, structured data and dates give the facts' company, ticker and dates.
  const info = Extract.pageInfo();
  let facts = Facts.buildFacts([...targets, ...(scoring.listed || [])], blocks, { page: info });
  const page = { ...Facts.pageIdentity({ ...info, texts: blocks.map((b) => b.text) }), publishedDate: info.publishedDate, title: info.headline || info.title };

  // Trade Analysis (the mode's quote): the quote's stats, price history table and chart, read from
  // the page (content/quote.js). In the text, the frog only catches the mode's sections (market
  // figures and quote boards), never the quote's own stats or history table again.
  const quoteOptions = mode.quote ? { history: mode.quote.history !== false, chart: mode.quote.chart !== false } : null;
  let quote = mode.quote && Quote ? Quote.read(quoteOptions) : null;
  let capturedAt = new Date();
  let trade = null; // { facts, marks, lines, history } (Quote.facts)
  const blockElement = (i) => (blocks[i] ? blocks[i].element : null);
  if (quote) {
    // The card names the quote: from the page's own details, else its title or heading.
    if (!page.ticker && quote.identity.ticker) page.ticker = quote.identity.ticker;
    if (!page.company && quote.identity.company) page.company = quote.identity.company;
    const only = mode.catch.only;
    const wanted = new Set(facts.filter((f) => !only || only.includes(Facts.viewSection(f))).flatMap((f) => f.sources.map((s) => s.blockIndex)));
    const keep = (t) => !quote.covers(t.element) && t.units.some((u) => (u.blockIndexes || []).some((i) => wanted.has(i)));
    const others = targets.filter((t) => !keep(t)).map((t) => ({ ...t, listed: true }));
    targets = targets.filter(keep);
    facts = Facts.buildFacts([...targets, ...others, ...(scoring.listed || [])], blocks, { page: info }).filter((f) => !quote.covers(blockElement(f.blockIndex)));
    trade = Quote.facts(quote, page, {});
    facts = [...trade.facts, ...facts];
    stats.targets = targets.length;
    if (debug) console.log("Frogbot: the quote", quote, trade);
  }
  // Every number found in the extracted content, and which of them the facts caught (in Trade
  // Analysis, the quote's own stats and table count as caught).
  const cover = Facts.coverage(scoring.units, facts);
  if (quote) {
    for (const x of cover.numbers) if (!x.factId && quote.covers(blockElement(x.blockIndex))) x.factId = "quote";
    cover.others = cover.numbers.filter((x) => !x.factId);
  }
  // Tests (test mode, never the extension) read the run's fact records.
  if (testHooks()) window.__frogbotFacts = facts;
  // What kind of page this is, and a better mode for it if one exists (never switched to
  // automatically; the card offers it). Suggestions can be turned off on the options page.
  const pageType = Extract.detectPageType({ blocks, info, identity: page });
  const suggested = window.__frogbotSuggest === false ? null : Modes.suggestionFor(pageType.type, mode.id);
  const suggestion = suggested ? { mode: suggested, pageType: pageType.type, typeName: Modes.PAGE_TYPE_NAMES[pageType.type] || pageType.type } : null;
  stats.pageType = pageType.type;
  // Analyst's analysis sections (content/analysis.js), worked out only from the page's figures;
  // and in Reader, whether Analyst would add any (the card then offers it, if suggestions are on).
  const analysis = mode.result.analysis && Analysis ? Analysis.analyse(facts) : null;
  const offerAnalysis =
    mode.offerAnalysis && Analysis && window.__frogbotSuggest !== false && Modes.exists(mode.offerAnalysis) && Analysis.addsSections(facts) ? { mode: Modes.get(mode.offerAnalysis) } : null;
  stats.analysis = analysis ? analysis.sections : null;
  stats.offerAnalysis = Boolean(offerAnalysis);
  if (debug) console.log(`Frogbot: ${mode.name} mode; this looks like a ${pageType.type} page`, pageType.signals);
  // The rules summary, and the sentences and rows the AI summary is written from (page order). In
  // Trade Analysis, the summary is its context lines, and the AI also reads the quote's stat lines.
  let rulesSummary = trade ? Quote.summaryOf(trade.lines) : Summary.rulesSummary(facts);
  // (Not reconciliation table rows: their figures stay out of the summary.)
  const sources = [
    ...(trade ? Quote.sourceLines(trade.facts) : []),
    ...targets
      .flatMap((t) => t.units)
      .filter((u) => !u.tableReconciliation)
      .sort((a, b) => (a.order ?? 0) - (b.order ?? 0))
      .map((u) => u.text),
  ];

  Frogbot.show(startPosition(container, blocks));
  setUpMarks();
  if (debug) showDebug(container, blocks, extractMs, scoring);

  document.addEventListener("keydown", onKeyDown, true);
  // Runs on any remove(), so nothing outlives the frog. Debug boxes are
  // data-frogbot elements, so remove() clears them along with the frog.
  Frogbot.onRemove(() => {
    cancelled = true;
    window.__frogbotRunning = false;
    document.removeEventListener("keydown", onKeyDown, true);
    window.removeEventListener("resize", placeMarks);
    readMarks.clear(); // their elements are data-frogbot ones: remove() takes them away
    markedAnchors.clear();
    Highlight.clearAll();
    aiAbort.abort(); // stops the AI summary; its summarizer is destroyed either way
    Card.hide();
  });

  startAI().catch((error) => {
    if (debug) console.log("Frogbot: AI summary not used", error);
  });

  run(targets).catch((error) => {
    if (!cancelled) window.__frogbotRunning = false;
    // Removing the frog mid-animation rejects with AbortError; that's expected.
    // A genuine crash still logs (the only console output outside debug mode).
    if (!cancelled && error.name !== "AbortError") console.error("Frogbot:", error);
  });
};
window.FrogbotRun();
