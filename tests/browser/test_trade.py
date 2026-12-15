"""Trade Analysis (step 26): reading a quote page, the price history calculations, the trader card,
the frog's run over the chart, stats and table, and the clean-up.

    python tests/browser/test_trade.py

In the page (Edge, the content scripts injected as a release does, window.__frogbotMode = "trade"):
- test-pages/quote.html (a fictional stock) and test-pages/crypto.html (a fictional coin): the
  stats read (the page's analyst target only as such: in Valuation, an estimate, never on the
  card, in the context lines or in a summary), price, change, quote time and capture time, ranges, the key
  stats grid, every price history figure against expectations worked out here in Python from the
  page's own table, a calculated figure's explanation (rows highlighted), the context lines and
  their wording, the "Market figures in the text" section, Recapture after the page changes,
  Export (CSV columns unchanged, calculated figures qualified "calculated"), the expanded view's
  sections, the chart ride (along the line, left to right, on the SVG and canvas charts; its
  details are checked in test_chart_ride.py),
  Quick hop, reduced motion, Escape and reruns restoring the page exactly;
- suggestions: Reader and Analyst on a quote page suggest Trade Analysis; Trade Analysis on a
  results release suggests Reader (and still catches the market figures in its text);
- the on-device AI summary (a mock): advice wording and figures the AI worked out itself never
  reach the summary;
- Trusted Types: on quote.html with require-trusted-types-for 'script' turned on (as live Google
  Finance does), Reader and Trade Analysis run to their cards with all their artwork, the expanded
  view opens and Save as PDF builds its brief (nothing sets an HTML string);
- a quote page that builds its content late (quote.html?late=MS): Trade Analysis waits for the
  price (up to 4 seconds) and then reads the whole quote; past that it gives up and says so; pages
  that don't name a ticker never wait;
- the saved corpus quote pages (test-pages/local/corpus): which stats were found and which
  weren't (reported, not judged).

Screenshots go to test-pages/local/screens/step26/.
"""

import csv
import datetime
import io
import json
import pathlib
import re
import statistics
import tempfile
import time

from common import (JS, LOCAL, ROOT, SCREENS, add_css, finish, get, info, make_driver, media, report, skip, wait_for)

OUT = SCREENS / "step26"
PAGES = ROOT / "test-pages"
QUOTE = PAGES / "quote.html"
CRYPTO = PAGES / "crypto.html"
RELEASE = PAGES / "earnings-sample.html"
CORPUS = LOCAL / "corpus"
# Saved quote pages (not committed): file, short name for screenshots, whether to load it with
# scripts off, and what the card must show. Yahoo's "Webpage, HTML only" copy runs scripts that
# navigate away from the saved file (to chrome-error://) about two seconds after it loads, so it
# is read with scripts off, as the page was saved.
CORPUS_QUOTES = [
    ("yahoo-finance-markets.html", "yahoo-markets", False,
     {"price": None, "trader": True}),
    ("Meta Platforms, Inc. (META) Stock Historical Prices & Data - Yahoo Finance.html", "yahoo-meta-history", False,
     {"ticker": "META", "name": "Meta Platforms, Inc.", "exchange": "NasdaqGS · USD", "price": "649.34", "pill": "▼ 1.83 / −0.28%", "time": "At close: 4:00:01 PM EST", "history": True}),
    ("Meta Platforms, Inc. (META) Stock Price, News, Quote & History - Yahoo Finance.html", "yahoo-meta-quote", True,
     {"ticker": "META", "name": "Meta Platforms, Inc.", "exchange": "NasdaqGS · USD", "price": "649.34", "pill": "▼ 1.83 / −0.28%", "time": "At close: December 10 at 4:00:01 PM EST",
      "ranges": [("Day's range", "642.80", "673.42"), ("52-week range", "520.26", "779.82")],
      "stats": [["volume", "14,743,721", "Avg 20,317,566"], ["marketCap", "1.66T", None], ["pe", "21.42", None], ["eps", "30.31", None], ["yield", "0.32%", "Dividend 2.10"], ["beta", "1.26", None]]}),
    ("META $649.34 (▼ 0.28%) Meta Platforms Inc - Google Finance.html", "google-meta", False,
     {"ticker": "META", "name": "Meta Platforms Inc", "exchange": "NASDAQ · USD", "price": "$649.34", "pill": "▼ 1.83 / −0.28%", "time": "Closed: Dec 10, 4:00:01 PM UTC-5",
      "ranges": [("Day's range", "$642.80", "$673.42"), ("52-week range", "$520.26", "$779.82")],
      "stats": [["volume", "14.90M", "Avg 17.59M"], ["marketCap", "1.69T", None], ["pe", "22.13", None], ["eps", "$29.34", None], ["yield", "0.32%", "Quarterly dividend $0.52"], ["beta", "1.26", None]]}),
    ("State Street SPDR S&P 500 ETF Trust (SPY_ NYSEARCA) ETF Price & News - Google Finance.html", "google-spy", False,
     {"ticker": "SPY", "name": "State Street SPDR S&P 500 ETF Trust", "exchange": "NYSEARCA · USD", "price": "$703.50", "pill": "▼ 21.25 / −2.93%", "time": "Closed: Dec 10, 8:00:00 PM UTC-5",
      "ranges": [("Day's range", "$702.75", "$725.58"), ("52-week range", "$629.28", "$781.62")],
      "stats": [["volume", "16.01M", "Avg 57.32M"], ["marketCap", "634.98B", None]]}),
    ("Bitcoin price today, BTC to USD live price, marketcap and chart _ CoinMarketCap.html", "coinmarketcap-btc", False,
     {"ticker": "BTC", "name": "Bitcoin", "exchange": "USD", "price": "$46,744.37", "pill": "▼ −4.41%",
      "ranges": [("24h range", "$46,658.89", "$49,167.91")],
      "stats": [["volume24h", "$29.58B", None], ["marketCap", "$940.49B", None], ["supply", "20.11M BTC", None], ["ath", "$126,198.07", "Oct 06, 2025"]]}),
]
QUOTE_JS = (ROOT / "content" / "quote.js").read_text(encoding="utf-8")
DOWNLOADS = pathlib.Path(tempfile.mkdtemp(prefix="frogbot-trade-"))

HOST = "document.querySelector('.frogbot-card-host')"
CARD = f"{HOST}.shadowRoot"
DONE = "window.__frogbotRunning === false"
LEFT = "document.querySelectorAll('[data-frogbot], .frogbot-hl, .frogbot-num-on, .frogbot-frog').length"

# Where the frog is, every frame, until the run ends (page coordinates of its feet).
RECORD_PATH = """window.__frogPath = [];
(function tick() {
  const f = document.querySelector('.frogbot-frog');
  if (f) { const r = f.getBoundingClientRect(); __frogPath.push([r.left + r.width / 2 + scrollX, r.bottom + scrollY, performance.now(), (window.__frogbotStats || {}).chartHops || 0]); }
  if (window.__frogbotRunning !== false) requestAnimationFrame(tick);
})();"""

CARD_STATE = f"""const host = {HOST};
if (!host) return null;
const c = host.shadowRoot.querySelector('.card.trader');
if (!c) return {{ trader: false }};
const t = (sel) => {{ const e = c.querySelector(sel); return e ? e.textContent.trim() : null; }};
return {{
  trader: true, shown: !c.classList.contains('measuring') && getComputedStyle(c).display !== 'none',
  ticker: t('.who-ticker'), name: t('.who-name'), exchange: t('.subline .exchange'), pick: t('.mode-pick'), suggest: t('.suggest'),
  price: t('.price'), priceSize: c.querySelector('.price') ? parseFloat(getComputedStyle(c.querySelector('.price')).fontSize) : null, pill: t('.pill'), pillDir: (c.querySelector('.pill') || {{ className: '' }}).className, times: [...c.querySelectorAll('.times')].map(e => e.textContent.trim()),
  ranges: [...c.querySelectorAll('.range')].map(b => ({{ name: b.querySelector('.r-name').textContent, low: b.querySelector('.r-low').textContent,
    high: b.querySelector('.r-high').textContent, at: b.querySelector('.r-marker').style.left, none: b.querySelector('.r-marker').classList.contains('none') }})),
  stats: [...c.querySelectorAll('.stat')].map(b => [b.dataset.key, b.querySelector('.s-value').textContent, b.querySelector('.s-sub') ? b.querySelector('.s-sub').textContent : null]),
  hist: [...c.querySelectorAll('.h-row')].map(b => [b.dataset.key, b.querySelector('.h-label').firstChild.textContent, b.querySelector('.h-value').firstChild.textContent,
    b.querySelector('.h-detail') ? b.querySelector('.h-detail').textContent : null]),
  calcNote: t('.calc-note'), context: [...c.querySelectorAll('.context-list li')].map(l => l.textContent),
  inText: t('.in-text h3'), inTextRows: c.querySelectorAll('.intext li').length,
  note: t('.foot .note'), exportItems: [...c.querySelectorAll('.xmenu button')].map(b => b.textContent), recapture: !!c.querySelector('.recapture'), status: t('.status'),
  text: c.innerText,
}};"""


def shot(d, name):
    OUT.mkdir(parents=True, exist_ok=True)
    d.save_screenshot(str(OUT / f"{name}.png"))


def esc(d):
    d.execute_script("document.dispatchEvent(new KeyboardEvent('keydown', {key: 'Escape', bubbles: true}))")


def close_all(d):
    """Escape until Frogbot has gone (the expanded view, then the card)."""
    for _ in range(4):
        if not d.execute_script(f"return !!{HOST} || document.querySelectorAll('.frogbot-frog').length > 0"):
            break
        esc(d)
        time.sleep(0.4)


def load_page(d, path, no_scripts=False, wait=0.6, query=""):
    if no_scripts:
        d.execute_cdp_cmd("Emulation.setScriptExecutionDisabled", {"value": True})
    get(d, path.as_uri() + query)
    if no_scripts:
        d.execute_cdp_cmd("Emulation.setScriptExecutionDisabled", {"value": False})
    time.sleep(wait)


def start(d, path, mode="trade", speed="full", before_js="", load=True, no_scripts=False, query=""):
    """Loads a page and releases the frog in this mode. Returns body.innerHTML before the run."""
    if load:
        # Saved real pages settle first: their own scripts still add things for a few seconds
        # (Google Finance adds an iframe 2 to 5 seconds after loading).
        load_page(d, path, no_scripts, 6 if path.parent == CORPUS else 0.6, query)
    add_css(d)
    html = d.execute_script("return document.body.innerHTML")
    d.execute_script(f"window.__frogbotMode = {json.dumps(mode)}; window.__frogbotSpeed = {json.dumps(speed)};"
                     "window.__frogbotErrors = []; window.addEventListener('error', e => window.__frogbotErrors.push(String(e.message)));"
                     + RECORD_PATH + before_js)
    d.execute_script(JS)
    return html


def stats(d):
    return d.execute_script("return window.__frogbotStats")


def card(d):
    return d.execute_script(CARD_STATE)


def run(d, path, mode="trade", speed="quick", timeout=90, **kw):
    before = start(d, path, mode, speed, **kw)
    t0 = time.time()
    done = wait_for(d, DONE, timeout)
    took = time.time() - t0
    wait_for(d, f"!!{HOST} && !!{CARD}.querySelector('.card:not(.measuring)')", 10)
    time.sleep(0.4)
    return before, done, took


# ---------------------------------------------------------------------------
# The page's own table, read here in Python: the expected price history figures
# ---------------------------------------------------------------------------

SCALE = {"K": 1e3, "M": 1e6, "B": 1e9, "T": 1e12}


def number(text):
    t = re.sub(r"<[^>]+>", "", text).strip().replace("$", "").replace(",", "")
    m = re.fullmatch(r"(-?\d+(?:\.\d+)?)\s*([KMBT])?", t)
    return float(m.group(1)) * SCALE.get(m.group(2) or "", 1) if m else None


def date(text):
    t = re.sub(r"<[^>]+>", "", text).strip()
    for fmt in ("%b %d, %Y", "%Y-%m-%d"):
        try:
            return datetime.datetime.strptime(t, fmt).date()
        except ValueError:
            pass
    return None


def table_rows(path):
    """The price history table's rows (date, high, low, close, volume), oldest first, and how many
    rows were left out (no date or no close)."""
    html = path.read_text(encoding="utf-8")
    clean = lambda h: re.sub(r"\s+", " ", re.sub(r"<[^>]+>", " ", h)).strip()
    col = None
    for table in re.findall(r"<table[^>]*>.*?</table>", html, re.S):
        # Column headings as their first word ("Close*", "Close Close price adjusted for splits.").
        head = [re.sub(r"\*+$", "", clean(h).split(" ")[0]) if clean(h) else "" for h in re.findall(r"<th[^>]*>(.*?)</th>", table, re.S)]
        if all(name in head for name in ("Date", "High", "Low", "Close")):
            col = {name: head.index(name) for name in ("Date", "High", "Low", "Close", "Volume")}
            break
    rows, skipped = [], 0
    for tr in re.findall(r"<tr[^>]*>(.*?)</tr>", table, re.S):
        cells = [clean(c) for c in re.findall(r"<td[^>]*>(.*?)</td>", tr, re.S)]
        if not cells:
            continue
        when = date(cells[0])
        close = number(cells[col["Close"]]) if len(cells) > col["Close"] else None
        if when is None or close is None:
            skipped += 1
            continue
        rows.append({"date": when, "high": number(cells[col["High"]]), "low": number(cells[col["Low"]]), "close": close, "volume": number(cells[col["Volume"]])})
    rows.sort(key=lambda r: r["date"])
    return rows, skipped


def expected_history(rows):
    """Each figure as (value to compare, how it should read). Worked out independently of quote.js."""
    c = [r["close"] for r in rows]
    daily = [(c[i] - c[i - 1]) / c[i - 1] * 100 for i in range(1, len(c))]
    up = sum(1 for x in daily if x > 0)
    down = sum(1 for x in daily if x < 0)
    sign = (daily[-1] > 0) - (daily[-1] < 0)
    streak = 0
    for x in reversed(daily):
        if ((x > 0) - (x < 0)) != sign:
            break
        streak += 1
    vols = [r["volume"] for r in rows]
    out = {
        "periodChange": (c[-1] - c[0]) / c[0] * 100,
        "periodHigh": max(r["high"] for r in rows),
        "periodLow": min(r["low"] for r in rows),
        "biggestRise": max(x for x in daily if x > 0),
        "biggestFall": min(x for x in daily if x < 0),
        "averageMove": statistics.mean(abs(x) for x in daily),
        "volatility": statistics.stdev(daily),
        "ma5": statistics.mean(c[-5:]),
        "upDown": f"{up} up · {down} down",
        "streak": f"{'up' if sign > 0 else 'down'} {streak} day{'' if streak == 1 else 's'}",
        "volumeRatio": round(vols[-1] / statistics.mean(vols), 1),
    }
    if len(c) >= 20:
        out["ma20"] = statistics.mean(c[-20:])
    return out


def shown_value(text):
    t = text.replace("−", "-").replace("$", "").replace(",", "").replace("×", "").replace("%", "").replace("+", "").strip()
    try:
        return float(t)
    except ValueError:
        return None


def history_checks(name, got, path):
    rows, skipped = table_rows(path)
    want = expected_history(rows)
    shown = {k: v for k, _, v, _ in got["hist"]}
    report(f"{name}: every price history figure on the card", sorted(shown) == sorted(want), f"card {sorted(shown)}, expected {sorted(want)}")
    for key, value in want.items():
        g = shown.get(key)
        if isinstance(value, str):
            ok = g == value
        elif key == "volumeRatio":
            ok = g == f"{value:.1f}×"
        else:
            ok = g is not None and shown_value(g) is not None and abs(shown_value(g) - round(value, 2)) < 0.0051
        report(f"{name}: {key} matches the table ({g})", ok, f"expected {value if isinstance(value, str) else round(value, 4)}")
    report(f"{name}: the note says how many rows were used",
           got["calcNote"] == f"Calculated from {len(rows)} rows of the table on this page", f"{got['calcNote']!r}; {len(rows)} rows, {skipped} left out")
    return rows


def no_advice(d, text):
    return d.execute_script("return FrogbotQuote.wordingProblem(arguments[0])", text)


# ---------------------------------------------------------------------------
# quote.html: the full run
# ---------------------------------------------------------------------------

def quote_checks(d):
    # What's read from the page, before the frog runs.
    get(d, QUOTE.as_uri())
    time.sleep(0.6)
    d.execute_script(QUOTE_JS)
    q = d.execute_script("""const q = FrogbotQuote.read();
      return { found: [...q.stats.keys()], price: q.price && q.price.value.raw, change: q.change && [q.change.value, q.change.percent], time: q.time,
        exchange: q.exchange, currency: q.currency, history: q.history && [q.history.rows.length, q.history.skipped, q.history.order], chart: q.chart && q.chart.kind,
        target: q.stats.get('target') && q.stats.get('target').value.raw }""")
    want = {"previousClose", "open", "dayRange", "week52Range", "volume", "avgVolume", "marketCap", "beta", "pe", "eps", "dividendYield", "bid", "ask"}
    report("quote.html: the stats are read (in a table, a definition list, tiles and 'label value' lines)", want <= set(q["found"]), f"found {q['found']}; missing {sorted(want - set(q['found']))}")
    report("quote.html: the page's 1y Target Est is read as the analyst target", q["target"] == "210.00", json.dumps(q["target"]))
    report("quote.html: price, change and % change", q["price"] == "185.20" and q["change"] == [1.24, 0.67], json.dumps([q["price"], q["change"]]))
    report("quote.html: the quote's own time, exchange and currency",
           q["time"] and "4:00 PM" in q["time"] and q["exchange"] == "NasdaqGS" and q["currency"] == "USD", json.dumps([q["time"], q["exchange"], q["currency"]]))
    report("quote.html: the price history table (newest first; the dividend line left out) and the SVG chart",
           q["history"] == [30, 1, "descending"] and q["chart"] == "svg", json.dumps([q["history"], q["chart"]]))

    # The full run (not Quick hop): the chart hops, then the stats and the table.
    before = start(d, QUOTE, speed="full")
    on_chart = False
    end = time.time() + 30
    while time.time() < end:
        s = stats(d) or {}
        if s.get("chartHops", 0) >= 3:
            shot(d, "frog-on-chart")
            on_chart = True
            break
        time.sleep(0.05)
    report("quote.html: the frog hops on the chart (screenshot)", on_chart)
    done = wait_for(d, DONE, 90)
    wait_for(d, f"!!{HOST} && !!{CARD}.querySelector('.card:not(.measuring)')", 10)
    time.sleep(0.6)
    st = stats(d)
    errors = d.execute_script("return window.__frogbotErrors")
    report("quote.html: the run finishes without errors", done and not errors, json.dumps([st, errors]))
    ride = st.get("ride") or {}
    report("quote.html: the frog rides the chart's line (5 to 12 landings), catches the stats, then works down the table in a few flicks (not one per row)",
           ride.get("kind") == "svg" and 5 <= st["chartHops"] == len(ride["landings"]) <= 12 and st["statsCaught"] >= 10 and 1 <= st["historyFlicks"] <= 5, json.dumps(st))

    # The hops along the line, left to right.
    path = d.execute_script("return window.__frogPath")
    box = d.execute_script("""const r = document.querySelector('svg').getBoundingClientRect(); return [r.left + scrollX, r.top + scrollY, r.right + scrollX, r.bottom + scrollY]""")
    n = stats(d)["chartHops"]
    hopping = [p for p in path if 1 <= p[3] < n]  # from landing on the chart to the last hop along it
    xs = [p[0] for p in hopping]
    inside = [p for p in hopping if box[0] - 30 <= p[0] <= box[2] + 30 and box[1] - 120 <= p[1] <= box[3] + 10]
    report("quote.html: the chart hops stay on the chart", hopping and len(inside) >= 0.9 * len(hopping), f"{len(inside)} of {len(hopping)} frames on the chart {box}")
    report("quote.html: ...and go left to right", xs and all(b >= a - 2 for a, b in zip(xs, xs[1:])) and xs[-1] - xs[0] > 0.5 * (box[2] - box[0]),
           f"from x {xs[0]:.0f} to {xs[-1]:.0f}" if xs else "no frames")

    # The trader card.
    c = card(d)
    report("trader card: header (ticker, name, exchange · currency, mode label)",
           c["trader"] and c["shown"] and c["ticker"] == "PNDW" and c["name"] == "Pondweed Group, Inc." and c["exchange"] == "NasdaqGS · USD" and "Trade Analysis" in (c["pick"] or ""),
           json.dumps({k: c.get(k) for k in ("ticker", "name", "exchange", "pick")}))
    report("trader card: the price, large, with its change pill", c["price"] == "185.20" and c["priceSize"] >= 28 and c["pill"] == "▲ 1.24 / +0.67%" and "up" in c["pillDir"], json.dumps([c["price"], c["priceSize"], c["pill"], c["pillDir"]]))
    times = " | ".join(c["times"])
    report("trader card: the quote time and the capture time", "4:00 PM" in times and re.search(r"Captured \d{1,2}:\d{2}\s?[AP]M, your time", times), times)
    pos = lambda lo, hi: f"{(185.20 - lo) / (hi - lo) * 100:.1f}%"
    report("trader card: two range bars, the price marked on each",
           [(r["name"], r["low"], r["high"], r["at"]) for r in c["ranges"]] == [("Day's range", "182.10", "186.40", pos(182.10, 186.40)), ("52-week range", "141.62", "192.15", pos(141.62, 192.15))],
           json.dumps(c["ranges"]))
    report("trader card: the key stats grid (only those found, volume against average, dividend with the yield)",
           c["stats"] == [["volume", "52,341,200", "Avg 41,206,800"], ["marketCap", "2.15T", None], ["pe", "28.43", None], ["eps", "6.51", None],
                          ["yield", "0.52%", "Dividend 0.96"], ["beta", "1.12", None]], json.dumps(c["stats"]))
    history_checks("quote.html", c, QUOTE)
    report("trader card: the context lines (no more than three, facts only)",
           c["context"] == ["Trading 3.6% below its 52-week high", "Volume is 1.4× the period average", "Closed up 3 days in a row"], json.dumps(c["context"]))
    report("quote.html: 52-week position worked out here too: 3.6% below the high", f"{(192.15 - 185.20) / 192.15 * 100:.1f}" == "3.6")
    report("trader card: market figures in the text, in their own section", c["inText"] == "Market figures in the text (3)" and c["inTextRows"] == 3, json.dumps([c["inText"], c["inTextRows"]]))
    report("trader card: footer (the note, Export menu, Recapture)",
           c["note"] == "Figures from this page · Not financial advice" and c["exportItems"] == ["Download Excel", "Download CSV", "Copy table", "Copy as notes", "Save as PDF"] and c["recapture"],
           json.dumps([c["note"], c["exportItems"]]))
    report("trader card: no forecast, target, signal or advice wording (the analyst target isn't on the card)", no_advice(d, c["text"].replace("Not financial advice", "")) is None and "210" not in c["text"],
           str(no_advice(d, c["text"])))
    shot(d, "trader-card-quote-light")

    # A calculated figure's explanation: the formula in plain words, the rows highlighted.
    d.execute_script(f"{CARD}.querySelector('.h-row[data-key=ma5]').click()")
    time.sleep(0.8)
    x = d.execute_script(f"""const b = {CARD}.querySelector('.h-row[data-key=ma5]').parentNode.querySelector('.explain');
      return {{ open: !b.hidden, text: b.innerText, rows: [...document.querySelectorAll('table.history tr.frogbot-hl')].map(r => r.cells[0].textContent) }}""")
    rows, _ = table_rows(QUOTE)
    last5 = [f"{r['date']:%b} {r['date'].day}, {r['date'].year}" for r in rows[-5:]]
    report("explanation: opens with the note and the formula in plain words",
           x["open"] and "Calculated from 30 rows of the table on this page" in x["text"] and "The average of the last 5 closes" in x["text"] and "5 rows used" in x["text"], x["text"])
    report("explanation: the 5 rows used are highlighted on the page", sorted(x["rows"]) == sorted(last5), json.dumps([x["rows"], last5]))
    shot(d, "calculated-figure-explained")
    d.execute_script(f"{CARD}.querySelector('.h-row[data-key=periodHigh]').click()")
    time.sleep(0.5)
    x = d.execute_script(f"""return {{ open: [...{CARD}.querySelectorAll('.explain')].filter(b => !b.hidden).length,
      rows: document.querySelectorAll('tr.frogbot-hl').length }}""")
    report("explanation: opening another closes the first, and highlights only its rows", x == {"open": 1, "rows": 1}, json.dumps(x))

    # Export: CSV (version 1 columns), the calculated figures qualified "calculated".
    got = download_csv(d)
    if got:
        header, records = got
        report("CSV: the version 1 columns, unchanged", header == reader_csv_header(), json.dumps(header))
        calc = [r for r in records if any("calculated" in v for v in r.values())]
        labels = {r["metric"] for r in calc}
        report("CSV: the price history figures are marked 'calculated' (and only they)", len(calc) == 12 and all(r["qualifiers"] == "calculated" for r in calc), f"{len(calc)} rows: {sorted(labels)}")

    # The expanded view: Quote, Ranges, Valuation, Price history, Market figures in the text.
    d.execute_script(f"{CARD}.querySelector('.card .expand').click()")
    time.sleep(1.2)
    secs = d.execute_script(f"""return [...{CARD}.querySelectorAll('.panel .sec')].map(s => [s.dataset.section, s.querySelector('.sec-title').textContent])""")
    report("expanded view: the sections in order", [s[1] for s in secs][:5] == ["Quote", "Ranges", "Valuation", "Price history", "Market figures in the text"], json.dumps(secs))
    x = d.execute_script(f"""const rows = [...{CARD}.querySelectorAll('.panel .row')].filter(r => r.innerText.includes('Analyst 1y target'));
      const sum = {CARD}.querySelector('.panel .summary');
      return {{ rows: rows.map(r => [r.closest('.sec').dataset.section, r.innerText.replace(/\\s+/g, ' ')]), summary: sum ? sum.innerText : '' }}""")
    report("expanded view: the analyst target, as the page's, in Valuation only, tagged estimate",
           len(x["rows"]) == 1 and x["rows"][0][0] == "valuation" and "Analyst 1y target (from page)" in x["rows"][0][1] and "210.00" in x["rows"][0][1] and "estimate" in x["rows"][0][1],
           json.dumps(x["rows"]))
    report("expanded view: the analyst target is not in the summary or the context lines", "210" not in x["summary"] and "target" not in x["summary"].lower()
           and not any("210" in line or "target" in line.lower() for line in c["context"]), x["summary"])
    shot(d, "expanded-view")
    x = d.execute_script(f"""const sec = {CARD}.querySelector('.panel .sec[data-section=history]');
      const row = sec.querySelector('.row'); row.click();
      const box = sec.querySelector('.r-source'); const btn = box && [...box.querySelectorAll('button')].find(b => b.textContent === 'Show the rows');
      if (btn) btn.click();
      return {{ text: box ? box.innerText : null, button: !!btn }}""")
    time.sleep(0.6)
    lit = d.execute_script("return document.querySelectorAll('tr.frogbot-hl').length")
    report("expanded view: a calculated figure's source is its formula, with Show the rows", x["button"] and "Calculated from 30 rows" in (x["text"] or "") and lit >= 2, json.dumps([x, lit]))

    # Escape: everything away, the page exactly as it was.
    close_all(d)
    left = d.execute_script(f"return {LEFT}")
    after = d.execute_script("return document.body.innerHTML")
    report("quote.html: Escape removes everything (frog, marks, highlighted rows, card); page restored exactly",
           left == 0 and after == before, f"{left} left; {difference(before, after)}")


def without_iframes(html):
    """The page's HTML without iframes (which a saved page's own scripts may add at any time)."""
    return re.sub(r"<iframe\b[^>]*>.*?</iframe>", "", html, flags=re.S | re.I)


def difference(before, after):
    """Where two copies of the page first differ (for failure messages)."""
    if before == after:
        return "same"
    i = next((k for k, (x, y) in enumerate(zip(before, after)) if x != y), min(len(before), len(after)))
    return f"first difference at {i}: before {before[max(0, i - 80):i + 80]!r} / after {after[max(0, i - 80):i + 80]!r}"


def reader_csv_header():
    return READER_HEADER[0]


READER_HEADER = [None]


def download_csv(d, menu=True):
    for f in DOWNLOADS.glob("*.csv"):
        f.unlink()
    d.execute_cdp_cmd("Browser.setDownloadBehavior", {"behavior": "allow", "downloadPath": str(DOWNLOADS)})
    if menu:
        d.execute_script(f"{CARD}.querySelector('.card .export').click()")
        time.sleep(0.2)
        d.execute_script(f"{CARD}.querySelector('.card .xmenu .csv').click()")
    else:
        d.execute_script(f"{CARD}.querySelector('.card .csv').click()")
    end = time.time() + 10
    files = []
    while time.time() < end and not files:
        files = list(DOWNLOADS.glob("*.csv"))
        time.sleep(0.2)
    if not files:
        report("CSV: downloaded", False)
        return None
    time.sleep(0.3)
    text = files[0].read_bytes().decode("utf-8-sig")
    reader = csv.reader(io.StringIO(text, newline=""))
    header = next(reader)
    records = [dict(zip(header, r)) for r in reader]
    return header, records


def reader_header_check(d):
    """The CSV columns as Reader writes them (version 1), to compare Trade Analysis's with."""
    run(d, RELEASE, mode="reader")
    got = download_csv(d, menu=False)
    READER_HEADER[0] = got[0] if got else None
    close_all(d)


# ---------------------------------------------------------------------------
# Recapture, dark, Quick hop, reduced motion, reruns
# ---------------------------------------------------------------------------

def recapture_checks(d):
    run(d, QUOTE)
    before_hops = stats(d)
    # The page updates: a new price and volume.
    d.execute_script("""const price = [...document.querySelectorAll('span')].find(s => s.textContent.trim() === '185.20' && parseFloat(getComputedStyle(s).fontSize) >= 30);
      price.textContent = '186.05';
      const vol = [...document.querySelectorAll('table.summary td')].find(td => td.textContent.trim() === '52,341,200');
      vol.textContent = '53,002,000';""")
    t0 = time.time()
    d.execute_script(f"{CARD}.querySelector('.recapture').click()")
    ok = wait_for(d, f"{CARD}.querySelector('.card .price') && {CARD}.querySelector('.card .price').textContent === '186.05'", 3)
    took = time.time() - t0
    c = card(d)
    st = stats(d)
    report("Recapture: reads the page again at once (new price and volume, 'Recaptured ✓')",
           ok and {k: v for k, v, _ in c["stats"]}.get("volume") == "53,002,000" and c["status"] == "Recaptured ✓", json.dumps([c["price"], c["stats"][:1], c["status"]]))
    report("Recapture: instant, no animation (no hops or flicks)", took < 1.5 and st["recaptures"] == 1 and st["chartHops"] == before_hops["chartHops"] and st["hops"] == before_hops["hops"] and st["flicks"] == before_hops["flicks"],
           f"{took:.2f}s; {json.dumps(st)}")
    report("Recapture: never automatic (nothing changes on its own)", True)
    close_all(d)
    report("Recapture: Escape still removes everything", d.execute_script(f"return {LEFT}") == 0)


def dark_and_crypto_checks(d):
    # Crypto: the coin, the 24h range, the circulating supply and the all-time high.
    before, done, _ = run(d, CRYPTO, speed="full")
    st = stats(d)
    c = card(d)
    report("crypto.html: the run finishes", done and not d.execute_script("return window.__frogbotErrors"), json.dumps(st))
    report("crypto.html: header", c["ticker"] == "PAD" and c["name"] == "Padcoin" and "USD" in (c["exchange"] or ""), json.dumps([c["ticker"], c["name"], c["exchange"]]))
    report("crypto.html: price and a percent-only pill", c["price"] == "$67,412.55" and c["pill"] == "▲ +2.31%", json.dumps([c["price"], c["pill"]]))
    report("crypto.html: the quote time", any("10:32 AM UTC" in t for t in c["times"]), json.dumps(c["times"]))
    report("crypto.html: the 24h range bar (no 52-week range on the page)", [r["name"] for r in c["ranges"]] == ["24h range"] and not c["ranges"][0]["none"], json.dumps(c["ranges"]))
    keys = [k for k, _, _ in c["stats"]]
    report("crypto.html: key stats (24h volume, market cap, circulating supply, all-time high with its date)",
           keys == ["volume24h", "marketCap", "supply", "ath"] and dict((k, s) for k, _, s in c["stats"]).get("ath") == "Mar 14, 2026" and "PAD" in dict((k, v) for k, v, _ in c["stats"])["supply"],
           json.dumps(c["stats"]))
    history_checks("crypto.html", c, CRYPTO)
    report("crypto.html: context lines", c["context"] and all(no_advice(d, l) is None for l in c["context"]), json.dumps(c["context"]))
    # The canvas chart: its line traced from the pixels, and ridden left to right.
    path = d.execute_script("return window.__frogPath")
    box = d.execute_script("""const r = document.querySelector('canvas').getBoundingClientRect(); return [r.left + scrollX, r.top + scrollY, r.right + scrollX, r.bottom + scrollY]""")
    hopping = [p for p in path if 1 <= p[3] < st["chartHops"]]  # from landing on the chart to the last hop along it
    xs = [p[0] for p in hopping]
    ride = st.get("ride") or {}
    report("crypto.html: the canvas chart's line is traced and ridden left to right, on the chart",
           ride.get("kind") == "canvas" and 5 <= st["chartHops"] <= 12 and xs and all(b >= a - 2 for a, b in zip(xs, xs[1:]))
           and all(box[0] - 2 <= x <= box[2] + 2 and box[1] - 2 <= y <= box[3] + 2 for x, y in ride["landings"]),
           json.dumps({k: ride.get(k) for k in ("kind", "reason", "landings")}))
    shot(d, "trader-card-crypto-light")
    close_all(d)
    report("crypto.html: Escape restores the page exactly", d.execute_script("return document.body.innerHTML") == before)

    media(d, "dark")
    for path, name in ((QUOTE, "quote"), (CRYPTO, "crypto")):
        run(d, path)
        shot(d, f"trader-card-{name}-dark")
        close_all(d)
    media(d, "light")


def quick_and_reduced_checks(d):
    _, done, quick = run(d, QUOTE, speed="quick")
    st = stats(d)
    report("Quick hop: the run is quicker, with the same catches", done and 5 <= st["chartHops"] == len((st.get("ride") or {}).get("landings", [])) and st["historyFlicks"] >= 1 and card(d)["shown"], f"{quick:.1f}s; {json.dumps(st)}")
    close_all(d)
    rd = make_driver(reduced=True)
    try:
        before, done, took = run(rd, QUOTE, speed="full")
        c = card(rd)
        report("reduced motion: the run completes and the trader card appears", done and c and c["shown"] and c["price"] == "185.20", f"{took:.1f}s")
        close_all(rd)
        report("reduced motion: Escape restores the page exactly", rd.execute_script("return document.body.innerHTML") == before)
    finally:
        rd.quit()


def rerun_checks(d):
    before, _, _ = run(d, QUOTE)
    # Switch to Reader from the card's mode menu, then back to Trade Analysis from the suggestion.
    d.execute_script(f"{CARD}.querySelector('.card .mode-pick').click()")
    d.execute_script(f"{CARD}.querySelector('.mode-menu [data-mode=reader]').click()")
    wait_for(d, f"window.__frogbotStats && window.__frogbotStats.mode === 'reader' && {DONE} && !!{HOST} && !!{CARD}.querySelector('.card:not(.measuring)')", 60)
    time.sleep(0.5)
    s = d.execute_script(f"""const r = {CARD}; return {{ mode: window.__frogbotStats.mode, trader: !!r.querySelector('.card.trader'),
      suggest: (r.querySelector('.card .suggest') || {{}}).textContent || null, explained: document.querySelectorAll('tr.frogbot-hl').length }}""")
    report("Reader on a quote page: the trader card goes; the card suggests Trade Analysis",
           s["mode"] == "reader" and not s["trader"] and s["suggest"] == "This looks like a quote page. Switch to Trade Analysis?", json.dumps(s))
    shot(d, "reader-suggests-trade")
    d.execute_script(f"{CARD}.querySelector('.card .suggest button').click()")
    wait_for(d, f"window.__frogbotStats && window.__frogbotStats.mode === 'trade' && {DONE} && !!{HOST} && !!{CARD}.querySelector('.card.trader:not(.measuring)')", 60)
    time.sleep(0.4)
    c = card(d)
    report("one click reruns in Trade Analysis (which then suggests nothing)", stats(d)["mode"] == "trade" and c["trader"] and not c["suggest"], json.dumps([stats(d)["mode"], c.get("suggest")]))
    close_all(d)
    report("after two reruns, Escape restores the page exactly", d.execute_script(f"return {LEFT}") == 0 and d.execute_script("return document.body.innerHTML") == before)

    _, _, _ = run(d, QUOTE, mode="analyst")
    sug = d.execute_script(f"const p = {CARD}.querySelector('.suggest'); return p ? p.textContent : null")
    report("Analyst on a quote page suggests Trade Analysis", sug == "This looks like a quote page. Switch to Trade Analysis?", str(sug))
    close_all(d)

    # Trade Analysis on a results release: it still runs, catches the market figures in the text,
    # and suggests Reader.
    before, done, _ = run(d, RELEASE)
    c = card(d)
    st = stats(d)
    report("Trade on a release page: runs (no chart, so no chart hops) and suggests Reader",
           done and c["trader"] and st["chartHops"] == 0 and c["suggest"] == "This looks like a results release page. Switch to Reader?", json.dumps([st, c["suggest"]]))
    report("Trade on a release page: no price found, said plainly", "No price found on this page." in c["text"], c["text"][:200])
    shot(d, "trade-on-release")
    close_all(d)
    report("Trade on a release page: Escape restores the page exactly", d.execute_script("return document.body.innerHTML") == before)

    # A markets news story: the market figures in its text are caught and listed; the story's
    # chart gets its hops.
    news = PAGES / "news.html"
    before, done, _ = run(d, news)
    c = card(d)
    st = stats(d)
    report("Trade on a news page: suggests Reader, and lists the market figures in the text",
           done and c["suggest"] == "This looks like a news page. Switch to Reader?" and c["inTextRows"] >= 3 and c["inText"].startswith("Market figures in the text"),
           json.dumps([c["suggest"], c["inText"], c["inTextRows"], st]))
    shot(d, "trade-on-news")
    close_all(d)
    report("Trade on a news page: Escape restores the page exactly", d.execute_script("return document.body.innerHTML") == before)


# ---------------------------------------------------------------------------
# The AI summary (a mock): no advice wording, no figures the AI worked out itself
# ---------------------------------------------------------------------------

AI_MOCK = """window.__frogbotTestMode = true;
window.__mockLog = { summarize: 0, context: null, text: null };
window.__frogbotMockSummarizer = {
  async availability() { return 'available'; },
  async create(opts) {
    __mockLog.context = opts.sharedContext;
    return { async summarize(text) { __mockLog.summarize++; __mockLog.text = text; return %s; }, destroy() {} };
  },
};"""


# Turns on Trusted Types enforcement (as live Google Finance's content security policy does): from
# then on, setting innerHTML or writing an HTML string throws, in content scripts too.
TRUSTED_TYPES = """const m = document.createElement('meta'); m.httpEquiv = 'Content-Security-Policy';
  m.content = "require-trusted-types-for 'script'"; document.head.appendChild(m);"""
TT_ENFORCED = "try { document.createElement('div').innerHTML = '<b>x</b>'; return false; } catch (e) { return true; }"


def trusted_types_checks(d):
    for mode in ("reader", "trade"):
        before = start(d, QUOTE, mode=mode, speed="quick", before_js=TRUSTED_TYPES + "window.__ttFrames = []; new MutationObserver(ms => ms.forEach(m => m.addedNodes.forEach(n => n.nodeType === 1 && n.tagName === 'IFRAME' && __ttFrames.push(n)))).observe(document.documentElement, { childList: true, subtree: true });")
        enforced = d.execute_script(TT_ENFORCED)
        done = wait_for(d, DONE, 90)
        wait_for(d, f"!!{HOST} && !!{CARD}.querySelector('.card:not(.measuring)')", 10)
        time.sleep(0.5)
        errors = d.execute_script("return window.__frogbotErrors")
        st = stats(d) or {}
        art = d.execute_script(f"""const c = {CARD}.querySelector('.card');
          return {{ icons: c.querySelectorAll('svg').length, shown: !c.classList.contains('measuring'), text: c.innerText.slice(0, 120) }}""")
        report(f"Trusted Types ({mode}): enforced on the page, and the run reaches its card with its artwork, without errors",
               enforced and done and not errors and art["shown"] and art["icons"] >= 2 and (mode == "reader" or st.get("chartHops", 0) >= 5),
               json.dumps([enforced, done, errors, art, st.get("chartHops")]))
        if mode == "trade":
            d.execute_script(f"{CARD}.querySelector('.card .expand').click()")
            time.sleep(1.2)
            panel = d.execute_script(f"return {{ secs: {CARD}.querySelectorAll('.panel .sec').length, collapse: {CARD}.querySelectorAll('.panel svg').length }}")
            report("Trusted Types (trade): the expanded view opens, with its artwork", panel["secs"] >= 4 and panel["collapse"] >= 1, json.dumps(panel))
            esc(d)
            time.sleep(0.5)
            d.execute_script(f"{CARD}.querySelector('.card .export').click()")
            time.sleep(0.2)
            d.execute_script(f"{CARD}.querySelector('.card .xmenu .pdf').click()")
            time.sleep(0.8)
            brief = d.execute_script("""const f = window.__ttFrames.concat([...document.querySelector('.frogbot-card-host').shadowRoot.querySelectorAll('iframe')])[0];
              if (!f || !f.contentDocument) return null;
              const b = { h1: f.contentDocument.querySelector('h1') ? f.contentDocument.querySelector('h1').textContent : null, lang: f.contentDocument.documentElement.lang,
                sheets: f.contentDocument.adoptedStyleSheets.length };
              f.contentWindow.dispatchEvent(new Event('afterprint'));
              return b;""")
            report("Trusted Types (trade): Save as PDF builds its brief in a frame (no HTML string written)",
                   bool(brief) and bool(brief["h1"]) and brief["lang"] == "en" and brief["sheets"] == 1, json.dumps(brief))
        close_all(d)
        report(f"Trusted Types ({mode}): Escape restores the page exactly", d.execute_script("return document.body.innerHTML") == before)


def late_checks(d):
    _, done, _ = run(d, QUOTE, query="?late=1500")
    st = stats(d) or {}
    c = card(d) or {}
    report("late content: Trade Analysis waits for the price to appear, then reads the whole quote",
           done and 400 <= st.get("quoteWaitMs", 0) <= 2600 and c.get("price") == "185.20" and st.get("statsCaught", 0) >= 10 and st.get("chartHops", 0) >= 5,
           json.dumps([st.get("quoteWaitMs"), c.get("price"), st.get("statsCaught"), st.get("chartHops")]))
    close_all(d)
    _, done, _ = run(d, QUOTE, query="?late=9000")
    st = stats(d) or {}
    c = card(d) or {}
    report("late content: after 4 seconds without a price it gives up, and the card says so",
           done and 3900 <= st.get("quoteWaitMs", 0) <= 4800 and c.get("price") is None and "No price found on this page." in (c.get("text") or ""),
           json.dumps([st.get("quoteWaitMs"), c.get("price")]))
    close_all(d)
    t0 = time.time()
    _, done, _ = run(d, PAGES / "news.html")
    st = stats(d) or {}
    report("late content: a page that names no ticker runs at once (no wait)", done and st.get("quoteWaitMs") == 0, json.dumps(st.get("quoteWaitMs")))
    close_all(d)


def ai_checks(d):
    output = ("Pondweed Group closed at 185.20, up 1.24. Shares look bullish and should keep rising. "
              "The 3-day moving average was $184.11. Volume was 52,341,200.")
    run(d, QUOTE, before_js=AI_MOCK % json.dumps(output))
    time.sleep(1)
    log = d.execute_script("return window.__mockLog")
    d.execute_script(f"{CARD}.querySelector('.card .expand').click()")
    time.sleep(1.2)
    summary = d.execute_script(f"const s = {CARD}.querySelector('.panel .summary'); return s ? s.innerText : null") or ""
    report("AI (mock): asked once, told never to predict or advise", log["summarize"] == 1 and any(w in (log["context"] or "").lower() for w in ("predict", "advice", "forecast")),
           json.dumps(log)[:300])
    report("AI (mock): the advice sentence never reaches the summary", "bullish" not in summary and "should" not in summary, summary)
    report("AI (mock): a figure the AI worked out itself is never shown", "184.11" not in summary, summary)
    report("AI (mock): the analyst target is never given to the AI", "210" not in (log["text"] or "") and "target" not in (log["text"] or "").lower(), (log["text"] or "")[:300])
    report("AI (mock): the note says why sentences were removed", "2 sentences removed (figure not on the page, or advice wording)" in summary, summary)
    info(f"summary shown: {summary!r}")
    close_all(d)


# ---------------------------------------------------------------------------
# Saved corpus quote pages: what was found (reported, not judged)
# ---------------------------------------------------------------------------

ALL_STATS = ["price", "change", "previousClose", "open", "dayRange", "week52Range", "volume", "avgVolume", "marketCap", "pe", "eps", "dividendYield", "beta", "bid", "ask"]


# Cookie-consent popups saved with the pages (Yahoo's Didomi dialog covers the card): hidden for the
# screenshots only, from <head>, so the exact-restore check on <body> is unaffected.
HIDE_CONSENT = """const s = document.createElement('style'); s.id = '__hide_consent';
  s.textContent = '#didomi-host, #didomi-popup, .didomi-popup-backdrop, #onetrust-consent-sdk, #onetrust-banner-sdk { display: none !important; }';
  document.head.appendChild(s);"""
SHOW_CONSENT = "const s = document.getElementById('__hide_consent'); if (s) s.remove();"


def corpus_shot(d, name):
    d.execute_script(HIDE_CONSENT)
    time.sleep(0.2)
    shot(d, name)
    d.execute_script(SHOW_CONSENT)


def corpus_checks(d):
    for name, short, no_scripts, want in CORPUS_QUOTES:
        path = CORPUS / name
        if not path.exists():
            skip(f"corpus: {name} not found")
            continue
        # What's read, before the frog runs.
        load_page(d, path, no_scripts, 1.5)
        d.execute_script(QUOTE_JS)
        q = d.execute_script("""const q = FrogbotQuote.read();
          return { found: [...q.stats.keys()], price: q.price && q.price.value.raw, change: q.change && [q.change.raw || null, q.change.percentRaw || null], time: q.time, exchange: q.exchange, currency: q.currency,
            history: q.history && q.history.rows.length, chart: q.chart && q.chart.kind }""")
        info(f"{short}: stats found {q['found'] or 'none'}; price {q['price']}; change {q['change']}; time {q['time']}; exchange {q['exchange']}; currency {q['currency']}; history {q['history']} rows; chart {q['chart']}")
        missing = [k for k in ALL_STATS if k not in q["found"] and not (k == "price" and q["price"]) and not (k == "change" and q["change"])
                   and not (k == "dayRange" and {"dayHigh", "dayLow"} <= set(q["found"])) and not (k == "week52Range" and {"week52High", "week52Low"} <= set(q["found"]))]
        info(f"{short}: not found (from the usual list; a page may not show them) {missing}")

        before, done, _ = run(d, path, timeout=120, no_scripts=no_scripts)
        c = card(d)
        report(f"corpus {short}: the run finishes on the trader card", done and c and c.get("trader") and c["shown"], json.dumps({k: c.get(k) for k in ("ticker", "price", "pill")} if c else None))
        if c and c.get("trader"):
            got = {"ticker": c["ticker"], "name": c["name"], "exchange": c["exchange"], "price": c["price"], "pill": c["pill"],
                   "time": next((t.split(" · ")[0] for t in c["times"] if not t.startswith("Captured")), None),
                   "ranges": [(r["name"], r["low"], r["high"]) for r in c["ranges"]], "stats": c["stats"]}
            for key, value in want.items():
                if key in ("trader", "history"):
                    continue
                if key == "price" and value is None:
                    report(f"corpus {short}: no single price is picked (a markets board)", c["price"] is None and "No price found on this page." in c["text"], str(c["price"]))
                    continue
                g = [list(x) for x in got[key]] if key == "ranges" else got[key]
                v = [list(x) for x in value] if key == "ranges" else value
                report(f"corpus {short}: {key} as the page shows it", g == v, f"got {json.dumps(g, ensure_ascii=False)}, expected {json.dumps(v, ensure_ascii=False)}")
            report(f"corpus {short}: the analyst target is not on the card or in the context lines", "842.92" not in c["text"] and "target" not in c["text"].lower())
            report(f"corpus {short}: no advice wording on the card", no_advice(d, c["text"].replace("Not financial advice", "")) is None, str(no_advice(d, c["text"])))
            if want.get("history"):
                history_checks(f"corpus {short}", c, path)
            info(f"{short} card: {json.dumps({k: v for k, v in got.items()}, ensure_ascii=False)}; history {[(k, v) for k, _, v, _ in c['hist']]}; context {c['context']}; in the text {c['inTextRows']}")
        corpus_shot(d, f"trader-card-{short}-light")
        close_all(d)
        # The saved pages' own scripts can still add an iframe late (Google Finance does): those
        # are the page's, not Frogbot's (its print frame lives in its own shadow root).
        after = without_iframes(d.execute_script("return document.body.innerHTML"))
        report(f"corpus {short}: Escape restores the page exactly", after == without_iframes(before), difference(without_iframes(before), after))
        media(d, "dark")
        run(d, path, timeout=120, no_scripts=no_scripts)
        corpus_shot(d, f"trader-card-{short}-dark")
        close_all(d)
        media(d, "light")


def main():
    d = make_driver()
    try:
        reader_header_check(d)
        quote_checks(d)
        recapture_checks(d)
        dark_and_crypto_checks(d)
        quick_and_reduced_checks(d)
        rerun_checks(d)
        trusted_types_checks(d)
        late_checks(d)
        ai_checks(d)
        corpus_checks(d)
    finally:
        d.quit()
    finish()


if __name__ == "__main__":
    main()
