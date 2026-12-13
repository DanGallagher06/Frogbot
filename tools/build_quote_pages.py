"""Build Trade Analysis's test pages: test-pages/quote.html (a fictional stock, Pondweed Group) and
test-pages/crypto.html (a fictional coin, Padcoin). Everything on them is made up.

The stock page has its stats in four layouts (a table, a definition list, a grid of label and value
elements, and "label value" rows), an SVG price chart (the closes as a line, with a shaded area,
grid lines, volume bars, a dashed previous-close line and axis labels), and a 30-row price history
table (newest first, with a dividend line and an adjusted close column). For the chart ride (step
27) the page can swap its SVG chart for a canvas: quote.html?chart=canvas draws the same chart on a
canvas (at twice the resolution); ?chart=two draws two equally strong lines, ?chart=blank leaves
the canvas empty, ?chart=tainted draws the chart and then a local image (so the canvas can't be
read), and ?chart=none removes the chart. ?charts= adds other charts, for which one the frog rides: two
(range tabs on the main chart and a smaller all-time chart), big-lifetime (the all-time chart bigger
than the main one), mini (a small chart and a sparkline above it), loading (the main chart a
"Loading Data" box with the tabs, and a drawn all-time chart), near (a bigger unlabelled chart far
down the page). ?late=MS builds the page's content MS milliseconds after
loading (as pages that draw their quote with scripts do), for Trade Analysis's wait for the price. The coin page has a canvas chart, stats
in a grid, and a 14-row history (oldest first, prices written with $ and commas, volume as "$32.6B").

Usage: python tools/build_quote_pages.py   (rewrites both pages; standard library only)
"""

import datetime
import json
import pathlib
import random

ROOT = pathlib.Path(__file__).resolve().parent.parent
OUT = ROOT / "test-pages"


def trading_days(end, count):
    """The last `count` weekdays up to `end`, oldest first."""
    days = []
    d = end
    while len(days) < count:
        if d.weekday() < 5:
            days.append(d)
        d -= datetime.timedelta(days=1)
    return days[::-1]


def walk(days, last_close, prev_close, moves, seed):
    """Closes ending at prev_close then last_close, walking back with the given % moves."""
    closes = [last_close, prev_close]
    for m in moves:
        closes.append(round(closes[-1] / (1 + m / 100), 2))
    closes = closes[: len(days)][::-1]
    rng = random.Random(seed)
    rows = []
    for i, (day, close) in enumerate(zip(days, closes)):
        prev = closes[i - 1] if i else round(close * 0.998, 2)
        opn = round(prev * (1 + rng.uniform(-0.004, 0.004)), 2)
        high = round(max(opn, close) * (1 + rng.uniform(0.001, 0.009)), 2)
        low = round(min(opn, close) * (1 - rng.uniform(0.001, 0.009)), 2)
        rows.append({"day": day, "open": opn, "high": high, "low": low, "close": close})
    return rows


def stock_page():
    days = trading_days(datetime.date(2026, 11, 13), 30)
    # Daily % moves going back from the day before last: small ones, one bigger fall.
    moves = [0.41, 0.35, -0.22, 0.18, -0.31, 0.27, -2.14, 0.52, -0.18, 0.33, 0.12, -0.45, 0.29, 0.38, -0.27, 0.16, -0.12, 0.44, -0.36, 0.21, 0.31, -0.15, 0.26, -0.33, 0.19, 0.24, -0.28, 0.35]
    rows = walk(days, 185.20, 183.96, moves, 26)
    # Today's row as the stats say.
    rows[-1].update(open=184.30, high=186.40, low=182.10, close=185.20)
    rng = random.Random(7)
    for i, r in enumerate(rows):
        r["volume"] = 52341200 if i == len(rows) - 1 else int(rng.uniform(33, 46) * 1e6)
        # Adjusted for the dividend of 6 Nov (ex-date): earlier closes scaled down.
        r["adj"] = round(r["close"] * (0.9987 if r["day"] < datetime.date(2026, 11, 6) else 1), 2)
    cells = []
    for r in reversed(rows):  # newest first, as quote sites list them
        if r["day"] == datetime.date(2026, 11, 6):
            cells.append('      <tr class="div-row"><td>Nov 6, 2026</td><td colspan="6">0.24 Dividend</td></tr>')
        cells.append(
            f'      <tr><td>{r["day"].strftime("%b")} {r["day"].day}, {r["day"].year}</td><td>{r["open"]:.2f}</td><td>{r["high"]:.2f}</td>'
            f'<td>{r["low"]:.2f}</td><td>{r["close"]:.2f}</td><td>{r["adj"]:.2f}</td><td>{r["volume"]:,}</td></tr>'
        )
    # The chart: the closes as a line (oldest left, y 20 to 200), with a shaded area under it, grid
    # lines (one path), volume bars below (one filled path), a dashed previous-close line and axis
    # labels: everything but the line is for the ride to ignore.
    lo = min(r["low"] for r in rows) - 1
    hi = max(r["high"] for r in rows) + 1
    step = 570 / (len(rows) - 1)
    pts = [(20 + i * step, 20 + (hi - r["close"]) / (hi - lo) * 180) for i, r in enumerate(rows)]
    line = " ".join(f"{x:.1f},{y:.1f}" for x, y in pts)
    area = f"M{pts[0][0]:.1f},200 L" + " L".join(f"{x:.1f},{y:.1f}" for x, y in pts) + f" L{pts[-1][0]:.1f},200 Z"
    grid_ys = [20, 65, 110, 155, 200]
    grid = " ".join(f"M20,{y} H590" for y in grid_ys)
    vmax = max(r["volume"] for r in rows)
    bars = [(x - 6, 256 - r["volume"] / vmax * 44) for (x, _), r in zip(pts, rows)]
    volume = " ".join(f"M{x:.1f},256 V{top:.1f} H{x + 12:.1f} V256 Z" for x, top in bars)
    prev_y = 20 + (hi - rows[-2]["close"]) / (hi - lo) * 180
    price_labels = [(y, hi - (y - 20) / 180 * (hi - lo)) for y in grid_ys[::2]]
    date_labels = [(pts[i][0], f'{rows[i]["day"].strftime("%b")} {rows[i]["day"].day}') for i in (0, 15, 29)]
    labels = "\n".join(
        [f'      <text x="596" y="{y + 4:.0f}">{v:.0f}</text>' for y, v in price_labels]
        + [f'      <text x="{x:.0f}" y="274" text-anchor="middle">{t}</text>' for x, t in date_labels]
    )
    chart_data = json.dumps({
        "pts": [[round(x, 1), round(y, 1)] for x, y in pts], "grid": grid_ys, "bars": [[round(x, 1), round(t, 1)] for x, t in bars],
        "prev": round(prev_y, 1), "prices": [[y, f"{v:.0f}"] for y, v in price_labels], "dates": [[round(x), t] for x, t in date_labels],
    })
    return f"""<!doctype html>
<html lang="en">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<title>Pondweed Group, Inc. (PNDW) Stock Price, Quote and History</title>
<style>
  body {{ margin: 0; font: 15px/1.5 Georgia, serif; color: #1d2329; background: #fbfaf7; }}
  header.site {{ padding: 12px 24px; background: #20303c; color: #fff; font: 600 14px system-ui, sans-serif; }}
  main {{ max-width: 860px; margin: 0 auto; padding: 24px; }}
  h1 {{ margin: 0; font-size: 26px; }}
  .exch {{ margin: 2px 0 14px; color: #5c6670; font: 13px system-ui, sans-serif; }}
  .quote-head {{ display: flex; align-items: baseline; gap: 14px; font-family: system-ui, sans-serif; }}
  .big-price {{ font-size: 40px; font-weight: 700; }}
  .chg {{ font-size: 18px; color: #157a3c; font-weight: 600; }}
  .when {{ margin: 2px 0 18px; color: #5c6670; font: 13px system-ui, sans-serif; }}
  .chart {{ display: block; margin: 0 0 22px; background: #fff; border: 1px solid #e2e4e6; border-radius: 6px; }}
  .stats {{ display: grid; grid-template-columns: 1fr 1fr; gap: 0 32px; font-family: system-ui, sans-serif; font-size: 14px; }}
  table.summary {{ width: 100%; border-collapse: collapse; }}
  table.summary td {{ padding: 7px 4px; border-bottom: 1px solid #e2e4e6; }}
  table.summary td:nth-child(even) {{ text-align: right; font-weight: 600; }}
  dl.more {{ display: grid; grid-template-columns: 1fr auto; margin: 0; }}
  dl.more dt, dl.more dd {{ margin: 0; padding: 7px 4px; border-bottom: 1px solid #e2e4e6; }}
  dl.more dd {{ text-align: right; font-weight: 600; }}
  .tiles {{ display: flex; gap: 12px; margin: 16px 0; font-family: system-ui, sans-serif; }}
  .tile {{ flex: 1; padding: 10px 12px; border: 1px solid #e2e4e6; border-radius: 6px; background: #fff; }}
  .tile .k {{ display: block; color: #5c6670; font-size: 12px; }}
  .tile .v {{ display: block; font-size: 16px; font-weight: 700; }}
  ul.book {{ list-style: none; margin: 0 0 18px; padding: 0; font-family: system-ui, sans-serif; font-size: 14px; display: flex; gap: 24px; }}
  table.history {{ width: 100%; border-collapse: collapse; font-family: system-ui, sans-serif; font-size: 13px; }}
  table.history th, table.history td {{ padding: 5px 6px; border-bottom: 1px solid #e2e4e6; text-align: right; }}
  table.history th:first-child, table.history td:first-child {{ text-align: left; }}
  table.history th {{ color: #5c6670; font-weight: 600; }}
  .note {{ color: #5c6670; font: 12px system-ui, sans-serif; }}
</style>
</head>
<body>
<header class="site">Pond Markets (a fictional site for testing Frogbot)</header>
<main>
  <article>
    <h1>Pondweed Group, Inc. (PNDW)</h1>
    <p class="exch">NasdaqGS · Currency in USD</p>
    <div class="quote-head"><span class="big-price">185.20</span><span class="chg">+1.24 (+0.67%)</span></div>
    <p class="when">At close: 4:00 PM EST, Nov 13, 2026</p>
    <svg class="chart" width="640" height="280" viewBox="0 0 640 280" role="img" aria-label="Price chart, 30 days">
      <path class="grid" d="{grid}" fill="none" stroke="#e6e8ea"/>
      <path class="area" d="{area}" fill="#e3f1e8" stroke="none"/>
      <path class="volume" d="{volume}" fill="#d5dde4" stroke="#c2ccd5"/>
      <path class="prev-close" d="M20,{prev_y:.1f} H590" fill="none" stroke="#8a949e" stroke-dasharray="4 3"/>
      <polyline class="price-line" points="{line}" fill="none" stroke="#157a3c" stroke-width="2"/>
      <line x1="20" y1="257" x2="590" y2="257" stroke="#c9cdd1"/>
      <g class="axis" fill="#5c6670" font-size="11" font-family="system-ui, sans-serif">
{labels}
      </g>
    </svg>
    <section class="stats" aria-label="Key statistics">
      <table class="summary">
        <tbody>
          <tr><td>Previous Close</td><td>183.96</td></tr>
          <tr><td>Open</td><td>184.30</td></tr>
          <tr><td>Day's Range</td><td>182.10 - 186.40</td></tr>
          <tr><td>52 Week Range</td><td>141.62 - 192.15</td></tr>
          <tr><td>Volume</td><td>52,341,200</td></tr>
          <tr><td>Avg. Volume</td><td>41,206,800</td></tr>
        </tbody>
      </table>
      <dl class="more">
        <dt>Market Cap (intraday)</dt><dd>2.15T</dd>
        <dt>Beta (5Y Monthly)</dt><dd>1.12</dd>
        <dt>PE Ratio (TTM)</dt><dd>28.43</dd>
        <dt>EPS (TTM)</dt><dd>6.51</dd>
        <dt>1y Target Est</dt><dd>210.00</dd>
      </dl>
    </section>
    <div class="tiles">
      <div class="tile"><span class="k">Forward Dividend &amp; Yield</span><span class="v">0.96 (0.52%)</span></div>
      <div class="tile"><span class="k">Earnings Date</span><span class="v">Jan 28, 2027</span></div>
    </div>
    <ul class="book">
      <li>Bid 185.18 x 800</li>
      <li>Ask 185.24 x 1100</li>
    </ul>
    <h2>Historical prices</h2>
    <p class="note">Daily prices for the last 30 trading days. Close price adjusted for splits; adjusted close for splits and dividends.</p>
    <table class="history">
      <thead><tr><th>Date</th><th>Open</th><th>High</th><th>Low</th><th>Close*</th><th>Adj Close**</th><th>Volume</th></tr></thead>
      <tbody>
{chr(10).join(cells)}
      </tbody>
    </table>
    <h2>Pondweed in the news</h2>
    <p>Pondweed shares rose 0.7% to $185.20 on Thursday after the company opened its third water-garden plant, while the Nasdaq gained 0.4% on the day.</p>
    <h2>About Pondweed Group</h2>
    <p>Pondweed Group, Inc. makes pond liners, pumps and planting baskets for garden ponds, and sells them through garden centres and its own online shop. The company was founded in 1994 and is based in the fictional town of Pond City.</p>
  </article>
</main>
<script>
  // Content built late (?late=MS): the article is taken out at once and put back MS later.
  (() => {{
    const late = Number(new URLSearchParams(location.search).get("late"));
    if (!late) return;
    const article = document.querySelector("article");
    const parent = article.parentNode;
    article.remove();
    setTimeout(() => parent.appendChild(article), late);
  }})();
  // Test variants of the chart (Frogbot's chart ride): ?chart=canvas | two | blank | tainted | none.
  (() => {{
    const variant = new URLSearchParams(location.search).get("chart");
    if (!variant) return;
    const svg = document.querySelector("svg.chart");
    if (variant === "none") return svg.remove();
    const data = {chart_data};
    const canvas = document.createElement("canvas");
    canvas.className = "chart";
    canvas.width = 1280;
    canvas.height = 560;
    canvas.style.width = "640px";
    canvas.style.height = "280px";
    canvas.setAttribute("aria-label", "Price chart, 30 days");
    svg.replaceWith(canvas);
    window.__chartPoints = data.pts;
    if (variant === "blank") return;
    const c = canvas.getContext("2d");
    c.scale(2, 2);
    c.fillStyle = "#fff";
    c.fillRect(0, 0, 640, 280);
    c.strokeStyle = "#e6e8ea";
    c.lineWidth = 1;
    for (const y of data.grid) {{ c.beginPath(); c.moveTo(20, y + 0.5); c.lineTo(590, y + 0.5); c.stroke(); }}
    c.fillStyle = "#e3f1e8";
    c.beginPath();
    c.moveTo(data.pts[0][0], 200);
    for (const [x, y] of data.pts) c.lineTo(x, y);
    c.lineTo(data.pts[data.pts.length - 1][0], 200);
    c.closePath();
    c.fill();
    c.fillStyle = "#d5dde4";
    for (const [x, top] of data.bars) c.fillRect(x, top, 12, 256 - top);
    c.strokeStyle = "#8a949e";
    c.setLineDash([4, 3]);
    c.beginPath(); c.moveTo(20, data.prev); c.lineTo(590, data.prev); c.stroke();
    c.setLineDash([]);
    const stroke = (pts, colour) => {{
      c.strokeStyle = colour;
      c.lineWidth = 2;
      c.lineJoin = "round";
      c.beginPath();
      pts.forEach(([x, y], i) => (i ? c.lineTo(x, y) : c.moveTo(x, y)));
      c.stroke();
    }};
    stroke(data.pts, "#157a3c");
    if (variant === "two") stroke(data.pts.map(([x, y]) => [x, 220 - y]), "#2a5bd7");
    c.fillStyle = "#5c6670";
    c.font = "11px system-ui, sans-serif";
    for (const [y, t] of data.prices) c.fillText(t, 596, y + 4);
    c.textAlign = "center";
    for (const [x, t] of data.dates) c.fillText(t, x, 274);
    if (variant === "tainted") {{
      const img = new Image();
      img.onload = () => c.drawImage(img, 600, 230, 16, 16);
      img.src = "../assets/icon-16.png";
    }}
  }})();
  // Several charts (which one Frogbot rides), ?charts=: two (range tabs on the main chart, 1M
  // selected, and a smaller all-time chart lower down), big-lifetime (the same with the all-time
  // chart bigger than the main one), mini (a small chart and a sparkline above the main chart, no
  // tabs), loading (the main chart not drawn yet, a "Loading Data" box with the tabs, and a drawn
  // all-time chart), near (no tabs; a bigger, unlabelled chart far down the page).
  (() => {{
    const variant = new URLSearchParams(location.search).get("charts");
    if (!variant) return;
    const NS = "http://www.w3.org/2000/svg";
    const main = document.querySelector(".chart");
    const make = (tag, attrs, parent) => {{
      const el = document.createElementNS(NS, tag);
      for (const [k, v] of Object.entries(attrs)) el.setAttribute(k, v);
      if (parent) parent.appendChild(el);
      return el;
    }};
    // A line chart w x h: a steady climb (an all-time history) or a wiggle, as an SVG polyline.
    const lineChart = (w, h, shape, label, cls) => {{
      const svg = make("svg", {{ class: cls, width: w, height: h, viewBox: `0 0 ${{w}} ${{h}}`, role: "img", "aria-label": label }});
      svg.style.display = "block";
      make("path", {{ d: `M10,${{h - 12}} H${{w - 10}}`, stroke: "#c9cdd1", fill: "none" }}, svg);
      const pts = [];
      for (let i = 0; i <= 60; i++) {{
        const t = i / 60;
        const y = shape === "climb" ? h - 16 - (h - 36) * Math.pow(t, 2.4) - 4 * Math.sin(t * 19) : h / 2 + (h / 3) * Math.sin(t * 9) * Math.cos(t * 4);
        pts.push(`${{(10 + (w - 20) * t).toFixed(1)}},${{Math.max(4, Math.min(h - 14, y)).toFixed(1)}}`);
      }}
      make("polyline", {{ points: pts.join(" "), fill: "none", stroke: "#2a5bd7", "stroke-width": 2 }}, svg);
      return svg;
    }};
    const tabs = (selected) => {{
      const bar = document.createElement("div");
      bar.className = "range-tabs";
      bar.setAttribute("role", "tablist");
      bar.style.cssText = "display:flex;gap:6px;margin:8px 0;font:13px system-ui,sans-serif";
      for (const t of ["1D", "5D", "1M", "6M", "1Y", "All"]) {{
        const b = document.createElement("button");
        b.setAttribute("role", "tab");
        b.setAttribute("aria-selected", String(t === selected));
        if (t === selected) b.className = "active";
        b.textContent = t;
        bar.appendChild(b);
      }}
      return bar;
    }};
    const panel = (title, chart) => {{
      const s = document.createElement("section");
      s.className = "panel";
      const h = document.createElement("h2");
      h.textContent = title;
      s.append(h, chart);
      return s;
    }};
    const after = document.querySelector("ul.book");
    if (variant === "two" || variant === "big-lifetime" || variant === "loading") {{
      const box = document.createElement("div");
      box.className = "price-chart-panel";
      main.replaceWith(box);
      box.appendChild(tabs("1M"));
      if (variant === "loading") {{
        const wait = document.createElement("div");
        wait.className = "chart-container";
        wait.style.cssText = "width:640px;height:280px;display:flex;align-items:center;justify-content:center;background:#f6f7f8;font:14px system-ui,sans-serif";
        wait.textContent = "Loading Data. Please wait, we are loading chart data";
        box.appendChild(wait);
      }} else box.appendChild(main);
      const big = variant === "big-lifetime";
      after.after(panel("Pondweed all-time price history", lineChart(big ? 760 : 420, big ? 320 : 170, "climb", "All-time price chart", "lifetime-chart")));
    }} else if (variant === "mini") {{
      const peers = document.createElement("div");
      peers.className = "peers";
      peers.append(lineChart(250, 104, "wiggle", "Peer stock chart", "mini-chart"), lineChart(120, 32, "wiggle", "Sparkline", "sparkline"));
      main.before(peers);
    }} else if (variant === "near") {{
      const far = lineChart(720, 300, "wiggle", "Index chart", "index-chart");
      document.querySelector("article").appendChild(far);
    }}
  }})();
</script>
</body>
</html>
"""


def crypto_page():
    days = []
    d = datetime.date(2026, 11, 1)
    for _ in range(14):
        days.append(d)
        d += datetime.timedelta(days=1)  # crypto trades every day
    moves = [2.31, -1.12, 0.84, 1.95, -0.66, -2.48, 1.21, 0.37, -0.92, 1.44, 0.58, -1.71, 0.95]
    rows = walk(days, 67412.55, 65890.53, moves[1:], 14)
    rng = random.Random(3)
    cells = []
    for r in rows:  # oldest first
        vol = rng.uniform(24, 38)
        cells.append(
            f'      <tr><td>{r["day"].isoformat()}</td><td>${r["open"]:,.2f}</td><td>${r["high"]:,.2f}</td><td>${r["low"]:,.2f}</td>'
            f'<td>${r["close"]:,.2f}</td><td>${vol:.1f}B</td></tr>'
        )
    return f"""<!doctype html>
<html lang="en">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<title>Padcoin (PAD) price today</title>
<style>
  body {{ margin: 0; font: 15px/1.5 system-ui, sans-serif; color: #e8ecef; background: #111820; }}
  main {{ max-width: 860px; margin: 0 auto; padding: 24px; }}
  h1 {{ margin: 0; font-size: 24px; }}
  .sub {{ margin: 2px 0 12px; color: #9aa6b2; font-size: 13px; }}
  .price {{ font-size: 38px; font-weight: 700; }}
  .move {{ margin-left: 12px; color: #3ccf7f; font-size: 18px; font-weight: 600; }}
  .when {{ margin: 2px 0 16px; color: #9aa6b2; font-size: 13px; }}
  canvas {{ display: block; margin: 0 0 20px; background: #18222c; border-radius: 6px; }}
  .grid {{ display: grid; grid-template-columns: repeat(3, 1fr); gap: 10px; margin: 0 0 20px; }}
  .cell {{ padding: 10px 12px; border-radius: 6px; background: #18222c; }}
  .cell .label {{ display: block; color: #9aa6b2; font-size: 12px; }}
  .cell .value {{ display: block; font-size: 16px; font-weight: 700; }}
  table {{ width: 100%; border-collapse: collapse; font-size: 13px; }}
  th, td {{ padding: 5px 6px; border-bottom: 1px solid #26323e; text-align: right; }}
  th:first-child, td:first-child {{ text-align: left; }}
</style>
</head>
<body>
<main>
  <h1>Padcoin (PAD)</h1>
  <p class="sub">Price in USD · a fictional coin for testing Frogbot</p>
  <div><span class="price">$67,412.55</span><span class="move">▲ 2.31%</span></div>
  <p class="when">As of 10:32 AM UTC</p>
  <canvas id="chart" width="640" height="220" aria-label="Padcoin price chart"></canvas>
  <div class="grid">
    <div class="cell"><span class="label">Market cap</span><span class="value">$1.33T</span></div>
    <div class="cell"><span class="label">Volume (24h)</span><span class="value">$32.6B</span></div>
    <div class="cell"><span class="label">Circulating supply</span><span class="value">19.73M PAD</span></div>
    <div class="cell"><span class="label">24h high</span><span class="value">$68,120.40</span></div>
    <div class="cell"><span class="label">24h low</span><span class="value">$65,880.10</span></div>
    <div class="cell"><span class="label">All-time high</span><span class="value">$73,750.07 <small>Mar 14, 2026</small></span></div>
  </div>
  <h2>Price history</h2>
  <table>
    <thead><tr><th>Date</th><th>Open</th><th>High</th><th>Low</th><th>Close</th><th>Volume</th></tr></thead>
    <tbody>
{chr(10).join(cells)}
    </tbody>
  </table>
  <p>Padcoin is a made-up coin. Its supply is capped at 21 million PAD.</p>
</main>
<script>
  // A line on the canvas (the frog hops along the chart's box; nothing is read from it).
  const c = document.getElementById("chart").getContext("2d");
  c.strokeStyle = "#3ccf7f"; c.lineWidth = 2; c.beginPath();
  [150, 140, 152, 128, 120, 135, 110, 104, 118, 96, 88, 99, 70, 52].forEach((y, i) => (i ? c.lineTo(20 + i * 46, y) : c.moveTo(20, y)));
  c.stroke();
</script>
</body>
</html>
"""


if __name__ == "__main__":
    (OUT / "quote.html").write_text(stock_page(), encoding="utf-8", newline="\n")
    (OUT / "crypto.html").write_text(crypto_page(), encoding="utf-8", newline="\n")
    print("wrote test-pages/quote.html and test-pages/crypto.html")
