"""Fact records on real pages: every figure is on the page, nothing is junk.

Builds the fact records for each page's chosen targets (as main.js does) and checks that each
fact's figure appears in the page's text exactly as written and wasn't flagged as junk, and
lists the facts so they can be read through. Also checks the page's company, ticker and dates
where they're known (Nvidia's and Apple's releases, the test page, and Forbes, which names
several companies and so gets none).

    python tests/browser/test_facts_pages.py [--skip-live] [--quiet]
"""

import json
import sys

from common import PAGES, ROOT, available, finish, info, label, make_driver, open_page, report

LIB = "\n".join((ROOT / "content" / f"{name}.js").read_text(encoding="utf-8") for name in ("extract", "score", "facts"))
RUN = r"""
const blocks = FrogbotExtract.getBlocks(FrogbotExtract.findMainContainer());
const words = blocks.reduce((s, b) => s + b.text.split(/\s+/).length, 0);
const units = FrogbotExtract.buildUnits(blocks, FrogbotScore);
const { chosen } = FrogbotScore.rankUnits(units, { totalWords: words });
const byEl = new Map();
for (const u of chosen) { if (!byEl.has(u.element)) byEl.set(u.element, { element: u.element, units: [] }); byEl.get(u.element).units.push(u); }
const t0 = performance.now();
const info = FrogbotExtract.pageInfo();
const facts = FrogbotFacts.buildFacts([...byEl.values()], blocks, { page: info });
const ms = performance.now() - t0;
const page = { ...FrogbotFacts.pageIdentity({ ...info, texts: blocks.map(b => b.text) }), publishedDate: info.publishedDate };
const pageText = document.body.innerText.replace(/\s+/g, ' ');
const junkRaws = new Set(chosen.flatMap(u => u.numbers.filter(n => n.junk).map(n => n.raw)));
return { ms: +ms.toFixed(1), page, facts: facts.map(f => ({ label: f.label, display: f.display, raw: f.raw, role: f.role,
  period: f.period ? f.period.text : null, card: f.showOnCard, direction: f.direction, metric: f.metric,
  company: f.company, ticker: f.ticker, periodEnd: f.periodEnd,
  onPage: pageText.includes(f.raw.replace(/\s+/g, ' ')), junk: junkRaws.has(f.raw) })) };
"""
# Expected page identity: (company, ticker, published date); None means blank.
IDENTITY = {
    "test-page": ("Lilypad Holdings, Inc.", "LILY", "2026-10-21"),
    "nvidia-release": ("NVIDIA", "NVDA", "2025-08-27"),
    "apple-release": ("Apple", None, "2025-10-30"),
    "forbes": (None, None, None),
    # Wikipedia: the infobox's "Traded as" row, and no published date (its datePublished is the
    # article's creation).
    "nvidia-wikipedia": ("Nvidia Corporation", "NVDA", None),
    "apple-wikipedia": ("Apple Inc.", "AAPL", None),
}
# Expected period end dates: page -> {period text: date}.
PERIOD_ENDS = {
    "test-page": {"Q3 2026": "2026-09-30", "Third Quarter 2026": "2026-09-30"},
    "nvidia-release": {"Q2 FY26": "2025-07-27"},
    "apple-release": {"fourth quarter": "2025-09-27"},
}
NAMES = ["test-page", "captions-page", "mapping-page", "nvidia-wikipedia", "apple-wikipedia", "forbes", "nvidia-release", "apple-release", "bbc"]


# The tables page (step 19b fixes), with every row and sentence as a target.
TABLES = r"""
const blocks = FrogbotExtract.getBlocks(FrogbotExtract.findMainContainer());
const units = FrogbotExtract.buildUnits(blocks, FrogbotScore);
const facts = FrogbotFacts.buildFacts(units.map(u => ({ units: [u] })), blocks, { page: FrogbotExtract.pageInfo() });
const { rows, also } = FrogbotFacts.cardRows(facts);
return { facts: facts.map(f => ({ label: f.label, display: f.display, role: f.role, period: f.period ? f.period.text : null, card: f.showOnCard,
  prior: f.priorPeriod, recon: !!f.reconciliation, unit: f.unit, priorOf: f.prior ? f.prior.display + ' in ' + f.prior.period : null, company: f.company })),
  card: rows.map(r => r.fact.label + ' ' + r.fact.display), also: also.map(f => f.label + ' ' + f.display) };
"""


# Every row and sentence of the tables page as a target, with the fields the percentage checks need.
CLOUD = r"""
const blocks = FrogbotExtract.getBlocks(FrogbotExtract.findMainContainer());
const units = FrogbotExtract.buildUnits(blocks, FrogbotScore);
const facts = FrogbotFacts.buildFacts(units.map(u => ({ units: [u] })), blocks, { page: FrogbotExtract.pageInfo() });
return facts.filter(f => ['Cloud revenue', 'IaaS'].includes(f.label)).map(f => ({ label: f.label, display: f.display, role: f.role,
  type: f.type, value: f.value, direction: f.direction, linked: !!f.linkedTo, change: f.change ? f.change.display : null }));
"""


def percent_columns():
    """Step 22 part 2: a "€ million" table's "∆ in %" columns are percentages, never euros (as on SAP's page)."""
    if not available("tables-page"):
        return
    d = make_driver()
    try:
        open_page(d, "tables-page")
        d.execute_script(LIB)
        facts = d.execute_script(CLOUD)
    finally:
        d.quit()
    cloud = [f for f in facts if f["label"] == "Cloud revenue"]
    report("tables page: Cloud revenue is €6.7B with its 26% growth as a linked change, never €26M",
           any(f["display"] == "€6.7B" and f["change"] == "26%" for f in cloud) and any(f["display"] == "26%" and f["type"] == "percent" and f["linked"] for f in cloud)
           and not any(f["type"] == "money" and abs(f["value"]) < 1e6 for f in cloud), json.dumps(cloud))
    report("tables page: the constant-currency column (25%) is a percentage too", any(f["display"] == "25%" and f["type"] == "percent" for f in cloud), json.dumps(cloud))
    iaas = [f for f in facts if f["label"] == "IaaS"]
    report("tables page: IaaS €56M, its −27% a fall, never −€27M",
           any(f["display"] == "€56M" for f in iaas) and any(f["type"] == "percent" and f["direction"] == "down" for f in iaas) and not any(f["type"] == "money" and abs(f["value"]) < 1e6 for f in iaas),
           json.dumps(iaas))


DELIVERIES = r"""
const blocks = FrogbotExtract.getBlocks(FrogbotExtract.findMainContainer());
const units = FrogbotExtract.buildUnits(blocks, FrogbotScore);
const facts = FrogbotFacts.buildFacts(units.map(u => ({ units: [u] })), blocks, { page: FrogbotExtract.pageInfo() });
return facts.filter(f => /Production|Deliveries|lease accounting/i.test(f.label)).map(f => ({ label: f.label, display: f.display, role: f.role,
  direction: f.direction, topic: f.topic, linked: !!f.linkedTo }));
"""


def column_labels():
    """Step 23: a table whose header row is in plain cells (Tesla's delivery table)."""
    if not available("tables-page"):
        return
    d = make_driver()
    try:
        open_page(d, "tables-page")
        d.execute_script(LIB)
        facts = d.execute_script(DELIVERIES)
    finally:
        d.quit()
    got = {(f["label"], f["display"]) for f in facts}
    report("tables page: counts under 'Production' and 'Deliveries' are those figures, by row (Total unqualified)",
           {("Lily pumps production", "57,387"), ("Lily pumps deliveries", "58,237"), ("Production", "64,391"), ("Deliveries", "66,532")} <= got, json.dumps(facts))
    lease = [f for f in facts if "lease accounting" in f["label"]]
    report("tables page: the lease-accounting share is its own figure, not a change of deliveries (no arrow, not linked)",
           {(f["label"], f["display"]) for f in lease} == {("Lily pumps subject to operating lease accounting", "2%"), ("Subject to operating lease accounting", "3%")}
           and all(f["role"] == "level" and not f["direction"] and not f["linked"] for f in lease), json.dumps(lease))


QUOTES = r"""
const blocks = FrogbotExtract.getBlocks(FrogbotExtract.findMainContainer());
const units = FrogbotExtract.buildUnits(blocks, FrogbotScore);
const facts = FrogbotFacts.buildFacts(units.map(u => ({ units: [u] })), blocks, { page: FrogbotExtract.pageInfo() });
const groups = FrogbotFacts.viewGroups(facts);
return { quotes: facts.filter(f => f.quote).map(f => f.label + ' ' + f.display), card: FrogbotFacts.cardRows(facts).rows.map(r => r.fact.label),
  sections: groups.map(g => g.key + ':' + g.facts.length) };
"""


def quote_board():
    """Step 23: a quote board's rows go to "Quotes", never the card or Reported results."""
    if not available("news-page"):
        return
    d = make_driver()
    try:
        open_page(d, "news-page")
        d.execute_script(LIB)
        r = d.execute_script(QUOTES)
    finally:
        d.quit()
    report("news page: the quote board's rows are quotes, labelled by ticker", sorted(r["quotes"]) == sorted(["RDLN −7.00%", "MRSH +2.29%", "PNDW +0.55%"]), json.dumps(r))
    keys = [s.split(":")[0] for s in r["sections"]]
    report("news page: a 'Quotes' section after Markets and valuation, none of them on the card or in Reported results",
           "quotes:3" in r["sections"] and keys.index("quotes") == keys.index("market") + 1 and not any(t in r["card"] for t in ("RDLN", "MRSH", "PNDW")), json.dumps(r))


def tables_page_checks():
    if not available("tables-page"):
        return
    d = make_driver()
    try:
        open_page(d, "tables-page")
        d.execute_script(LIB)
        r = d.execute_script(TABLES)
    finally:
        d.quit()
    facts = r["facts"]
    find = lambda **kw: [f for f in facts if all(f.get(k) == v for k, v in kw.items())]
    report("tables page: 'versus £2,265m in the prior year' is the prior of £2.4B, not its own row",
           bool(find(display="£2.3B", prior=True, period="prior year")) and not find(display="£2.3B", card=True), str(find(display="£2.3B")))
    report("tables page: raised guidance £1.1B, with the old £1.0B as its prior (not a second guidance row)",
           bool(find(display="£1.1B", role="guidance", card=True, priorOf="£1.0B in previous guidance")) and not find(display="£1.0B", card=True), str(find(role="guidance")))
    report("tables page: UK header row 'H1 26/27 | H1 25/26 | Change at actual rates' read as periods and changes",
           bool(find(display="£183M", period="H1 26/27", card=True, priorOf="£163M in H1 25/26")) and bool(find(display="12.3%", role="change"))
           and not find(display="12.3%", card=True), str([f for f in facts if "operating" in f["label"].lower()][:4]))
    report("tables page: '(£ millions)' on the line above a table scales its bare numbers",
           bool(find(label="Garden centres", display="£1.5B")) and bool(find(label="Online", display="£890M")), str([f for f in facts if f["label"] in ("Garden centres", "Online")]))
    recon = find(recon=True)
    report("tables page: header table above a reconciliation table: labelled by column, scaled, off the card, in Also caught",
           len(recon) == 6 and not any(f["card"] for f in recon) and "Operating income (Adjustments) −£12M" in r["also"], str([(f["label"], f["display"]) for f in recon]))
    report("tables page: '$152m' in '£120m ($152m)' is a conversion, not a figure", not any("152" in f["display"] for f in facts), str([f["display"] for f in facts if "$" in f["display"]]))
    report("tables page: '0.4 ppts' is percentage points", bool(find(display="0.4 pts", unit="percentage_points", role="change")), str(find(unit="percentage_points")))
    report("tables page: company from 'Pondweed Group PLC' in the headline", all(f["company"] == "Pondweed Group PLC" for f in facts), str({f["company"] for f in facts}))
    report("tables page: the same revenue in prose and table is one card row", r["card"].count("Revenue £2.4B") == 1, str(r["card"]))


# The news page (step 19b part 2): what's extracted, and the market figures.
NEWS = r"""
const container = FrogbotExtract.findMainContainer();
const blocks = FrogbotExtract.getBlocks(container);
const units = FrogbotExtract.buildUnits(blocks, FrogbotScore);
const facts = FrogbotFacts.buildFacts(units.map(u => ({ units: [u] })), blocks, { page: FrogbotExtract.pageInfo() });
const { rows } = FrogbotFacts.cardRows(facts);
const inBlocks = (id) => blocks.some(b => document.getElementById(id).contains(b.element) || b.element.contains(document.getElementById(id)));
return { container: container.id, lead: inBlocks('lead') && inBlocks('lead2'), chart: inBlocks('chart'), quotes: inBlocks('quotes'),
  facts: facts.map(f => ({ label: f.label, display: f.display, role: f.role, direction: f.direction, sentiment: f.sentiment, card: f.showOnCard })),
  card: rows.filter(r => r.visible).map(r => r.fact.label) };
"""
# Guidance's card slot: nine company metrics outrank it, yet it keeps a visible row.
GUIDANCE_SLOT = r"""
const base = { role: 'level', showOnCard: true, labelConfidence: 'high', periodConfidence: 'high', period: { text: 'Q3 2026' }, qualifiers: [] };
const metrics = [['Revenue', 'revenue/sales'], ['Gross profit', 'gross profit'], ['Operating income', 'operating income'], ['EBITDA', 'EBIT/EBITDA'],
  ['Net income', 'net income'], ['EPS', 'EPS/per share'], ['Gross margin', 'margin'], ['Free cash flow', 'cash flow'], ['Net debt', 'debt']];
const facts = metrics.map(([label, topic], i) => ({ ...base, id: 'f' + i, label, topic }));
facts.push({ ...base, id: 'g1', label: 'Guidance: Revenue', role: 'guidance', topic: 'guidance/outlook/forecast', period: { text: 'Q4 2026' } });
facts.push({ ...base, id: 'g2', label: 'Guidance: Gross margin', role: 'guidance', topic: 'guidance/outlook/forecast', period: { text: 'Q4 2026' } });
return FrogbotFacts.cardRows(facts).rows.filter(r => r.visible).map(r => r.fact.label);
"""


def news_page_checks():
    if not available("news-page"):
        return
    d = make_driver()
    try:
        open_page(d, "news-page")
        d.execute_script(LIB)
        r = d.execute_script(NEWS)
        slot = d.execute_script(GUIDANCE_SLOT)
    finally:
        d.quit()
    facts = r["facts"]
    find = lambda **kw: [f for f in facts if all(f.get(k) == v for k, v in kw.items())]
    report("news page: a paywall wrapper widens to its section, so the lead paragraphs are read", r["container"] == "story" and r["lead"], str(r["container"]))
    report("news page: chart axis labels and quote chips are skipped", not r["chart"] and not r["quotes"], json.dumps({k: r[k] for k in ("chart", "quotes")}))
    report("news page: index, share, futures and yield moves are labelled, with direction and no sentiment",
           bool(find(label="S&P 500", display="1.2%", direction="down", card=True)) and bool(find(label="Nasdaq", direction="down"))
           and bool(find(label="Reedline Systems shares", display="7%", direction="down")) and bool(find(label="S&P 500 futures", direction="up"))
           and bool(find(label="10-year Treasury yield", display="4.6%")) and all(f["sentiment"] is None for f in facts), str(facts[:6]))
    report("news page: 'between $70 and $78 a share' is one IPO price range; the valuation is labelled",
           bool(find(label="IPO price", display="$70.00–$78.00")) and bool(find(label="Valuation", display="$35B")), str(find(card=True)))
    report("news page: an industry forecast isn't guidance", not any(f["role"] == "guidance" for f in facts), str([f for f in facts if "76" in f["display"]]))
    report("guidance keeps a slot in the main table when nine metrics outrank it", len(slot) == 7 and slot[-1] == "Guidance: Revenue", str(slot))


# Step 28: an outlook laid out as an SEC filing lays out Nvidia's: <div> lines starting with a
# bullet glyph, under a <div> intro ending in a colon (no <ul>/<li>). A fictional company.
BULLETS_HTML = """
<main><article>
<h1>Lilypad Holdings Reports Results for Third Quarter Fiscal 2027</h1>
<div><font>Revenue for the third quarter of fiscal 2027 was $482.6 million, up 14.2% from a year ago, as demand for garden water pumps stayed strong across every region the company serves.</font></div>
<div><font style="font-weight:700">Outlook</font></div>
<div><font>Lilypad's outlook for the fourth quarter of fiscal 2027, which includes an additional week, is as follows:</font></div>
<div style="padding-left:36pt"><font>\u2022</font><font>Revenue is expected to be $505.0 million, plus or minus 2%.</font></div>
<div style="padding-left:36pt"><font>\u2022</font><font>GAAP gross margin is expected to be between 43.0% and 44.0%.</font></div>
<div style="padding-left:36pt"><font>\u2022</font><font>Operating expenses are expected to be approximately $120.0 million.</font></div>
<div><font>Lilypad will hold a conference call today to discuss the results for the third quarter of fiscal 2027 and the outlook.</font></div>
<div style="padding-left:36pt"><font>\u2022</font><font>A replay will be available for 30 days.</font></div>
</article></main>
"""
BULLETS_RUN = r"""
document.body.innerHTML = arguments[0];
const blocks = FrogbotExtract.getBlocks(FrogbotExtract.findMainContainer());
const units = FrogbotExtract.buildUnits(blocks, FrogbotScore);
const facts = FrogbotFacts.buildFacts(units.map(u => ({ units: [u] })), blocks, { page: FrogbotExtract.pageInfo() });
return { intros: units.filter(u => u.listIntro).map(u => [u.text, u.listIntro]),
  guidance: facts.filter(f => f.role === 'guidance').map(f => ({ label: f.label, display: f.display, period: f.period ? f.period.text : null, source: f.periodSource })) };
"""


def bullet_outlook():
    """Step 28: guidance bullets drawn without list tags take the intro line's period."""
    if not available("test-page"):
        return
    d = make_driver()
    try:
        open_page(d, "test-page")
        d.execute_script(LIB)
        r = d.execute_script(BULLETS_RUN, BULLETS_HTML)
    finally:
        d.quit()
    want = {("Guidance: Revenue", "$505.0M ±2%"), ("Guidance: GAAP gross margin", "43.0%–44.0%"), ("Guidance: Operating expenses", "$120.0M")}
    got = {(g["label"], g["display"]) for g in r["guidance"]}
    report("bullet lines under an intro ending in ':' (no <ul>): every guidance figure takes the intro's period (fourth quarter of fiscal 2027)",
           want <= got and all(g["period"] == "fourth quarter of fiscal 2027" and g["source"] == "listIntro" for g in r["guidance"]), json.dumps(r["guidance"]))
    stray = [t for t, intro in r["intros"] if "replay" in t]
    report("a bullet line after an ordinary paragraph (no colon) takes no intro", not stray, json.dumps(r["intros"]))


def main():
    quiet = "--quiet" in sys.argv
    for name in NAMES:
        if not available(name):
            continue
        d = make_driver(page_timeout=60)
        try:
            open_page(d, name, wait=4 if PAGES[name][0] == "live" else 2)
            d.execute_script(LIB)
            r = d.execute_script(RUN)
        finally:
            d.quit()
        facts = r["facts"]
        bad = [f for f in facts if not f["onPage"] or f["junk"]]
        if not quiet:
            for f in facts:
                flag = "card " if f["card"] else "     "
                info(f"{flag}{f['label'][:36]:<36} {f['display']:<14} {f['role']:<8} {f['direction'] or '-':<5} {f['period'] or ''}")
        report(f"{label(name)}: facts built ({len(facts)} in {r['ms']} ms)", len(facts) > 0)
        report(f"{label(name)}: every fact's figure is on the page, none is junk", not bad, str([(f["label"], f["raw"]) for f in bad][:4]))
        page = r["page"]
        if name in IDENTITY:
            got = (page["company"], page["ticker"], page["publishedDate"])
            report(f"{label(name)}: page company, ticker and published date are {IDENTITY[name]}", got == IDENTITY[name], str(got))
        if name in PERIOD_ENDS:
            wrong = [(f["period"], f["periodEnd"]) for f in facts if f["period"] in PERIOD_ENDS[name] and f["periodEnd"] != PERIOD_ENDS[name][f["period"]]]
            filled = sum(1 for f in facts if f["periodEnd"])
            report(f"{label(name)}: period end dates filled ({filled} facts)", filled > 0 and not wrong, str(wrong[:3]))
        if name == "forbes":
            meta = [f for f in facts if "Meta Platforms" in (f["label"] or "")]
            report("forbes: the Meta Platforms fact names its own company and ticker",
                   bool(meta) and all(f["company"] == "Meta Platforms" and f["ticker"] == "META" for f in meta), str([(f["display"], f["company"], f["ticker"]) for f in meta]))
            others = [f for f in facts if f not in meta and (f["company"] or f["ticker"])]
            report("forbes: other facts have no company (several are named equally)", not others, str([(f["label"], f["company"]) for f in others][:3]))
        if name in IDENTITY and name != "forbes" and not name.endswith("wikipedia"):
            names = {(f["company"], f["ticker"]) for f in facts}
            report(f"{label(name)}: every fact inherits the page's company", names == {(page["company"], page["ticker"])}, str(names))
    tables_page_checks()
    bullet_outlook()
    percent_columns()
    column_labels()
    quote_board()
    news_page_checks()
    finish()


if __name__ == "__main__":
    main()
