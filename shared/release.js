// Frogbot: "release the frog" on a tab, shared by the popup's button, the keyboard shortcut
// (background.js) and the built-in demo page, so they all run the same files in the same order.
// Defines globalThis.FrogbotRelease. Plain script: the popup loads it with a <script> tag and the
// service worker with importScripts(), each after shared/modes.js.
(() => {
  if (globalThis.FrogbotRelease) return;
  const Modes = globalThis.FrogbotModes;

  // The content scripts, in order. main.js runs the frog; the others define the globals it uses
  // (and skip themselves if already defined, so releasing again only re-runs main.js). The mode
  // definitions come first: every part that behaves differently by mode reads them.
  const FILES = [
    "shared/modes.js",
    "content/frog.js",
    "content/highlight.js",
    "content/extract.js",
    "content/score.js",
    "content/facts.js",
    "content/summary.js",
    "content/ai-summary.js",
    "content/quote.js",
    "content/xlsx.js",
    "content/analysis.js",
    "content/expanded.js",
    "content/trader.js",
    "content/card.js",
    "content/main.js",
  ];
  const CSS = ["content/frogbot.css"];

  // The stored settings: "Show what Frogbot reads" (options page), "Use on-device AI" and "Frog
  // speed" (popup: "full" for the full show, "quick" for a quick hop), and the modes' settings
  // (the chosen mode, the default mode, per-site memory and suggestions; see shared/modes.js).
  const DEFAULTS = { debug: false, useAI: true, speed: "full", ...Modes.SETTINGS };
  const settings = () => chrome.storage.local.get(DEFAULTS);

  // What a run on this address needs to know, as the window.__frogbot* flags main.js reads.
  // mode: a mode's id to use instead of the remembered one.
  async function flags(url, mode = null) {
    const s = await settings();
    return {
      __frogbotDebug: s.debug,
      __frogbotUseAI: s.useAI,
      __frogbotSpeed: s.speed,
      __frogbotMode: mode && Modes.exists(mode) ? mode : Modes.resolve(s, url),
      __frogbotSuggest: s.suggestModes !== false,
    };
  }

  // Is the tab showing a PDF? Its address ends in .pdf, or its document is one (a PDF served
  // from an address without .pdf). Frogbot can't read PDFs yet.
  async function isPdf(tabId) {
    try {
      const tab = await chrome.tabs.get(tabId);
      if (tab.url && /\.pdf$/i.test(new URL(tab.url).pathname)) return true;
    } catch {
      // No address to go on (or no access to it): ask the document below.
    }
    try {
      const [result] = await chrome.scripting.executeScript({ target: { tabId }, func: () => document.contentType });
      return Boolean(result && result.result === "application/pdf");
    } catch {
      return false;
    }
  }

  // Injects Frogbot into a tab. Resolves to { ok: true }, { ok: false, reason: "pdf" } for a
  // PDF, or { ok: false, error }: pages Frogbot can't run on (the browser's own pages, the web
  // store, file:// without access, other extensions' pages) reject the injection. mode: a mode's
  // id for this run; by default the remembered one (for this site, with per-site memory on).
  async function release(tabId, mode = null) {
    if (await isPdf(tabId)) return { ok: false, reason: "pdf" };
    let url = "";
    try {
      url = (await chrome.tabs.get(tabId)).url || "";
    } catch {
      // No address (or no access to it): the remembered mode, not a site's.
    }
    try {
      const values = await flags(url, mode);
      const target = { tabId };
      // Same (isolated) world as the content scripts, so main.js can read the flags.
      await chrome.scripting.executeScript({
        target,
        func: (set) => Object.assign(window, set),
        args: [values],
      });
      await chrome.scripting.insertCSS({ target, files: CSS });
      await chrome.scripting.executeScript({ target, files: FILES });
      return { ok: true };
    } catch (error) {
      // Frogbot's own demo page can't be injected into (it's an extension page), but runs
      // Frogbot itself when asked.
      if (await askDemo(tabId, mode)) return { ok: true };
      // The popup says so; the shortcut does nothing on such a page.
      return { ok: false, error };
    }
  }

  // Asks a demo page in that tab to release the frog; true if one did.
  async function askDemo(tabId, mode) {
    try {
      const reply = await chrome.runtime.sendMessage({ type: "frogbot-release", tabId, mode });
      return Boolean(reply && reply.ok);
    } catch {
      return false; // no extension page listening
    }
  }

  globalThis.FrogbotRelease = { FILES, CSS, DEFAULTS, settings, flags, release };
})();
