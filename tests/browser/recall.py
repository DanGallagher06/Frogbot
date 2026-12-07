"""Recall worksheet: every number Frogbot found on the corpus pages, for marking by hand.

For each page below (saved copies in test-pages/local/corpus/, plus test-pages/local/forbes-
anthropic.html), this runs Frogbot as a release would (extraction, scoring, facts) and lists
every non-junk number it detected in the extracted content (money, percentages, basis and
percentage points, per-share amounts, multiples and labelled counts: the numbers the coverage
line counts). It writes test-pages/local/corpus/recall.xlsx with Frogbot's own xlsx writer:

- Numbers: one row per number: page, the number, its sentence (trimmed around it), Frogbot's
  label for it, whether Frogbot showed it on the card or in the expanded view's sections (Y/N),
  an empty "Should be caught? (Y/N)" drop-down to fill in, a "Missed" flag (a formula), and the
  row number of each missed one (for the Summary's list).
- Summary: per page and overall, recall = numbers shown and marked "should be caught", divided by
  the numbers marked "should be caught" (formulas, so they update as the answers go in), and the
  list of numbers marked "should be caught" that Frogbot didn't show.

    uv run --with selenium --with openpyxl python tests/browser/recall.py [--answers FILE] [--check]

Answers already given are kept: the "Should be caught?" column is carried over from the existing
recall.xlsx (or from --answers FILE), matching rows by page, number and sentence, and the rows
that no longer exist are listed.

--check also fills a copy with sample answers and opens it in Microsoft Excel (when installed)
to confirm the formulas calculate: the recall figures and the missed list.
"""

import base64
import json
import pathlib
import sys
import tempfile

from common import LOCAL, ROOT, SCRIPTS, get, make_driver
import time

CORPUS = LOCAL / "corpus"
OUT = CORPUS / "recall.xlsx"
# Page name in the workbook -> saved file (in the corpus folder unless it starts with "../").
PAGES = [
    ("Microsoft", "microsoft-fy27-q1-press-release.html"),
    ("Coca-Cola", "coca-cola-q3-2026-results.html"),
    ("Tesco", "tesco-interim-results-2026-27.html"),
    ("SAP", "Recent Results _ SAP Investor Relations.html"),
    ("Nvidia", "SEC.html"),
    ("Tesla", "Tesla Third Quarter 2026 Production, Deliveries & Deployments _ Tesla Investor Relations.html"),
    ("CNBC", "cnbc-stock-market-live-2026-11-17.html"),
    ("Guardian", "guardian-anthropic-ipo.html"),
    ("Yahoo", "yahoo-finance-markets.html"),
    ("MarketWatch", "The S&P 500 is testing a key technical floor. Is it time to buy, or brace for a bear market_ - MarketWatch.html"),
    ("Forbes", "../forbes-anthropic.html"),
]
LIB = "\n".join((ROOT / "content" / f"{n}.js").read_text(encoding="utf-8") for n in SCRIPTS if n != "main")
XLSX = (ROOT / "content" / "xlsx.js").read_text(encoding="utf-8")
# As main.js runs it, then the coverage: each number, its fact's label, and whether it's shown.
RUN = r"""
const blocks = FrogbotExtract.getBlocks(FrogbotExtract.findMainContainer());
const units = FrogbotExtract.buildUnits(blocks, FrogbotScore);
const totalWords = blocks.reduce((s, b) => s + b.text.split(/\s+/).length, 0);
const { chosen } = FrogbotScore.rankUnits(units, { totalWords });
const byEl = new Map();
for (const u of chosen) { if (!byEl.has(u.element)) byEl.set(u.element, { element: u.element, units: [] }); byEl.get(u.element).units.push(u); }
const listed = FrogbotScore.listedUnits(units, chosen, blocks).map(u => ({ units: [u], listed: true }));
const facts = FrogbotFacts.buildFacts([...byEl.values(), ...listed], blocks, { page: FrogbotExtract.pageInfo() });
const cover = FrogbotFacts.coverage(units, facts);
const byId = new Map(facts.map(f => [f.id, f]));
// Shown: in the card's rows or the expanded view's sections, or folded into one there (a
// linked change shown as its pill, an earlier value shown as "vs").
const inView = new Set(FrogbotFacts.viewGroups(facts).flatMap(g => g.facts).map(f => f.id));
const shown = (f) => inView.has(f.id) || (f.linkedTo && inView.has(f.linkedTo)) ||
  (f.priorPeriod && facts.some(c => inView.has(c.id) && c.prior && c.prior.display === f.display));
return { found: cover.found, numbers: cover.numbers.map(x => {
  const f = x.factId ? byId.get(x.factId) : null;
  const at = x.text.indexOf(x.raw);
  const from = Math.max(0, at - 90), to = Math.min(x.text.length, at + x.raw.length + 90);
  return { raw: x.raw, type: x.type, sentence: (from > 0 ? '…' : '') + x.text.slice(from, to) + (to < x.text.length ? '…' : ''),
    label: f ? f.label : '', shown: f && shown(f) ? 'Y' : 'N' };
}) };
"""


def load(d, path, scripts=False):
    if not scripts:
        d.execute_cdp_cmd("Emulation.setScriptExecutionDisabled", {"value": True})
    get(d, path.as_uri())
    if not scripts:
        d.execute_cdp_cmd("Emulation.setScriptExecutionDisabled", {"value": False})
    time.sleep(1)


def collect():
    options = json.loads((CORPUS / "corpus.json").read_text(encoding="utf-8")) if (CORPUS / "corpus.json").exists() else {}
    rows = []
    for name, file in PAGES:
        path = (CORPUS / file).resolve()
        if not path.exists():
            print(f"SKIP {name}: {file} not found")
            continue
        d = make_driver(page_timeout=60)
        try:
            load(d, path, options.get(path.name, {}).get("scripts", False))
            d.execute_script(LIB)
            r = d.execute_script(RUN)
        finally:
            d.quit()
        shown = sum(1 for n in r["numbers"] if n["shown"] == "Y")
        print(f"{name}: {r['found']} numbers, {shown} shown")
        rows += [[name, n["raw"], n["sentence"], n["label"], n["shown"]] for n in r["numbers"]]
    return rows


def previous_answers(path):
    """{(page, number, sentence): answer} from an earlier workbook's Numbers sheet."""
    if not path or not path.exists():
        return {}
    import openpyxl

    ws = openpyxl.load_workbook(path)["Numbers"]
    return {(r[0], r[1], r[2]): r[5] for r in ws.iter_rows(min_row=2, values_only=True) if r[5] in ("Y", "N")}


def spec(rows, answers=None):
    answers = answers or {}
    yn = ["Y", "N"]
    last = len(rows) + 1
    data = [[*row, answers.get((row[0], row[1], row[2])), {"formula": f'IF(AND(E{i + 2}="N",F{i + 2}="Y"),"Missed","")'}, {"formula": f'IF(G{i + 2}="Missed",ROW(),"")'}]
            for i, row in enumerate(rows)]
    numbers = {
        "sheet": "Numbers",
        "columns": [
            {"header": "Page", "width": 13}, {"header": "Number", "width": 16}, {"header": "Sentence", "width": 80, "wrap": True},
            {"header": "Frogbot label", "width": 30}, {"header": "Shown (Y/N)", "width": 12},
            {"header": "Should be caught? (Y/N)", "width": 22, "choices": yn}, {"header": "Missed", "width": 10},
            {"header": "Missed row", "width": 11},
        ],
        "rows": data,
    }
    bold = lambda s: {"string": s, "bold": True}
    rng = lambda col: f"Numbers!${col}$2:${col}${last}"
    pages = []
    for name, _ in PAGES:
        if name not in pages and any(r[0] == name for r in rows):
            pages.append(name)
    summary = [
        [bold("Recall: numbers Frogbot shows, of those that should be caught")],
        ["Fill in the Numbers sheet's \"Should be caught? (Y/N)\" column; these figures update as you go."],
        [],
        [bold("Page"), bold("Numbers found"), bold("Marked should be caught"), bold("Shown and should be"), bold("Recall")],
    ]
    first = len(summary) + 1
    for name in pages:
        r = len(summary) + 1
        summary.append([
            name,
            {"formula": f'COUNTIF({rng("A")},A{r})'},
            {"formula": f'COUNTIFS({rng("A")},A{r},{rng("F")},"Y")'},
            {"formula": f'COUNTIFS({rng("A")},A{r},{rng("E")},"Y",{rng("F")},"Y")'},
            {"formula": f'IF(C{r}=0,"",D{r}/C{r})', "format": "0%"},
        ])
    end = len(summary)
    r = len(summary) + 1
    summary.append([
        bold("All pages"),
        {"formula": f"SUM(B{first}:B{end})", "bold": True},
        {"formula": f"SUM(C{first}:C{end})", "bold": True},
        {"formula": f"SUM(D{first}:D{end})", "bold": True},
        {"formula": f'IF(C{r}=0,"",D{r}/C{r})', "format": "0%", "bold": True},
    ])
    summary += [[], [bold("Missed: marked \"should be caught\" but not shown")], [bold("Page"), bold("Number"), bold("Sentence")]]
    # The k-th missed number: SMALL over the Numbers sheet's "Missed row" column (plain
    # formulas, no array entry, so every Excel calculates them the same way).
    rows_col = rng("H")
    for k in range(1, 201):
        summary.append([
            {"formula": f'IFERROR(INDEX(Numbers!$A:$A,SMALL({rows_col},{k})),"")'},
            {"formula": f'IFERROR(INDEX(Numbers!$B:$B,SMALL({rows_col},{k})),"")'},
            {"formula": f'IFERROR(INDEX(Numbers!$C:$C,SMALL({rows_col},{k})),"")'},
        ])
    return {"sheets": [numbers, {"sheet": "Summary", "layout": "free", "columns": [{"width": 16}, {"width": 16}, {"width": 90}, {"width": 20}, {"width": 10}], "rows": summary}]}


def write(workbook, out):
    d = make_driver()
    try:
        d.get("data:text/html,<title>xlsx</title>")
        d.execute_script(XLSX)
        b64 = d.execute_script("const bytes = FrogbotXlsx.build(arguments[0]); let s = ''; for (const b of bytes) s += String.fromCharCode(b); return btoa(s);", workbook)
    finally:
        d.quit()
    out.write_bytes(base64.b64decode(b64))


CHECK_SCRIPT = r"""
$ErrorActionPreference = 'Stop'
[Console]::OutputEncoding = [System.Text.Encoding]::UTF8
$x = New-Object -ComObject Excel.Application
$x.DisplayAlerts = $false
try {
  $wb = $x.Workbooks.Open($args[0], 0, $true)
  $x.CalculateFull()
  $s = $wb.Worksheets.Item('Summary')
  $rows = @()
  for ($r = 1; $r -le 30; $r++) { $row = @(); for ($c = 1; $c -le 5; $c++) { $row += [string]$s.Cells.Item($r, $c).Text }; $rows += ,$row }
  $wb.Close($false)
} finally { $x.Quit(); [void][System.Runtime.InteropServices.Marshal]::ReleaseComObject($x) }
@{ rows = $rows } | ConvertTo-Json -Depth 4 -Compress
"""


def check(path):
    """Fills sample answers in a copy and reads the Summary back from Excel."""
    import subprocess

    import openpyxl

    wb = openpyxl.load_workbook(path)
    ws = wb["Numbers"]
    # Three Microsoft numbers Frogbot shows and three it doesn't, all marked "should be caught":
    # recall 50%, and the three unshown ones in the missed list.
    marked = []
    for want_shown in ("Y", "N"):
        picked = 0
        for row in ws.iter_rows(min_row=2):
            if row[0].value == PAGES[0][0] and row[4].value == want_shown and row[5].value is None and picked < 3:
                row[5].value = "Y"
                marked.append((row[1].value, row[4].value))
                picked += 1
    sample = pathlib.Path(tempfile.mkdtemp()) / "recall-sample.xlsx"
    wb.save(sample)
    with tempfile.NamedTemporaryFile("w", suffix=".ps1", delete=False, encoding="utf-8-sig") as f:
        f.write(CHECK_SCRIPT)
    done = subprocess.run(["powershell", "-NoProfile", "-ExecutionPolicy", "Bypass", "-File", f.name, str(sample)], capture_output=True, text=True, encoding="utf-8", timeout=180)
    if done.returncode != 0:
        print("Excel check failed:", done.stderr[:400])
        return False
    rows = json.loads(done.stdout)["rows"]
    shown = sum(1 for _, s in marked if s == "Y")
    want = f"{round(100 * shown / len(marked))}%"
    ms = next(r for r in rows if r[0] == PAGES[0][0])
    missed_at = next(i for i, r in enumerate(rows) if r[0] == "Page" and r[2] == "Sentence")
    missed = [r for r in rows[missed_at + 1:] if r[0]]
    ok = ms[2] == str(len(marked)) and ms[3] == str(shown) and ms[4] == want and len(missed) == len(marked) - shown
    print(f"Excel: Microsoft marked {ms[2]}, shown {ms[3]}, recall {ms[4]} (expected {want}); missed list {len(missed)} rows (expected {len(marked) - shown}): {'OK' if ok else 'WRONG'}")
    return ok


def main():
    source = pathlib.Path(sys.argv[sys.argv.index("--answers") + 1]) if "--answers" in sys.argv else OUT
    answers = previous_answers(source)
    rows = collect()
    write(spec(rows, answers), OUT)
    print(f"wrote {OUT} ({len(rows)} numbers)")
    if answers:
        now = {(r[0], r[1], r[2]): r[4] for r in rows}
        kept = [k for k in answers if k in now]
        lost = [k for k in answers if k not in now]
        yes = [k for k in kept if answers[k] == "Y"]
        shown = [k for k in yes if now[k] == "Y"]
        print(f"answers kept: {len(kept)} of {len(answers)} (from {source.name}); marked Y: {len(yes)}, now shown: {len(shown)}")
        for k in yes:
            if now[k] != "Y":
                print(f"  still not shown: {k[0]} | {k[1]} | {k[2][:150]}")
        for k in lost:
            print(f"  no longer listed (row gone): {k[0]} | {k[1]} | {k[2][:150]}")
    if "--check" in sys.argv:
        sys.exit(0 if check(OUT) else 1)


if __name__ == "__main__":
    main()
