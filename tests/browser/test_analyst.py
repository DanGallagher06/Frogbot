"""Step 28: Analyst mode's analysis sections, and Reader getting lighter.

Covers, in Analyst on the earnings sample: the sections (Comparison, Margins and ratios, Segments,
GAAP vs non-GAAP, Guidance, Worth checking) in the spec's order between the tiles and the existing
sections, empty ones hidden; page figures jumping to the page; calculated figures marked "calc",
explaining their formula and highlighting their source figures; the Worth checking "Show"
buttons; the sections in Copy as notes, Save as PDF and the Excel Overview; the CSV staying
format v1 with calculated rows qualified "calculated"; Escape restoring the page exactly.
In Reader: the card always (even with the expanded view remembered), "Show all numbers" off,
the "Switch to Analyst" line (shown when Analyst would add a section, hidden with suggestions
off, switching mode when clicked), and Reader's exports carrying no calculated rows.
On the saved Microsoft and Coca-Cola releases: Analyst's sections, restored exactly afterwards.
Screenshots go to test-pages/local/screens/step28/.

    uv run --with selenium --with openpyxl --with pillow --with pywin32 python tests/browser/test_analyst.py
"""

import json
import pathlib
import tempfile
import time

import xlsx_check
from common import LOCAL, ROOT, SCREENS, finish, make_driver, media, report, skip
from test_trade import HIDE_CONSENT, SHOW_CONSENT, CARD, CORPUS, DONE, HOST, LEFT, RELEASE, difference, download_csv, run, start, stats, wait_for

SHOTS = SCREENS / "step28"
DOWNLOADS = pathlib.Path(tempfile.mkdtemp(prefix="frogbot-analyst-"))
ORDER = ["comparison", "margins", "segments", "gaap", "guidance", "checks"]
TEST = "window.__frogbotTestMode = true;"
STORE = r"""
window.chrome = window.chrome || {};
sessionStorage.setItem('__frogbotStore', JSON.stringify(%s));
chrome.storage = { local: {
  _all() { try { return JSON.parse(sessionStorage.getItem('__frogbotStore') || '{}'); } catch { return {}; } },
  get(defaults) { return Promise.resolve({ ...(defaults || {}), ...this._all() }); },
  set(values) { sessionStorage.setItem('__frogbotStore', JSON.stringify({ ...this._all(), ...values })); return Promise.resolve(); },
} };
"""
PULSED = "document.querySelectorAll('.frogbot-pulse, .frogbot-outline').length"
SECTIONS = f"[...{CARD}.querySelectorAll('section.an')].map(s => s.dataset.analysis)"


def shot(d, name):
    SHOTS.mkdir(parents=True, exist_ok=True)
    d.save_screenshot(str(SHOTS / f"{name}.png"))


def esc(d):
    for _ in range(4):
        d.execute_script("document.dispatchEvent(new KeyboardEvent('keydown', {key: 'Escape'}))")
        time.sleep(0.25)
        if not d.execute_script(f"return !!{HOST}"):
            break
    time.sleep(0.3)


def sections_layout(d):
    """The analysis sections, in order, and whether they all sit before the first existing section."""
    return d.execute_script(f"""const root = {CARD};
      const an = [...root.querySelectorAll('section.an')];
      const firstSec = root.querySelector('.sec');
      return {{ keys: an.map(s => s.dataset.analysis), titles: an.map(s => s.querySelector('h3').textContent),
        before: an.every(s => !firstSec || (s.compareDocumentPosition(firstSec) & Node.DOCUMENT_POSITION_FOLLOWING)),
        empty: an.filter(s => s.children.length < 2).map(s => s.dataset.analysis) }};""")


def analyst_sample(d):
    before, done, _ = run(d, RELEASE, mode="analyst", before_js=TEST)
    st = stats(d)
    errors = d.execute_script("return window.__frogbotErrors")
    report("Analyst on the earnings sample: the run ends with no errors", done and not errors, json.dumps(errors))
    expanded = d.execute_script("return FrogbotCard.isExpanded()")
    report("…and opens the expanded view", expanded is True)
    lay = sections_layout(d)
    wanted = [k for k in ORDER if k in (st.get("analysis") or [])]
    report("…its analysis sections in the spec's order (Comparison, Margins, Segments, GAAP vs non-GAAP, Guidance, Worth checking)",
           lay["keys"] == wanted and len(wanted) >= 4, json.dumps(lay))
    report("…between the tiles and the existing sections, with no empty section shown", lay["before"] and not lay["empty"], json.dumps(lay))
    for key in ("comparison", "margins", "segments", "guidance"):
        report(f"…a {key} section on this page", key in lay["keys"], json.dumps(lay["keys"]))
    head = d.execute_script(f"return [...{CARD}.querySelectorAll('section.an[data-analysis=comparison] thead th')].map(t => t.textContent)")
    report("Comparison: columns Metric | current period | prior period | Change", len(head) == 4 and head[0] == "Metric" and head[3] == "Change" and head[1] != head[2], json.dumps(head))
    seg = d.execute_script(f"return {CARD}.querySelector('section.an[data-analysis=segments]').textContent")
    report("Segments: revenue, share of total and change, with the total", "Share of total" in seg and "Total revenue" in seg, seg[:300])
    guid = d.execute_script(f"return [...{CARD}.querySelectorAll('section.an[data-analysis=guidance] .an-status')].map(s => s.textContent)")
    report("Guidance: a status for each row (Raised, Lowered, Held, New…)", bool(guid) and all(g in ("Raised", "Lowered", "Held", "New", "Widened", "Narrowed") for g in guid), json.dumps(guid))

    # Page figures jump to the page.
    d.execute_script(f"{CARD}.querySelector('section.an .an-fig').click()")
    time.sleep(0.5)
    report("a page figure in a section jumps to it on the page (highlighted)", d.execute_script(f"return {PULSED}") >= 1)

    # Calculated figures: marked, explained, their source figures highlighted.
    calcs = d.execute_script(f"return [...{CARD}.querySelectorAll('section.an .an-calc')].map(b => [b.textContent, b.querySelector('.an-tag') && b.querySelector('.an-tag').textContent])")
    report("calculated figures are marked 'calc'", bool(calcs) and all(t == "calc" for _, t in calcs), json.dumps(calcs[:6]))
    n = len(calcs)
    checked = []
    for i in range(min(n, 12)):
        r = d.execute_script(f"""const b = [...{CARD}.querySelectorAll('section.an .an-calc')][{i}];
          b.click();
          const box = b.closest('section.an').querySelector('.an-explain:not([hidden])');
          return box ? {{ note: box.querySelector('.r-where').textContent, formula: box.querySelector('.r-formula').textContent,
            expanded: b.getAttribute('aria-expanded'), title: b.title }} : null;""")
        if not r:
            checked.append([i, "no box"])
            continue
        d.execute_script(f"[...{CARD}.querySelectorAll('section.an .an-explain:not([hidden]) .show')][0].click()")
        time.sleep(0.45)
        pulsed = d.execute_script(f"return {PULSED}")
        ok = r["note"].startswith("Calculated from ") and r["formula"] and r["expanded"] == "true" and pulsed >= 1
        if not ok:
            checked.append([i, r, pulsed])
        # Close it again (the panel collapses only when full-window).
        d.execute_script(f"const b = [...{CARD}.querySelectorAll('section.an .an-calc')][{i}]; if (b.getAttribute('aria-expanded') === 'true') b.click();")
    report(f"each calculated figure ({min(n, 12)} tried) shows 'Calculated from …' and its formula, and 'Show the figures' highlights its sources",
           n > 0 and not checked, json.dumps(checked)[:600])
    sample = d.execute_script(f"""const b = {CARD}.querySelector('section.an .an-calc'); b.click();
      const box = b.closest('section.an').querySelector('.an-explain:not([hidden])'); return box.innerText;""")
    shot(d, "analyst-sample-explain")
    report("…e.g. " + sample.replace("\n", " · ")[:120], bool(sample))
    d.execute_script(f"const b = {CARD}.querySelector('section.an .an-calc'); if (b.getAttribute('aria-expanded') === 'true') b.click();")

    checks = d.execute_script(f"return [...{CARD}.querySelectorAll('section.an[data-analysis=checks] li')].map(li => [li.dataset.check, li.querySelector('.an-check-text').textContent])")
    if checks:
        d.execute_script(f"{CARD}.querySelector('section.an[data-analysis=checks] .an-show').click()")
        time.sleep(0.45)
        report("Worth checking: each item has a 'Show' button highlighting its figures", d.execute_script(f"return {PULSED}") >= 1, json.dumps(checks))
    else:
        report("Worth checking: nothing to flag on the sample, so the section is hidden", "checks" not in lay["keys"])
    shot(d, "analyst-sample")

    # Exports.
    notes = d.execute_script("return FrogbotCard.notes()")
    titles = d.execute_script("return FrogbotAnalysis.SECTION_TITLES")
    in_notes = [titles[k] for k in lay["keys"] if titles[k] not in notes["text"]]
    report("Copy as notes: every section, in text and HTML", not in_notes and all(titles[k] in notes["html"] for k in lay["keys"]), json.dumps(in_notes))
    brief = d.execute_script("return FrogbotCard.briefHtml()")
    report("Save as PDF: every section in the brief", all(titles[k] in brief for k in lay["keys"]), "")
    # The card's own downloads (the same rows as the expanded view's Export menu).
    d.execute_script("FrogbotCard.collapse({ focus: false, remember: false })")
    time.sleep(0.4)
    got = download_csv(d, menu=False)
    header, rows = got if got else (None, [])
    calc_rows = [r for r in rows if "calculated" in (r.get("qualifiers") or "").split(";")]
    report("CSV: still format version 1, same columns as Reader", header is not None and header == reader_header(), json.dumps(header))
    report("CSV: calculated rows carry the qualifier 'calculated', the formula in source_text",
           bool(calc_rows) and all(r["format_version"] == "1" and r["source_text"] and r["metric"] for r in calc_rows), json.dumps(calc_rows[:2])[:400])
    xlsx = download_xlsx(d)
    if xlsx:
        cells = " ".join(str(c.get("value")) for row in xlsx["overview"]["rows"] for c in row if c)
        report("Excel Overview: every section", all(titles[k] in cells for k in lay["keys"]), "")
        quals = [str((r.get("qualifiers") or {}).get("value") or "") for r in xlsx["rows"]]
        report("Excel All data: the calculated rows too", any("calculated" in q for q in quals), "")
    else:
        report("Excel: downloaded", False)
    esc(d)
    after = d.execute_script("return document.body.innerHTML")
    report("Analyst: Escape restores the page exactly", d.execute_script(f"return {LEFT}") == 0 and after == before, difference(before, after))


def download_xlsx(d):
    for f in DOWNLOADS.glob("*"):
        f.unlink()
    d.execute_cdp_cmd("Browser.setDownloadBehavior", {"behavior": "allow", "downloadPath": str(DOWNLOADS)})
    d.execute_script(f"{CARD}.querySelector('.card .xlsx').click()")
    end = time.time() + 15
    files = []
    while time.time() < end and not files:
        files = list(DOWNLOADS.glob("*.xlsx"))
        time.sleep(0.2)
    time.sleep(0.4)
    return xlsx_check.read(files[0]) if files else None


_READER_HEADER = []


def reader_header():
    return _READER_HEADER[0] if _READER_HEADER else None


def reader_sample(d):
    # Even with the expanded view remembered, Reader ends on the card.
    open_store = json.dumps({"expandedView": True})
    from test_trade import load_page
    load_page(d, RELEASE)
    d.execute_script(STORE % open_store)
    before, done, _ = run(d, RELEASE, mode="reader", load=False, before_js=TEST)
    report("Reader: always ends on the card, even with the expanded view remembered", done and d.execute_script("return FrogbotCard.isExpanded()") is False)
    offer = d.execute_script(f"const p = {CARD}.querySelector('.foot .offer-analysis'); return p ? [p.innerText, !!p.querySelector('button')] : null")
    report("Reader: the line 'Want margins, segments and comparisons? Switch to Analyst' in the card's footer",
           bool(offer) and offer[0].startswith("Want margins, segments and comparisons?") and "Switch to Analyst" in offer[0] and offer[1], json.dumps(offer))
    st = stats(d)
    report("Reader: no analysis worked out (stats.analysis empty), the offer recorded", not st.get("analysis") and bool(st.get("offerAnalysis")), json.dumps([st.get("analysis"), st.get("offerAnalysis")]))
    for scheme in ("light", "dark"):
        media(d, scheme)
        time.sleep(0.3)
        shot(d, f"reader-card-offer-{scheme}")
    media(d, "light")
    got = download_csv(d, menu=False)
    if got:
        header, rows = got
        _READER_HEADER[:] = [header]
        report("Reader's CSV: no calculated rows", not any("calculated" in (r.get("qualifiers") or "").split(";") for r in rows), "")
    notes = d.execute_script("return FrogbotCard.notes()")
    titles = [t for t in d.execute_script("return Object.values(FrogbotAnalysis.SECTION_TITLES)") if t != "Guidance"]  # Guidance was there before
    report("Reader's notes: no analysis sections", not any(t in notes["text"].splitlines() for t in titles), "")
    # See all: the expanded view, with "Show all numbers" off and no analysis sections.
    d.execute_script(f"{CARD}.querySelector('.see-all').click()")
    time.sleep(0.6)
    chip = d.execute_script(f"const c = {CARD}.querySelector('[data-chip=numbers]'); return c ? c.getAttribute('aria-pressed') : 'no chip'")
    other = d.execute_script(f"const s = {CARD}.querySelector('.sec[data-section=other]'); return !!s && !s.hidden")
    report("Reader's expanded view: 'Show all numbers' off (the sample has no other numbers, so no chip either)", chip in ("false", "no chip") and not other, str([chip, other]))
    report("Reader's expanded view: no analysis sections", d.execute_script(f"return {SECTIONS}.length") == 0)
    d.execute_script("FrogbotCard.collapse({ focus: false, remember: false })")
    time.sleep(0.5)
    # The line switches to Analyst.
    d.execute_script(f"{CARD}.querySelector('.foot .offer-analysis button').click()")
    switched = wait_for(d, DONE, 90) and wait_for(d, f"!!{HOST} && {SECTIONS}.length > 0", 15)
    st = stats(d)
    report("Reader: clicking 'Switch to Analyst' reruns in Analyst, with its sections", switched and st.get("mode") in ("analyst", None) and bool(st.get("analysis")), json.dumps(st.get("mode")))
    esc(d)
    after = d.execute_script("return document.body.innerHTML")
    report("Reader → Analyst: Escape restores the page exactly", after == before, difference(before, after))

    # A page with numbers no fact caught: the chip is there, and off.
    msft = CORPUS / "microsoft-fy27-q1-press-release.html"
    if msft.exists():
        run(d, msft, mode="reader", timeout=150, before_js=TEST)
        d.execute_script(f"{CARD}.querySelector('.see-all').click()")
        time.sleep(0.6)
        chip = d.execute_script(f"const c = {CARD}.querySelector('[data-chip=numbers]'); return c ? c.getAttribute('aria-pressed') : 'no chip'")
        other = d.execute_script(f"const s = {CARD}.querySelector('.sec[data-section=other]'); return !!s && !s.hidden")
        report("Reader on Microsoft's release: 'Show all numbers' there and off, its section hidden", chip == "false" and not other, str([chip, other]))
        esc(d)

    # Suggestions off: no line.
    run(d, RELEASE, mode="reader", before_js=TEST + "window.__frogbotSuggest = false;")
    report("Reader with suggestions off: no 'Switch to Analyst' line", d.execute_script(f"return !!{CARD}.querySelector('.offer-analysis')") is False)
    esc(d)
    # A page where Analyst adds nothing: no line.
    news = ROOT / "test-pages" / "news.html"
    run(d, news, mode="reader", before_js=TEST)
    adds = d.execute_script("return FrogbotAnalysis.addsSections(window.__frogbotFacts || [])")
    shown = d.execute_script(f"return !!{HOST} && !!{CARD}.querySelector('.offer-analysis')")
    report("Reader: the line only when Analyst would add a section", shown == bool(adds), json.dumps([adds, shown]))
    esc(d)


CORPUS_PAGES = [
    ("microsoft", CORPUS / "microsoft-fy27-q1-press-release.html"),
    ("coca-cola", CORPUS / "coca-cola-q3-2026-results.html"),
]


def corpus(d):
    for short, path in CORPUS_PAGES:
        if not path.exists():
            skip(f"{path.name} isn't saved locally")
            continue
        before, done, _ = run(d, path, mode="analyst", timeout=150, before_js=TEST)
        errors = d.execute_script("return window.__frogbotErrors")
        lay = sections_layout(d)
        report(f"corpus {short}: Analyst runs with no errors, sections {lay['keys']}", done and not errors and bool(lay["keys"]), json.dumps(errors))
        report(f"corpus {short}: sections in order, none empty", lay["keys"] == [k for k in ORDER if k in lay["keys"]] and not lay["empty"], json.dumps(lay))
        # Screenshots: the panel scrolled to the first and the last analysis section (the page's
        # own consent dialog hidden for the screenshot only, as in test_trade).
        for i, which in enumerate(("section.an", "section.an:last-of-type")):
            d.execute_script(f"""const s = {CARD}.querySelector('{which}'); let box = s && s.parentElement;
              while (box && !(box.scrollHeight > box.clientHeight + 4 && /auto|scroll/.test(getComputedStyle(box).overflowY))) box = box.parentElement;
              if (box) box.scrollTop += s.getBoundingClientRect().top - box.getBoundingClientRect().top - 8;""")
            time.sleep(0.4)
            d.execute_script(HIDE_CONSENT)
            time.sleep(0.2)
            shot(d, f"analyst-{short}" + ("-2" if i else ""))
            d.execute_script(SHOW_CONSENT)
        esc(d)
        after = d.execute_script("return document.body.innerHTML")
        report(f"corpus {short}: Escape restores the page exactly", after == before, difference(before, after))


def main():
    d = make_driver(1300, 900, reduced=True)
    try:
        for group in (reader_sample, analyst_sample, corpus):
            try:
                group(d)
            except Exception as e:  # one group failing shouldn't hide the others
                report(f"{group.__name__} ran to the end", False, (repr(e) + " " + str(getattr(e, "msg", "")))[:600]); import traceback; traceback.print_exc()
    finally:
        d.quit()
    finish()


if __name__ == "__main__":
    main()
