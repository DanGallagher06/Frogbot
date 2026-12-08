"""The expanded view (step 21): the panel that shows everything Frogbot caught.

Covers: opening it from the card's expand icon, its "See everything" link and the E key;
collapsing it; Escape (first back to the card, then closing Frogbot) and × (closing everything);
the page staying visible and scrollable beside it; the remembered view and width; resizing by
dragging its left edge and with the arrow keys, between 420px and 60% of the window; the
full-window layout in narrow windows; the key figure tiles and section rows jumping to their
exact figures; rows opening to show their source (one at a time) with "Show on page"; rows
never wrapping past two lines; short periods with the full text in a tooltip; the "?" marker;
sections and their counts; every filter chip, search and sort; the export menu, and the Excel
file's Overview and All data sheets (opened in Excel when it's installed); the CSV unchanged;
light and dark; reduced motion; and the page HTML restored exactly afterwards.

Screenshots go to test-pages/local/screens/expanded/: the test page, the Nvidia release [live]
and the saved Microsoft, Guardian and CNBC pages from test-pages/local/corpus/ (when present),
light and dark, plus the full-window layout and a row opened to show its source.

    uv run --with selenium --with openpyxl python tests/browser/test_expanded.py
"""

import json
import pathlib
import re
import tempfile
import time

import xlsx_check
from card_helpers import CARD, EXPECTED, wait_for_card
from common import LOCAL, SCREENS, add_css, available, finish, get, make_driver, media, open_page, release, report, skip

SHOTS = SCREENS / "expanded"
DOWNLOADS = pathlib.Path(tempfile.mkdtemp(prefix="frogbot-expanded-"))
CORPUS = LOCAL / "corpus"
CORPUS_PAGES = {
    "microsoft": "microsoft-fy27-q1-press-release.html",
    "guardian": "guardian-anthropic-ipo.html",
    "cnbc": "cnbc-stock-market-live-2026-11-17.html",
}

PULSED = r"""return [...document.querySelectorAll('mark.frogbot-pulse, mark.frogbot-outline, .frogbot-outline')].map(m => ({
  text: m.textContent.replace(/\s+/g, ' ').trim(), tag: m.tagName,
  cy: m.getBoundingClientRect().top + m.getBoundingClientRect().height / 2 }));"""

# A stand-in for chrome.storage.local, kept in sessionStorage so it survives a reload (the
# suites inject the scripts into the page, where the extension's storage isn't available).
STORAGE_STUB = r"""
window.chrome = window.chrome || {};
chrome.storage = { local: {
  _all() { try { return JSON.parse(sessionStorage.getItem('__frogbotStore') || '{}'); } catch { return {}; } },
  get(defaults) { return Promise.resolve({ ...(defaults || {}), ...this._all() }); },
  set(values) { sessionStorage.setItem('__frogbotStore', JSON.stringify({ ...this._all(), ...values })); return Promise.resolve(); },
} };
"""

STATE = r"""
const host = document.querySelector('.frogbot-card-host');
if (!host) return { host: false, frog: !!document.querySelector('.frogbot-frog') };
const sr = host.shadowRoot, card = sr.querySelector('.card'), p = sr.querySelector('.panel');
const r = p ? p.getBoundingClientRect() : null;
const fr = document.querySelector('.frogbot-frog') ? document.querySelector('.frogbot-frog').getBoundingClientRect() : null;
return {
  host: true, frog: !!document.querySelector('.frogbot-frog'),
  expanded: !!p && !p.hidden, cardShown: getComputedStyle(card).display !== 'none',
  rect: r && { left: r.left, top: r.top, right: r.right, bottom: r.bottom, width: r.width, height: r.height },
  view: { w: document.documentElement.clientWidth, h: innerHeight, iw: innerWidth },
  focus: sr.activeElement ? sr.activeElement.className : null,
  frogRect: fr && { cx: fr.left + fr.width / 2, cy: fr.top + fr.height / 2, left: fr.left, top: fr.top, right: fr.right, bottom: fr.bottom },
  bg: p ? getComputedStyle(p).backgroundColor : null,
  grip: p ? getComputedStyle(sr.querySelector('.grip')).display : null,
  anims: p ? p.getAnimations().length : 0,
};
"""

ROWS = r"""
const sr = document.querySelector('.frogbot-card-host').shadowRoot;
const one = (el) => el ? Math.round(el.getBoundingClientRect().height) : 0;
// Lines of text in an element: its content height over its line height.
const lines = (el) => { if (!el) return 0; const cs = getComputedStyle(el);
  const lh = parseFloat(cs.lineHeight) || parseFloat(cs.fontSize) * 1.45;
  return Math.round((el.clientHeight - parseFloat(cs.paddingTop) - parseFloat(cs.paddingBottom)) / lh); };
return {
  sections: [...sr.querySelectorAll('.sec:not([data-section=other])')].map(s => ({ key: s.dataset.section, hidden: s.hidden, collapsed: s.classList.contains('collapsed'),
    title: s.querySelector('.sec-title').textContent, count: Number(s.querySelector('.sec-count').textContent),
    rows: [...s.querySelectorAll('.row')].filter(r => !r.hidden).map(r => r.dataset.factId) })),
  rows: [...sr.querySelectorAll('.sec:not([data-section=other]) .row')].map(r => ({ id: r.dataset.factId, hidden: r.hidden, open: r.classList.contains('open'),
    name: r.querySelector('.r-label').textContent, tags: [...r.querySelectorAll('.tag')].map(t => t.textContent),
    fig: r.querySelector('.r-fig').textContent, pill: r.querySelector('.pill') ? r.querySelector('.pill').textContent : '',
    period: r.querySelector('.r-period').childNodes[0] ? r.querySelector('.r-period').childNodes[0].textContent : '',
    periodTitle: r.querySelector('.r-period').title, q: r.querySelector('.q') ? r.querySelector('.q').title : null,
    sub: r.querySelector('.r-sub') ? r.querySelector('.r-sub').textContent : null,
    mainH: one(r.querySelector('.r-main')), subH: one(r.querySelector('.r-sub')),
    nameLines: lines(r.querySelector('.r-name')), subLines: lines(r.querySelector('.r-sub')),
    cellLines: Math.max(...[...r.querySelectorAll('.r-main > *')].map(lines)),
    mark: r.querySelector('.r-quote mark') ? r.querySelector('.r-quote mark').textContent : null,
    chev: r.querySelector('.r-chev') ? getComputedStyle(r.querySelector('.r-chev')).transform : null,
    hint: r.querySelector(':scope > .hint') ? r.querySelector(':scope > .hint').textContent : null, title: r.title,
    periodCut: (() => { const p = r.querySelector('.r-period'); return p.scrollWidth > p.clientWidth + 1; })() })),
  tiles: [...sr.querySelectorAll('.tile')].map(t => ({ id: t.dataset.factId, metric: t.querySelector('.t-metric').textContent,
    src: t.querySelector('.t-src') ? t.querySelector('.t-src').getAttribute('aria-expanded') : null,
    fig: t.querySelector('.t-fig').textContent, h: Math.round(t.getBoundingClientRect().height) })),
  chips: [...sr.querySelectorAll('.chip')].map(c => [c.textContent, c.getAttribute('aria-pressed')]),
  nomatch: !sr.querySelector('.nomatch').hidden,
};
"""


def q(d, js):
    return d.execute_script(f"return {CARD}.querySelector(arguments[0])", js)


def click(d, selector):
    d.execute_script(f"{CARD}.querySelector(arguments[0]).click()", selector)


def key(d, name, code, vk, text=None, mods=0):
    """A real key press through the browser (so it reaches the focused element)."""
    down = {"type": "keyDown" if text else "rawKeyDown", "key": name, "code": code, "windowsVirtualKeyCode": vk, "nativeVirtualKeyCode": vk, "modifiers": mods}
    if text:
        down["text"] = text
    d.execute_cdp_cmd("Input.dispatchKeyEvent", down)
    d.execute_cdp_cmd("Input.dispatchKeyEvent", {"type": "keyUp", "key": name, "code": code, "windowsVirtualKeyCode": vk, "nativeVirtualKeyCode": vk, "modifiers": mods})
    time.sleep(0.15)


def escape_key(d):
    key(d, "Escape", "Escape", 27)


def start(d, name, stub=False, query=""):
    """Load a page, release the frog and wait for the card (or the restored expanded view)."""
    open_page(d, name, query=query)
    d.execute_script("window.__errors = []; addEventListener('error', e => /^ResizeObserver loop/.test(e.message) || __errors.push(e.message));")
    if stub:
        d.execute_script(STORAGE_STUB)
    before = d.execute_script("return document.body.innerHTML")
    add_css(d)
    release(d)
    wait_for_card(d)
    time.sleep(0.3)
    return before


def facts_by_id(d):
    return {f["id"]: f for f in d.execute_script(EXPECTED)}


def jumped(d, fact):
    time.sleep(0.15)
    pulsed = d.execute_script(PULSED)
    text = " ".join(p["text"] for p in pulsed if p["tag"] == "MARK")
    return text == " ".join(fact["raw"].split()), [p["text"] for p in pulsed]


def drag_grip(d, dx):
    """Drags the panel's left edge by dx pixels (negative: wider) with real mouse events."""
    r = d.execute_script(f"const g = {CARD}.querySelector('.grip').getBoundingClientRect(); return [g.left + g.width / 2, g.top + g.height / 2]")
    x, y = r
    d.execute_cdp_cmd("Input.dispatchMouseEvent", {"type": "mouseMoved", "x": x, "y": y})
    d.execute_cdp_cmd("Input.dispatchMouseEvent", {"type": "mousePressed", "x": x, "y": y, "button": "left", "clickCount": 1})
    for i in range(1, 11):
        d.execute_cdp_cmd("Input.dispatchMouseEvent", {"type": "mouseMoved", "x": x + dx * i / 10, "y": y, "button": "left", "buttons": 1})
    d.execute_cdp_cmd("Input.dispatchMouseEvent", {"type": "mouseReleased", "x": x + dx, "y": y, "button": "left", "clickCount": 1})
    time.sleep(0.2)


def shot(d, name, figures=True):
    """The panel as it opens, and (figures=True) scrolled down to its figure sections."""
    SHOTS.mkdir(parents=True, exist_ok=True)
    d.save_screenshot(str(SHOTS / f"{name}.png"))
    if figures and d.execute_script(f"return !!{CARD}.querySelector('.tools')"):
        d.execute_script(f"const b = {CARD}.querySelector('.pbody'); b.scrollTop = {CARD}.querySelector('.tools').offsetTop - 50;")
        time.sleep(0.2)
        d.save_screenshot(str(SHOTS / f"{name}-figures.png"))
        d.execute_script(f"{CARD}.querySelector('.pbody').scrollTop = 0")


# ---------------------------------------------------------------------------------------------

def opening_and_closing():
    d = make_driver(1300, 900, reduced=True)
    try:
        before = start(d, "test-page")
        s = d.execute_script(STATE)
        report("the card has an expand icon next to × and a 'See everything' link",
               bool(q(d, ".head .expand")) and q(d, ".head .expand").get_attribute("aria-label") == "See everything Frogbot caught" and bool(q(d, ".see-all"))
               and d.execute_script(f"const b = [...{CARD}.querySelectorAll('.head button')].map(x => x.className); return b.join(',')") == "mode-pick,expand,close")
        click(d, ".head .expand")
        time.sleep(0.3)
        s = d.execute_script(STATE)
        report("the expand icon opens the expanded view in place of the card", s["expanded"] and not s["cardShown"], json.dumps(s))
        report("docked to the right, full window height, 560px wide",
               abs(s["rect"]["right"] - s["view"]["w"]) <= 1 and s["rect"]["top"] == 0 and abs(s["rect"]["height"] - s["view"]["h"]) <= 1 and abs(s["rect"]["width"] - 560) <= 1,
               json.dumps(s["rect"]))
        report("focus moves to its collapse button", s["focus"] == "hbtn collapse", s["focus"])
        report("the frog perches at the panel's top-left edge, fully in view",
               s["frogRect"] and abs(s["frogRect"]["cx"] - (s["rect"]["left"] - 46 / 3)) < 4 and s["frogRect"]["top"] >= 0 and s["frogRect"]["left"] >= 0,
               json.dumps(s["frogRect"]))
        # The page beside it is visible, clickable and scrollable.
        beside = d.execute_script("const e = document.elementFromPoint(200, 400); return [!!e && !e.closest('.frogbot-card-host'), scrollY]")
        d.execute_script("window.scrollBy(0, 300)")
        time.sleep(0.2)
        moved = d.execute_script("return scrollY")
        report("the page stays visible and scrollable beside it", beside[0] and moved > beside[1], f"{beside}, scrollY {moved}")

        click(d, ".panel .collapse")
        time.sleep(0.2)
        s = d.execute_script(STATE)
        report("the collapse icon returns to the small card, focus on its expand icon", s["cardShown"] and not s["expanded"] and s["focus"] == "expand", json.dumps(s))
        click(d, ".see-all")
        time.sleep(0.2)
        report("'See everything' opens it too", d.execute_script(STATE)["expanded"])
        click(d, ".panel .collapse")
        # E while the card has focus (a row focused), not while typing elsewhere.
        d.execute_script(f"{CARD}.querySelector('tbody tr').focus()")
        key(d, "e", "KeyE", 69, "e")
        report("E while the card has focus opens it", d.execute_script(STATE)["expanded"])

        escape_key(d)
        s = d.execute_script(STATE)
        report("Escape, first press: back to the card (Frogbot still up)", s["host"] and s["cardShown"] and not s["expanded"] and s["frog"], json.dumps(s))
        escape_key(d)
        s = d.execute_script(STATE)
        restored = d.execute_script("return document.body.innerHTML") == before
        report("Escape, second press: closes Frogbot, and the page HTML is exactly as before", not s["host"] and not s["frog"] and restored, json.dumps(s))

        before = start(d, "test-page")
        click(d, ".see-all")
        time.sleep(0.2)
        d.execute_script("window.scrollTo(0, 0)")
        click(d, ".panel .close")
        time.sleep(0.2)
        s = d.execute_script(STATE)
        report("× in the expanded view closes everything; page HTML exactly as before",
               not s["host"] and not s["frog"] and d.execute_script("return document.body.innerHTML") == before and d.execute_script("return document.querySelectorAll('mark').length") == 0)
        report("no errors", d.execute_script("return __errors") == [], str(d.execute_script("return __errors")))
    finally:
        d.quit()


def remembered_and_resizing():
    d = make_driver(1300, 900, reduced=True)
    try:
        start(d, "test-page", stub=True)
        click(d, ".see-all")
        time.sleep(0.3)
        stored = d.execute_script("return JSON.parse(sessionStorage.getItem('__frogbotStore') || '{}')")
        report("opening it is remembered (expandedView: true)", stored.get("expandedView") is True, json.dumps(stored))

        drag_grip(d, -150)
        w = d.execute_script(STATE)["rect"]["width"]
        report("dragging the left edge resizes it (560 -> about 710)", abs(w - 710) <= 3, str(w))
        drag_grip(d, -600)
        s = d.execute_script(STATE)
        report("no wider than 60% of the window", abs(s["rect"]["width"] - round(0.6 * s["view"]["iw"])) <= 1, f"{s['rect']['width']} of {s['view']['iw']}")
        drag_grip(d, 900)
        report("no narrower than 420px", abs(d.execute_script(STATE)["rect"]["width"] - 420) <= 1, str(d.execute_script(STATE)["rect"]["width"]))
        d.execute_script(f"{CARD}.querySelector('.grip').focus()")
        for _ in range(5):
            key(d, "ArrowLeft", "ArrowLeft", 37)
        w = d.execute_script(STATE)["rect"]["width"]
        report("the arrow keys on the edge resize it too (+20px a press)", abs(w - 520) <= 1, str(w))
        stored = d.execute_script("return JSON.parse(sessionStorage.getItem('__frogbotStore') || '{}')")
        report("the width is remembered", stored.get("expandedWidth") == round(w), json.dumps(stored))
        s = d.execute_script(STATE)
        report("the frog follows the panel's edge as it resizes", s["frogRect"] and abs(s["frogRect"]["cx"] - (s["rect"]["left"] - 46 / 3)) < 4, json.dumps([s["frogRect"], s["rect"]["left"]]))
        click(d, ".panel .close")

        # Next run: straight to the expanded view, at the remembered width.
        start(d, "test-page", stub=True)
        s = d.execute_script(STATE)
        report("next time it opens as the expanded view, at the remembered width", s["expanded"] and abs(s["rect"]["width"] - w) <= 1, json.dumps(s))
        click(d, ".panel .collapse")
        time.sleep(0.2)
        stored = d.execute_script("return JSON.parse(sessionStorage.getItem('__frogbotStore') || '{}')")
        report("collapsing is remembered too (expandedView: false)", stored.get("expandedView") is False, json.dumps(stored))
        escape_key(d)
        start(d, "test-page", stub=True)
        s = d.execute_script(STATE)
        report("…so the run after opens the small card", s["cardShown"] and not s["expanded"], json.dumps(s))
    finally:
        d.quit()


def contents_and_rows():
    d = make_driver(1300, 900, reduced=True)
    try:
        start(d, "test-page")
        facts = facts_by_id(d)
        click(d, ".see-all")
        time.sleep(0.3)
        r = d.execute_script(ROWS)
        head = d.execute_script(f"const sr = {CARD}; return [sr.querySelector('.ptitle').textContent, sr.querySelector('.ppage').textContent, sr.querySelector('.pmeta').textContent]")
        report("header: company and ticker, page title, published date and figures caught",
               head == ["Lilypad Holdings, Inc. (LILY)", "Lilypad Holdings Reports Third Quarter 2026 Results", "Published 21 Oct 2026 · 17 figures caught"], str(head))
        report("the summary, with its rules tag and clickable numbers",
               d.execute_script(f"const s = {CARD}.querySelector('.panel .summary'); return !!s && s.querySelector('.kind').textContent.includes('built from page figures') && s.querySelectorAll('.num-link').length > 3"))
        tiles = r["tiles"]
        report("key figures: up to 6 tiles for the headline metrics",
               [t["metric"] for t in tiles] == ["Revenue", "Gross profit", "Operating income", "Net income", "Guidance · Revenue", "Guidance · Diluted EPS"], str([t["metric"] for t in tiles]))
        tile0 = d.execute_script(f"const t = {CARD}.querySelector('.tile'); return [t.querySelector('.pill').textContent, t.querySelector('.pill').className, t.querySelector('.t-period').textContent, t.querySelector('.t-period').title]")
        report("a tile: figure, a green change pill, the short period with the full text as its tooltip",
               tiles[0]["fig"] == "$482.6M" and tile0[0] == "▲ 14.2%" and "good" in tile0[1] and tile0[2] == "Q3 2026", str(tile0))
        prior = d.execute_script(f"return [...{CARD}.querySelectorAll('.tile .t-prior')].map(p => p.textContent)")
        report("tiles show 'vs' the prior value", "vs $176.2M in Q3 2025" in prior, str(prior))
        bad = []
        for i, t in enumerate(tiles):
            d.execute_script(f"{CARD}.querySelectorAll('.tile')[{i}].click()")
            ok, got = jumped(d, facts[t["id"]])
            if not ok:
                bad.append((t["metric"], got))
        report("each tile jumps to its exact figure on the page", not bad, str(bad))

        secs = r["sections"]
        report("sections in order with counts: Reported results, Guidance and outlook, Also caught (listed figures included)",
               [(s["title"], s["count"]) for s in secs] == [("Reported results", 19), ("Guidance and outlook", 4), ("Also caught", 2)], str([(s["title"], s["count"]) for s in secs]))
        report("each section's count matches its rows", all(s["count"] == len(s["rows"]) for s in secs))
        rows = r["rows"]
        two = [x["name"] for x in rows if x["cellLines"] > 1 or x["nameLines"] > 1 or x["subLines"] > 1]
        report("no row wraps past two lines at 560px (one line, plus the prior under it)", not two, str(two))
        guidance = [x for x in rows if x["id"] in secs[1]["rows"]]
        report("short periods in rows, full text in their tooltip",
               any(x["period"] == "Q4 2026" and x["periodTitle"] == "fourth quarter of 2026" for x in guidance), str([(x["period"], x["periodTitle"]) for x in guidance]))
        report("the prior value under a row", any(x["sub"] == "vs $47.9M in Q3 2025" for x in rows), str([x["sub"] for x in rows]))

        report("every row shows a › chevron and a 'Show source' hint", all(x["chev"] is not None and x["hint"] == "Show source" and x["title"] == "Show source" for x in rows))
        report("no period is cut off", not any(x["periodCut"] for x in rows), str([x["period"] for x in rows if x["periodCut"]]))
        # Opening a row: its source with the figure marked; one at a time; Show on page.
        ids = [x["id"] for x in rows]
        d.execute_script(f"{CARD}.querySelectorAll('.row')[0].click()")
        r1 = d.execute_script(ROWS)["rows"]
        f0 = facts[ids[0]]
        report("clicking a row shows its source with the figure highlighted", r1[0]["open"] and r1[0]["mark"] == " ".join(f0["raw"].split()), str((r1[0]["open"], r1[0]["mark"], f0["raw"])))
        report("…and its chevron turns (› to ⌄)", r1[0]["chev"] not in (None, "none") and r1[1]["chev"] == "none", str((r1[0]["chev"], r1[1]["chev"])))
        d.execute_script(f"{CARD}.querySelectorAll('.row')[1].click()")
        r2 = d.execute_script(ROWS)["rows"]
        report("only one row open at a time", not r2[0]["open"] and r2[1]["open"])
        d.execute_script(f"{CARD}.querySelectorAll('.row')[1].querySelector('.show').click()")
        ok, got = jumped(d, facts[ids[1]])
        report("'Show on page' jumps to the figure (and pulses it)", ok, str(got))
        report("the row stays open after Show on page", d.execute_script(ROWS)["rows"][1]["open"])
        d.execute_script(f"{CARD}.querySelectorAll('.row')[1].scrollIntoView({{block: 'center'}})")
        time.sleep(0.2)
        shot(d, "row-source-test-page-light", figures=False)
        d.execute_script(f"{CARD}.querySelectorAll('.row')[2].focus()")
        key(d, "Enter", "Enter", 13, "\r")
        report("Enter on a focused row opens it", d.execute_script(ROWS)["rows"][2]["open"])

        # A tile's chevron opens its figure's row (with the source) below.
        d.execute_script(f"{CARD}.querySelectorAll('.row').forEach(r => r.classList.contains('open') && r.click())")
        d.execute_script(f"{CARD}.querySelectorAll('.tile .t-src')[1].click()")
        time.sleep(0.4)
        r3 = d.execute_script(ROWS)
        tid = r3["tiles"][1]["id"]
        opened = [x for x in r3["rows"] if x["open"]]
        inview = d.execute_script(f"const b = {CARD}.querySelector('.pbody').getBoundingClientRect(); const r = {CARD}.querySelector('.row.open').getBoundingClientRect(); return r.top >= b.top - 1 && r.top < b.bottom")
        report("a tile's chevron opens that figure's row with its source, in view", [x["id"] for x in opened] == [tid] and r3["tiles"][1]["src"] == "true" and inview,
               str(([x["id"] for x in opened], tid, r3["tiles"][1]["src"], inview)))

        # Short periods.
        samples = d.execute_script("""return ['second quarter of fiscal 2027', 'third quarter of 2026', 'first half 2026/27', 'Third Quarter 2026',
          'fiscal 2026', 'full-year 2026', 'the fourth quarter', 'Q2 FY26', 'Tuesday', 'first half of fiscal 2027',
          'Thursday morning', 'Friday afternoon', 'this week'].map(FrogbotFacts.shortPeriod)""")
        report("short periods: Q2 FY27, Q3 2026, H1 26/27, Thu AM and the rest",
               samples == ["Q2 FY27", "Q3 2026", "H1 26/27", "Q3 2026", "FY26", "FY 2026", "Q4", "Q2 FY26", "Tue", "H1 FY27", "Thu AM", "Fri PM", "this week"], str(samples))
    finally:
        d.quit()


def filters_search_sort():
    d = make_driver(1300, 900, reduced=True)
    try:
        start(d, "test-page")
        facts = facts_by_id(d)
        click(d, ".see-all")
        time.sleep(0.3)
        r = d.execute_script(ROWS)
        chips = [c[0] for c in r["chips"]]
        # (No "Show all numbers": every number on the test page is listed since step 23.)
        report("filter chips: All, Has change, Hide low confidence (no GAAP chips: the page has no GAAP / non-GAAP pair)",
               chips == ["All", "Has change", "Hide low confidence"] and r["chips"][0][1] == "true", str(r["chips"]))
        initial = [x["id"] for x in r["rows"]]

        d.execute_script(f"{CARD}.querySelector('[data-chip=change]').click()")
        r = d.execute_script(ROWS)
        shown = [x for x in r["rows"] if not x["hidden"]]
        report("Has change: only figures with a change", shown and all(x["pill"] for x in shown) and len(shown) < len(r["rows"]), str([(x["name"], x["pill"]) for x in shown]))
        report("…section counts update, and All is no longer pressed", all(s["count"] == len(s["rows"]) for s in r["sections"]) and r["chips"][0][1] == "false")
        d.execute_script(f"{CARD}.querySelector('[data-chip=all]').click()")
        r = d.execute_script(ROWS)
        report("All resets the filters", all(not x["hidden"] for x in r["rows"]) and r["chips"][0][1] == "true")
        d.execute_script(f"{CARD}.querySelector('[data-chip=low]').click()")
        r = d.execute_script(ROWS)
        low = [x for x in r["rows"] if not x["hidden"] and (facts[x["id"]]["labelConfidence"] == "low")]
        report("Hide low confidence hides guessed labels", not low, str(low))
        d.execute_script(f"{CARD}.querySelector('[data-chip=all]').click()")

        def search(text):
            d.execute_script(f"const s = {CARD}.querySelector('.search'); s.value = arguments[0]; s.dispatchEvent(new Event('input'));", text)
            return d.execute_script(ROWS)

        r = search("gross")
        shown = [x for x in r["rows"] if not x["hidden"]]
        report("search filters rows by metric", shown and all("gross" in x["name"].lower() for x in shown) and "Gross profit" in [x["name"] for x in shown]
               and [s["count"] for s in r["sections"] if not s["hidden"]] == [len(shown)], str([x["name"] for x in shown]))
        r = search("61.3m")
        report("…by figure", [x["fig"].strip() for x in r["rows"] if not x["hidden"]] == ["$61.3M"], str([x["fig"] for x in r["rows"] if not x["hidden"]]))
        r = search("marsh series")
        report("…and by source text", [x["name"] for x in r["rows"] if not x["hidden"]] == ["Revenue"], str([x["name"] for x in r["rows"] if not x["hidden"]]))
        r = search("zzz")
        report("no match: every section hidden, 'No figures match.'", r["nomatch"] and all(s["hidden"] for s in r["sections"]))
        r = search("")
        report("clearing the search brings every row back", [x["id"] for x in r["rows"] if not x["hidden"]] == initial)

        def sort(value):
            d.execute_script(f"const s = {CARD}.querySelector('.sort'); s.value = arguments[0]; s.dispatchEvent(new Event('change'));", value)
            return d.execute_script(ROWS)

        r = sort("az")
        ok = all([x for x in s["rows"]] == sorted(s["rows"], key=lambda i: next(y["name"] for y in r["rows"] if y["id"] == i).lower()) for s in r["sections"])
        report("sort: Metric A–Z within each section", ok, str([[next(y["name"] for y in r["rows"] if y["id"] == i) for i in s["rows"]] for s in r["sections"]]))
        r = sort("change")
        def size(i):
            pill = next(y["pill"] for y in r["rows"] if y["id"] == i)
            n = float(re.sub(r"[^\d.]", "", pill) or -1)
            return n / 100 if "bps" in pill and n >= 0 else n
        ok = all([size(i) for i in s["rows"]] == sorted([size(i) for i in s["rows"]], reverse=True) for s in r["sections"])
        report("sort: Biggest change first", ok, str([[size(i) for i in s["rows"]] for s in r["sections"]]))
        r = sort("page")
        report("sort: Page order restores the original order", [x["id"] for x in r["rows"]] == initial)
    finally:
        d.quit()


def narrow_window():
    d = make_driver(820, 900, reduced=True)
    try:
        start(d, "test-page")
        facts = facts_by_id(d)
        click(d, ".see-all")
        time.sleep(0.3)
        s = d.execute_script(STATE)
        report("under 900px it covers the whole window, with no resize edge",
               s["rect"]["left"] == 0 and abs(s["rect"]["width"] - s["view"]["w"]) <= 1 and s["grip"] == "none", json.dumps(s))
        shot(d, "narrow-test-page-light", figures=False)
        r = d.execute_script(ROWS)
        two = [x["name"] for x in r["rows"] if x["cellLines"] > 1 or x["nameLines"] > 1 or x["subLines"] > 1]
        report("rows still one line (plus the prior) at this width", not two, str(two))
        fid = r["rows"][0]["id"]
        d.execute_script(f"{CARD}.querySelectorAll('.row')[0].click()")
        d.execute_script(f"{CARD}.querySelectorAll('.row')[0].querySelector('.show').click()")
        ok, got = jumped(d, facts[fid])
        s = d.execute_script(STATE)
        report("Show on page in a full-window view goes back to the card first, then jumps", ok and s["cardShown"] and not s["expanded"], f"{got} {json.dumps(s)}")
    finally:
        d.quit()


def exports():
    d = make_driver(1300, 900, reduced=True)
    try:
        start(d, "test-page")
        d.execute_cdp_cmd("Browser.setDownloadBehavior", {"behavior": "allow", "downloadPath": str(DOWNLOADS)})
        click(d, ".see-all")
        time.sleep(0.3)
        click(d, ".export")
        items = d.execute_script(f"return [...{CARD}.querySelectorAll('.menu button')].map(b => b.textContent)")
        report("Export menu: Download Excel, Download CSV, Copy table, Copy summary, Copy as notes, Save as PDF",
               items == ["Download Excel", "Download CSV", "Copy table", "Copy summary", "Copy as notes", "Save as PDF"], str(items))
        escape_key(d)
        s = d.execute_script(STATE)
        report("Escape closes the export menu first (the view stays open)", s["expanded"] and d.execute_script(f"return {CARD}.querySelector('.menu').hidden"))

        for f in DOWNLOADS.glob("*"):
            f.unlink()
        click(d, ".export")
        click(d, ".menu .xlsx")
        end = time.time() + 15
        files = []
        while time.time() < end and not files:
            files = list(DOWNLOADS.glob("*.xlsx"))
            time.sleep(0.2)
        time.sleep(0.5)
        if not files:
            report("Download Excel from the menu", False, "no file")
            return
        path = files[0]
        problems = xlsx_check.structure(path)
        report("the Excel file is well formed", not problems, str(problems[:3]))
        info = xlsx_check.read(path)
        report("two sheets: Overview first, then All data", info["sheets"] == ["Overview", "All data"], str(info["sheets"]))
        ov = info["overview"]
        text = [[c["value"] for c in row] for row in ov["rows"]]
        bold = [[c["bold"] for c in row] for row in ov["rows"]]
        report("Overview: a title block (company and ticker, page, address, dates)",
               text[0][0] == "Lilypad Holdings, Inc. (LILY)" and bold[0][0] and text[1][0] == "Lilypad Holdings Reports Third Quarter 2026 Results"
               and str(text[2][0]).startswith("file:") and str(text[3][0]).startswith("Published 2026-10-21 · Captured "), str(text[:4]))
        report("Overview: the summary", any(r and r[0] == "Summary (built from page figures)" for r in text) and any(r and str(r[0]).startswith("• Revenue rose 14.2%") for r in text))
        heads = [i for i, r in enumerate(text) if r and isinstance(r[0], str) and re.fullmatch(r".+ \(\d+\)", r[0]) and bold[i][0]]
        report("Overview: one table per section, headings in bold", [text[i][0] for i in heads] == ["Reported results (19)", "Guidance and outlook (4)", "Also caught (2)"], str([text[i][0] for i in heads]))
        report("…each with a bold Metric, Figure, Change, Prior, Period header",
               all(text[i + 1][:5] == ["Metric", "Figure", "Change", "Prior", "Period"] and all(bold[i + 1][:5]) for i in heads))
        gp = next(r for r in ov["rows"] if r and r[0]["value"] == "Gross profit")
        report("…figures formatted as numbers (Gross profit $209.9M, 19.1%, prior $176.2M, full period text)",
               gp[1]["value"] == 209900000 and "M" in gp[1]["format"] and abs(gp[2]["value"] - 0.191) < 1e-9 and "%" in gp[2]["format"]
               and gp[3]["value"] == 176200000 and "M" in gp[3]["format"] and gp[4]["value"] == "Q3 2026",
               str([(c["value"], c["format"]) for c in gp]))
        report("…no filters or frozen header on the Overview, fitted columns", ov["freeze"] is None and not ov["filter"] and 10 <= ov["widths"]["A"] <= 47, json.dumps([ov["freeze"], ov["filter"], ov["widths"]]))
        report("All data: the full export, unchanged (CSV columns without 'figure', bold frozen header, filters)",
               info["header"][0] == "format_version" and len(info["header"]) == 26 and info["freeze"] == "A2" and info["filter"] and info["headerBold"], str(info["header"][:3]))
        shown = xlsx_check.excel(path)
        if shown is None:
            skip("Excel isn't installed: the Overview sheet wasn't opened in Excel")
        else:
            ovx = shown.get("overview") or []
            gpx = next((r for r in ovx if r and r[0] == "Gross profit"), None)
            report("opens in Excel with no repair; the Overview shows $209.9M, 19.1%, $176.2M as on the card",
                   not shown["repaired"] and gpx is not None and gpx[1] == "$209.9M" and gpx[2] in ("19.1%", "+19.1%") and gpx[3] == "$176.2M", str(gpx))
            report("…and All data still has its filters and frozen header in Excel", shown["filter"] and shown["frozen"])

        for f in DOWNLOADS.glob("*"):
            f.unlink()
        click(d, ".export")
        click(d, ".menu .csv")
        end = time.time() + 15
        csvs = []
        while time.time() < end and not csvs:
            csvs = list(DOWNLOADS.glob("*.csv"))
            time.sleep(0.2)
        time.sleep(0.3)
        header = csvs[0].read_text(encoding="utf-8-sig").splitlines()[0] if csvs else ""
        report("Download CSV from the menu: format v1, unchanged", header.startswith("format_version,company,ticker,metric") and header.count(",") == 26, header[:60])
        d.execute_cdp_cmd("Browser.grantPermissions", {"permissions": ["clipboardReadWrite", "clipboardSanitizedWrite"]})
        click(d, ".export")
        d.execute_script(f"{CARD}.querySelector('.menu .copy').click()")
        time.sleep(0.3)
        status = d.execute_script(f"return {CARD}.querySelector('.panel .status').textContent")
        report("Copy table from the menu", status == "Copied ✓", status)
    finally:
        d.quit()


def looks_and_motion():
    # With motion on: the panel slides in. Dark mode: its own colours.
    d = make_driver(1300, 900)
    try:
        media(d, "dark")
        start(d, "test-page")
        click(d, ".see-all")
        anims = d.execute_script(STATE)["anims"]
        time.sleep(0.5)
        s = d.execute_script(STATE)
        report("with motion: it slides in", anims >= 1, str(anims))
        report("dark mode: dark panel", s["bg"] == "rgb(29, 36, 32)", s["bg"])
        shot(d, "test-page-dark")
    finally:
        d.quit()
    d = make_driver(1300, 900, reduced=True)
    try:
        start(d, "test-page")
        click(d, ".see-all")
        s = d.execute_script(STATE)
        report("reduced motion: no slide", s["anims"] == 0, str(s["anims"]))
        report("light mode: white panel", s["bg"] == "rgb(255, 255, 255)", s["bg"])
        time.sleep(0.3)
        shot(d, "test-page-light")
    finally:
        d.quit()


def forbes_page():
    """Step 22: a stock's day. Market cap merged, share prices labelled, moves with arrows."""
    if not available("forbes-anthropic"):
        return
    for scheme in ("light", "dark"):
        d = make_driver(1300, 900, reduced=True)
        try:
            media(d, scheme, True)
            start(d, "forbes-anthropic")
            click(d, ".see-all")
            time.sleep(0.4)
            if scheme == "light":
                r = d.execute_script(ROWS)
                secs = {s["key"]: s for s in r["sections"]}
                byid = {x["id"]: x for x in r["rows"]}
                market = [byid[i] for i in secs.get("market", {}).get("rows", [])]
                names = [(x["name"], x["fig"].strip()) for x in market]
                report("forbes: a 'Markets and valuation' section, and no 'Reported results'",
                       "market" in secs and secs["market"]["title"] == "Markets and valuation" and "results" not in secs, str([(s["key"], s["title"]) for s in r["sections"]]))
                report("forbes: one market cap row, the precise $1.58T", [n for n in names if n[0] == "Market cap"] == [("Market cap", "$1.58T")], str(names))
                report("forbes: Meta's $1.6T is its own row (Meta market cap)", ("Meta market cap", "$1.6T") in names, str(names))
                prices = [n[1] for n in names if n[0] == "Anthropic share price"]
                report("forbes: the three share prices are labelled, in Markets and valuation", sorted(prices) == sorted(["$122.90", "$118.62", "$97.17"]), str(names))
                report("forbes: the $83 is the IPO price", ("IPO price", "$83") in names, str(names))
                moves = {x["fig"].strip(): x["pill"] for x in market if "shares" in x["name"]}
                report("forbes: the 9% and 6.1% moves have up arrows", moves.get("9%", "").startswith("▲") and moves.get("6.1%", "").startswith("▲"), str(moves))
                also = [byid[i]["fig"].strip() for i in secs.get("also", {}).get("rows", [])]
                report("forbes: no share price left in Also caught", not set(also) & {"$122.90", "$118.62", "$97.17", "$83", "6.1%"}, str(also))
                thu = [x["period"] for x in market if x["periodTitle"] == "Thursday morning"]
                report("forbes: 'Thursday morning' shows as 'Thu AM', not cut off", thu and all(p == "Thu AM" for p in thu) and not any(x["periodCut"] for x in r["rows"]), str(thu))
                s = d.execute_script(STATE)
                report("forbes: the frog is fully in view", s["frogRect"] and s["frogRect"]["top"] >= 0 and s["frogRect"]["left"] >= 0 and s["frogRect"]["right"] <= s["view"]["w"], json.dumps(s["frogRect"]))
            shot(d, f"forbes-{scheme}")
            d.execute_script(f"{CARD}.querySelector('.row').click()")
            time.sleep(0.2)
            d.execute_script(f"{CARD}.querySelector('.row.open').scrollIntoView({{block: 'center'}})")
            shot(d, f"forbes-row-source-{scheme}", figures=False)
        finally:
            d.quit()
    # The narrow, full-window layout: the frog sits inside the header, fully visible.
    d = make_driver(820, 900, reduced=True)
    try:
        start(d, "forbes-anthropic")
        click(d, ".see-all")
        time.sleep(0.3)
        s = d.execute_script(STATE)
        overlap = d.execute_script(f"const i = {CARD}.querySelector('.phead .icon').getBoundingClientRect(); return i.left")
        report("forbes, narrow window: the frog is fully in view and clear of the header's icon",
               s["frogRect"]["left"] >= 0 and s["frogRect"]["top"] >= 0 and s["frogRect"]["right"] <= overlap + 2, json.dumps([s["frogRect"], overlap]))
        shot(d, "forbes-narrow-light", figures=False)
    finally:
        d.quit()


def other_pages():
    # The news fixture: market moves.
    d = make_driver(1300, 900, reduced=True)
    try:
        start(d, "news-page")
        click(d, ".see-all")
        time.sleep(0.3)
        r = d.execute_script(ROWS)
        keys = [s["key"] for s in r["sections"]]
        report("news page: a Market moves section, and market moves as key figures",
               "market" in keys and any(t["metric"] in ("S&P 500", "Nasdaq", "Reedline Systems shares") for t in r["tiles"]), f"{keys} {[t['metric'] for t in r['tiles']]}")
        shot(d, "news-page-light")
    finally:
        d.quit()
    if available("nvidia-release"):
        for scheme in ("light", "dark"):
            d = make_driver(1300, 900, reduced=True)
            try:
                media(d, scheme, True)
                start(d, "nvidia-release")
                click(d, ".see-all")
                time.sleep(0.4)
                r = d.execute_script(ROWS)
                if scheme == "light":
                    chips = [c[0] for c in r["chips"]]
                    report("[live] nvidia-release: GAAP and Non-GAAP chips (the page has both)", "GAAP" in chips and "Non-GAAP" in chips, str(chips))
                    if "GAAP" in chips:
                        d.execute_script(f"{CARD}.querySelector('[data-chip=gaap]').click()")
                        rr = d.execute_script(ROWS)
                        shown = [x for x in rr["rows"] if not x["hidden"]]
                        report("[live] nvidia-release: GAAP shows only GAAP figures", shown and all("GAAP" in x["tags"] or x["name"].startswith("GAAP") for x in shown), str([(x["name"], x["tags"]) for x in shown][:6]))
                        d.execute_script(f"{CARD}.querySelector('[data-chip=non-gaap]').click()")
                        rr = d.execute_script(ROWS)
                        shown = [x for x in rr["rows"] if not x["hidden"]]
                        report("[live] nvidia-release: Non-GAAP shows only non-GAAP figures", shown and all("non-GAAP" in x["tags"] for x in shown), str([(x["name"], x["tags"]) for x in shown][:6]))
                        d.execute_script(f"{CARD}.querySelector('[data-chip=all]').click()")
                    two = [x["name"] for x in r["rows"] if x["cellLines"] > 1 or x["nameLines"] > 1 or x["subLines"] > 1]
                    report("[live] nvidia-release: no row past two lines", not two, str(two))
                time.sleep(0.3)
                shot(d, f"nvidia-release-{scheme}")
            finally:
                d.quit()

    # Saved corpus pages, for review by eye (loaded with their own scripts off, as the survey does).
    for name, file in CORPUS_PAGES.items():
        path = CORPUS / file
        if not path.exists():
            skip(f"{name}: saved page not found in test-pages/local/corpus/ (screenshot skipped)")
            continue
        for scheme in ("light", "dark"):
            d = make_driver(1300, 900, reduced=True)
            try:
                media(d, scheme, True)
                d.execute_cdp_cmd("Emulation.setScriptExecutionDisabled", {"value": True})
                get(d, path.as_uri())
                d.execute_cdp_cmd("Emulation.setScriptExecutionDisabled", {"value": False})
                time.sleep(1)
                add_css(d)
                release(d)
                s = wait_for_card(d)
                if not s["card"]:
                    report(f"{name}: a card to expand", False)
                    continue
                click(d, ".see-all")
                time.sleep(0.4)
                if scheme == "light":
                    r = d.execute_script(ROWS)
                    two = [x["name"] for x in r["rows"] if x["cellLines"] > 1 or x["nameLines"] > 1 or x["subLines"] > 1]
                    report(f"{name}: no row past two lines", not two, str(two))
                shot(d, f"{name}-{scheme}")
            finally:
                d.quit()


if __name__ == "__main__":
    import sys

    groups = (opening_and_closing, remembered_and_resizing, contents_and_rows, filters_search_sort, narrow_window, exports, looks_and_motion, forbes_page, other_pages)
    only = next((a.split("=", 1)[1].split(",") for a in sys.argv if a.startswith("--only=")), None)  # --only=other_pages,exports
    for check in groups:
        if only and check.__name__ not in only:
            continue
        try:
            check()
        except Exception as error:  # one group's crash is reported, and the rest still run
            report(f"{check.__name__} ran to the end", False, str(error).splitlines()[0][:200])
    finish()
