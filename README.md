# Frogbot

A frog that hops through financial articles and catches the numbers that matter.

**Website:** [dangallagher06.github.io/Frogbot](https://dangallagher06.github.io/Frogbot/) ·
**Privacy policy:** [dangallagher06.github.io/Frogbot/privacy.html](https://dangallagher06.github.io/Frogbot/privacy.html)

![Frogbot hopping down a sample earnings release, highlighting figures, then dropping its summary card](assets/demo.gif)

## What it does

- **Finds the key figures** in a finance article or earnings release (revenue, profit,
  EBITDA, EPS, margins, cash flow, debt, guidance) by scoring every sentence and table row on
  the page, and notes which company and ticker they're about.
- **Highlights each figure exactly where it appears**, colour-coded by type, as the frog hops
  down the page and flicks its tongue at it.
- **Delivers a summary card** with the figures it caught, their periods and change arrows
  (green when the move is good for that metric, red when it's bad).
- **Writes a short summary** of the headline figures on the card, with every number in it
  linked back to the page. Where the browser has an on-device AI model it writes the summary
  with that, and every number the model uses is checked against the page first.
- **Shows everything in one place**: the card's expand icon (or "See everything", or E) opens
  the expanded view, a panel docked to the right with the summary, key figure tiles and every
  figure grouped into sections, each with its source sentence, plus search, filters and sorting.
- **Works the way you do**: pick a mode in the toolbar menu. **Reader** (the default) gives the
  headline figures and a quick summary; **Analyst** catches every figure on the page, ticks each
  block it read in the margin and opens straight into the expanded view, with comparisons,
  margins, segments, GAAP vs non-GAAP, guidance and "Worth checking" worked out from the page's
  own figures (each calculated one showing its formula); **Trade Analysis** reads a
  stock or crypto quote page (price, change, ranges, key stats) and works out figures from its
  price history table, each one showing how it was calculated. Figures only, never forecasts or
  advice.
- **Jumps back to the source**: click any row on the card, or any number in the summary, to
  scroll to that figure on the page. Copy the table into a spreadsheet, or download it as an
  Excel workbook (figures formatted as on the card) or a CSV in a stable, documented format
  ([docs/export-format.md](docs/export-format.md)).

![A paragraph with its revenue figure highlighted in gold and its growth rate in blue](docs/highlights.png)

| The card in light mode | The card in dark mode |
| --- | --- |
| ![The summary card in light mode](docs/card-light.png) | ![The summary card in dark mode](docs/card-dark.png) |

## Why not just paste the article into an AI chat?

Every figure on the card comes straight from the page, and you can see exactly where: each
one is highlighted in the article, and clicking its row takes you back to it. Nothing is
generated or paraphrased, so nothing can be made up; figures are shown as written or in a short
form ("$482.6 million" as "$482.6M"), and the CSV export keeps the source sentence. When Frogbot
isn't sure what a figure is (its label, its period, or which way it moved), it says so rather
than guessing: an unclear label goes under "Also caught", an inferred period is shown in
lighter italics, and an unclear direction gets no arrow.

## Privacy

Frogbot runs entirely in your browser, and only on the tab where you click it (or press its
shortcut). Its background service worker does two things only: it opens the welcome page once,
when Frogbot is first installed, and it handles the keyboard shortcut. Frogbot makes no network
requests of its own and sends no data anywhere: no analytics, no accounts, no remote code.
Downloaded Excel and CSV files are saved straight to your computer. The full privacy policy is at
[dangallagher06.github.io/Frogbot/privacy.html](https://dangallagher06.github.io/Frogbot/privacy.html)
(source: `site/privacy.html`).

The AI summary uses the model built into Edge and Chrome (the Summarizer API), which runs on
your own computer: the article never leaves it, and there are no accounts or API keys. The model
itself is a one-time download by the browser, which only starts when you click "Get AI summaries
(one-time download)" on the card. You can turn the AI summary off in the popup ("Use on-device
AI"); then Frogbot makes no AI calls at all and uses its built-in summary.

It asks for three permissions (the welcome page, demo page, keyboard shortcut and options page
need no others):

| Permission | Why |
| --- | --- |
| `activeTab` | Access to the current tab only, and only after you click the extension or press its shortcut. |
| `scripting` | To add the frog, the highlights and the card to that tab. |
| `storage` | To remember your settings locally: the debug view, the AI summary switch, the frog's speed, whether the summary is open, whether you last used the expanded view and its width, and that the welcome page has been shown. |

## Install

**From the stores** (1.0.0, coming soon):

- Chrome Web Store: *link to come* <!-- CHROME_WEB_STORE_URL -->
- Microsoft Edge Add-ons: *link to come* <!-- EDGE_ADDONS_URL -->

**From this repository** (the latest code, for development):

**Chrome**

1. Open `chrome://extensions`.
2. Turn on **Developer mode** (top right).
3. Click **Load unpacked** and select this `frogbot` folder.
4. Optional: pin Frogbot from the puzzle-piece menu so its icon is always visible.

**Edge**

1. Open `edge://extensions`.
2. Turn on **Developer mode** (in the left-hand panel).
3. Click **Load unpacked** and select this `frogbot` folder.
4. Optional: pin Frogbot from the extensions (puzzle-piece) menu.

Then open a finance article, click the Frogbot icon and press **Release the frog**, or press
**Alt+Shift+F**. Press **Escape**, or the card's **×**, to remove the frog, the card and every
highlight; the page is restored exactly as it was.

## First run

- **Welcome page.** When Frogbot is first installed it opens `pages/welcome.html` once (never
  on updates, reloads or browser restarts; a stored flag makes sure): what Frogbot does, with
  the demo GIF; how to pin it (drawn in SVG); a **Try it now** button; how to use it on real
  pages; privacy in two lines with a link to the privacy policy; and links to the website,
  GitHub, a new issue ("Report a problem"), the privacy policy and the export format. The popup's
  **Help** link opens it again; its **Report a problem** link opens a new GitHub issue.
- **Demo page.** `pages/demo.html` is the fictional Lilypad Holdings earnings release, packaged
  inside the extension, so it works without "Allow access to file URLs". Extension pages can't
  have scripts injected into them, so the demo has its own **Release the frog** button, which
  loads the same content scripts, in the same order and with the same settings, as a normal
  release (frog, highlights, card, summary and exports all work there). The popup's button and
  the shortcut work on it too. It's built from `test-pages/earnings-sample.html`, which stays
  the test fixture: run `python tools/build_demo.py` after changing the test page (the
  extension suite fails if the demo is out of date).
- **Keyboard shortcut.** **Alt+Shift+F** releases the frog, exactly as the popup's button does
  (both use `shared/release.js`). It doesn't clash with Chrome's, Edge's or Windows' own
  shortcuts. Change it on the extensions page under "Keyboard shortcuts"; the popup, the
  welcome page and the options page always show the current one. On pages Frogbot can't run on
  (the browser's own pages, the web store) it does nothing.
- **PDFs.** Frogbot can't read PDFs yet. On a PDF (an address ending in .pdf, or any page the
  browser shows as a PDF) the popup says "Frogbot can't read PDFs yet. Open the HTML version of
  the page if there is one." and the shortcut does nothing.
- **Popup.** The frog-mark header, the **mode switcher** (see Modes below), **Release the frog**,
  the shortcut, the **Use on-device AI** switch with its availability note, **Frog speed**,
  **Help** and **Report a problem** links, and the version.
- **Options page** ("Extension options" on the extensions page). The keyboard shortcut; a
  **Modes** section (the default mode, **Remember mode per site**, **Clear remembered sites** and
  **Suggest a better mode**); and a **Developer** section with **Show what Frogbot reads** (the
  debug view: block outlines and console tables), which used to be in the popup.

To run Frogbot on files saved to your computer (such as `test-pages/earnings-sample.html`),
turn on **Allow access to file URLs** on Frogbot's details page.

## How it works

Everything runs in the page when you click the button, in seven stages:

1. **Extract** (`content/extract.js`). Finds the article's main content and splits it into
   paragraph, list, table, heading and quote blocks, skipping navigation, captions, related
   links, collapsed and hidden content. Each sentence and each table row becomes a unit to score.
2. **Detect** (`content/score.js`). Finds every number in a unit and works out what it is:
   money, percentage, basis points, percentage points ("1.4 pts", "2 ppts"), per-share amount,
   multiple, period (including UK fiscal years like "2026/27" and "H1 26/27", and "26 weeks to 24
   August 2026"), date, year or count, with its value, currency and scale. Junk such as phone
   numbers, addresses, footnote markers and copyright years is flagged and ignored, and so is a
   currency conversion in brackets ("$250 (£189)": one figure, not a second, negative one).
3. **Score** (`content/score.js`). Gives each unit points for money and percentages, change
   words near a number, finance terms, periods and comparisons, and takes points off for
   junk-only units, very long ones and old figures.
4. **Pick** (`content/score.js`). Chooses about one target per 100 words of article (3 to 12),
   never the same figure twice and spread across topics, then orders them down the page so the
   frog only hops downward.
5. **Facts** (`content/facts.js`). Turns each caught figure into a record: a label ("Gross
   profit", "Non-GAAP diluted EPS", "Guidance: Revenue"), a period, whether it's a level, a
   change, guidance or an estimate, which way it moved, and how confident each of those is.
   Repeats of the same figure are merged.
6. **Card** (`content/card.js`). The frog hops to the corner and drops the card: one row per
   metric in order of importance, with the top 7 shown and the rest behind "Show all".
   Figures with a guessed label go under "Also caught". The card lives in a shadow root, so the
   site's styles can't change it.
7. **Summary** (`content/summary.js`, `content/ai-summary.js`). Two to four short sentences
   above the table. The built-in summary is written from the card's facts in the same order
   ("Revenue rose 14.2% to $482.6M in Q3 2026.") using only their display values, so every number
   in it comes from the page. Where the browser has an on-device AI model, it writes a summary
   from the chosen sentences and rows while the frog is still hopping; that summary is only
   shown if every number in it checks out against the page (see below). Either way, each number
   is a link back to its figure.

### Colour key

| Colour | Meaning | Example |
| --- | --- | --- |
| Gold | Money and per-share figures | $482.6 million, $1.27 per share |
| Blue | Percentages, basis points and percentage points | 14.2%, 180 bps, 1.4 pts |
| Purple | A period or date attached to a figure | the "Q3 2026" in "$12.4B in Q3 2026" |
| Grey | Multiples | 2.5x |

On the card, ▲ means up, ▼ down and ▬ flat; green is good for that metric (revenue up,
costs down), red is bad, and grey is neutral or unknown.

## Accuracy and testing

The number detection, scoring and fact-record code is plain JavaScript with no page access,
so it's tested on its own against hand-written cases:

| Suite | File | Cases |
| --- | --- | --- |
| Number detection and sentence splitting | `tests/detect-cases.js` | 228 |
| Scoring and target picking | `tests/score-cases.js` | 103 |
| Fact records (labels, periods, direction, company, dates, expanded-view sections) | `tests/facts-cases.js` | 290 |
| Summary and number checker | `tests/summary-cases.js` | 63 |
| Trade Analysis: reading quote figures, the price history calculations on hand-checked data, context lines, the wording check, the checker with calculated figures | `tests/quote-cases.js` | 90 |
| Held-out set | `tests/holdout-cases.js` | none yet |

All development cases currently pass. `tools/snapshot_targets.py` also checks that the targets
and fact records picked on each test page only change when intended.

There are two kinds of test case, reported separately:

- **Development set**: the cases the code was built and fixed against. Every bug that turns up
  gets a case here, and the code is changed until it passes, so this set's accuracy is close to
  100% by construction. It shows that known problems stay fixed, not how well Frogbot does on
  pages it hasn't seen.
- **Held-out set**: cases written by hand from pages never used in development, and never used
  as a reason to change the code. Its accuracy is the honest estimate of how Frogbot does on a
  new article.

Held-out accuracy: to be measured.

## Known issues

- **The AI summary has only been tested with a stand-in model so far.** The on-device model isn't
  available on the computers it's been tried on, so the AI path (writing, the download button,
  progress, checking and aborting) has been tested with a stand-in that behaves like the
  Summarizer API, and the number checker hasn't yet seen real model output. The fallback to the
  built-in summary has been confirmed on real hardware.

- **Pages that scroll inside a box.** Some sites (currently BBC) scroll the article inside an
  inner container instead of scrolling the page itself, sometimes switching to that only after
  the frog appears. The frog is positioned on the page, so it may not scroll into view there,
  though it still lands next to its targets.
- **Start position on those pages.** The same layout switch occasionally moves BBC's first
  paragraph under the frog after it has appeared, so the frog can end up sitting on text.
- **Cookie banners.** A cookie bar or sticky footer along the bottom of the window no longer
  covers the card: the card (and the frog on it) sits just above it, and moves back down when
  it's dismissed. A full-screen consent dialog still sits above the card, and takes keyboard
  focus, until it's answered.

## Backlog

- Read PDF earnings releases (many companies publish results only as PDFs; Frogbot currently
  says it can't read them).
- Pages that scroll the article inside an inner container: position the frog inside that
  container, or follow its scrolling.
- An optional subtle tint on the chosen sentence, so a figure reads in context. Left out for now
  because it looked cluttered next to the coloured figure highlights.
- Re-map highlights when a page re-renders its content after the frog has run (marks placed
  before a re-render are lost, though Escape still cleans up, and the card outlines the
  figure's block instead).
- Detect numbers during extraction, so scoring doesn't compute them a second time. Scoring
  takes about 30ms on a big earnings release, which is acceptable for now. Timings vary with
  machine load (60-80ms is common on a busy machine), so the browser suites log the timings for
  information and only fail above 150ms, which would point to a real problem: the scoring time
  on Nvidia's release, and getBlocks on the saved Nvidia Wikipedia page (usually 30-50ms).
- "to" and "from" are loose change words (they match "returned $24.3 billion to
  shareholders" as readily as "rose to $1.2 billion"). Consider counting them only in patterns
  like "from X to Y" or right after a change verb ("rose to", "fell from").
- Direction for words whose meaning depends on their subject: a loss that "narrowed" or
  "widened", a decline that "eased", growth that "slowed" or "accelerated". These give no
  direction for now.
- Direction for a change that shares an earlier change word: in "up 20% from the previous
  quarter and 73% year-over-year", the 73% has no direction of its own yet.
- Inline quote chips inside paragraphs: a ticker chip written inside a sentence ("Nvidia
  NVDA +2.1% said ...") still adds its text to the paragraph. Chips in their own elements (as on
  MarketWatch) are already skipped.

## Roadmap

- **Step 27: the chart ride.** In Trade Analysis the frog rides the price chart's line: an SVG
  chart's line, or a canvas chart's traced from its pixels, landing on its turning points, with
  hops scaled to the swings, facing and tilt, a shadow, ripples coloured by rise and fall, and a
  finish on the price; small hops across the chart's top when the line can't be found. It rides the
  main chart (linked to the selected time range, nearest the price), not mini or all-time charts.
  Decoration only.

- **Step 26: Trade Analysis mode.** Quote pages for stocks, ETFs and crypto: the stats read in
  any layout (tables, definition lists, tiles, "label value" lines), ranges as one fact with a low
  and a high, the price history table's figures calculated (each explained, with the rows used
  highlighted), up to three factual context lines, the trader card, the frog hopping along the
  chart, and a wording check that keeps forecasts, targets, signals and advice out of everything,
  including the AI summary.

- **Step 25: modes.** The modes framework (`shared/modes.js`), the popup's switcher, switching
  from the card and expanded view, page-type detection and suggestions (groundwork), the options
  (default mode, per-site memory, suggestions) and Analyst mode. Trade Analysis comes next.

- **Step 23: recall fixes.** Facts from every unit scoring at least `WEIGHTS.listingScore` (3), not
  only the frog's targets: listed in the expanded view and the exports, never on the card or in
  the summary (the targets and hops are unchanged). Segment and product figures ("Azure revenue",
  "XBOX content and services revenue", "revenue in Devices and Consumer"), with segment growth from
  a release's opening highlights able to reach the card; comparable / currency neutral /
  underlying and "(non-GAAP)" qualifiers; effective tax rate; growth drivers (currency and
  acquisitions tailwinds and headwinds); table header rows in plain cells (Tesla's delivery table);
  more indexes and per-company share moves; IPO price ranges; an Economy section.

- **Step 22 part 2: a faster daily tool.** "Frog speed" in the popup (Full show, or Quick hop:
  the same hops and flicks about 6x faster, results straight away); the coverage line ("Found 52
  numbers · showing the 7 that matter") on the card, in the expanded view and in the Excel
  Overview, with "Show all numbers" listing the rest; Copy as notes; Save as PDF (a printable
  brief); the recall worksheet (`tests/browser/recall.py`); "∆ in %" columns in "€ million" tables
  read as percentages, never euros.

- **Step 22: expanded view polish.** Chevrons and "Show source" hints on rows that open;
  rounded duplicates merged ($1.6T and $1.58T), never across companies; share prices and share moves labelled with their
  company and direction; market cap, valuations and prices in "Markets and valuation"; short
  weekday periods ("Thu AM"); the frog fully in view on the panel.

- **Step 21: the expanded view.** A panel docked to the right (resizable, remembered) with the
  summary, key figure tiles, every figure in sections (reported results, guidance and outlook,
  market moves, operations, estimates and comparisons, also caught), short periods, each
  figure's source, search, filter chips and sorting; an Overview sheet first in the Excel
  export. Market moves read as moves in the summary ("shares rose 9% on Thursday morning").

- **1.0.0 - first public release.** Store packaging (`tools/package.py`), the website and
  privacy policy (`site/`), store images (`store-assets/`) and the listing draft
  (`docs/store-listing.md`); first-person company guidance ("we expect", "we are targeting");
  market moves only take a date from their own clause.

- **Milestone 1: the frog and its catches (done).** Hopping, the tongue, page extraction,
  number detection, scoring and target picking, and exact-number highlighting coloured by type.
- **Milestone 2: the summary card (done).** Fact records with labels, periods, change direction
  and confidence; the card the frog delivers, with change arrows, "Show all" and "Also caught";
  click a row to jump back to its figure; Copy table and Download CSV.
- **Milestone 3: AI summary (in progress).** A short summary written only from the chosen
  sentences, with a check that every number in the summary appears on the page. On-device AI
  where the browser has it, and a rules-only fallback otherwise.
  - Step 15: the rules summary on the card (numbers linked to their figures, collapsible,
    Copy summary) and the number checker, tested against fake AI output
  - Step 16: the on-device AI summary (the browser's Summarizer API), checked number by number
    before it's shown, with the rules summary as the fallback; the download button, the popup
    switch, and a test stand-in for the model
  - Step 17: EBITDA, EBIT, net debt, net cash and net margin as their own metrics; the page's
    company and ticker (shown under the card's title) and each figure's own; published and
    period end dates; CSV format version 1, documented in `docs/export-format.md`
  - Step 19a: the real-world survey tool (`tests/browser/survey.py` and its review workbook)
    and the PDF notice
  - Step 19b, part 1 (fixes from the survey): earlier values ("versus X in the prior year",
    "(from X)", "(2025: X)") kept as the current figure's prior; UK column headers and fiscal
    years; table units notes ("$ in millions", "£m", the line above a table, a header table
    above the figures) and reconciliation tables kept off the card; the card lifted above cookie
    bars; company names from titles, legal names and investor-relations sites; currency
    conversions; percentage points
  - Step 19b, part 2: guidance always keeps a place (picked, and on the card); market figures
    in news (indexes, futures, share moves, yields, IPO prices, valuations); MarketWatch-style
    paywall wrappers, charts and quote chips; operational figures (deliveries, subscribers,
    GWh); guidance only from the company itself; acquisition contributions and exchange-rate
    assumptions; leverage multiples; no speakers' names as qualifiers
  - Step 18 (version 0.3.0): the first-run experience: a welcome page on first install, a
    built-in demo page, the Alt+Shift+F shortcut, a tidier popup, and an options page for the
    developer setting

## Project structure

```
manifest.json        MV3 manifest (activeTab, scripting and storage only)
background.js        Service worker: the welcome page on first install, and the shortcut
shared/modes.js      window.FrogbotModes: the modes (Reader, Analyst, Trade Analysis), resolving the mode for a
                     page, per-site memory and suggestions
shared/release.js    "Release the frog" on a tab: the files and order used by the popup, the
                     shortcut and the demo page, and the mode for the run
popup/               The toolbar popup with the "Release the frog" button
pages/               The welcome page, the options page and the built-in demo page
content/main.js      Entry point injected on click: extracts, picks targets, runs the hops
content/frog.js      window.Frogbot: the inline-SVG frog, hopping, tongue, show()/remove()
content/extract.js   window.FrogbotExtract: main-content detection, text blocks, scoring
                     units, mapping text positions back to the page, and pageInfo() (title,
                     structured data, meta tags, published date)
content/score.js     window.FrogbotScore: sentence splitting, number detection, scoring
                     and target picking (pure functions, no page access)
content/highlight.js window.FrogbotHighlight: exact figure marks, pulses, whole-block fallback
content/facts.js     window.FrogbotFacts: one record per caught figure (label, period, role)
content/summary.js   window.FrogbotSummary: the rules summary and the number checker (pure)
content/ai-summary.js window.FrogbotAI: the on-device AI summary (Summarizer API)
content/expanded.js  window.FrogbotExpanded: the expanded view, built inside the card's shadow root
content/quote.js     window.FrogbotQuote: Trade Analysis's reading of a quote page (stats, price,
                     change, times, the price history table, the chart) and its calculations,
                     context lines and wording check
content/trader.js    window.FrogbotTrader: the trader card (Trade Analysis's card)
content/xlsx.js      window.FrogbotXlsx: a small .xlsx writer (zipped XML) for the Excel export
                     (and the survey workbook: several sheets, formulas, Y/N lists)
content/card.js      window.FrogbotCard: the summary card, rendered in a shadow root
content/frogbot.css  Frog and highlight styles (all classes prefixed frogbot-)
assets/              The frog artwork, the extension icons (with their SVG sources) and the
                     demo GIF the welcome page shows
docs/                The README screenshots, export-format.md and store-listing.md
site/                The website and privacy policy (GitHub Pages, deployed by
                     .github/workflows/pages.yml)
store-assets/        Store screenshots, promo tiles and the Edge logo (not in the package)
dist/                Store packages built by tools/package.py (gitignored)
test-pages/          Local pages written for testing (no copied pages)
tests/               Test cases, the browser test runner, snapshots of each test page's
                     targets and fact records, and the optional browser suites (tests/browser/)
tools/               Developer scripts (not part of the extension)
```

### Running the tests

- **In the browser:** open `tests/run-tests.html` straight from the file system in Edge or
  Chrome. It shows a summary, accuracy for each number type, and a row per case; failed rows
  show what was expected and what was found. Reload after editing the code or cases. The page
  has sections for detection, scoring, facts, the summary, Trade Analysis and the held-out set.
- **From the command line:** `python tools/run_tests.py` runs the same page in headless Edge or
  Chrome and prints the summary and any failures for each set (exit status 1 if anything
  fails). Set `FROGBOT_BROWSER` to a browser executable if it isn't found automatically.
- **Snapshots:** after changing scoring or facts, run `python tools/snapshot_targets.py`. It
  prints how the picks and their fact records changed on each test page compared with
  `tests/snapshots/`; run it with `--update` to save them once you're happy.

The tools need Python 3 and nothing else, apart from one optional script:
`tools/build_demo.py` rebuilds `pages/demo.html` from the test page.
`tools/build_quote_pages.py` rebuilds `test-pages/quote.html` and `test-pages/crypto.html`.
`tools/record_demo.py` re-records `assets/demo.gif` and the README screenshots from the test page,
and needs Selenium and Pillow (`pip install selenium pillow`). It's only needed to update the
GIF.

### Releasing

- `python tools/package.py` builds `dist/frogbot-<version>.zip` with only what the extension
  needs: `manifest.json`, `background.js`, `content/`, `shared/`, `popup/`, `pages/` and the
  files in `assets/` that the manifest or a page loads. Tests, tools, test pages, docs, the
  website and store images stay out. It checks that every file the manifest, `shared/release.js`
  and the pages refer to is in the zip, and that nothing in it loads or evaluates code, then
  prints the size and file list.
- Check the zip before uploading it: extract it to a folder and run the extension suite against
  that copy with `FROGBOT_EXTENSION_DIR=<folder> python tests/browser/test_extension.py`.
- `uv run --with selenium --with pillow --with pywin32 python tools/store_assets.py` remakes the
  store images in `store-assets/` from the built-in demo page: five screenshots (the hop, the
  card, the expanded view, the Excel export and the card in dark mode; the Excel one needs
  Windows and Excel), the promo tiles and the Edge logo. The listing text is in
  `docs/store-listing.md`.
- The version is set in `manifest.json` only; the popup, welcome and options pages read it from
  there.

Production builds have no switches to flip: the debug view is off unless it's ticked on the
options page; the test hooks (`window.__frogbotMockSummarizer` with `__frogbotTestMode`, and
`?frogbot-fixed`) are ignored when Frogbot runs as the extension, since a page can't reach its
isolated world; and nothing is written to the console outside the debug view, apart from an
error line if a run crashes.

### Browser suites (optional)

`tests/browser/` holds end-to-end suites that run the real extension code in headless Edge:
the frog's hops and tongue, extraction and the debug view, number detection on real pages,
scoring and target choice, exact highlighting and exact restore, fact records on real pages, the
card, and the card's row clicks and exports. They need Selenium, and openpyxl for the Excel
export checks (`pip install selenium openpyxl`). Where Microsoft Excel is installed, the Excel
exports are also opened in Excel, which must show every figure as the card does and must not
need to repair the file; without Excel those checks are skipped.

`test_extension.py` loads Frogbot as an installed extension. Edge and branded Chrome ignore
`--load-extension` now, so that suite runs in Chrome for Testing, which Selenium Manager
downloads into its cache the first time (about 200 MB, once; it's skipped if that isn't
possible). It serves the test pages over http on 127.0.0.1, since the shortcut's `activeTab`
access doesn't cover `file://` pages.

**Real-world survey.** `tests/browser/survey.py` runs Frogbot on saved real pages in
`test-pages/local/corpus/` (gitignored; a `corpus.json` there can set per-page options) and
writes `review.xlsx` beside them with Frogbot's own xlsx writer: a Summary sheet (page type,
currency, company and ticker, blocks, likely junk and missed content, targets, card rows, "Also
caught", the summary used, console errors, timings, anything visibly broken, a verdict), a Picks
sheet and a Facts sheet with empty Y/N columns to fill in, and formulas on the Summary sheet that
turn those answers into precision per page and overall. It also writes `review.json`. It only
reads what Frogbot does; it changes nothing. `--known` adds the pages the suites already use.

```
uv run --with selenium python tests/browser/survey.py [--known] [--only page1,page2]
```

```
python tests/browser/run_all.py            # every suite, with a summary at the end
python tests/browser/test_card.py          # or any one suite on its own
python tests/browser/run_all.py --skip-live
```

| Suite | Covers |
| --- | --- |
| `test_hops.py` | Hopping, the tongue's reach and timing, Escape at any point, releasing again, reduced motion |
| `test_extraction.py` | What extraction keeps and skips, the debug view, the frog's start position |
| `test_detection.py` | Number counts and junk on real pages, detection speed |
| `test_scoring.py` | Target choice, no junk or repeated figures, hopping downward, scoring time |
| `test_highlights.py` | Exact figure highlighting, and the page restored byte for byte after Escape |
| `test_facts_pages.py` | Every fact's figure appears on its page, and none is junk; each page's company, ticker, published and period end dates |
| `test_card.py` | The card's rows and order, dark mode, the bottom sheet, isolation from site CSS |
| `test_card_actions.py` | Row clicks and pulses, the keyboard, Copy table, Download CSV, Download Excel (file structure, number formats, dates, widths, frozen header, filters; opened in Excel when it's installed) |
| `test_step22.py` | Frog speed both ways (and reduced motion), the coverage line and its count, "Show all numbers" and its section (every number jumping to itself, exact restore), the Excel Overview's coverage line, Copy as notes (text, HTML, and pasted into Word when it's installed), Save as PDF (the print frame, the brief, a printed sample); screenshots in `test-pages/local/screens/step22/` |
| `test_expanded.py` | The expanded view: opening (icon, link, E), collapsing, Escape order, ×, remembered view and width, resizing, the narrow full-window layout, tiles and rows jumping to their figures, sources, two-line rows, short periods, sections, filters, search, sort, the export menu and the Excel Overview sheet (opened in Excel), light and dark, reduced motion, exact restore; screenshots in `test-pages/local/screens/expanded/` |
| `test_summary.py` | The summary on each page, its links, Copy summary, the remembered open/closed state |
| `test_ai_summary.py` | The AI summary with a stand-in model: every availability state, the download button, checking, fallback, aborting, clean-up |
| `test_analyst.py` | Analyst's analysis (step 28): the sections in order between the tiles and the existing sections, none empty; page figures jumping to the page; calculated figures marked, explained and highlighting their sources; Worth checking's Show buttons; the sections in the notes, the PDF brief and the Excel Overview; the CSV (v1 columns, calculated rows); Reader always on the card, "Show all numbers" off, the "Switch to Analyst" line (shown only when Analyst adds a section, hidden with suggestions off, switching when clicked); the saved Microsoft and Coca-Cola releases; exact restore; screenshots in `test-pages/local/screens/step28/` |
| `test_modes.py` | Modes: page types on every test page, the demo and the saved copies (reported per page); Analyst's targets, catches without hopping, margin marks (layout unchanged, only scored blocks above 150, removed on Escape and on a rerun), the expanded view at the end, its exports and Escape/×, its pace, Quick hop and reduced motion; the header mode menu (keyboard, Escape, a full clean-up and rerun both ways); suggestions with a stand-in mode; in the installed extension, the popup's switcher (click, arrow keys, focus), the remembered mode, the shortcut using it, per-site memory on and off, clearing and the 200-site cap, and the options page; screenshots in `test-pages/local/screens/step25/` |
| `test_chart_ride.py` | The chart ride (step 27) on `quote.html`'s SVG chart and its canvas variant: the price line chosen over grid lines, volume bars, the shaded area and the dashed previous-close line; landings on the line (within 3px) at its start, turning points and end (at most 12); the frog sitting on the line, facing right and tilted with the slope (up to 15 degrees); ripples (colour by rise, fall or flat; faded in about 400ms and removed); the shadow; the frog never taking clicks; the finish on the price; about 2 seconds (0.8 with Quick hop); reduced motion skipping it; the fallback (6-8 small hops across the top third, never one big bounce) for two equal lines, a blank canvas and an unreadable one; which chart is ridden when there are several (`quote.html?charts=`: range tabs with a smaller or a bigger all-time chart, SVG and canvas; a mini chart and a sparkline; a bigger chart far from the price; the main chart still loading), with the debug log of the choice; a steady climb ridden in 6 or more landings; the card and the CSV identical with the SVG chart, the canvas chart and no chart; `crypto.html`'s canvas; exact restore; the saved corpus quote pages (traced or fallback, and how many landings, reported); GIFs of the ride and stills mid-hop in `test-pages/local/screens/step27/` |
| `test_trade.py` | Trade Analysis on `quote.html` and `crypto.html`: on a page that enforces Trusted Types (Reader and Trade Analysis to their cards, the expanded view, Save as PDF); a quote built late (`quote.html?late=MS`: the wait for the price, giving up after 4 seconds, no wait without a ticker); the stats read (the analyst target only in Valuation, never on the card, in context lines or given to the AI), price, change, quote and capture times, range bars, the key stats grid, every price history figure against values worked out in Python from the page's table, a figure's explanation and its highlighted rows, context lines, wording, Recapture, the CSV (v1 columns, "calculated"), the expanded view's sections, the chart ride (along the line, left to right, on the SVG and the canvas charts; details in `test_chart_ride.py`), Quick hop, reduced motion, suggestions both ways, the AI summary (a mock) losing advice wording and its own sums, exact restore; the saved real quote pages when present (Yahoo Finance quote, historical data and markets pages, Google Finance stock and ETF pages, CoinMarketCap), each checked against what the page shows, with what was found and missed reported; screenshots in `test-pages/local/screens/step26/` |
| `test_extension.py` | The installed extension in Chrome for Testing: the welcome page (once on install, not on restart, update or reload), the demo's full run, the shortcut (a real key press), the popup, the options page; screenshots of each, light and dark |

They use three kinds of page:

- **Test pages** in `test-pages/`, which are always there.
- **Saved copies** of real pages in `test-pages/local/` (the Wikipedia articles on Nvidia and
  Apple, and a Forbes article). They aren't in the repo, since they're other sites' content. If
  a copy is missing, its checks are skipped with a message naming the file to save there.
- **Live sites** (Nvidia's and Apple's results releases, and two BBC articles). Their checks
  are marked `[live]` and can fail when a site changes or can't be reached; `--skip-live` (or
  `FROGBOT_SKIP_LIVE=1`) skips them.

Each suite prints `PASS`, `FAIL` and `SKIP` lines and a summary, and exits with status 1 if
anything failed. `test_card.py` also saves screenshots of every page's card, in light and dark
mode, to `test-pages/local/screens/` for review by eye. The known BBC issues (inner scrolling
and start position) can show up as `[live]` failures; `run_all.py` reports those as "known"
and doesn't fail the run for them, so it's only red when something new breaks. Each suite has
a time limit (20 minutes; `--timeout-minutes` or `FROGBOT_SUITE_TIMEOUT` to change it): a
suite that runs over is stopped with its browsers, counts as a failure, and the run moves on.
Every suite is shut down completely when it ends, however it ends (finished, timed out, or the
run stopped with Ctrl+C or terminated): its Python process, its WebDriver and the browsers it
started (each suite also quits its own browsers on exit). On Windows the suites run in a job
object, so they close even if `run_all.py` is killed outright. `run_all.py` refuses to start while
a previous run's suite, WebDriver or test browser is still running, and lists them;
`python tests/browser/run_all.py --clean` stops them. Only browsers started by WebDriver count,
never your own Edge or Chrome windows.
`--only test_card.py,test_summary.py` runs just those suites.

Headless browsers don't have the on-device model, so `test_ai_summary.py` uses a stand-in,
`window.__frogbotMockSummarizer`. Frogbot only listens to it when `window.__frogbotTestMode` is
set and it isn't running as the real extension: in the extension, content scripts run in their
own isolated world, where a web page's globals aren't visible, so no page can plant one.

To add a detection case, copy one in `tests/detect-cases.js`: give the text, where it came
from, and the numbers you expect. Only the fields you list are checked, but every number found
must be expected.

To add held-out cases:

1. Pick a page that hasn't been used for development (not the test pages, the Wikipedia
   Nvidia article, the BBC data centre article, or the Nvidia and Apple releases used so far).
2. Copy sentences or table cells into `tests/holdout-cases.js` in the same format as the
   development cases, with the page's URL as `source`, and write down the numbers you expect
   *before* running the tests.
3. Run the tests and record the held-out accuracy. If a case fails, don't change the code to
   fix that case. Write a new development case that shows the same problem, fix against that,
   and leave the held-out case untouched. Add fresh held-out cases from another new page from
   time to time, since the old ones slowly stop being "unseen".

The three entries already in `holdout-cases.js` are format examples marked `example: true`;
the runner skips them, so it reports "No held-out cases yet" until real ones are added.

### Test pages

- `test-pages/earnings-sample.html`: a fictional earnings release for "Lilypad Holdings", with
  real-looking figures plus junk numbers (phone numbers, a street address, a page number,
  footnote markers, a copyright year) for the scorer to ignore. Add `?frogbot-fixed` to its URL
  to make the frog hop to four hand-placed targets instead of scored ones (useful for checking
  the animation; only when the scripts are injected by the test suites, never in the installed
  extension).
- `test-pages/mapping.html`: tricky markup for exact highlighting: figures split across `<b>`,
  `<a>` and `<span>`, `&nbsp;`, Wikipedia-style `[1]` markers, line breaks and table cells. Each
  case lists what should be highlighted in `data-expect-figures`.
- `test-pages/captions-and-collapsed.html`: a news-style article for checking what extraction
  skips: photo captions and credits, a key-points box, a collapsed AI summary, a closed
  `<details>` and a squashed hidden box, each marked `data-expect="keep"` or `"skip"`.
- `test-pages/tables.html`: a made-up UK company's interim results for the step 19b fixes: a
  header row of periods and change columns ("H1 26/27 | H1 25/26 | Change at actual rates"), a
  units note on the line above a table, a reconciliation table whose headings sit in a table of
  their own above it, earlier values and raised guidance in prose, a currency conversion,
  percentage points, a legal company name, and a cookie bar along the bottom of the window.
- `test-pages/news.html`: a made-up market report for the step 19b part 2 fixes: index, futures,
  share and yield moves, an IPO price range and a valuation, an industry forecast that isn't
  guidance, a paywall wrapper with the lead paragraphs outside it, a chart's axis labels and a
  strip of quote chips.
- `test-pages/quote.html`: a fictional stock's quote page ("Pondweed Group, Inc.", PNDW) for
  Trade Analysis: the price and change, the quote time, stats in a table, a definition list, tiles
  and "label value" lines (with a 1-year price target, shown only in Valuation), an SVG chart
  (the closes as a line, with a shaded area, grid lines, volume bars, a dashed previous-close line
  and axis labels for the chart ride to ignore), a 30-row price history table (newest first, with
  a dividend line, Close and Adj Close), and a news paragraph with market figures. For the chart
  ride, `?chart=canvas` swaps the SVG for the same chart drawn on a canvas (at twice the
  resolution); `?chart=two` draws two equally strong lines, `?chart=blank` leaves the canvas
  empty, `?chart=tainted` draws a local image on it (so it can't be read), and `?chart=none`
  removes the chart. `?charts=` adds other charts, for which one the frog rides: `two` (range
  tabs on the main chart and a smaller all-time chart), `big-lifetime` (the all-time chart bigger),
  `mini` (a small chart and a sparkline above the main one), `loading` (the main chart a "Loading
  Data" box with the tabs, and a drawn all-time chart) and `near` (a bigger unlabelled chart far
  down the page). `?late=MS` builds the page's content MS milliseconds after loading, for Trade
  Analysis's wait for the price.
- `test-pages/crypto.html`: a fictional coin ("Padcoin", PAD): a percent-only change, a canvas
  chart, 24-hour figures, circulating supply, an all-time high with its date and a 14-row price
  history (oldest first, ISO dates, "$" prices and "$32.6B" volumes). Both are generated by
  `tools/build_quote_pages.py`.

### Debug view

Tick **Show what Frogbot reads** on the options page (under **Developer**) before releasing
the frog (the setting is remembered). Frogbot then outlines everything it extracted: the main content container in solid
red, and every block in a dashed outline coloured by type (paragraph grey, list green, table
blue, heading purple, quote orange) with an `index type · score` label; chosen targets get a
solid outline. The page's DevTools console gets tables of the blocks, the numbers found by type
(and how many were junk), every scored sentence and table row with its reasons, and the fact
records, with timings for extraction, detection and scoring. Escape clears the outlines with
the frog.

### How targets are scored

`score.js` scores every unit with `scoreUnit()` and picks targets with `pickTargets()`:

- Points for money, percentages and per-share figures, a change word near a number, finance
  terms, periods, comparisons and context (bold text, a heading with a number, or a table row
  without column headers; rows with headers get the period point from them instead), and
  penalties for units with only counts or years, only junk, or over 60 words, and for old
  figures: a unit whose newest explicit year is 5-9 years older than the newest year on the
  page loses 2, and 10 or more years older loses 4 (not when it names a current period such
  as "Q3", or has no year). Every weight, and the topic list below, is in the `WEIGHTS` object
  at the top of `score.js`.
- Units below `MIN_SCORE` are dropped. Ties go to prose sentences over table rows, then to
  units with more distinct positive signals, then to page order.
- While picking, a unit whose main figure was already picked loses points and has to compete
  again. For variety, a unit also loses 2 for each chosen unit already on its topic (-2, -4,
  -6...). Topics are revenue, gross profit, operating income, net income, EPS, margin,
  guidance, cash flow, debt, dividends/buybacks, growth/estimates and other. A sentence is
  guidance only when it's the company's own forward-looking statement ("Lilypad expects",
  "full-year guidance", "next quarter", or "revenue is expected to"); analysts' expectations
  are growth/estimates. The first table row on a named topic is exempt, so a headline row like
  an infobox "Revenue" isn't crowded out by sentences. The topic penalty only reorders the
  queue; it never drops a unit below `MIN_SCORE`.
- About one target per 100 words of article (3 to 12, and at least 5 when 5 or more units pass
  the threshold), at most 2 from one block and 4 rows from one table, then sorted into page
  order.

### Fact records

`FrogbotFacts.buildFacts(targets, blocks, { page })` turns every caught figure into a record
(`page` is `FrogbotExtract.pageInfo()`: the page's title, structured data, meta tags and
published date). Each has
the figure (`value`, or `low`/`high` for a range, `type`, `currency`, `scale`, and a short
`display` like "$482.6M" or "$505M–$525M"), plus:

- **label**: the table row header, or the nearest finance term before the figure in the same
  clause ("Revenue", "Operating income", "EBITDA", "Net debt", "Diluted EPS"...), with
  qualifiers attached: GAAP /
  non-GAAP, adjusted, diluted, organic, a segment name ("Gaming revenue"), or a table title.
  Guidance figures get "Guidance: <metric>". A percentage that's a share of a group ("83% of
  S&P 500 companies", "24% having released results") takes no metric label. When no term is
  found, the label is a short snippet of the text around the figure. EBITDA and EBIT are their
  own metrics, never operating income ("Adjusted EBITDA" is EBITDA, qualified "adjusted"); debt
  (also "total debt", "gross debt"), net debt and net cash are three separate metrics, and so
  are net margin and margin. **metric** is the label's term on its own ("Operating income" for
  "Non-GAAP operating income"; null for a snippet label), and **unit** is `money`, `percent`, `basis_points`, `percentage_points`,
  `per_share`, `multiple` or `count`.
- **role**: `level`, `change` (rose 14.2%, +19.1%, year-over-year), `guidance` or `estimate`
  (analyst or consensus figures). A change is linked to the level with the same label in the
  same clause or row (`change` on the level, `linkedTo` on the change); a level shows a
  percentage change over an amount.
- **period** and **periodSource**: the period in the same clause (`clause`), then elsewhere in
  the sentence (`sentence`), then the table column header (`table`), then the line that
  introduces a list (`listIntro`: the line before a `<ul>`/`<ol>`, or, for bullets drawn as
  lines starting with "•" as SEC filings do, the first line before them that ends with a
  colon), then the nearest heading (`heading`, including bold-paragraph
  headings, and the page's title until the first heading), then the page's most common period
  (`page`), or none. Guidance never takes the page's period, since that is usually the quarter
  just reported. A table's change column never takes a heading or page period.
- **labelConfidence**: `high` for a table row header, or a finance term in the figure's own
  clause; `medium` for a label with qualifiers or a segment, a term borrowed from an earlier
  clause, or a guidance label; `low` for a snippet.
- **periodConfidence**: `high` for `clause`; `medium` for `sentence`, `table`, `listIntro` and
  `heading`; `low` for `page`; null when there is no period. `periodInferred` is true when it's
  `low`. **confidence** is the lower of the two (a missing period doesn't lower it).
- **showOnCard**: true when the label is `high` or `medium` and the fact is a level, guidance,
  or a change with no level to link to, and it isn't an earlier table column.
- **priorPeriod** and **prior**: in a row with comparable period columns ("Q3 2026" and
  "Q3 2025", or UK headers such as "H1 26/27" and "H1 25/26"), the earlier columns are
  `priorPeriod` (off the card), and the current figure's `prior` is the one it's compared with
  (the same period a year earlier, else the latest before it). In prose, an earlier value is
  the prior of the figure it's compared with, never a row of its own: "33.4% versus 32.0% in the
  prior year", "$5.2 billion, up from $4.8 billion", "€25.9 billion (2025: €21.02 billion)",
  "$1.27, ahead of the $1.12 reported a year earlier", and a raised guidance figure "to £1.7bn
  (from £1.6bn)", whose old figure is "previous guidance". The prior keeps its own period (the
  year in "(2025: …)", or the words "prior year"), and the current figure doesn't take it. With
  no current figure to belong to, an earlier value stays an ordinary figure.
- **Tables**: a units note ("(In millions, except per share amounts)", "($ in millions)", "$m",
  "£m", "€ millions", "in thousands") in the caption, the header rows, the line directly above
  the table, or a table of headings directly above it scales the table's money (never its
  per-share figures or percentages); a note naming a currency also makes the table's bare
  numbers amounts in it ("1,520" under "£ millions" is £1.5B). A header row can mix periods
  with change columns ("H1 26/27 | H1 25/26 | Change at actual rates"); change columns are
  changes, never figures of their own. **reconciliation** marks a figure from a reconciliation
  table (column headings like "Adjustments", "As Adjusted (non-GAAP)", "Excluding", "Impact of",
  or "reconciliation" in its title): never on the card or in the summary, and in "Also caught"
  only when its column heading names the measure ("Operating income (Adjusted)"). The headline
  non-GAAP figure stated in prose still counts.
- **company** and **ticker**: the company a figure's own sentence names with a ticker
  ("Meta Platforms (META) earnings…"), else the page's. The page's comes from, in order: a
  company infobox's "Traded as" row (Wikipedia's; reading it doesn't change what's scored), exchange
  tickers in the text ("(NASDAQ: NVDA)", "(NYSE: KO)", "Nasdaq: AAPL", "LSE: BP."),
  with the name written before it; structured data (a JSON-LD company with a `tickerSymbol`, or
  the one organisation a news article is `about`, never its publisher); a company with its
  ticker in the page title ("… :: The Coca-Cola Company (KO)"); a company name with a legal
  suffix (Corp., Inc., PLC, SE, AG, N.V., S.A., Ltd) in the headline or opening lines ("Tesco
  PLC", several different ones: blank); the name of an investor-relations site ("Recent Results
  | SAP Investor Relations"); then a "<Company> reports … results" title. When several companies are equally likely (a round-up of
  earnings week), both are left blank. Tickers stay junk for number detection.
- **periodEnd**: the period's last day (`YYYY-MM-DD`) when the page states it: a date in the
  period itself ("Three Months Ended July 27, 2025"), or a "second quarter ended July 27, 2025"
  phrase for the same quarter (and year, or fiscal year from the same sentence or the title).
- **Market figures** (news): an index ("S&P 500", "Nasdaq", "FTSE 100", "Kospi"…), index
  futures ("S&P 500 futures"), a company's shares ("Shares of Nvidia jumped 4%" is "Nvidia
  shares"), bond yields ("10-year Treasury yield"), an IPO price and a valuation, when no company
  metric is nearer the figure. They're levels or changes like any other figure, never guidance,
  with no sentiment, and they rank after company metrics on the card.
- **Operational figures**: a count a business reports, next to the thing it counts: "delivered
  over 486,000 vehicles" (Deliveries), "produced" (Production), "2.1 million subscribers",
  "opened 12 new stores" (Stores opened), employees, and energy in GWh/MWh ("13.7 GWh of energy
  storage"). Unit `count`, shown with separators ("486,000"). They score modestly, enough for a
  deliveries release to catch them, not enough to outrank a results line.
- **Roles**: guidance is the company's own outlook; a forecast by analysts, economists, an
  industry or the market isn't, and a share move never is. "A contribution of €49 million from
  the acquisitions" is an "Acquisition contribution", not revenue. An outlook's assumptions ("an
  average exchange rate of $1.13 per euro") have the role `assumption`: off the card, in "Also
  caught". "2x net debt to EBITDA" is "Leverage (net debt/EBITDA)", never EBITDA. A speaker's
  name above a quote ("Ken Murphy, Chief Executive:") is never a qualifier.
- **sources**: every place the figure was caught. The same figure with the same label, period
  and qualifiers is merged into one record (money within 0.5%, percentages exactly), keeping the
  most confident copy. So is money that's a rounded form of another figure at the precision shown
  ("$1.6T" and "$1.58T", "$483M" and "$482.6M"): the more precise figure is kept. Different
  qualifiers (GAAP vs non-GAAP) are never merged, and nor are figures about different companies:
  a company named right beside a figure ("just below Meta at $1.6 trillion", "Apple’s revenue was")
  is its subject, and is its company in the exports. Another company's market cap, valuation or
  IPO price says whose it is ("Meta market cap").
- **Share prices and share moves**: "hit an all-time high of $122.90 per share", "a price of
  $118.62", "ended the day at $97.17" are "<Company> share price"; "the stock remained up 6.1%" is
  "<Company> shares"; "the $83 IPO price" is the IPO price (which has no direction). The company is the stock named earlier in the
  sentence, else the page's company, else the name the page's other share figures use. A price
  takes its direction from its wording ("all-time high" up, "a record low" down); a move from its
  change word ("surging over 9%"). Money next to "shares" that isn't a price ("repurchased 1.1
  million shares for $48.5 million") stays unlabelled.
- **direction** (`up`, `down`, `flat` or null) and **directionSource**. If the page doesn't
  make the direction plain, it is null. In order:
  - `changeColumn`: a signed or bracketed value in a table change column ("+8%", "(3)%",
    "-3%", "0%"). An unsigned value ("56%" under "Y/Y") counts as up only when the page writes
    its falls with brackets or minus signs in its tables, and the period columns the change
    compares agree.
  - `sign`: a signed change figure in prose ("+12.5%").
  - `verb`: a change word near the figure in its clause ("rose", "fell", "up", "lower",
    "unchanged", "a record $4.3 billion"). A negation within three words ("did not rise",
    "failed to grow") or a word whose meaning depends on its subject ("the loss narrowed",
    "growth slowed") gives null.
  - `fromTo`: "from $X to $Y", "$Y, from $X", or "$Y, up from $X" when the values agree with
    the words.
  - `tableColumns`: a row with current and prior period columns whose headers match apart from
    their dates. Direction only; no percentage is computed.

  A linked change passes its direction to its level (if they disagree, the level gets none).
- **sentiment** (`good`, `bad`, `neutral` or null), for canonical metrics only. Up is good for
  revenue, profits, EBITDA, EBIT, EPS, margins, cash flow, cash, net cash, dividends and
  buybacks; up is bad for operating expenses, debt, net debt and losses; capital expenditure
  is neutral; flat is neutral.
- **vsEstimate** (`above`, `below` or null): "beat", "above consensus", "missed", "below
  estimates" said about the figure itself. It sets the sentiment when present.
- **tolerance**: "plus or minus 2%", "±2%" or "plus or minus 50 basis points" on a guidance
  figure is added to its display ("$54.0B ±2%") instead of becoming its own fact.

Displays never round away a digit the page states: "$54.0 billion" shows as "$54.0B", "$1.75
billion" as "$1.75B", "71.0%" as "71.0%", a range at the precision of its ends ("$1.70B–$1.75B",
"71.0%–72.0%"), a tolerance as written ("±2.0%"), a dividend of "$0.795" as "$0.795". The
summaries, notes, PDF and Excel all use this display. Money converted to a larger unit (a table's
"$46,743" in millions) still reads to one decimal ("$46.7B").

A percentage in guidance on an amount metric is that metric's growth, never the metric itself:
"cloud revenue … up 23% to 25%" is "Guidance: Cloud revenue growth" and "operating expense growth
… in the high-30% range" is "Guidance: Operating expense growth". Rates (margins, tax rates) are
percentages already, so a guided margin stays "Guidance: Gross margin".

### The card in detail

- **Rows**: one main row per metric (label with its qualifiers, plus role). A metric's main row
  is its most recent period, then the higher label and period confidence, then the higher
  score; its other rows only appear under "Show all". Metrics go by importance: revenue, gross
  profit, operating income, EBITDA (and EBIT), net income, EPS, margins, cash flow and debt,
  then guidance, then segment figures, then everything else; within that, levels come before
  standalone changes. Guidance always has a visible row: if ranking would put the best guidance
  row below the top 7, it takes the 7th place.
- **Subtitle**: the page's company and ticker under the title ("NVIDIA (NVDA)"), when known.
- **Columns**: Metric, Figure (with a dot in its highlight colour), Change (arrow plus the
  linked change; a tooltip gives the earlier column it's compared with, "vs $176.2M in
  Q3 2025") and Period (lighter and italic, with a tooltip, when inferred from the page).
- **Also caught (N)**: the other facts, apart from changes shown beside their level and earlier
  table columns. With no headline figures the card says "No headline figures here"; with no
  facts at all there is no card.
- **Jumping back**: every row is a button (click, Enter or Space). The page scrolls the figure
  to the middle of the window and pulses it, and the frog turns to look. A fact caught in
  several places cycles through them, with a "1/2" badge. If the highlight has gone because the
  page re-rendered, the block it came from is outlined instead. With reduced motion, the jump is
  instant and the figure gets a static outline.
- **Copy table** copies the main table and its "Show all" rows as tab-separated text (Company,
  Metric, Figure, Change, Direction, Period), falling back to `execCommand("copy")` where the clipboard
  API is refused.
- **Download Excel** (the main button) saves `frogbot-<site>-<yyyy-mm-dd>.xlsx`. Its first
  sheet, "Overview", reads like the expanded view: the company, page and dates, the summary, then
  one table per section (Metric, Figure, Change, Prior, Period). Its second, "All data", has the same
  rows and columns as the CSV (apart from `figure`): every figure is a number with a number
  format that displays it as the card does ($482.6M, 14.2%, 40 bps, $1.24, 2.5x, with £ or €
  where the page uses them), ranges have their own low and high cells, dates are real dates,
  and the header is bold and frozen, with filters on and widths fitted. `content/xlsx.js` writes
  the file itself (an .xlsx is a zip of XML), with no library and no network.
- **Download CSV** (the smaller link) saves `frogbot-<site>-<yyyy-mm-dd>.csv` with every row (main, "Show all",
  then "Also caught") in CSV format version 1: company, ticker, metric, qualifiers, the figure
  and its plain-number value, unit and currency, range ends, role, period and its end date,
  confidences, the signed change, direction, the prior figure, versus estimates, the source
  text, the page's URL and published date, and when it was captured. Every column is described
  in [docs/export-format.md](docs/export-format.md). It starts with a UTF-8 BOM so Excel shows £, €
  and – correctly. `tests/browser/save_exports.py` saves a sample .xlsx and .csv from each
  test page to `test-pages/local/exports/`.
- **See everything**: the expand icon beside ×, the "See everything" link under the table, or E
  while the card has focus opens the expanded view (below).
- The card is a `role="dialog"`, follows the browser's dark mode, and becomes a full-width
  bottom sheet in windows narrower than 480px. It lives in a shadow root on a zero-size host
  element with inline `!important` styles, so only the card takes clicks and the site's CSS
  can't change it. Releasing the frog again after a run replaces the card; releasing it mid-run
  does nothing.

### The expanded view

The card is the quick view; the expanded view (`content/expanded.js`) shows everything Frogbot
caught. It's a panel docked to the right of the window, the full height of the window, 560px wide
to start (drag its left edge, or use the arrow keys on it, for anything from 420px to 60% of the
window). The page stays visible and scrollable beside it; in windows under 900px wide the panel
covers the whole window instead, and "Show on page" goes back to the card before jumping.
Frogbot remembers whether you last used the expanded view, and its width, and opens it that way
next time.

- **Header**: the frog mark, company and ticker, the page's title, its published date and how
  many figures were caught; collapse (back to the card) and ×.
- **Summary**: the same summary as the card (the AI one when it's accepted), numbers linked.
- **Key figures**: up to 6 tiles for the card's headline rows: the metric, the figure, a change
  pill (green when good for that metric, red when bad, grey when neutral or unknown), the period
  and the prior value ("vs $422.6M in Q3 2025"). A tile jumps to its figure.
- **All figures**, in sections with counts: Reported results (with a "Growth drivers" group for
  currency and acquisition tailwinds and headwinds), Guidance and outlook, Markets and valuation
  (index and share moves, share prices, market cap, valuations, IPO prices, yields: never reported
  results), Quotes (quote-board tables: rows of tickers or funds with their price and change,
  collapsed, never on the card), Economy (exports, shipments, GDP, inflation and the like, labelled with the country:
  "Japan semiconductor equipment exports"), Operations, Estimates and comparisons, and Also caught
  (collapsed to start). Empty sections are hidden. Each row shows the metric with its qualifiers as small tags (GAAP, non-GAAP,
  diluted, a segment), the figure, the change pill, the period in short form ("Q2 FY27", "H1
  26/27", "Thu AM"; the full text is the tooltip) and the prior value under it, and never takes
  more than two lines. The period column fits the page's longest short period; a period is never
  cut mid-word. A "?" marks an inferred period or a guessed label, with the reason as its tooltip.
  Every row that opens shows a chevron on the right (› closed, ⌄ open) and "Show source" on hover
  or keyboard focus. Clicking a row shows its source sentence or table row with the figure
  highlighted, and a "Show on page" button; one row is open at a time. A tile's chevron opens its
  figure's row below.
- **Search, filters and sort**: search by metric, figure or source text; chips for All, GAAP and
  Non-GAAP (only when the page has both), Has change and Hide low confidence; and Page order,
  Biggest change or Metric A–Z. They apply within each section, and the counts follow.
- **Export** menu: Download Excel, Download CSV, Copy table and Copy summary.
- **The frog** perches at the panel's top-left edge, fully in view (inside the header when the
  panel fills the window).
- **Escape** closes the export menu, then goes back to the card; another Escape closes Frogbot.
  × closes everything. The panel shares the card's shadow root and clean-up, follows dark mode,
  and doesn't slide in with reduced motion.

### Modes

Frogbot behaves differently for different users through **modes** (step 25). Each mode is one
definition in `shared/modes.js`, and every part that behaves differently reads it from there, so
nothing checks a mode's name:

| Part of the definition | Reader (default) | Analyst | Trade Analysis |
| --- | --- | --- | --- |
| Description (popup) | "Headline figures and a quick summary." | "Every figure on the page, organised for research." | "Price, ranges and trends for stocks, ETFs and crypto." |
| `catch`: targets | up to 12, one per 100 words, 4 rows per table | up to 20, one per 60 words, 6 rows per table | the quote (`quote`: stats, history, chart), then up to 8 targets from the text, only market figures and quotes |
| `catch`: listing threshold, sections | `WEIGHTS.listingScore` (3), all sections | the same | the same threshold; sections quote, ranges, valuation, price history, market figures in the text, quotes |
| `motion`: pace | 1 (the full show) | 2 (between Full show and Quick hop) | 1.5 |
| `motion`: cluster | 0 (always hops) | 150px: a target in the same table or list, or within 150px of the last and in view, is caught with tongue flicks from where the frog sits | 150px, the same |
| `marks` | none | a check in the left margin by each block read (one per table row), muted green, absolutely positioned; above 150 blocks only the blocks with scored figures | none |
| `result` | the card, always ("Show all numbers" off in the expanded view; a "Switch to Analyst" line when Analyst would add a section) | the expanded view, with the analysis sections (`analysis: true`), "Show all numbers" on and Copy as notes first in Export | the trader card (`view: "trader"`) |
| Suggested on | | | quote pages; on release and news pages it suggests Reader |

Reader uses exactly the values Frogbot used before modes: the same picks, hops, card and
snapshots. Filings and Economy come later; they aren't defined or shown until they're built, and
plug in as new definitions.

- **Switcher** (popup): a row of mode buttons above Release the frog (icon and name; the selected
  one filled deep green, the others outlined), with the selected mode's description under it. It's
  a radio group: the arrow keys (and Home, End) move between modes. The choice is stored as `mode`
  in `chrome.storage.local`, and Release the frog, the keyboard shortcut and the demo page use it.
- **Switching after a run**: the card's and the expanded view's headers show the mode ("Reader ▾").
  Its menu lists the modes; picking one cleans up the run completely (frog, highlights, card,
  marks) and runs again on the same page in that mode, which becomes the remembered one. Escape
  closes the menu first; Escape and × otherwise work as before in every mode. The ticker is never
  cut short: when the header runs out of room the company's name shortens first (with an
  ellipsis), and then the label folds to the mode's icon and "▾", with the mode's name as its
  tooltip and accessible label.
- **Default mode, per-site memory** (options page): Frogbot starts in the default mode. With
  **Remember mode per site** on (off by default), picking a mode on a site remembers it for that
  site (its hostname only, `siteModes`, up to 200 sites, oldest dropped first) and other sites use
  the default mode. **Clear remembered sites** empties the list. Nothing is sent anywhere.
- **Page types and suggestions**: `FrogbotExtract.detectPageType()` says whether a page is a
  `quote` page (quote boards and price statistics, even with a few hundred words of commentary
  beside them, as Google Finance's AI summary and news snippets), a company's results `release` (its name or
  ticker with results wording, or an investor-relations results page, including an earnings
  release filed on EDGAR as an exhibit such as Exhibit 99.1), `news` (article metadata, a byline or
  an article), a `filing` (a periodic report or similar long document: a 10-K, 10-Q, 20-F or 40-F,
  a prospectus or an annual report, from its EDGAR document type, inline XBRL on EDGAR or its
  cover wording) or `other` (Wikipedia, anything else). A mode lists the page types it suits
  (`suggestFor`); when another mode suits the page, the card says so ("This looks like a quote
  page. Switch to Trade Analysis?") with a one-click rerun; a mode can also name the mode to
  suggest on page types it doesn't suit (`suggestElsewhere`: Trade Analysis on a release or news
  page suggests Reader). Only modes that exist are suggested. It never switches by itself, and
  **Suggest a better mode** on the options page turns it off.
- **Exports**: the CSV (format v1) is unchanged. The Excel Overview's title block and Copy as
  notes add a "Mode" line, and the PDF brief shows the mode under its title.

### Analyst's analysis

In Analyst (step 28, `content/analysis.js`, pure functions run on the fact records) the expanded
view adds sections between the key figure tiles and the existing sections, in this order; a
section with nothing in it isn't shown. Everything comes from figures on the page; nothing is
fetched, estimated or forecast.

- **The rules**: figures are combined only when their period, basis (GAAP / non-GAAP), currency
  and scale match; when they don't, or a period isn't certain, the calculation is skipped rather
  than guessed. A figure the page states always wins: a calculation is then only used to check it.
  A calculated figure is marked "calc" and says "Calculated from …"; clicking it shows the formula
  and "Show the figures" highlights the page figures it came from. Calculated figures never go
  into the summary, the AI summary or the lines an AI summary is written from, and the number
  checker never accepts them.
- **Comparison**: one table per basis, Metric | current period | prior period | Change. The
  page's own change is used where it states one (one change for the figure), else it's
  calculated (percentage points for percentages).
- **Margins and ratios**: gross, operating, net and EBITDA margins for the current and prior
  period, and revenue and EPS growth when the page doesn't state them. A margin the page states is
  shown as stated.
- **Segments**: each segment's revenue, share of total revenue and change, largest first. When
  some segments add up to the total and others don't, it says which form a separate breakdown;
  when they're more than 2% off the total it says "Segments listed here don't add up to total
  revenue; the page may list only some of them."
- **GAAP vs non-GAAP**: each pair with the gap as an amount and as a % of GAAP; the adjustment
  items from reconciliation tables (here only, never on the card) and one-off items mentioned in
  the text.
- **Guidance**: each guidance figure with the previous guidance where the page gives one, and a
  status (Raised, Lowered, Held or New; Widened or Narrowed when the range ends move apart or
  together), compared by the ends of the ranges; and a result against earlier guidance for the same
  period ("Q3 revenue $482.6M vs guidance of $470M–$480M: above the range").
- **Worth checking**: factual flags, each with a Show button: values for the same figure that
  differ beyond rounding, a stated margin or growth rate that differs from the one worked out
  (beyond rounding of the figures used), segments that don't add up, a headline figure with
  nothing to compare it with, and guidance with no period.
- **Exports**: Copy as notes, Save as PDF and the Excel Overview include the sections. The CSV
  stays format v1: calculated figures are extra rows with the qualifier "calculated" and the
  formula in `source_text`.
- **Reader** stays light: it always ends on the card, "Show all numbers" starts off, and when
  Analyst would add a section the card's footer says "Want margins, segments and comparisons?
  Switch to Analyst" (a one-click rerun; hidden when **Suggest a better mode** is off).

### Trade Analysis

Trade Analysis (step 26, `content/quote.js` and `content/trader.js`) reads quote pages for stocks,
ETFs and crypto. Everything comes from the page itself: Frogbot fetches no prices and stores
nothing new.

- **What it reads**: label and value pairs in any layout (table rows, definition lists, grids of
  tiles, "Volume 52,341,200" lines): price, change and % change, previous close, open, day's
  range, 52-week range, volume and average volume, market cap, P/E, EPS, dividend and yield,
  beta, bid and ask, and for crypto 24h high/low (or range), 24h volume, circulating supply and
  the all-time high with its date. A range is one fact with a low and a high. The ticker and name,
  the currency and exchange, and the quote's own time ("At close: 4:00 PM EST") are read too, and
  the card adds when Frogbot read it ("Captured 10:33 AM, your time"). A dividend the page calls
  quarterly is labelled "Quarterly dividend". The page's own analyst price target (Yahoo Finance's
  "1y Target Est") is read as "Analyst 1y target (from page)", an estimate, and shown only in the
  expanded view's Valuation group and the exports: never on the card, in the context lines, in a
  summary or among the lines an AI summary is written from. Analyst ratings are never read. On a markets board (many symbols, as on Yahoo Finance's markets page) no
  single price is picked, and a ticker strip's prices never count as the page's. Only what's shown
  is read: hidden text (a chart's tooltip, anything `aria-hidden`) is skipped. A change written
  without a sign takes its direction from the page's own markup (an arrow icon's
  `data-change="down"`, a "negative" class). When the page's details don't name the quote, the
  card takes the ticker and name from the page's title or heading ("Meta Platforms, Inc. (META)",
  "META $649.34 (▼ 0.28%) Meta Platforms Inc", "Bitcoin price today, BTC to USD"). On a coin's
  page, a plain "Low" and "High" are the 24-hour range. Pages that draw their quote with their own
  scripts after loading may not have a price yet when Frogbot is released: when the page's title or
  heading names a ticker ("Meta Platforms Inc (META: NASDAQ)") but no price is shown, Trade
  Analysis waits for one, up to 4 seconds, then reads whatever is there (a page that names no
  ticker runs at once).
- **Price history**: a table with Date, High, Low and Close columns (Open, Adj Close and Volume
  optional), in either order, gives the change over the period (with dates), the highest high
  and lowest low (with dates), the biggest daily rise and fall (with dates), the average daily
  move, volatility (the sample standard deviation of the daily % changes), 5- and 20-day moving
  averages, up versus down days, the current streak and the latest volume against the period's
  average. Daily changes compare each row with the previous row in date order, so weekends and
  missing days are skipped; dividend and split lines and rows with no prices are left out. The
  Close column is used, never Adj Close. Each figure says "Calculated from N rows of the table on
  this page"; clicking it shows the formula in plain words and highlights the rows used. In the
  exports these figures carry the qualifier "calculated" (CSV columns unchanged). The number
  checker accepts a calculated figure only from Frogbot's own calculator, never from AI text.
- **Context lines**: up to three factual lines, such as "Trading 3.6% below its 52-week high",
  "Volume is 1.4× the period average" or "Closed up 3 days in a row". Nothing Frogbot writes (card,
  context lines, summaries, AI summary) predicts, sets targets, signals, or says bullish, bearish,
  buy or sell: `FrogbotQuote.wordingProblem()` rejects such wording, and the checker drops any AI
  sentence that uses it.
- **The trader card**: the ticker and name, exchange and the mode label; the price, large, with a
  change pill ("▲ 1.24 / +0.67%"), the quote time and the capture time; bars for the day's and
  52-week ranges with the price marked; the key stats found (volume against average, market cap,
  P/E, EPS, dividend yield, beta); the price history figures; the context lines; the market
  figures in the page's text; and a footer with "Figures from this page · Not financial advice",
  an Export menu and **Recapture**, which reads the page again at once (no animation; never
  automatic). The expanded view groups the figures as Quote, Ranges, Valuation, Price history,
  Market figures in the text and Quotes.
- **The frog**: rides the price chart (below), then catches the price, the day's range and the
  52-week range with tongue flicks and the other stats in one more, works down the price history
  table in a few quick flicks, and drops the trader card. Quick hop and reduced motion apply, and
  Escape or a rerun put the page back exactly.
- **Strict pages**: some pages (live Google Finance among them) have a content security policy
  that enforces Trusted Types, which refuses HTML set as a string. Frogbot never sets one: its
  artwork (the frog, the card's and expanded view's icons) is built as SVG elements
  (`Frogbot.setArt()`), and Save as PDF fills its print frame's own empty document.
- **The chart ride** (step 27, `chartRide()` in `quote.js`, `Frogbot.ride()` in `frog.js`):
  decoration only. Nothing read from the chart reaches a fact, the card, the context lines, a
  summary or an export, and the line's shape is never used as data. The chart ridden is the main
  price chart the user is looking at, not simply the largest (`findChart()`): mini charts (a fifth
  of the largest's area or less) and history widgets ("all-time", "lifetime", "history", "compare"
  in the chart's labels or its heading) are left out when there's another chart; then a chart
  linked to a time-range control (1D/5D/1M/1Y/All tabs in its section, whichever is selected) comes
  first, then the chart nearest the page's price, then the one most visible in the window, then the
  larger. A box over a drawn chart (a hover layer) counts as that chart; a chart's box with nothing
  drawn yet ("Loading Data") is chosen only when it's the one with the range tabs. In debug mode the
  console shows the chart chosen and why, every candidate, and whether the ride traced the line or
  fell back (with the reason). On an SVG chart the price line is the most prominent stroked line running left to
  right across at least half the chart (pieces that carry on from one another, like a session's line
  and the after-hours line, are joined); grid lines, axes and frames, volume bars, filled areas,
  dashed reference lines, axis labels and hidden tooltips are ignored. On a canvas the line is
  traced from the pixels, through a copy (the page's canvas is never touched): about 60 evenly
  spaced columns are scanned for the line's colour, the colour that makes the best line (in most
  columns, thin, moving smoothly from column to column, not flat like a grid line, not standing on a
  baseline like volume bars). The frog lands on the line's start, its turning points (peaks and
  dips; wiggles under 4% of the line's height are ignored) and its end, at most 12 landings (the
  least prominent turning points go first); a line with few turning points (a steady climb) gets
  landings along it in its widest gaps, at least 6 in all. If the canvas can't be read (cross-origin), is blank,
  has two equally strong lines, or the trace has gaps or jumps, or the chart isn't a line chart or
  isn't drawn yet, the frog makes 7 small hops (14px high at most) left to right along a gentle
  wave across the chart's top third instead, never one big bounce. Each hop's height and time
  grow with its length (small quick hops on flat stretches, bigger leaps on big swings); on the
  line the frog faces the way it's going and tilts with the slope (up to 15 degrees); a soft
  shadow under it shrinks and fades in mid-air; each landing leaves a ring that fades in about
  400ms (green after a rise, coral after a fall, grey when flat; always grey on the fallback). The
  ride takes about 2 seconds whatever the chart's width (0.8 with Quick hop); reduced motion skips
  it. It finishes with a last hop off the end of the line onto the page's price and a tongue
  flick. Nothing stays on the chart, and none of it takes the page's clicks.

### Speed, coverage, notes and PDF

- **Frog speed** (popup): **Full show** (the default) or **Quick hop**: the same hops and tongue
  flicks with the animations about 6x shorter, scrolls that jump, no pauses between catches, and
  the results (the card, or the expanded view if that's how it was left) as soon as the last figure
  is caught. On the test page: about 2.6 seconds against 17 for the full show. Reduced motion keeps
  its own instant movement either way. Stored as `speed` in `chrome.storage.local`.
- **Listed figures** (step 23): the frog hops to its picked targets as before, but facts are also
  built from every other unit that scores at least `WEIGHTS.listingScore` (3, below MIN_SCORE).
  Those figures are listed in the expanded view's sections and in the Excel and CSV exports, never
  on the card or in the summary; "Show on page" highlights them there and then. A figure the frog
  caught keeps the frog's copy (its card place and its link to its level). On a company's own
  release, a segment's growth in the opening highlights (the bullet list before the first table)
  can reach the card. A figure named only by a table's column ("Subject to operating lease
  accounting") is listed, not a card headline.
- **Coverage**: "Found 52 numbers · showing the 7 that matter" under the card's buttons, in the
  expanded view's header and in the Excel Overview's title block. "Found" counts every non-junk
  number in the extracted content: money, percentages, basis and percentage points, per-share
  amounts, multiples and labelled counts (never periods, dates or years); "showing" is every
  figure in the expanded view's sections. `FrogbotFacts.coverage(units, facts)` works it out.
- **Show all numbers** (a chip in the expanded view) adds a last section, "Other numbers on this
  page", collapsed, grouped by type: every counted number that no fact has (by position, or the
  same figure caught elsewhere), named by the words before it. Each row opens to its sentence and
  "Show on page", which highlights the number there and then (Escape clears it with the rest).
- **Copy as notes** (Export menu) puts two versions on the clipboard: plain text with "- " bullets
  (company and title; date, period and address; the summary; key figures such as "Gross profit:
  $209.9M (▲19.1% vs $176.2M, Q3 2026)"; guidance; "Figures taken directly from this page via
  Frogbot"), and the same as simple HTML, which Word, Google Docs, OneNote and email paste with
  bold headings and bullet lists.
- **Save as PDF** (Export menu) builds a one-to-two page brief (header, coverage, summary, key
  figure tiles, every section as a table, the source address and time, and the not-financial-advice
  note) in a hidden frame of its own and opens the browser's print dialog on it: choose "Save as
  PDF". White background, black text, no buttons, rows and tiles kept whole across pages. The
  frame is styled with a constructed style sheet, so a site's content security policy can't strip
  its styles, and removed after printing.
- **Recall worksheet**: `tests/browser/recall.py` lists every counted number on the corpus pages
  (page, number, sentence, Frogbot's label, shown Y/N) in `test-pages/local/corpus/recall.xlsx`,
  with a "Should be caught? (Y/N)" column to fill in and a Summary sheet whose formulas give recall
  per page and overall and list the numbers marked "should be caught" that Frogbot didn't show.
  `--check` fills a copy with sample answers and confirms the formulas in Excel.

### The summary and the number checker

The rules summary (`rulesSummary(facts)`) takes the card's main rows in order and writes up to
three headline sentences, keeping the last slot for guidance when there is any:

- a level with a linked change: "Revenue rose 14.2% to $482.6M in Q3 2026."
- a level with no direction: "Gross profit was $209.9M in Q3 2026."
- guidance: "For the fourth quarter of 2026, the company guided revenue of $505M–$525M." (or
  "Revenue guidance is $54.0B ±2%." with no period)
- related figures share a sentence when they share a period: GAAP and non-GAAP versions of
  the same metric, operating income with net income, or two changes.

Periods inferred from the page aren't stated, and neither are spans of years taken from section
headings ("1984–1991"). With no headline figures on the card, there's no summary.

The number checker (`checkSummary(text, facts, sourceSentences)`) exists for summaries written
any other way, such as the on-device AI summary. Language models can get numbers wrong
in ways that read perfectly well: a rounded or invented figure, the right figure for the wrong
metric, a rise described as a fall, or the wrong quarter. So every number in the text must be
traced before a sentence is shown:

- **Figures** must match a fact (money within 0.5%; per-share amounts, percentages and basis
  points exactly; ranges by both ends), written any way ("$482.6 million" or "$482.6M", "14.2
  percent" or "14.2%"), and the metric the sentence attaches to the figure must be the fact's:
  the same metric, the same segment, and no GAAP / non-GAAP mix-up. A figure no fact holds can
  instead be found in one of the sentences the summary was written from, about the same metric.
- **Periods and years** must be on the page, and must fit the period of the figure they're
  stated with.
- **Directions** ("rose", "fell", "unchanged") must agree with the fact's.

A sentence with any number that fails is dropped, never corrected, and each kept number links to
its fact. If more than half the sentences are dropped, or none are left, the summary is rejected
and the card keeps the rules summary. `tests/summary-cases.js` runs the checker on fake summaries
covering each of these ways to sneak in a wrong number.

### The on-device AI summary

`content/ai-summary.js` uses the browser's built-in Summarizer API (Edge and Chrome 138 and
later, on computers that meet the browser's hardware requirements). When the frog is released:

1. Unless "Use on-device AI" is off in the popup (then nothing below happens, and no AI calls are
   made), Frogbot asks the browser whether the model is available.
2. **available**: it starts writing straight away, while the frog hops, so the summary is
   usually ready when the card drops. Until then the card shows the built-in summary with
   "Writing AI summary…".
3. **downloadable**: the card shows the built-in summary and a "Get AI summaries (one-time
   download)" button. The download only starts when that button is clicked (the browser needs a
   click to start one), with a progress bar; when it's done, the AI summary for this page follows.
4. **downloading** (started elsewhere): the built-in summary and the progress bar.
5. **unavailable** (or blocked by the site): the built-in summary only.

The model is given only the chosen sentences and table rows, in page order, with an instruction
to use only those figures, and asked for short key points in English. Its output then goes
through the number checker. If it's accepted, the card shows the kept sentences as "AI summary ·
every number checked", with a grey note such as "1 sentence removed (figure not on the page)"
(the removed text is in its tooltip) when any were dropped. If it's rejected, empty, fails, or
takes more than 20 seconds, the built-in summary stays (debug mode logs why). Escape, ×, or
releasing the frog again stop it, and the summarizer is destroyed after every run, so the model's
memory is released straight away. Copy summary copies whichever summary is showing.

### Editing the frog artwork and icons

`assets/frog.svg` is the source of truth for the frog. `content/frog.js` holds a copy of it
between the `// FROG_SVG_START` and `// FROG_SVG_END` comments, so the legs can be animated with
CSS. After editing the SVG, run `python tools/sync_frog_svg.py` and reload Frogbot in the
extensions page. Keep the leg groups' `frogbot-leg-*` classes, since the hop animation styles
them.

The extension icons come from `assets/icon.svg` (32, 48 and 128px) and the simplified
`assets/icon-small.svg` (16px). After editing either, run `python tools/build_icons.py`, which
renders them with headless Edge or Chrome.

The look (step 24) is flat and geometric. The frog is seen from above: an oval body, folded
legs drawn as straight strokes with rounded ends, two pale eyes that bulge from the sides of
the head and a thin lighter line down its back, with no outlines, gradients or faces. One mark
(the same frog, facing up, pale on a rounded deep-green square) is used everywhere: the
toolbar icons, the card and panel headers (`MARK` in `content/card.js`, which must match
`assets/icon.svg`), the popup, welcome, options and demo pages, the PDF brief, the website and
its favicon. The 16px icon is just the body and the two eyes. The colours:

| Use | Light | Dark |
| --- | --- | --- |
| Frog body, headers | `#1F6B4A` | `#1F6B4A` |
| Frog's back line | `#2F8A60` | `#2F8A60` |
| Eyes, mark | `#E8F3EC` | `#E8F3EC` |
| Primary buttons, links | `#24784F` | `#4FAE7F` (dark text) |
| Hover | `#1A5C3F` | `#6CC595` |
| Tongue | `#E5735C`, 3px, round tip | same |

Every text and button colour meets WCAG AA in light and dark mode. Highlights are a soft fill
with a faint 1px ring in the same colour.

To compare the look before and after a change, `tests/browser/look_screens.py FOLDER` saves
the hop, the tongue, the card and the expanded view on the demo page, plus the popup and the
welcome page, in light and dark mode; `tests/browser/icon_screens.py FOLDER [ASSETS]` renders
the icons on light and dark toolbars and the frog at its page size.

## License and author

MIT; see [LICENSE](LICENSE).

Built by Daniel ([github.com/DanGallagher06](https://github.com/DanGallagher06)).
