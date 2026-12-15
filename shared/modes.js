// Frogbot's modes (step 25): one definition per mode, read by every part that behaves differently
// (the release, the scoring, the frog's movement, the results view and the exports), so nothing
// checks a mode's name. Plain script: the popup, options and demo pages load it with a <script>
// tag, the service worker with importScripts(), and shared/release.js injects it into the page
// first. Defines globalThis.FrogbotModes.
//
// A mode:
//   id, name, description   the popup's button and the one line of grey text under it
//   icon                    an outline icon (20x20, stroke currentColor), in the geometric style
//   catch                   what to catch: maxTargets, wordsPerTarget (one target per so many words,
//                           up to maxTargets), maxRowsPerTable, listingScore (the score a figure
//                           the frog didn't hop to needs to be listed) and groups (the expanded
//                           view's sections that matter, in order; null for all)
//   motion                  the frog: pace (how much faster than the full show: 1 is today's
//                           speed; Quick hop and reduced motion still override it) and cluster
//                           (targets within this many px of the last, or in the same block, are
//                           caught with tongue flicks from where the frog sits; 0 to always hop)
//   marks                   coverage: a check in the margin beside each block read (maxBlocks:
//                           above this many, only the blocks with scored figures)
//                           catch.only: the expanded view's sections whose figures in the text
//                           the frog catches (null for all)
//   result                  the view the run ends on ("card", "expanded" or "trader"), whether
//                           "Show all numbers" starts on, the export listed first, and
//                           sectionTitles (the expanded view's section names, where they differ),
//                           and analysis (true: the expanded view and the exports add the analysis
//                           sections of content/analysis.js: comparison, margins, segments...)
//   offerAnalysis           a mode to offer at the bottom of the card when it would add analysis
//                           sections on this page ("Switch to Analyst"); suggestions setting applies
//   quote                   reading quote pages (content/quote.js): stats, the price history table
//                           and the chart the frog hops along; null for modes that don't
//   suggestFor              page types (see FrogbotExtract.detectPageType) this mode suits better
//                           than the others: the card suggests it there. Only modes that exist
//                           are ever suggested.
//   suggestElsewhere        page types this mode doesn't suit, and the mode to suggest there
//                           ({ release: "reader" }); checked before suggestFor
//
// Filings and Economy come later; they aren't defined (or shown) until built.
(() => {
  if (globalThis.FrogbotModes) return;

  const ICONS = {
    // An open book.
    reader: `<svg viewBox="0 0 20 20" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true" focusable="false"><path d="M2.5 5.2c2.6-1.1 5.1-1 7.5.6 2.4-1.6 4.9-1.7 7.5-.6v10c-2.6-1.1-5.1-1-7.5.6-2.4-1.6-4.9-1.7-7.5-.6z"/><path d="M10 5.8v10"/></svg>`,
    // Bars under a magnifying glass.
    analyst: `<svg viewBox="0 0 20 20" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true" focusable="false"><path d="M3 16.5h6"/><path d="M4 16.5v-4"/><path d="M7 16.5v-7"/><circle cx="12.5" cy="7.5" r="4"/><path d="M15.4 10.4l2.6 2.6"/></svg>`,
    // A price line on a pair of axes.
    trade: `<svg viewBox="0 0 20 20" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true" focusable="false"><path d="M3 3v14h14"/><path d="M5.5 13.5l3.2-4 2.8 2.3 5-6.3"/><circle cx="16.5" cy="5.5" r="0.6"/></svg>`,
  };

  const READER = {
    id: "reader",
    name: "Reader",
    description: "Headline figures and a quick summary.",
    icon: ICONS.reader,
    // Today's values, exactly (score.js's defaults).
    catch: { maxTargets: 12, wordsPerTarget: 100, maxRowsPerTable: 4, listingScore: 3, groups: null },
    motion: { pace: 1, cluster: 0 },
    marks: { coverage: false, maxBlocks: 150 },
    result: { view: "card", showAllNumbers: false, exportFirst: null },
    quote: null,
    suggestFor: [],
    offerAnalysis: "analyst",
  };

  const ANALYST = {
    id: "analyst",
    name: "Analyst",
    description: "Every figure on the page, organised for research.",
    icon: ICONS.analyst,
    catch: { maxTargets: 20, wordsPerTarget: 60, maxRowsPerTable: 6, listingScore: 3, groups: null },
    // Brisker than the full show (Quick hop is 6x): hops, flicks and pauses at half the time.
    motion: { pace: 2, cluster: 150 },
    marks: { coverage: true, maxBlocks: 150 },
    result: { view: "expanded", showAllNumbers: true, exportFirst: "copy-notes", analysis: true },
    quote: null,
    suggestFor: [],
  };

  // Trade Analysis (step 26): quote pages of stocks, ETFs and crypto. Reads only what's written on
  // the page: no live data, no network, nothing read from chart images, no predictions or advice.
  const TRADE = {
    id: "trade",
    name: "Trade Analysis",
    description: "Price, ranges and trends for stocks, ETFs and crypto.",
    icon: ICONS.trade,
    // In the text, only market figures (share prices, index moves, valuations) and quote boards.
    catch: {
      maxTargets: 8, wordsPerTarget: 100, maxRowsPerTable: 4, listingScore: 3,
      groups: ["quote", "ranges", "valuation", "history", "market", "quotes"],
      only: ["market", "quotes"],
    },
    motion: { pace: 1.5, cluster: 150 },
    marks: { coverage: false, maxBlocks: 150 },
    result: { view: "trader", showAllNumbers: false, exportFirst: null, sectionTitles: { market: "Market figures in the text" } },
    quote: { stats: true, history: true, chart: true },
    suggestFor: ["quote"],
    suggestElsewhere: { release: "reader", news: "reader" },
  };

  const modes = [READER, ANALYST, TRADE];
  const DEFAULT = READER.id;
  const MAX_SITES = 200;

  const get = (id) => modes.find((m) => m.id === id) || READER;
  const exists = (id) => modes.some((m) => m.id === id);

  // The page types' names, for the suggestion line ("This looks like a quote page").
  const PAGE_TYPE_NAMES = { quote: "quote", release: "results release", news: "news", filing: "filing", other: "" };

  // A better mode for this page type than the current one, or null. Only modes that exist: the
  // one the current mode names for pages it doesn't suit, else one that suits this type.
  function suggestionFor(pageType, currentId) {
    if (!pageType || pageType === "other") return null;
    const current = modes.find((m) => m.id === currentId);
    const away = current && current.suggestElsewhere ? current.suggestElsewhere[pageType] : null;
    if (away && away !== currentId && exists(away)) return get(away);
    return modes.find((m) => m.id !== currentId && (m.suggestFor || []).includes(pageType)) || null;
  }

  // A site's name for per-site memory: the hostname, without "www.".
  const siteOf = (url) => {
    try {
      const u = new URL(url);
      return (u.hostname || u.host || "").replace(/^www\./, "") || null;
    } catch {
      return null;
    }
  };

  // The stored settings modes use (chrome.storage.local).
  const SETTINGS = { mode: null, defaultMode: DEFAULT, modePerSite: false, siteModes: {}, suggestModes: true };

  // The mode for a page: with per-site memory on, the site's remembered mode or else the default
  // mode; otherwise the last mode chosen (in the popup or on the card), else the default mode.
  function resolve(settings, url) {
    const s = { ...SETTINGS, ...(settings || {}) };
    const fallback = exists(s.defaultMode) ? s.defaultMode : DEFAULT;
    if (s.modePerSite) {
      const site = siteOf(url);
      const remembered = site && s.siteModes ? s.siteModes[site] : null;
      return exists(remembered) ? remembered : fallback;
    }
    return exists(s.mode) ? s.mode : fallback;
  }

  // The per-site map with this site set to this mode, most recent last, capped at MAX_SITES.
  function rememberSite(map, site, id) {
    const entries = Object.entries(map || {}).filter(([key]) => key !== site);
    entries.push([site, id]);
    return Object.fromEntries(entries.slice(-MAX_SITES));
  }

  // A mode was chosen (popup, or the card's mode menu) for a page: remember it, and for that site
  // too if per-site memory is on. Needs chrome.storage; resolves to the stored values (or null).
  async function choose(id, url) {
    if (!exists(id)) return null;
    const store = globalThis.chrome && chrome.storage && chrome.storage.local;
    if (!store) return null;
    const s = await store.get(SETTINGS);
    const update = { mode: id };
    const site = siteOf(url);
    if (s.modePerSite && site) update.siteModes = rememberSite(s.siteModes, site, id);
    await store.set(update);
    return update;
  }

  // Adds a mode (for checks: a stand-in for a mode that isn't built yet). Replaces one with the same id.
  function register(definition) {
    const base = get(definition.base || DEFAULT);
    const mode = { suggestElsewhere: null, ...base, ...definition, catch: { ...base.catch, ...(definition.catch || {}) }, motion: { ...base.motion, ...(definition.motion || {}) },
      marks: { ...base.marks, ...(definition.marks || {}) }, result: { ...base.result, ...(definition.result || {}) } };
    const i = modes.findIndex((m) => m.id === mode.id);
    if (i >= 0) modes[i] = mode;
    else modes.push(mode);
    return mode;
  }

  globalThis.FrogbotModes = {
    DEFAULT,
    MAX_SITES,
    SETTINGS,
    PAGE_TYPE_NAMES,
    list: () => modes.slice(),
    get,
    exists,
    resolve,
    siteOf,
    rememberSite,
    choose,
    suggestionFor,
    register,
  };
})();
