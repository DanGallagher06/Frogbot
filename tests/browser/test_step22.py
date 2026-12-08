"""Step 22 part 2: frog speed, the coverage line and other numbers, Copy as notes, Save as PDF.

Covers: "Quick hop" against the full show (the same hops and flicks, the results straight away,
and the remembered expanded view opening at once), reduced motion staying instant either way;
the coverage line on the card, in the expanded view and in the Excel Overview; "Show all
numbers" and its "Other numbers on this page" section (grouped by type, nothing a fact already
has, every row jumping to its number, the page restored exactly afterwards); the notes text and
HTML, and the notes pasted into Microsoft Word (when installed) and as plain text; the PDF
brief, its print dialog frame, and a printed sample. Screenshots go to
test-pages/local/screens/step22/, the PDF sample and the pasted notes to test-pages/local/exports/.

    uv run --with selenium --with openpyxl --with pillow --with pywin32 python tests/browser/test_step22.py
"""

import base64
import json
import pathlib
import re
import subprocess
import sys
import tempfile
import time

import xlsx_check
from card_helpers import CARD, wait_for_card
from common import LOCAL, ROOT, SCREENS, add_css, available, finish, make_driver, media, open_page, release, report, skip

SHOTS = SCREENS / "step22"
EXPORTS = LOCAL / "exports"
DOWNLOADS = pathlib.Path(tempfile.mkdtemp(prefix="frogbot-step22-"))
STORAGE_STUB = r"""
window.chrome = window.chrome || {};
chrome.storage = { local: {
  _all() { try { return JSON.parse(sessionStorage.getItem('__frogbotStore') || '{}'); } catch { return {}; } },
  get(defaults) { return Promise.resolve({ ...(defaults || {}), ...this._all() }); },
  set(values) { sessionStorage.setItem('__frogbotStore', JSON.stringify({ ...this._all(), ...values })); return Promise.resolve(); },
} };
"""


def shot(d, name):
    SHOTS.mkdir(parents=True, exist_ok=True)
    d.save_screenshot(str(SHOTS / f"{name}.png"))


def timed_run(d, speed, stub=False):
    """Releases the frog at a speed; seconds until the results show, and until the run ends."""
    open_page(d, "test-page")
    if stub:
        d.execute_script(STORAGE_STUB)
    add_css(d)
    d.execute_script(f"window.__frogbotSpeed = '{speed}'")
    t0 = time.time()
    release(d)
    shown = None
    while time.time() - t0 < 60:
        s = d.execute_script(f"const h = document.querySelector('.frogbot-card-host'); return [!!h && !{CARD}.querySelector('.card').classList.contains('measuring'), window.__frogbotRunning]")
        if s[0] and shown is None:
            shown = time.time() - t0
        if s[0] and s[1] is False:
            break
        time.sleep(0.02)
    return shown, time.time() - t0


def speed():
    d = make_driver(1300, 900)
    try:
        flicks = {}
        for sp in ("full", "quick"):
            d.execute_script("1")
            shown, _ = timed_run(d, sp)
            flicks[sp] = (shown, d.execute_script("return document.querySelectorAll('mark.frogbot-num-on').length"))
            d.execute_script("document.dispatchEvent(new KeyboardEvent('keydown', {key: 'Escape'}))")
        (full, full_marks), (quick, quick_marks) = flicks["full"], flicks["quick"]
        report(f"Quick hop: results in {quick:.1f}s against {full:.1f}s for the full show (at least 4x faster)", quick and full and full / quick >= 4, f"{full:.2f}s vs {quick:.2f}s")
        report("Quick hop: every figure is still caught (same highlights as the full show)", quick_marks == full_marks, f"{quick_marks} vs {full_marks}")
        # The remembered expanded view opens straight away with a quick hop.
        timed_run(d, "quick", stub=True)
        d.execute_script(f"{CARD}.querySelector('.see-all').click()")
        time.sleep(0.3)
        d.execute_script(f"{CARD}.querySelector('.panel .close').click()")  # closed from the expanded view: remembered
        shown, _ = timed_run(d, "quick", stub=True)
        state = d.execute_script(f"return [!!{CARD}.querySelector('.panel:not([hidden])'), {CARD}.querySelector('.panel').getAnimations().length]")
        report("Quick hop: the remembered expanded view appears with the results, without a slide", state == [True, 0], str(state))
        frog = d.execute_script(f"const f = document.querySelector('.frogbot-frog').getBoundingClientRect(); const p = {CARD}.querySelector('.panel').getBoundingClientRect(); return [f.left + f.width / 2, p.left, f.top]")
        report("Quick hop: the frog ends up perched on the panel", abs(frog[0] - (frog[1] - 20)) < 6 and frog[2] >= 0, str(frog))
    finally:
        d.quit()
    # Reduced motion: instant either way.
    d = make_driver(1300, 900, reduced=True)
    try:
        times = {sp: timed_run(d, sp)[0] for sp in ("full", "quick")}
        report("reduced motion: instant movement with either speed (the setting doesn't slow it)", abs(times["full"] - times["quick"]) < 1.5, json.dumps(times))
        report("reduced motion: no animations on the card or frog", d.execute_script("return document.getAnimations().filter(a => a.playState === 'running').length") == 0)
    finally:
        d.quit()


def coverage_and_others():
    # The tables page: since step 23 lists every scored figure, its reconciliation rows (never
    # listed) are what's left for "Other numbers on this page".
    d = make_driver(1300, 900, reduced=True)
    try:
        open_page(d, "tables-page")
        before = d.execute_script("return document.body.innerHTML")
        d.execute_script("window.__errs = []; addEventListener('error', e => __errs.push(e.message));")
        add_css(d)
        release(d)
        wait_for_card(d)
        card_line = d.execute_script(f"const c = {CARD}.querySelector('.foot .coverage'); return c ? c.textContent : null")
        m = re.fullmatch(r"Found (\d+) numbers · showing the (\d+) that matter", card_line or "")
        d.execute_script(f"{CARD}.querySelector('.see-all').click()")
        time.sleep(0.3)
        listed = d.execute_script(f"return [...{CARD}.querySelectorAll('.sec:not([data-section=other]) .sec-count')].reduce((n, c) => n + Number(c.textContent), 0)")
        d.execute_script(f"{CARD}.querySelector('.panel .collapse').click()")
        report("card footer: 'Found N numbers · showing the M that matter', M being every figure in the expanded view's sections",
               bool(m) and int(m.group(2)) == listed and int(m.group(1)) >= listed, f"{card_line} ({listed} in the sections)")
        # The count is every non-junk money, percent, points, per-share, multiple and labelled count.
        found = d.execute_script(r"""
          const blocks = FrogbotExtract.getBlocks(FrogbotExtract.findMainContainer());
          const units = FrogbotExtract.buildUnits(blocks, FrogbotScore);
          FrogbotScore.rankUnits(units, { totalWords: blocks.reduce((s, b) => s + b.text.split(/\s+/).length, 0) }); // detects each unit's numbers
          const keep = new Set(['money', 'percent', 'basisPoints', 'percentagePoints', 'perShare', 'multiple']);
          const seen = new Set(); let n = 0;
          for (const u of units) { const base = u.kind === 'row' || !u.sentence ? 0 : u.sentence.start;
            for (const x of u.numbers || []) { if (x.junk || !(keep.has(x.type) || (x.type === 'count' && x.operational))) continue;
              const k = u.blockIndexes[0] + ':' + (base + x.start); if (!seen.has(k)) { seen.add(k); n++; } } }
          return n;""")
        report("the count is every non-junk number in the extracted content (no junk, periods or dates)", m and int(m.group(1)) == found, f"{card_line} vs {found}")
        d.execute_script(f"{CARD}.querySelector('.see-all').click()")
        time.sleep(0.3)
        report("expanded header shows the same coverage line", d.execute_script(f"return {CARD}.querySelector('.pcoverage').textContent") == card_line)
        report("'Other numbers on this page' stays hidden until 'Show all numbers'",
               d.execute_script(f"return {CARD}.querySelector('[data-section=other]').hidden") and d.execute_script(f"return {CARD}.querySelector('[data-chip=numbers]').getAttribute('aria-pressed')") == "false")
        d.execute_script(f"{CARD}.querySelector('[data-chip=numbers]').click()")
        time.sleep(0.2)
        other = d.execute_script(f"""const s = {CARD}.querySelector('[data-section=other]');
          return {{ hidden: s.hidden, collapsed: s.classList.contains('collapsed'), count: +s.querySelector('.sec-count').textContent,
            types: [...s.querySelectorAll('.subgroup:not([hidden]) .subhead')].map(h => h.textContent),
            rows: [...s.querySelectorAll('.row')].map(r => ({{ fig: r.querySelector('.r-fig').textContent.trim(), chev: !!r.querySelector('.r-chev'), id: r.dataset.factId }})),
            all: {CARD}.querySelector('[data-chip=all]').getAttribute('aria-pressed') }}""")
        report("'Show all numbers' adds the section last, collapsed, grouped by type, with chevrons",
               not other["hidden"] and other["collapsed"] and bool(other["types"]) and all(r["chev"] for r in other["rows"])
               and d.execute_script(f"return [...{CARD}.querySelectorAll('.sec')].pop().dataset.section") == "other", json.dumps({k: other[k] for k in ("hidden", "collapsed", "types")}))
        report("its count is the numbers no fact has (found minus those caught)", other["count"] == len(other["rows"]) and 0 < other["count"] < int(m.group(1)), str(other["count"]))
        figures = set(d.execute_script(f"return [...{CARD}.querySelectorAll('.sec:not([data-section=other]) .r-fig')].map(x => x.textContent.trim())"))
        report("…and none of them is a figure already shown", not any(r["fig"] in figures for r in other["rows"]), str([r["fig"] for r in other["rows"] if r["fig"] in figures]))
        d.execute_script(f"{CARD}.querySelector('[data-section=other] .sec-toggle').click()")
        bad = []
        for i, r in enumerate(other["rows"][:8]):
            d.execute_script(f"const row = {CARD}.querySelectorAll('[data-section=other] .row')[{i}]; row.click(); row.querySelector('.show').click();")
            time.sleep(0.1)
            pulsed = d.execute_script("return [...document.querySelectorAll('mark.frogbot-pulse, mark.frogbot-outline')].map(m => m.textContent.replace(/\\s+/g, ' ').trim())")
            if " ".join(pulsed) != r["fig"]:
                bad.append((r["fig"], pulsed))
        report("each other number jumps to itself on the page (highlighted on demand)", not bad, str(bad[:3]))
        shot(d, "other-numbers-light")
        report("no errors", d.execute_script("return __errs") == [], str(d.execute_script("return __errs")))
        d.execute_script("document.dispatchEvent(new KeyboardEvent('keydown', {key: 'Escape'})); document.dispatchEvent(new KeyboardEvent('keydown', {key: 'Escape'}))")
        time.sleep(0.3)
        report("Escape twice restores the page HTML exactly (on-demand highlights included)", d.execute_script("return document.body.innerHTML") == before)
    finally:
        d.quit()
    d = make_driver(1300, 900, reduced=True)
    try:
        media(d, "dark", True)
        open_page(d, "tables-page")
        add_css(d)
        release(d)
        wait_for_card(d)
        shot(d, "card-coverage-dark")
        d.execute_script(f"{CARD}.querySelector('.see-all').click()")
        d.execute_script(f"{CARD}.querySelector('[data-chip=numbers]').click(); const s = {CARD}.querySelector('[data-section=other]'); s.querySelector('.sec-toggle').click(); s.scrollIntoView();")
        time.sleep(0.3)
        shot(d, "other-numbers-dark")
    finally:
        d.quit()


def excel_overview():
    d = make_driver(1300, 900, reduced=True)
    try:
        open_page(d, "test-page")
        add_css(d)
        release(d)
        wait_for_card(d)
        line = d.execute_script(f"return {CARD}.querySelector('.foot .coverage').textContent")
        for f in DOWNLOADS.glob("*"):
            f.unlink()
        d.execute_cdp_cmd("Browser.setDownloadBehavior", {"behavior": "allow", "downloadPath": str(DOWNLOADS)})
        d.execute_script(f"{CARD}.querySelector('.xlsx').click()")
        end = time.time() + 15
        files = []
        while time.time() < end and not files:
            files = list(DOWNLOADS.glob("*.xlsx"))
            time.sleep(0.2)
        time.sleep(0.4)
        info = xlsx_check.read(files[0]) if files else None
        top = [r[0]["value"] for r in info["overview"]["rows"][:6] if r] if info else []
        report("Excel Overview: the coverage line in its title block", line in top, str(top))
    finally:
        d.quit()


def notes():
    d = make_driver(1300, 900, reduced=True)
    try:
        open_page(d, "test-page")
        add_css(d)
        release(d)
        wait_for_card(d)
        d.execute_script(f"{CARD}.querySelector('.see-all').click()")
        time.sleep(0.2)
        d.execute_script(f"{CARD}.querySelector('.export').click()")
        items = d.execute_script(f"return [...{CARD}.querySelectorAll('.menu button')].map(b => b.textContent)")
        report("Export menu: Copy as notes and Save as PDF", "Copy as notes" in items and "Save as PDF" in items, str(items))
        d.execute_cdp_cmd("Browser.grantPermissions", {"permissions": ["clipboardReadWrite", "clipboardSanitizedWrite"]})
        button = d.execute_script(f"return {CARD}.querySelector('.menu .copy-notes')")
        button.click()
        time.sleep(0.4)
        status = d.execute_script(f"return {CARD}.querySelector('.panel .status').textContent")
        text = d.execute_async_script("const done = arguments[0]; navigator.clipboard.readText().then(done, e => done('ERR ' + e))").replace("\r\n", "\n")
        html = d.execute_async_script("""const done = arguments[0];
          navigator.clipboard.read().then(async items => { const i = items.find(x => x.types.includes('text/html')); done(i ? await (await i.getType('text/html')).text() : null); }, e => done('ERR ' + e));""")
        lines = text.splitlines()
        url = d.current_url
        expected = [
            "Lilypad Holdings, Inc. (LILY) – Lilypad Holdings Reports Third Quarter 2026 Results",
            f"Published 21 Oct 2026 · Q3 2026 · {url}",
            "",
            "Summary",
            "- Revenue rose 14.2% to $482.6M in the third quarter of 2026.",
        ]
        report("Copy as notes: copied, starting with company and title, date · period · URL, then the summary", status == "Copied ✓" and lines[:5] == expected, json.dumps(lines[:6]))
        report("…key figures one per line: 'Gross profit: $209.9M (▲19.1% vs $176.2M, Q3 2026)'", "- Gross profit: $209.9M (▲19.1% vs $176.2M, Q3 2026)" in lines and "Key figures" in lines, json.dumps(lines))
        report("…guidance lines, and the Frogbot note last", "Guidance" in lines and "- Revenue: $505M–$525M (Q4 2026)" in lines and lines[-1] == "Figures taken directly from this page via Frogbot", json.dumps(lines[-4:]))
        report("…with an HTML version for rich editors (bold headings, bullet lists)", bool(html) and "<ul>" in html and "<b>Key figures</b>" in html, (html or "")[:120])
        EXPORTS.mkdir(parents=True, exist_ok=True)
        (EXPORTS / "notes-test-page.txt").write_text(text, encoding="utf-8")
        # The clipboard's plain text, as a plain-text editor receives it.
        d.get("data:text/html;charset=utf-8,<title>Plain text</title><body style='margin:0;background:%23fff'><textarea id=t style='box-sizing:border-box;width:100vw;height:100vh;border:0;padding:16px;font:14px/1.45 Consolas,monospace;color:%23111'></textarea>")
        d.execute_script("document.getElementById('t').value = arguments[0]", text)
        shot(d, "notes-plain-text")
        word_paste(text, html)
    finally:
        d.quit()


WORD_SCRIPT = r"""
$ErrorActionPreference = 'Stop'
[Console]::OutputEncoding = [System.Text.Encoding]::UTF8
$w = New-Object -ComObject Word.Application
$w.Visible = $false
try {
  $doc = $w.Documents.Add()
  Set-Clipboard -Value $null
  Add-Type -AssemblyName System.Windows.Forms
  $data = New-Object System.Windows.Forms.DataObject
  $data.SetData([System.Windows.Forms.DataFormats]::Html, [System.IO.File]::ReadAllText($args[0]))
  $data.SetData([System.Windows.Forms.DataFormats]::UnicodeText, [System.IO.File]::ReadAllText($args[1]))
  [System.Windows.Forms.Clipboard]::SetDataObject($data, $true)
  $w.Selection.Paste()
  $doc.SaveAs2($args[2], 16)
  $text = $doc.Content.Text
  $doc.ExportAsFixedFormat($args[3], 17)
  $doc.Close(0)
  $text
} finally { $w.Quit() }
"""


def cf_html(fragment):
    """The Windows clipboard's HTML format: a header with byte offsets, then the fragment."""
    head = "Version:0.9\r\nStartHTML:{0:010d}\r\nEndHTML:{1:010d}\r\nStartFragment:{2:010d}\r\nEndFragment:{3:010d}\r\n"
    pre = "<html><body><!--StartFragment-->"
    post = "<!--EndFragment--></body></html>"
    dummy = head.format(0, 0, 0, 0)
    start_html = len(dummy.encode("utf-8"))
    start_frag = start_html + len(pre.encode("utf-8"))
    end_frag = start_frag + len(fragment.encode("utf-8"))
    end_html = end_frag + len(post.encode("utf-8"))
    return head.format(start_html, end_html, start_frag, end_frag) + pre + fragment + post


def word_paste(text, html):
    """Pastes the notes (both formats, as the browser put them on the clipboard) into Word."""
    if sys.platform != "win32":
        skip("Word paste: Windows only")
        return
    work = pathlib.Path(tempfile.mkdtemp(prefix="frogbot-word-"))
    # .NET's clipboard mangles non-ASCII text in the HTML format (the browser writes it properly),
    # so ▲, – and · go in as character references, which Word reads the same.
    ascii_html = html.encode("ascii", "xmlcharrefreplace").decode("ascii")
    (work / "notes.html").write_text(cf_html(ascii_html), encoding="utf-8")
    (work / "notes.txt").write_text(text, encoding="utf-8")
    docx = EXPORTS / "notes-pasted-in-word.docx"
    pdf = work / "notes-word.pdf"
    script = work / "paste.ps1"
    script.write_text(WORD_SCRIPT, encoding="utf-8-sig")
    done = subprocess.run(["powershell", "-NoProfile", "-STA", "-ExecutionPolicy", "Bypass", "-File", str(script), str(work / "notes.html"), str(work / "notes.txt"), str(docx), str(pdf)],
                          capture_output=True, text=True, encoding="utf-8", errors="replace", timeout=180)
    if done.returncode != 0 and ("80040154" in done.stderr or "Word.Application" in done.stderr):
        skip("Word isn't installed: notes not pasted into Word")
        return
    pasted = done.stdout.replace("\r", "\n")
    ok = "Key figures" in pasted and "Gross profit: $209.9M" in pasted and "Figures taken directly from this page via Frogbot" in pasted
    report("Copy as notes pastes into Word: headings, bullets and every line", done.returncode == 0 and ok, (done.stderr or pasted)[:200])
    # A picture of the Word page: the PDF Word made of it, rendered by the browser.
    if pdf.exists():
        d = make_driver(900, 1000)
        try:
            d.get(pdf.as_uri())
            time.sleep(2.5)
            shot(d, "notes-in-word")
        finally:
            d.quit()


def brief():
    d = make_driver(1300, 900, reduced=True)
    try:
        open_page(d, "test-page")
        add_css(d)
        release(d)
        wait_for_card(d)
        d.execute_script(f"{CARD}.querySelector('.see-all').click()")
        time.sleep(0.2)
        panel_sections = d.execute_script(f"return [...{CARD}.querySelectorAll('.sec:not([data-section=other])')].map(s => s.querySelector('.sec-title').textContent + ' (' + s.querySelector('.sec-count').textContent + ')')")
        # Save as PDF: a hidden frame with the brief, and the browser's print dialog on it.
        d.execute_script(f"""window.__frames = [];
          new MutationObserver(ms => ms.forEach(m => m.addedNodes.forEach(n => n.tagName === 'IFRAME' && __frames.push(n))))
            .observe({CARD}, {{ childList: true, subtree: true }});""")
        d.execute_script(f"{CARD}.querySelector('.export').click(); {CARD}.querySelector('.menu .pdf').click();")
        time.sleep(0.8)
        # Headless browsers have no print dialog to close: send the event a closed dialog sends.
        d.execute_script("const f = __frames[0]; if (f && f.contentWindow) { window.__brief = { title: f.contentDocument.title, h1: f.contentDocument.querySelector('h1').textContent, sheets: f.contentDocument.adoptedStyleSheets.length }; f.contentWindow.dispatchEvent(new Event('afterprint')); }")
        time.sleep(0.2)
        framed = d.execute_script("""const f = __frames[0]; if (!f) return null;
          if (window.__brief) return { ...__brief, gone: !f.isConnected };
          return { title: f.contentDocument ? f.contentDocument.title : null, h1: f.contentDocument && f.contentDocument.querySelector('h1') ? f.contentDocument.querySelector('h1').textContent : null,
            sheets: f.contentDocument ? f.contentDocument.adoptedStyleSheets.length : 0, gone: !f.isConnected };""")
        report("Save as PDF: the brief goes into a frame of its own (styled, titled) for the print dialog",
               bool(framed) and framed["h1"] == "Lilypad Holdings, Inc. (LILY) – Lilypad Holdings Reports Third Quarter 2026 Results" and framed["sheets"] == 1, json.dumps(framed))
        report("…and the frame is removed after printing", bool(framed) and framed["gone"], json.dumps(framed))
        html = d.execute_script("return FrogbotCard.briefHtml()")
    finally:
        d.quit()
    work = pathlib.Path(tempfile.mkdtemp(prefix="frogbot-brief-"))
    page = work / "brief.html"
    page.write_text(html, encoding="utf-8")
    d = make_driver(900, 1200)
    try:
        d.get(page.as_uri())
        time.sleep(0.5)
        info = d.execute_script("""return { buttons: document.querySelectorAll('button, input, select, a').length, tiles: document.querySelectorAll('.tile').length,
          sections: [...document.querySelectorAll('section h2')].map(h => h.textContent), summary: document.querySelectorAll('ul li').length,
          coverage: [...document.querySelectorAll('.meta')].map(m => m.textContent), foot: document.querySelector('.foot').textContent,
          bg: getComputedStyle(document.body).backgroundColor }""")
        report("brief: header, coverage, summary, key-figure tiles, sections as tables, source and the note",
               1 <= info["tiles"] <= 6 and info["summary"] == 4 and info["sections"] == panel_sections
               and any(c.startswith("Found ") for c in info["coverage"]) and "Not financial advice" in info["foot"] and "Source: file:" in info["foot"], json.dumps(info))
        report("brief: nothing interactive, white background", info["buttons"] == 0 and info["bg"] == "rgb(255, 255, 255)", json.dumps(info))
        d.execute_cdp_cmd("Emulation.setEmulatedMedia", {"media": "print"})
        shot(d, "pdf-brief")
        pdf = d.execute_cdp_cmd("Page.printToPDF", {"printBackground": False, "preferCSSPageSize": True})
        EXPORTS.mkdir(parents=True, exist_ok=True)
        out = EXPORTS / "brief-test-page.pdf"
        out.write_bytes(base64.b64decode(pdf["data"]))
        pages = out.read_bytes().count(b"/Type /Page") - out.read_bytes().count(b"/Type /Pages")
        report(f"brief: printed sample saved ({pages} page{'s' if pages != 1 else ''}; one to two)", 1 <= pages <= 2, str(out))
        # In black and white too: grayscale keeps every figure readable (no meaning in colour alone).
        d.execute_cdp_cmd("Emulation.setEmulatedMedia", {"media": "print", "features": [{"name": "prefers-color-scheme", "value": "dark"}]})
        report("brief: dark mode doesn't change the printout (always light)", d.execute_script("return getComputedStyle(document.body).backgroundColor") == "rgb(255, 255, 255)")
    finally:
        d.quit()


def popup_setting():
    """The popup's Frog speed: shown, stored, and sent to the page (via shared/release.js)."""
    text = (ROOT / "popup" / "popup.html").read_text(encoding="utf-8")
    report("popup: a 'Frog speed' setting with Full show and Quick hop", 'id="speed"' in text and ">Full show<" in text and ">Quick hop<" in text)
    release_js = (ROOT / "shared" / "release.js").read_text(encoding="utf-8")
    report("release: speed is a stored setting (full by default) passed to the page",
           'speed: "full"' in release_js and "__frogbotSpeed: s.speed" in release_js and "Object.assign(window, set)" in release_js)
    privacy = (ROOT / "site" / "privacy.html").read_text(encoding="utf-8")
    report("privacy policy lists the Frog speed setting", "Frog speed" in privacy)


if __name__ == "__main__":
    only = next((a.split("=", 1)[1].split(",") for a in sys.argv if a.startswith("--only=")), None)
    for check in (popup_setting, speed, coverage_and_others, excel_overview, notes, brief):
        if only and check.__name__ not in only:
            continue
        try:
            check()
        except Exception as error:  # one group's crash is reported, and the rest still run
            report(f"{check.__name__} ran to the end", False, str(error).splitlines()[0][:200])
    finish()
