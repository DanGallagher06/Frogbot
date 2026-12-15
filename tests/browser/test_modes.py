"""Modes (step 25): the mode definitions, Analyst mode, switching after a run, page types and
suggestions, and the popup's switcher, options and per-site memory in the installed extension.

    python tests/browser/test_modes.py

In the page (Edge, the content scripts injected as a release does, the mode set by
window.__frogbotMode):
- page types: detectPageType on every committed test page, the demo page and the saved copies
  (corpus and others; skipped when missing), against the expected type, reported per page;
- Analyst: more targets than Reader (up to 20), targets close together caught with tongue flicks
  without hopping, coverage marks in the margin (layout unchanged; only scored blocks on pages with
  more than 150 blocks; removed on Escape and on a rerun), the run ending on the expanded view with
  "Show all numbers" on and Copy as notes first, the mode in the notes and the PDF brief, Escape and
  ×, brisker than Reader, Quick hop and reduced motion;
- the header mode menu: open, keyboard, Escape closing just the menu, and picking a mode cleaning
  up the run fully and running again in that mode (card and expanded view), the page restored
  exactly afterwards;
- suggestions: none with today's modes; with a stand-in mode, the line and its one-click rerun;
  none when suggestions are turned off.

In the installed extension (Chrome for Testing, as test_extension.py): the popup's switcher (click
and arrow keys, focus, description), the remembered mode, the shortcut using it, the card's mode
menu remembering its choice, per-site memory on and off and clearing it, the 200-site cap, and
the options page's default mode and suggestion setting.

Screenshots go to test-pages/local/screens/step25/.
"""

import json
import shutil
import urllib.parse
import tempfile
import time

from selenium.webdriver.common.action_chains import ActionChains
from selenium.webdriver.common.keys import Keys

from common import (JS, LOCAL, MODES_JS, PAGES, ROOT, SCREENS, add_css, available, finish, get, make_driver, media,
                    open_page, report, skip, url, wait_for)

OUT = SCREENS / "step25"
CARD = "document.querySelector('.frogbot-card-host').shadowRoot"
DONE = "window.__frogbotRunning === false"
STATE = """return { frog: document.querySelectorAll('.frogbot-frog').length, marks: document.querySelectorAll('mark.frogbot-num-on').length,
  hl: document.querySelectorAll('mark').length, read: document.querySelectorAll('.frogbot-read-mark').length,
  card: !!document.querySelector('.frogbot-card-host'), any: document.querySelectorAll('[data-frogbot]').length }"""
VIEW = f"""const r = document.querySelector('.frogbot-card-host') && {CARD};
  if (!r) return null;
  const panel = r.querySelector('.panel'), card = r.querySelector('.card');
  return {{ expanded: FrogbotCard.isExpanded(), panel: !!panel && !panel.hidden, card: !!card && getComputedStyle(card).display !== 'none',
    pick: [...r.querySelectorAll('.mode-pick')].filter(b => b.offsetParent).map(b => b.textContent),
    suggest: (r.querySelector('.card .suggest:not(.offer-analysis)') || {{}}).textContent || null,
    numbersChip: (r.querySelector('.chip[data-chip=numbers]') || {{ getAttribute: () => null }}).getAttribute('aria-pressed'),
    exports: [...r.querySelectorAll('.panel .menu button')].map(b => b.textContent) }}"""

# Expected page types: (name, file URI or None when missing, expected).
DEMO = (ROOT / "pages" / "demo.html").as_uri()
CORPUS = LOCAL / "corpus"
TYPE_PAGES = [
    ("test page: earnings-sample", (ROOT / "test-pages" / "earnings-sample.html"), "release"),
    ("test page: captions-and-collapsed", (ROOT / "test-pages" / "captions-and-collapsed.html"), "news"),
    ("test page: mapping", (ROOT / "test-pages" / "mapping.html"), "release"),
    ("test page: tables", (ROOT / "test-pages" / "tables.html"), "release"),
    ("test page: news", (ROOT / "test-pages" / "news.html"), "news"),
    ("test page: quote", (ROOT / "test-pages" / "quote.html"), "quote"),
    ("test page: crypto", (ROOT / "test-pages" / "crypto.html"), "quote"),
    ("demo page", (ROOT / "pages" / "demo.html"), "release"),
    ("corpus: Microsoft", CORPUS / "microsoft-fy27-q1-press-release.html", "release"),
    ("corpus: Coca-Cola", CORPUS / "coca-cola-q3-2026-results.html", "release"),
    ("corpus: Tesco", CORPUS / "tesco-interim-results-2026-27.html", "release"),
    ("corpus: SAP", CORPUS / "Recent Results _ SAP Investor Relations.html", "release"),
    ("corpus: Nvidia (SEC EX-99.1)", CORPUS / "SEC.html", "release"),
    ("corpus: Tesla", CORPUS / "Tesla Third Quarter 2026 Production, Deliveries & Deployments _ Tesla Investor Relations.html", "release"),
    ("corpus: CNBC", CORPUS / "cnbc-stock-market-live-2026-11-17.html", "news"),
    ("corpus: Guardian", CORPUS / "guardian-anthropic-ipo.html", "news"),
    ("corpus: Yahoo", CORPUS / "yahoo-finance-markets.html", "quote"),
    ("corpus: Yahoo META historical data", CORPUS / "Meta Platforms, Inc. (META) Stock Historical Prices & Data - Yahoo Finance.html", "quote"),
    ("corpus: Yahoo META quote (HTML only)", CORPUS / "Meta Platforms, Inc. (META) Stock Price, News, Quote & History - Yahoo Finance.html", "quote"),
    ("corpus: Google Finance META", CORPUS / "META $649.34 (▼ 0.28%) Meta Platforms Inc - Google Finance.html", "quote"),
    ("corpus: Google Finance SPY", CORPUS / "State Street SPDR S&P 500 ETF Trust (SPY_ NYSEARCA) ETF Price & News - Google Finance.html", "quote"),
    ("corpus: CoinMarketCap BTC", CORPUS / "Bitcoin price today, BTC to USD live price, marketcap and chart _ CoinMarketCap.html", "quote"),
    ("corpus: MarketWatch", CORPUS / "The S&P 500 is testing a key technical floor. Is it time to buy, or brace for a bear market_ - MarketWatch.html", "news"),
    ("corpus: OneFootball", CORPUS / "onefootball-portugal-wales.html", "news"),
    ("saved: Forbes on Anthropic", LOCAL / "forbes-anthropic.html", "news"),
    ("saved: Forbes earnings week", LOCAL / "Alphabet, Microsoft And Amazon Lead The Busiest Week Of Earnings Season.html", "news"),
    ("saved: Nvidia Wikipedia", LOCAL / "Nvidia - Wikipedia.html", "other"),
    ("saved: Apple Wikipedia", LOCAL / "Apple Inc. - Wikipedia.html", "other"),
]
DETECT = MODES_JS + "\n" + "\n".join((ROOT / "content" / f"{n}.js").read_text(encoding="utf-8") for n in ("extract", "score", "facts")) + r"""
const blocks = FrogbotExtract.getBlocks(FrogbotExtract.findMainContainer());
const info = FrogbotExtract.pageInfo();
const identity = FrogbotFacts.pageIdentity({ ...info, texts: blocks.map(b => b.text) });
return FrogbotExtract.detectPageType({ blocks, info, identity });
"""


# Made-up EDGAR documents: a quarterly report's cover (a filing) and an earnings release filed as
# Exhibit 99.1 (a release), each in EDGAR's <document><type> wrapper.
FILING_FIXTURES = [
    ("fixture: 10-Q cover in EDGAR's wrapper", "filing", """<html><head><title>pond-20260930</title></head><body><document><type>10-Q<sequence>1<filename>pond-20260930.htm<text>
      <p>UNITED STATES SECURITIES AND EXCHANGE COMMISSION</p><p>Washington, D.C. 20549</p><p>FORM 10-Q</p>
      <p>QUARTERLY REPORT PURSUANT TO SECTION 13 OR 15(d) OF THE SECURITIES EXCHANGE ACT OF 1934</p>
      <p>For the quarterly period ended September 30, 2026. Commission File Number 001-12345.</p>
      <p>Pondweed Group, Inc. had 120,450,000 shares of common stock outstanding as of October 20, 2026.</p>
      <p>Total revenue was $1.2 billion for the quarter, an increase of 8% from $1.1 billion a year earlier.</p></text></document></body></html>"""),
    ("fixture: annual report cover (no wrapper)", "filing", """<html><head><title>Annual report</title></head><body>
      <p>UNITED STATES SECURITIES AND EXCHANGE COMMISSION</p><p>FORM 10-K</p>
      <p>ANNUAL REPORT PURSUANT TO SECTION 13 OR 15(d) OF THE SECURITIES EXCHANGE ACT OF 1934 for the fiscal year ended June 30, 2026.</p>
      <p>Net sales were $4.8 billion in fiscal 2026, up 6% from $4.5 billion in fiscal 2025.</p></body></html>"""),
    ("fixture: Exhibit 99.1 earnings release in EDGAR's wrapper", "release", """<html><head><title>Document</title></head><body><document><type>EX-99.1<sequence>2<filename>q3pr.htm<description>EX-99.1<text>
      <p>Exhibit 99.1</p><p>Pondweed Group Reports Third Quarter 2026 Results</p>
      <p>POND CITY, Oregon - Pondweed Group, Inc. (NYSE: PNDW) today reported results for the third quarter ended September 30, 2026.
      Revenue rose 8% to $1.2 billion and net income was $140 million, or $1.16 per diluted share.</p>
      <p>This press release contains forward-looking statements.</p></text></document></body></html>"""),
]


def shot(d, name):
    OUT.mkdir(parents=True, exist_ok=True)
    d.save_screenshot(str(OUT / f"{name}.png"))


def esc(d):
    d.execute_script("document.dispatchEvent(new KeyboardEvent('keydown', {key: 'Escape', bubbles: true}))")


def start(d, page, mode, speed="full", before_js="", load=True, page_url=None):
    """Loads a page and releases the frog in this mode. Returns body.innerHTML before the run."""
    if load:
        if page_url:
            get(d, page_url)
            time.sleep(0.6)
        else:
            open_page(d, page)
    add_css(d)
    html = d.execute_script("return document.body.innerHTML")
    d.execute_script(f"window.__frogbotMode = {json.dumps(mode)}; window.__frogbotSpeed = {json.dumps(speed)};"
                     "window.__frogbotErrors = []; window.addEventListener('error', e => window.__frogbotErrors.push(String(e.message)));" + before_js)
    d.execute_script(JS)
    return html


def stats(d):
    return d.execute_script("return window.__frogbotStats")


# ---------------------------------------------------------------------------
# In the page
# ---------------------------------------------------------------------------

def page_type_checks(d):
    rows = []
    for name, path, expected in TYPE_PAGES:
        if not path.exists():
            skip(f"page type: {name}: saved copy not found ({path.name})")
            continue
        # (A saved "HTML only" copy's scripts navigate away from it, so it's read as saved.)
        no_scripts = "Alphabet" in path.name or "Quote & History" in path.name
        if no_scripts:
            d.execute_cdp_cmd("Emulation.setScriptExecutionDisabled", {"value": True})
        get(d, path.as_uri())
        if no_scripts:
            d.execute_cdp_cmd("Emulation.setScriptExecutionDisabled", {"value": False})
        time.sleep(0.4)
        r = d.execute_script(DETECT)
        rows.append((name, r["type"], expected))
        on = [k if v is True else f"{k}={v}" for k, v in r["signals"].items() if v]
        report(f"page type: {name} is '{expected}'", r["type"] == expected, f"got '{r['type']}'; signals: {', '.join(on)}")
    for name, expected, html in FILING_FIXTURES:
        get(d, "data:text/html;charset=utf-8," + urllib.parse.quote(html))
        time.sleep(0.2)
        r = d.execute_script(DETECT)
        rows.append((name, r["type"], expected))
        on = [k if v is True else f"{k}={v}" for k, v in r["signals"].items() if v]
        report(f"page type: {name} is '{expected}'", r["type"] == expected, f"got '{r['type']}'; signals: {', '.join(on)}")
    print("\n     Page types:")
    for name, got, expected in rows:
        print(f"       {got:8} {'ok' if got == expected else 'WRONG (expected ' + expected + ')':10} {name}")
    print()


def analyst_checks(d):
    # Reader first, for comparison (today's run).
    t0 = time.time()
    start(d, "test-page", "reader")
    wait_for(d, DONE, 120)
    reader_s = time.time() - t0
    reader = stats(d)
    esc(d)

    # Analyst, watched as it goes.
    open_page(d, "test-page")
    add_css(d)
    layout_js = """const els = [...document.querySelectorAll('p, li, td, th, h1, h2, h3, table')];
      return { h: document.documentElement.scrollHeight, w: document.documentElement.scrollWidth,
        rects: els.map(e => { const r = e.getBoundingClientRect(); return [Math.round(r.left + scrollX), Math.round(r.top + scrollY), Math.round(r.width), Math.round(r.height)].join(','); }).join(';') }"""
    layout = d.execute_script(layout_js)
    t0 = time.time()
    before = start(d, "test-page", "analyst", load=False)
    mid = wait_for(d, "document.querySelectorAll('.frogbot-read-mark').length > 0 && window.__frogbotRunning === true", 60)
    mid_state = d.execute_script(STATE)
    if mid:
        shot(d, "analyst-midrun-test-page")
    report("Analyst: coverage marks appear in the margin as the frog reads, mid-run", mid and mid_state["read"] > 0, json.dumps(mid_state))
    wait_for(d, DONE, 120)
    analyst_s = time.time() - t0
    a = stats(d)
    report("Analyst: more targets than Reader, at most 20", reader["targets"] < a["targets"] <= 20, f"Reader {reader['targets']}, Analyst {a['targets']}")
    report("Reader: always hops (no catches without hopping), as before", reader["flicksInPlace"] == 0 and reader["hops"] == reader["targets"], json.dumps(reader))
    report("Analyst: targets close together caught with tongue flicks from where the frog sits (no hop)",
           a["flicksInPlace"] >= 1 and a["hops"] + a["flicksInPlace"] == a["targets"], json.dumps(a))
    report("Analyst: brisker than Reader (the full show) despite more targets", analyst_s < reader_s, f"Reader {reader_s:.1f}s, Analyst {analyst_s:.1f}s")

    marks = d.execute_script("""const marks = [...document.querySelectorAll('.frogbot-read-mark')];
      const blocks = FrogbotExtract.getBlocks(FrogbotExtract.findMainContainer()).filter(b => { const r = b.element.getBoundingClientRect(); return r.width && r.height; });
      // One mark per block, or per table row where a row's cells are blocks of their own.
      const anchors = new Set(blocks.map(b => b.element.closest('tr') || b.element));
      const lefts = marks.map(m => { const r = m.getBoundingClientRect(); return [Math.round(r.left), Math.round(r.right), Math.round(r.width), getComputedStyle(m).position]; });
      const textLeft = Math.min(...blocks.map(b => (b.element.closest('tr') || b.element).getBoundingClientRect().left));
      return { n: marks.length, blocks: blocks.length, anchors: anchors.size, absolute: lefts.every(x => x[3] === 'absolute'), size: lefts.every(x => x[2] === 12),
        inPage: lefts.every(x => x[0] >= 0), inMargin: lefts.every(x => x[1] <= textLeft + 1) }""")
    report("Analyst: a check mark in the left margin beside each block read (one per table row; 12px, absolutely positioned)",
           marks["n"] == marks["anchors"] and marks["absolute"] and marks["size"] and marks["inPage"] and marks["inMargin"], json.dumps(marks))
    after = d.execute_script(layout_js)
    report("Analyst: the marks don't change the page's layout (size and every element's box)", after == layout,
           f"height {layout['h']}->{after['h']}, width {layout['w']}->{after['w']}, boxes same: {after['rects'] == layout['rects']}")

    v = d.execute_script(VIEW)
    report("Analyst: finishes on the expanded view, not the card", v and v["expanded"] and v["panel"] and not v["card"], json.dumps(v))
    report("Analyst: the header's mode label says Analyst", v and v["pick"] == ["Analyst ▾"], json.dumps(v and v["pick"]))
    report("Analyst: the Export menu lists Copy as notes first", v and v["exports"][:1] == ["Copy as notes"], json.dumps(v and v["exports"]))
    listed = d.execute_script("""const r = document.querySelector('.frogbot-card-host').shadowRoot;
      return { rows: r.querySelectorAll('.panel .sec .row').length }""")
    report("Analyst: the sections list the figures (listed ones included)", listed["rows"] > 0, json.dumps(listed))
    notes = d.execute_script("return FrogbotCard.notes()")
    brief = d.execute_script("return FrogbotCard.briefHtml()")
    report("Analyst: Copy as notes and the PDF brief name the mode", "\nMode: Analyst\n" in notes["text"] and "Mode: Analyst" in brief,
           notes["text"].splitlines()[-2] if notes else "no notes")
    shot(d, "analyst-expanded-test-page")
    errors = d.execute_script("return window.__frogbotErrors")
    report("Analyst: no errors on the page", not errors, json.dumps(errors))

    # Escape: back to the card, then everything away and the page exactly as before.
    esc(d)
    v = d.execute_script(VIEW)
    report("Analyst: Escape goes back from the expanded view to the card first", v and not v["expanded"] and v["card"], json.dumps(v))
    esc(d)
    s = d.execute_script(STATE)
    same = d.execute_script("return document.body.innerHTML") == before
    report("Analyst: a second Escape removes everything (frog, highlights, marks, card); page restored exactly",
           s["any"] == 0 and s["read"] == 0 and s["hl"] == 0 and not s["card"] and same, json.dumps(s))

    # ×: closes everything too.
    before = start(d, "test-page", "analyst")
    wait_for(d, DONE, 120)
    d.execute_script(f"{CARD}.querySelector('.panel .close').click()")
    s = d.execute_script(STATE)
    report("Analyst: × closes everything; page restored exactly", s["any"] == 0 and d.execute_script("return document.body.innerHTML") == before, json.dumps(s))

    # Quick hop: still quick (and faster than Analyst's own pace).
    t0 = time.time()
    start(d, "test-page", "analyst", speed="quick")
    wait_for(d, DONE, 60)
    quick_s = time.time() - t0
    v = d.execute_script(VIEW)
    report("Analyst with Quick hop: faster still, and ends on the expanded view", quick_s < analyst_s and v and v["expanded"], f"{quick_s:.1f}s vs {analyst_s:.1f}s")
    esc(d)
    esc(d)


def analyst_reduced_checks():
    d = make_driver(reduced=True)
    try:
        t0 = time.time()
        before = start(d, "test-page", "analyst")
        done = wait_for(d, DONE, 60)
        took = time.time() - t0
        v = d.execute_script(VIEW)
        s = d.execute_script(STATE)
        report("Analyst with reduced motion: no hopping animation, quick, ends on the expanded view with marks",
               done and took < 12 and v and v["expanded"] and s["read"] > 0, f"{took:.1f}s {json.dumps(s)}")
        esc(d)
        esc(d)
        report("Analyst with reduced motion: Escape restores the page exactly", d.execute_script("return document.body.innerHTML") == before)
    finally:
        d.quit()


def big_page_checks(d):
    # More than 150 blocks: only the scored blocks are marked.
    for name in ("nvidia-wikipedia", "apple-wikipedia"):
        if not available(name):
            continue
        start(d, name, "analyst", speed="quick")
        wait_for(d, DONE, 150)
        r = d.execute_script("""const blocks = FrogbotExtract.getBlocks(FrogbotExtract.findMainContainer());
          return { blocks: blocks.length, marks: document.querySelectorAll('.frogbot-read-mark').length, stats: window.__frogbotStats }""")
        report(f"Analyst on {name} ({r['blocks']} blocks, over 150): marks only the scored blocks, and at most 20 targets",
               r["blocks"] > 150 and 0 < r["marks"] < r["blocks"] and r["stats"]["targets"] <= 20, json.dumps(r))
        esc(d)
        esc(d)
        break
    # The Microsoft release: Analyst's finished expanded view.
    path = CORPUS / "microsoft-fy27-q1-press-release.html"
    if not path.exists():
        skip("Analyst on the Microsoft corpus page: saved copy not found")
        return
    start(d, None, "reader", speed="quick", page_url=path.as_uri())
    wait_for(d, DONE, 150)
    reader = stats(d)
    esc(d)
    esc(d)
    start(d, None, "analyst", speed="quick", page_url=path.as_uri())
    wait_for(d, DONE, 150)
    a = stats(d)
    v = d.execute_script(VIEW)
    report("Analyst on the Microsoft release: more targets than Reader (at most 20), ends on the expanded view",
           reader["targets"] < a["targets"] <= 20 and v and v["expanded"], f"Reader {reader['targets']}, Analyst {a['targets']}")
    shown = d.execute_script(f"""const r = {CARD}; const sec = [...r.querySelectorAll('.panel .sec')].find(s => /Other numbers/.test(s.textContent));
      return {{ chip: (r.querySelector('.chip[data-chip=numbers]') || {{ getAttribute: () => null }}).getAttribute('aria-pressed'), section: !!sec && !sec.hidden }}""")
    report("Analyst on the Microsoft release: 'Show all numbers' is on, so the other numbers' section shows",
           shown == {"chip": "true", "section": True}, json.dumps(shown))
    time.sleep(0.6)
    shot(d, "analyst-expanded-microsoft")
    esc(d)
    esc(d)


def menu_checks(d, scheme):
    before = start(d, "test-page", "reader")
    wait_for(d, DONE, 120)
    v = d.execute_script(VIEW)
    report(f"Reader ({scheme}): the card's header shows 'Reader ▾'; no suggestion with today's modes", v and v["pick"] == ["Reader ▾"] and not v["suggest"], json.dumps(v))
    head_js = f"""const r = {CARD}; const line = r.querySelector('.card .subline'), pick = line.querySelector('.mode-pick');
      const t = line.querySelector('.who-ticker'), n = line.querySelector('.who-name'), c = line.querySelector('.company');
      const tr = t.getBoundingClientRect(), cr = c.getBoundingClientRect(), pr = pick.getBoundingClientRect();
      return {{ ticker: t.textContent, tickerWhole: t.scrollWidth <= t.clientWidth + 0.5 && tr.right <= cr.right + 0.5 && tr.right <= pr.left,
        nameCut: n.scrollWidth > n.clientWidth, compact: pick.classList.contains('compact'), title: pick.title, label: pick.getAttribute('aria-label'),
        iconShown: getComputedStyle(pick.querySelector('.mode-pick-icon')).display !== 'none', nameShown: getComputedStyle(pick.querySelector('.mode-pick-name')).display !== 'none',
        text: pick.textContent }}"""
    h = d.execute_script(head_js)
    report(f"header ({scheme}): the ticker is shown whole, the company's name shortened first, the label in full",
           h["ticker"] == " (LILY)" and h["tickerWhole"] and not h["compact"] and h["nameShown"] and not h["iconShown"], json.dumps(h))
    d.execute_script(f"{CARD}.querySelector('.card').style.width = '250px'")
    time.sleep(0.3)
    h = d.execute_script(head_js)
    report(f"header ({scheme}): short of room, the label folds to the mode's icon and ▾ (name as tooltip and label); ticker still whole",
           h["compact"] and h["iconShown"] and not h["nameShown"] and h["title"] == "Reader" and "Reader" in h["label"] and h["tickerWhole"], json.dumps(h))
    shot(d, f"header-compact-{scheme}")
    d.execute_script(f"{CARD}.querySelector('.card').style.width = ''")
    time.sleep(0.3)
    h = d.execute_script(head_js)
    report(f"header ({scheme}): with room again, the label is back in full", not h["compact"] and h["nameShown"] and h["title"] == "Change mode", json.dumps(h))
    d.execute_script(f"{CARD}.querySelector('.card .mode-pick').click()")
    m = d.execute_script(f"""const r = {CARD}; const menu = r.querySelector('.card .mode-menu');
      return {{ open: !menu.hidden, items: [...menu.querySelectorAll('[role=menuitemradio]')].map(b => [b.dataset.mode, b.getAttribute('aria-checked')]),
        focus: r.activeElement && r.activeElement.dataset.mode, expanded: r.querySelector('.card .mode-pick').getAttribute('aria-expanded') }}""")
    report(f"mode menu ({scheme}): opens with every mode, the current one checked and focused",
           m["open"] and m["items"] == [["reader", "true"], ["analyst", "false"], ["trade", "false"]] and m["focus"] == "reader" and m["expanded"] == "true", json.dumps(m))
    time.sleep(0.2)
    shot(d, f"header-mode-menu-{scheme}")
    ActionChains(d).send_keys(Keys.ARROW_DOWN).perform()
    focus = d.execute_script(f"return {CARD}.activeElement && {CARD}.activeElement.dataset.mode")
    report(f"mode menu ({scheme}): the arrow keys move between modes", focus == "analyst", str(focus))
    ActionChains(d).send_keys(Keys.ESCAPE).perform()
    after = d.execute_script(f"""const r = {CARD}; return {{ open: [...r.querySelectorAll('.mode-menu')].some(m => !m.hidden),
      focus: r.activeElement && r.activeElement.className, card: !!document.querySelector('.frogbot-card-host') }}""")
    report(f"mode menu ({scheme}): Escape closes just the menu (focus back on the label), not Frogbot",
           not after["open"] and after["focus"] == "mode-pick" and after["card"], json.dumps(after))

    # Pick Analyst: the old run is cleaned up completely, and Frogbot runs again in Analyst.
    d.execute_script(f"{CARD}.querySelector('.card .mode-pick').click()")
    d.execute_script(f"{CARD}.querySelector('.mode-menu [data-mode=analyst]').click()")
    s = d.execute_script(STATE)
    report(f"mode menu ({scheme}): picking Analyst clears the run at once (card, highlights, marks) and starts a new frog",
           s["frog"] == 1 and not s["card"] and s["marks"] == 0 and s["read"] == 0, json.dumps(s))
    wait_for(d, DONE, 120)
    v = d.execute_script(VIEW)
    st = stats(d)
    report(f"mode menu ({scheme}): the rerun is in Analyst, on the same page, ending on the expanded view",
           st["mode"] == "analyst" and v and v["expanded"] and v["pick"] == ["Analyst ▾"], json.dumps([st, v]))
    p = d.execute_script(f"""const t = {CARD}.querySelector('.panel .ptitle .who-ticker'); const h = {CARD}.querySelector('.panel .ptitle');
      return t ? {{ text: h.textContent, whole: t.scrollWidth <= t.clientWidth + 0.5 && t.getBoundingClientRect().right <= h.getBoundingClientRect().right + 0.5 }} : null""")
    report(f"expanded view ({scheme}): the title shows the ticker whole", p and p["text"] == "Lilypad Holdings, Inc. (LILY)" and p["whole"], json.dumps(p))

    # And back to Reader from the expanded view's label: the marks go with the old run.
    d.execute_script(f"{CARD}.querySelector('.panel .mode-pick').click()")
    d.execute_script(f"{CARD}.querySelector('.panel .mode-menu [data-mode=reader]').click()")
    s = d.execute_script(STATE)
    report(f"mode menu ({scheme}): from the expanded view, picking Reader removes Analyst's marks and highlights",
           s["read"] == 0 and s["marks"] == 0 and not s["card"], json.dumps(s))
    wait_for(d, DONE, 120)
    v = d.execute_script(VIEW)
    st = stats(d)
    report(f"mode menu ({scheme}): ...and runs Reader, ending on the card", st["mode"] == "reader" and v and v["card"] and not v["expanded"], json.dumps([st, v]))
    esc(d)
    s = d.execute_script(STATE)
    report(f"mode menu ({scheme}): after two reruns, Escape restores the page exactly",
           s["any"] == 0 and d.execute_script("return document.body.innerHTML") == before, json.dumps(s))


STANDIN = "FrogbotModes.register({ id: 'standin', name: 'Stand-in', description: 'A stand-in mode for checks.', suggestFor: ['release'] });"


def suggestion_checks(d):
    # Today's modes never suggest anything, on any kind of page.
    quiet = []
    for name in ("test-page", "news-page", "tables-page"):
        start(d, name, "reader", speed="quick")
        wait_for(d, DONE, 90)
        v = d.execute_script(VIEW)
        quiet.append([name, v and v["suggest"]])
        esc(d)
    report("suggestions: none with today's modes (test, news and tables pages)", all(not s for _, s in quiet), json.dumps(quiet))

    # A stand-in mode that suits results releases.
    open_page(d, "test-page")
    d.execute_script(MODES_JS + STANDIN)
    start(d, "test-page", "reader", load=False)
    wait_for(d, DONE, 120)
    v = d.execute_script(VIEW)
    report("suggestions: with a stand-in mode for releases, the card offers it",
           v and v["suggest"] == "This looks like a results release page. Switch to Stand-in?", json.dumps(v and v["suggest"]))
    shot(d, "suggestion-stand-in")
    d.execute_script(f"{CARD}.querySelector('.card .suggest button').click()")
    wait_for(d, DONE, 120)
    st = stats(d)
    v = d.execute_script(VIEW)
    report("suggestions: one click reruns in the suggested mode (which then suggests nothing)", st["mode"] == "standin" and v and not v["suggest"], json.dumps([st, v and v["suggest"]]))
    esc(d)

    # A page of another type: no suggestion. Suggestions turned off: none either.
    open_page(d, "news-page")
    d.execute_script(MODES_JS + STANDIN)
    start(d, "news-page", "reader", speed="quick", load=False)
    wait_for(d, DONE, 90)
    v = d.execute_script(VIEW)
    report("suggestions: not on a page of another type (news)", v and not v["suggest"], json.dumps(v and v["suggest"]))
    esc(d)
    open_page(d, "test-page")
    d.execute_script(MODES_JS + STANDIN)
    start(d, "test-page", "reader", speed="quick", load=False, before_js="window.__frogbotSuggest = false;")
    wait_for(d, DONE, 90)
    v = d.execute_script(VIEW)
    report("suggestions: none when 'Suggest a better mode' is off", v and not v["suggest"], json.dumps(v and v["suggest"]))
    esc(d)


def page_checks():
    d = make_driver()
    try:
        page_type_checks(d)
        analyst_checks(d)
        big_page_checks(d)
        menu_checks(d, "light")
        suggestion_checks(d)
        media(d, "dark")
        menu_checks(d, "dark")
    finally:
        d.quit()
    analyst_reduced_checks()


# ---------------------------------------------------------------------------
# In the installed extension
# ---------------------------------------------------------------------------

def storage(d):
    return d.execute_async_script("chrome.storage.local.get(null).then(arguments[0])")


def popup_shot(d, name):
    d.execute_cdp_cmd("Emulation.setDeviceMetricsOverride", {"width": 260, "height": 400, "deviceScaleFactor": 2, "mobile": False})
    time.sleep(0.3)
    shot(d, name)
    d.execute_cdp_cmd("Emulation.clearDeviceMetricsOverride", {})


def extension_checks():
    try:
        import test_extension as X
    except Exception as error:
        skip(f"extension checks: {error}")
        return
    profile = tempfile.mkdtemp(prefix="frogbot-modes-")
    server, base = X.serve_test_pages()
    try:
        try:
            d = X.make_driver(profile)
        except Exception as error:
            skip(f"extension checks need Chrome for Testing: {str(error).splitlines()[0][:160]}")
            return
        try:
            ext = X.extension_id(d)
            popup = f"chrome-extension://{ext}/popup/popup.html"
            options = f"chrome-extension://{ext}/pages/options.html"
            radios = """return [...document.querySelectorAll('#modes [role=radio]')].map(b => [b.dataset.mode, b.getAttribute('aria-checked'), b.tabIndex])"""

            # The popup's switcher.
            X.show(d, popup)
            X.wait(d, "document.querySelectorAll('#modes [role=radio]').length > 0", 5)
            r = d.execute_script(radios)
            desc = d.execute_script("return document.getElementById('mode-desc').textContent")
            group = d.execute_script("const g = document.getElementById('modes'); return [g.getAttribute('role'), g.compareDocumentPosition(document.getElementById('release')) & 4]")
            report("popup: a radio group of modes above Release the frog, Reader selected by default",
                   group == ["radiogroup", 4] and r == [["reader", "true", 0], ["analyst", "false", -1], ["trade", "false", -1]], json.dumps([group, r]))
            report("popup: Reader's description under it", desc == "Headline figures and a quick summary.", desc)
            popup_shot(d, "popup-reader-light")
            d.execute_script("document.querySelector('#modes [data-mode=analyst]').click()")
            time.sleep(0.3)
            r = d.execute_script(radios)
            desc = d.execute_script("return document.getElementById('mode-desc').textContent")
            s = storage(d)
            report("popup: clicking Analyst selects it, shows its description and remembers it",
                   r == [["reader", "false", -1], ["analyst", "true", 0], ["trade", "false", -1]] and desc == "Every figure on the page, organised for research." and s.get("mode") == "analyst",
                   json.dumps([r, desc, s.get("mode")]))
            colours = d.execute_script("""const s = (m) => getComputedStyle(document.querySelector(`#modes [data-mode=${m}]`));
              return [s('analyst').backgroundColor, s('analyst').color, s('reader').backgroundColor, s('reader').borderTopColor]""")
            report("popup: the selected mode is filled deep green, the other outlined",
                   colours[0] == "rgb(31, 107, 74)" and colours[1] == "rgb(255, 255, 255)" and colours[2] == "rgba(0, 0, 0, 0)" and colours[3] == "rgb(31, 107, 74)", json.dumps(colours))
            popup_shot(d, "popup-analyst-light")
            d.execute_script("document.querySelector('#modes [data-mode=analyst]').focus()")
            ActionChains(d).send_keys(Keys.ARROW_LEFT).perform()
            time.sleep(0.3)
            k = d.execute_script("""const a = document.activeElement; return { focus: a.dataset.mode, outline: getComputedStyle(a).outlineStyle,
              checked: document.querySelector('#modes [aria-checked=true]').dataset.mode }""")
            s = storage(d)
            report("popup: arrow keys move between modes (selecting, with a visible focus ring)",
                   k["focus"] == "reader" and k["checked"] == "reader" and k["outline"] != "none" and s.get("mode") == "reader", json.dumps([k, s.get("mode")]))
            ActionChains(d).send_keys(Keys.ARROW_RIGHT).perform()
            time.sleep(0.3)
            X.show(d, popup)
            X.wait(d, "document.querySelectorAll('#modes [role=radio]').length > 0", 5)
            r = d.execute_script(radios)
            report("popup: the chosen mode is remembered (Analyst, after reopening)", r[1][1] == "true", json.dumps(r))

            # The shortcut uses the remembered mode (Analyst): marks, then the expanded view.
            X.show(d, f"{base}/earnings-sample.html")
            X.press_shortcut(d)
            ran = X.wait(d, "document.querySelectorAll('.frogbot-read-mark').length > 0", 30)
            panel = X.wait(d, f"!!document.querySelector('.frogbot-card-host') && !!{CARD}.querySelector('.panel:not([hidden])')", 90)
            report("shortcut: uses the remembered mode (Analyst: margin marks, then the expanded view)", ran and panel)
            # The card's mode menu: picking Reader reruns, and becomes the remembered mode.
            d.execute_script(f"{CARD}.querySelector('.panel .mode-pick').click()")
            d.execute_script(f"{CARD}.querySelector('.mode-menu:not([hidden]) [data-mode=reader]').click()")
            rerun = X.wait(d, f"!!document.querySelector('.frogbot-card-host') && !!{CARD}.querySelector('.card:not(.measuring):not(.away)') && !{CARD}.querySelector('.panel:not([hidden])')", 90)
            no_marks = d.execute_script("return document.querySelectorAll('.frogbot-read-mark').length === 0")
            X.show(d, popup)
            s = storage(d)
            report("card's mode menu (extension): picking Reader reruns in Reader and is remembered", rerun and no_marks and s.get("mode") == "reader", json.dumps(s.get("mode")))
            report("card's mode menu (extension): Analyst's run didn't change Reader's preferred view", not s.get("expandedView"), json.dumps(s.get("expandedView")))

            # Per-site memory: off by default; choosing doesn't record sites.
            report("per-site memory: off by default, nothing stored", not s.get("modePerSite") and not s.get("siteModes"), json.dumps([s.get("modePerSite"), s.get("siteModes")]))
            X.show(d, options)
            X.wait(d, "document.getElementById('default-mode').options.length > 0", 5)
            o = d.execute_script("""return { def: document.getElementById('default-mode').value, perSite: document.getElementById('mode-per-site').checked,
              suggest: document.getElementById('suggest-modes').checked, sites: document.getElementById('sites-count').textContent,
              clear: document.getElementById('clear-sites').disabled }""")
            report("options: default mode Reader, per-site memory off, suggestions on, no sites", o == {"def": "reader", "perSite": False, "suggest": True, "sites": "No sites remembered.", "clear": True}, json.dumps(o))
            d.execute_script("document.getElementById('mode-per-site').click()")
            time.sleep(0.3)
            s = storage(d)
            report("options: turning on 'Remember mode per site' is stored", s.get("modePerSite") is True)
            # Pick Analyst on 127.0.0.1 from the card's mode menu.
            X.show(d, f"{base}/earnings-sample.html")
            X.press_shortcut(d)
            X.wait(d, f"!!document.querySelector('.frogbot-card-host') && !!{CARD}.querySelector('.card .mode-pick')", 90)
            d.execute_script(f"{CARD}.querySelector('.card .mode-pick').click()")
            d.execute_script(f"{CARD}.querySelector('.mode-menu:not([hidden]) [data-mode=analyst]').click()")
            X.wait(d, f"!!document.querySelector('.frogbot-card-host') && !!{CARD}.querySelector('.panel:not([hidden])')", 90)
            X.show(d, options)
            time.sleep(0.4)
            s = storage(d)
            sites = d.execute_script("return document.getElementById('sites-count').textContent")
            report("per-site memory: picking Analyst on a site remembers the site's name only (127.0.0.1 -> analyst)",
                   s.get("siteModes") == {"127.0.0.1": "analyst"} and sites == "1 site remembered.", json.dumps([s.get("siteModes"), sites]))
            d.execute_async_script("chrome.storage.local.set({ mode: 'reader' }).then(arguments[0])")
            X.show(d, f"{base}/earnings-sample.html")
            X.press_shortcut(d)
            site_mode = X.wait(d, "document.querySelectorAll('.frogbot-read-mark').length > 0", 30)
            report("per-site memory: the shortcut on that site uses its mode (Analyst), not the last one chosen", site_mode)
            X.show(d, f"{base.replace('127.0.0.1', 'localhost')}/earnings-sample.html")
            X.press_shortcut(d)
            card = X.wait(d, f"!!document.querySelector('.frogbot-card-host') && !!{CARD}.querySelector('.card:not(.measuring):not(.away)')", 90)
            other = d.execute_script("return document.querySelectorAll('.frogbot-read-mark').length")
            report("per-site memory: another site (localhost) uses the default mode (Reader)", card and other == 0, f"marks {other}")
            # Clearing.
            X.show(d, options)
            d.execute_script("document.getElementById('clear-sites').click()")
            time.sleep(0.4)
            s = storage(d)
            o = d.execute_script("return [document.getElementById('sites-count').textContent, document.getElementById('clear-sites').disabled]")
            report("options: 'Clear remembered sites' empties the list", s.get("siteModes") == {} and o == ["No sites remembered.", True], json.dumps([s.get("siteModes"), o]))
            # Off again: choosing records no site.
            d.execute_script("document.getElementById('mode-per-site').click()")
            time.sleep(0.3)
            X.show(d, popup)
            X.wait(d, "document.querySelectorAll('#modes [role=radio]').length > 0", 5)
            d.execute_script("document.querySelector('#modes [data-mode=analyst]').click()")
            time.sleep(0.3)
            s = storage(d)
            report("per-site memory: off again, choosing a mode records no site", s.get("modePerSite") is False and s.get("siteModes") == {} and s.get("mode") == "analyst",
                   json.dumps([s.get("modePerSite"), s.get("siteModes"), s.get("mode")]))
            cap = d.execute_script("""let map = {}; for (let i = 0; i < 205; i++) map = FrogbotModes.rememberSite(map, `site${i}.example`, 'reader');
              map = FrogbotModes.rememberSite(map, 'site10.example', 'analyst');
              const keys = Object.keys(map); return [keys.length, keys[0], keys[keys.length - 1], map['site10.example']]""")
            report("per-site memory: capped at 200 sites, the oldest dropped first (a re-picked site moves to the newest)",
                   cap == [200, "site5.example", "site10.example", "analyst"], json.dumps(cap))
            # The options page: default mode and suggestions.
            X.show(d, options)
            d.execute_script("const s = document.getElementById('default-mode'); s.value = 'analyst'; s.dispatchEvent(new Event('change'))")
            d.execute_script("document.getElementById('suggest-modes').click()")
            time.sleep(0.4)
            s = storage(d)
            report("options: the default mode is stored (and becomes the current mode); suggestions can be turned off",
                   s.get("defaultMode") == "analyst" and s.get("mode") == "analyst" and s.get("suggestModes") is False, json.dumps([s.get("defaultMode"), s.get("mode"), s.get("suggestModes")]))
        finally:
            d.quit()
        # The popup in dark mode, each mode selected.
        dark_profile = tempfile.mkdtemp(prefix="frogbot-modes-dark-")
        try:
            d = X.make_driver(dark_profile, scheme="dark")
            try:
                ext = X.extension_id(d)
                X.show(d, f"chrome-extension://{ext}/popup/popup.html")
                X.wait(d, "document.querySelectorAll('#modes [role=radio]').length > 0", 5)
                popup_shot(d, "popup-reader-dark")
                d.execute_script("document.querySelector('#modes [data-mode=analyst]').click()")
                time.sleep(0.3)
                popup_shot(d, "popup-analyst-dark")
                ok = d.execute_script("""const s = getComputedStyle(document.querySelector('#modes [data-mode=analyst]'));
                  return s.backgroundColor === 'rgb(31, 107, 74)' && s.color === 'rgb(255, 255, 255)'""")
                report("popup (dark): the selected mode is filled deep green with white text", ok)
            finally:
                d.quit()
        finally:
            shutil.rmtree(dark_profile, ignore_errors=True)
    finally:
        server.shutdown()
        shutil.rmtree(profile, ignore_errors=True)


def main():
    page_checks()
    extension_checks()
    finish()


if __name__ == "__main__":
    main()
