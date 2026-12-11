// Trade Analysis's reading and calculations (content/quote.js), on hand-checked data.
// Every expected figure below was worked out by hand (and checked once in Python): see the notes.
// tests/harness.js runs them (runQuoteTests) and tools/run_tests.py reports them.
(() => {
  // Dataset A: six trading days with a weekend between Fri 6 and Mon 9 Nov 2026.
  //   closes 100, 102, 101, 104, 104, 99
  //   daily % changes: +2.00, −0.980392, +2.970297, 0, −4.807692 (the weekend is skipped: 104 -> 99)
  //   change over the period: (99 − 100) / 100 = −1.00%
  //   highest high 105 (5 Nov), lowest low 98.5 (9 Nov)
  //   biggest rise +2.97% (5 Nov), biggest fall −4.81% (9 Nov)
  //   average move (2 + 0.980392 + 2.970297 + 0 + 4.807692) / 5 = 2.151676 -> 2.15%
  //   volatility: sample standard deviation of the five changes = 3.031666 -> 3.03%
  //   5-day moving average (102 + 101 + 104 + 104 + 99) / 5 = 102.00; no 20-day (6 rows)
  //   up 2, down 2, unchanged 1; streak: down 1 day
  //   latest volume 2500 / average (8000 / 6 = 1333.33) = 1.875 -> 1.88 (shown 1.9×)
  const A = [
    { date: "Nov 2, 2026", open: 99.5, high: 101, low: 99, close: 100, adjClose: 99.2, volume: "1,000" },
    { date: "Nov 3, 2026", open: 100.2, high: 103, low: 100.5, close: 102, adjClose: 101.2, volume: "1,200" },
    { date: "Nov 4, 2026", open: 101.8, high: 102.5, low: 100, close: 101, adjClose: 100.2, volume: "800" },
    { date: "Nov 5, 2026", open: 101.2, high: 105, low: 101, close: 104, adjClose: 103.2, volume: "1,500" },
    { date: "Nov 6, 2026", open: 104, high: 104.5, low: 103, close: 104, adjClose: 104, volume: "1,000" },
    { date: "Nov 9, 2026", open: 103.8, high: 104.2, low: 98.5, close: 99, adjClose: 99, volume: "2,500" },
  ];
  const expectedA = {
    n: 6, skipped: 0,
    periodChange: { value: -1, display: "−1.00%", detail: "−$1.00, from $100.00 (2 Nov 2026) to $99.00 (9 Nov 2026)", rows: [0, 5] },
    periodHigh: { value: 105, display: "$105.00", when: "5 Nov 2026", label: "Highest high" },
    periodLow: { value: 98.5, display: "$98.50", when: "9 Nov 2026", label: "Lowest low" },
    biggestRise: { value: 2.97, display: "+2.97%", when: "5 Nov 2026", rows: [2, 3] },
    biggestFall: { value: -4.81, display: "−4.81%", when: "9 Nov 2026", rows: [4, 5] },
    averageMove: { value: 2.15, display: "2.15%" },
    volatility: { value: 3.03, display: "3.03%" },
    ma5: { value: 102, display: "$102.00", rows: [1, 2, 3, 4, 5] },
    ma20: null,
    upDown: { value: 2, display: "2 up · 2 down" },
    streak: { value: 1, display: "down 1 day" },
    volumeRatio: { value: 1.88, display: "1.9×" },
  };
  // The same rows newest first (as quote sites list them): the same figures; the rows used are the
  // table's own row numbers.
  const descending = A.slice().reverse();
  const expectedDescending = {
    ...expectedA,
    periodChange: { ...expectedA.periodChange, rows: [5, 0] },
    biggestRise: { ...expectedA.biggestRise, rows: [3, 2] },
    biggestFall: { ...expectedA.biggestFall, rows: [1, 0] },
    ma5: { ...expectedA.ma5, rows: [4, 3, 2, 1, 0] },
  };
  // With a dividend line and a row with no prices (both left out, and counted), and prices written
  // with currency and thousands separators. Adjusted close differs: the Close column is used.
  const withGaps = [
    { date: "2026-11-02", open: "$1,099.50", high: "$1,101.00", low: "$1,099.00", close: "$1,100.00", adjClose: "$1,089.00", volume: "1.0M" },
    { date: "2026-11-03", open: "$1,100.20", high: "$1,103.00", low: "$1,100.50", close: "$1,102.00", adjClose: "$1,091.00", volume: "1.2M" },
    { date: "2026-11-04", open: "", high: "", low: "", close: "0.24 Dividend", adjClose: "", volume: "" },
    { date: "2026-11-04", open: "$1,101.80", high: "$1,102.50", low: "$1,100.00", close: "$1,101.00", adjClose: "$1,090.00", volume: "0.8M" },
    { date: "2026-11-05", open: "-", high: "-", low: "-", close: "-", adjClose: "-", volume: "-" },
    { date: "2026-11-06", open: "$1,101.20", high: "$1,105.00", low: "$1,101.00", close: "$1,111.00", adjClose: "$1,111.00", volume: "1.5M" },
  ];
  // closes 1,100 -> 1,102 -> 1,101 -> 1,111 (5 Nov missing, so 6 Nov compares with 4 Nov):
  //   change over the period (1111 − 1100) / 1100 = +1.00%; biggest rise (1111 − 1101) / 1101 = +0.908265% -> +0.91% (6 Nov)
  //   biggest fall (1101 − 1102) / 1102 = −0.090744% -> −0.09% (4 Nov); up 2, down 1; streak up 1 day
  //   (with adjusted closes the change would be (1111 − 1089) / 1089 = +2.02%: not used)
  const expectedGaps = {
    n: 4, skipped: 2,
    periodChange: { value: 1, display: "+1.00%" },
    biggestRise: { value: 0.91, display: "+0.91%", when: "6 Nov 2026" },
    biggestFall: { value: -0.09, display: "−0.09%", when: "4 Nov 2026" },
    upDown: { value: 2, display: "2 up · 1 down" },
    streak: { value: 1, display: "up 1 day" },
    periodHigh: { value: 1105, display: "$1,105.00" },
  };
  // 22 weekdays from Thu 1 Oct 2026, closes 50 + (i mod 5) − 0.5 × (i mod 3):
  //   50, 50.5, 51, 53, 53.5, 49, 51, 51.5, 52, 54, 49.5, 50, 52, 52.5, 53, 50, 50.5, 51, 53, 53.5, 49, 51
  //   20-day average of the last 20 = 51.50; 5-day = (53 + 53.5 + 49 + 51 + 51) / 5... = 51.50
  //   change over the period (51 − 50) / 50 = +2.00%; 17 up, 4 down; streak up 1 day
  const twentyTwo = [];
  for (let i = 0, d = Date.UTC(2026, 9, 1); twentyTwo.length < 22; d += 86400000) {
    const day = new Date(d).getUTCDay();
    if (day === 0 || day === 6) continue;
    const close = 50 + (i % 5) - (i % 3) * 0.5;
    twentyTwo.push({ date: new Date(d).toISOString().slice(0, 10), open: close, high: close + 0.5, low: close - 0.5, close, volume: 1000 });
    i += 1;
  }
  const expected22 = {
    n: 22, skipped: 0,
    ma20: { value: 51.5, display: "$51.50" },
    ma5: { value: 51.5, display: "$51.50" },
    periodChange: { value: 2, display: "+2.00%" },
    upDown: { value: 17, display: "17 up · 4 down" },
    streak: { value: 1, display: "up 1 day" },
    volumeRatio: { value: 1, display: "1.0×" },
  };

  window.FrogbotQuoteCases = {
    numbers: [
      ["1,234.56", { value: 1234.56 }],
      ["$1,234.56", { value: 1234.56, currency: "USD" }],
      ["€1.234,56", { value: 1234.56, currency: "EUR" }],
      ["£3.20", { value: 3.2, currency: "GBP" }],
      ["12,5", { value: 12.5 }],
      ["1,234", { value: 1234 }],
      ["1.234.567", { value: 1234567 }],
      ["2.15T", { value: 2.15e12 }],
      ["52.3M", { value: 52300000 }],
      ["$32.6B", { value: 32.6e9, currency: "USD" }],
      ["19.6M PAD", { value: 19600000, unitWord: "PAD" }],
      ["1.2 billion", { value: 1.2e9 }],
      ["−1.24", { value: -1.24 }],
      ["-$0.85", { value: -0.85, currency: "USD" }],
      ["+0.67", { value: 0.67, sign: "+" }],
      ["N/A", null],
      ["--", null],
      ["1,23,4", null],
      ["1.2.3", null],
    ],
    percents: [
      ["(+0.67%)", 0.67],
      ["-1.2 %", -1.2],
      ["−0.52%", -0.52],
      ["0.52", null],
    ],
    ranges: [
      ["182.10 - 186.40", [182.1, 186.4]],
      ["$65,880.10 – $68,120.40", [65880.1, 68120.4]],
      ["182.10-186.40", [182.1, 186.4]],
      ["186.40 to 182.10", [182.1, 186.4]],
      ["141.62", null],
    ],
    dates: [
      ["Nov 13, 2026", "2026-11-13"],
      ["13 Nov 2026", "2026-11-13"],
      ["2026-11-13", "2026-11-13"],
      ["11/13/2026", "2026-11-13"],
      ["13/11/2026", "2026-11-13"],
      ["Friday, November 13, 2026", "2026-11-13"],
      ["Nov. 3rd, 2026", "2026-11-03"],
      ["Feb 30, 2026", null],
      ["0.24 Dividend", null],
    ],
    // A stat's value read from its element's text: [stat key, text, expected fields].
    values: [
      ["dayRange", "182.10 - 186.40", { low: 182.1, high: 186.4, raw: "182.10 – 186.40" }],
      ["change", "+1.24 (+0.67%)", { value: 1.24, percent: 0.67 }],
      ["change", "▼ 0.85 (0.46%)", { value: -0.85, percent: -0.46 }],
      ["dividendYield", "0.96 (0.52%)", { value: 0.96, percent: 0.52 }],
      ["bid", "185.18 x 800", { value: 185.18 }],
      ["supply", "19.73M PAD", { value: 19730000, unitWord: "PAD" }],
      ["ath", "$73,750.07 Mar 14, 2026", { value: 73750.07, date: "Mar 14, 2026" }],
      ["volume", "52,341,200", { value: 52341200 }],
      ["marketCap", "2.15T", { value: 2.15e12 }],
      ["volume", "N/A", null],
      // A scaled figure run into the next one (CoinMarketCap: "$940.49B" then "4.37%").
      ["marketCap", "$940.49B4.37%", { value: 940.49e9, raw: "$940.49B" }],
      ["supply", "20.11M BTC95.8%", { value: 20110000, unitWord: "BTC" }],
      // A price is never the day of a date ("Oct 06, 2025 (1y ago)" is the all-time high's date).
      ["ath", "Oct 06, 2025 (1y ago)", null],
      ["ath", "$126,198.07", { value: 126198.07 }],
    ],
    // Labels: [label as written, stat key or null]. Never a price target.
    labels: [
      ["Previous Close", "previousClose"],
      ["Day's Range", "dayRange"],
      ["52 Week Range", "week52Range"],
      ["52-wk high", "week52High"],
      ["Avg. Volume", "avgVolume"],
      ["Market Cap (intraday)", "marketCap"],
      ["PE Ratio (TTM)", "pe"],
      ["EPS (TTM)", "eps"],
      ["Forward Dividend & Yield", "dividendYield"],
      ["Beta (5Y Monthly)", "beta"],
      ["Volume (24h)", "volume24h"],
      ["Circulating supply", "supply"],
      ["All-time high", "ath"],
      ["24h low", "low24h"],
      ["Bid:", "bid"],
      ["Day Low", "dayLow"],
      ["Day High", "dayHigh"],
      ["Forward Div/Yield", "dividendYield"],
      ["Quarterly dividend", "dividend"],
      ["Mkt. cap", "marketCap"],
      ["Avg. vol.", "avgVolume"],
      ["52-wk low", "week52Low"],
      // The page's analyst target is read as such (shown only in Valuation, never summarised).
      ["1y Target Est", "target"],
      ["Price target", "target"],
      ["Analyst rating", null],
    ],
    histories: [
      { name: "six days with a weekend gap (oldest first)", rows: A, expected: expectedA },
      { name: "the same rows newest first", rows: descending, expected: expectedDescending },
      { name: "a dividend line and a row with no prices; $ and separators; Close, not Adj Close", rows: withGaps, expected: expectedGaps },
      { name: "22 days: the 20-day moving average", rows: twentyTwo, expected: expected22 },
    ],
    // Context lines: q (the stats) and a history's rows. Never more than three.
    context: [
      {
        name: "52-week position, the biggest move in the days shown, volume against the period's average",
        q: { price: 185.2, week52: { low: 141.62, high: 192.15 }, changePercent: 5.2, changeDecimals: 1 },
        rows: A,
        expected: ["Trading 3.6% below its 52-week high", "Today's move (+5.2%) is the biggest in the 6 days shown", "Volume is 1.9× the period average"],
      },
      {
        name: "nearer the 52-week low; no history",
        q: { price: 150, week52: { low: 141.62, high: 192.15 }, volume: 30e6, avgVolume: 41.2e6 },
        rows: null,
        expected: ["Trading 5.9% above its 52-week low", "Volume is 0.7× its average volume"],
      },
      {
        name: "at the 52-week high; an ordinary day; the period's change",
        q: { price: 192.15, week52: { low: 141.62, high: 192.15 }, changePercent: 1.1, changeDecimals: 2 },
        rows: twentyTwo,
        expected: ["Trading at its 52-week high", "Up 2.00% over the 22 days shown"],
      },
    ],
    // [text, the problem word or null]: predictions, targets, signals and advice are rejected.
    wording: [
      ["Trading 3.6% below its 52-week high.", null],
      ["Volume is 1.9× the period average.", null],
      ["The company announced a $5 billion buyback.", null],
      ["Closed down 3 days in a row.", null],
      ["Shares look bullish after the results.", "bullish"],
      ["This could be a good time to buy.", "buy"],
      ["Analysts have a price target of $210.", "price target"],
      ["The stock will rise next week.", "will rise"],
      ["Momentum signals a breakout.", "signals"],
      ["Investors should hold.", "should"],
      ["It is trading near its support level.", "support level"],
      ["Analysts expect a bear market.", "expect"],
      ["The shares look undervalued.", "undervalued"],
    ],
    // The number checker in Trade Analysis: { text, keep, forged (the calculated facts copied, not
    // made by the calculator) }.
    checker: [
      { name: "a calculated figure from the calculator is verified", text: "The average of the last five closes was $102.00.", keep: true },
      { name: "the same figure, claimed by a calculated fact the calculator didn't make, is not", text: "The average of the last five closes was $102.00.", keep: false, forged: true },
      { name: "a figure the AI calculated itself is never verified", text: "The average of the last three closes was $102.33.", keep: false },
      { name: "advice wording drops the sentence, even with true figures", text: "With the last five closes averaging $102.00, it is a buy.", keep: false },
      { name: "a prediction drops it too", text: "The price will rise above $105.00.", keep: false },
    ],
    // The chart ride's landings (turningPoints): a line's values (screen y, or any values), the
    // tolerance below which a wiggle is ignored, the most landings; the indices landed on. Worked
    // by hand: see each note.
    turning: [
      // Every swing is over the tolerance: every point turns.
      { name: "a clear zigzag: every peak and dip, with the start and end", values: [0, 5, 1, 6, 2, 7], tolerance: 0.5, max: 12, expected: [0, 1, 2, 3, 4, 5] },
      // 1 -> 0.8 and 3 -> 2.9 are under 0.5: one rise to 6 (index 5), then down to the end.
      { name: "small wiggles are ignored", values: [0, 1, 0.8, 3, 2.9, 6, 2, 1.9, 0], tolerance: 0.5, max: 12, expected: [0, 5, 8] },
      // All ten points turn; capped at 4: the 8 -> 7.8 pair goes first (swing 0.2), then 1 -> 0.5
      // (0.5), then 3 -> 2 (1), leaving 0, the peak 6, the dip 1 and the end 9.
      { name: "over the cap, the least prominent go first", values: [0, 1, 0.5, 3, 2, 6, 1, 8, 7.8, 9], tolerance: 0.1, max: 4, expected: [0, 5, 6, 9] },
      { name: "a flat line: just the start and end", values: [3, 3, 3, 3], tolerance: 1, max: 12, expected: [0, 3] },
      { name: "a straight rise: just the start and end", values: [1, 2, 3, 4, 5], tolerance: 0.5, max: 12, expected: [0, 4] },
    ],
  };
})();
