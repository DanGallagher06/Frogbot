# Store listing: Frogbot 1.0.0

The text and answers for the Chrome Web Store and Microsoft Edge Add-ons listings, ready to
paste. The images are in `store-assets/` (made by `tools/store_assets.py`); the package is
`dist/frogbot-1.0.0.zip` (made by `tools/package.py`).

## What each store needs

Checked against the official documentation on 30 November 2026.

| | Chrome Web Store | Edge Add-ons |
| --- | --- | --- |
| Package | `.zip` with `manifest.json` at its root | Same `.zip` |
| Name | From the manifest: **Frogbot** | From the manifest |
| Short description | The manifest `description`, max 132 characters | The manifest `description` (read-only in Partner Center) |
| Full description | Required; no stated limit; start with what it does | Required; **250 to 10,000 characters** |
| Category | One primary category | Required |
| Store icon / logo | **128×128 PNG** in the package: 96×96 artwork, 16px transparent padding | **Logo**, 1:1, at least 128×128, 300×300 recommended (required) |
| Screenshots | **At least 1, up to 5**; 1280×800 (preferred) or 640×400; square corners, full bleed | Optional; **up to 6**; 1280×800 or 640×480 |
| Small promo tile | 440×280, optional (listings without one are shown after those with one) | 440×280, optional |
| Marquee / large promo tile | 1400×560, optional (needed to be featured in the marquee) | 1400×560 PNG, optional |
| Video | YouTube URL, optional | YouTube URL, optional |
| Search terms | — | Optional: up to 7 terms, 21 words in all, 30 characters each |
| Single purpose | Required (Privacy tab) | Required (Privacy) |
| Permission justifications | One per manifest permission | One per permission |
| Remote code | Declare yes/no | MV2 only; not asked for MV3 |
| Data usage | Disclose the data types collected, and certify three statements | Disclose collection and certify compliance |
| Privacy policy URL | Needed when user data is handled; recommended anyway | Required if the extension collects personal information; recommended anyway |
| Homepage / support URL | Optional | Website and support contact, optional |

Sources: [developer.chrome.com/docs/webstore/images](https://developer.chrome.com/docs/webstore/images),
[cws-dashboard-listing](https://developer.chrome.com/docs/webstore/cws-dashboard-listing),
[cws-dashboard-privacy](https://developer.chrome.com/docs/webstore/cws-dashboard-privacy),
[manifest description](https://developer.chrome.com/docs/extensions/reference/manifest/description),
[learn.microsoft.com … publish-extension](https://learn.microsoft.com/en-us/microsoft-edge/extensions/publish/publish-extension),
[Edge developer policies](https://learn.microsoft.com/en-us/legal/microsoft-edge/extensions/developer-policies).

## Images

| File | Size | Chrome | Edge |
| --- | --- | --- | --- |
| `assets/icon-128.png` (in the package) | 128×128 | Store icon | — |
| `store-assets/logo-300.png` | 300×300 | — | Extension logo |
| `store-assets/screenshot-1-hop.png` | 1280×800 | Screenshot 1 | Screenshot 1 |
| `store-assets/screenshot-2-card.png` | 1280×800 | Screenshot 2 | Screenshot 2 |
| `store-assets/screenshot-3-expanded.png` | 1280×800 | Screenshot 3 | Screenshot 3 |
| `store-assets/screenshot-4-excel.png` | 1280×800 | Screenshot 4 | Screenshot 4 |
| `store-assets/screenshot-5-card-dark.png` | 1280×800 | Screenshot 5 | Screenshot 5 |
| `store-assets/small-tile-440x280.png` | 440×280 | Small promo tile | Small promotional tile |
| `store-assets/marquee-1400x560.png` | 1400×560 | Marquee promo tile | Large promotional tile |

Every image shows the built-in demo page (the fictional Lilypad Holdings) or Frogbot's own
artwork; no third-party content. Screenshot 3 is the expanded view. The Excel screenshot shows
the export open in Microsoft Excel, with Excel's title bar cut off. Chrome takes at most five
screenshots, so all five fit.

## Name

Frogbot

## Short description (manifest `description`, 124 of 132 characters)

A frog that hops down finance articles, highlights the figures that matter and hands you a card of them to copy or download.

## Full description

Frogbot finds the key figures in a finance article or earnings release, highlights each one where it appears on the page, and hands you a tidy card of them to copy or download.

Click the frog in your toolbar (or press Alt+Shift+F) and a little frog hops down the page, flicking its tongue at the figures that matter: revenue, profit, EBITDA, earnings per share, margins, cash flow, debt and guidance. Then it drops a card with every figure it caught, its period, and which way it moved.

WHAT YOU GET
• Every key figure highlighted on the page, colour-coded by type.
• A card with one row per metric, in order of importance, with change arrows that are green when the move is good for that metric and red when it's bad.
• A short summary of the headline numbers, with every number linked back to the page.
• A coverage line on every card, such as "Found 52 numbers · showing the 25 that matter", so you know how much of the page it looked at.
• An expanded view with everything Frogbot caught: key figure tiles, then every figure grouped into sections (results, guidance, markets and valuation, the economy, operations and more), each with its source sentence, plus search, filters and sorting.
• Share-price boards and quote tables go in their own collapsed Quotes section, so they never crowd out the results.
• Click any row, or any number in the summary, to jump straight to that figure in the article.
• Copy the table into a spreadsheet, or download an Excel workbook (an overview sheet plus every figure) or a CSV in a documented format.
• Copy as notes gives you a plain-text summary with the figures, ready to paste into your notes; Save as PDF makes a printable brief of the figures and summary.
• Quick hop: in a hurry, set the frog's speed to Quick hop in the toolbar menu. If your system is set to reduce motion, the frog skips the hopping altogether.
• Company name and ticker, periods, guidance ranges and earlier values picked up from the page.

WHY IT'S DIFFERENT
Frogbot doesn't write numbers, it finds them. Every figure on the card comes straight from the page, and you can see exactly where. When it isn't sure what a figure is, it says so instead of guessing: unclear labels go under "Also caught" and unclear directions get no arrow. Where your browser has a built-in, on-device AI model, Frogbot can use it to word the summary, but only shows that summary if every number in it checks out against the page.

PRIVATE BY DESIGN
• Frogbot only runs on a page when you click it or press its shortcut, and only on that tab.
• Everything happens in your browser. No accounts, no analytics, no tracking, and no data sent anywhere.
• It stores only its own settings, locally.
• The optional AI summary uses the model built into your browser, which runs on your own computer.

MODES
Pick how Frogbot reads a page from its toolbar menu. Reader (the default) gives you the headline figures and a quick summary on a small card. Analyst catches every figure on the page, ticks each block it read in the margin, and opens straight into the expanded view, organised for research, with Copy as notes first. You can switch modes from the card at any time, and Frogbot can remember a mode for each site if you want it to.

Trade Analysis reads a stock, ETF or crypto quote page: the price and its change, the day's and 52-week ranges, and the key stats, on a compact trader card. If the page has a price history table, it works out the change over the period, the highs and lows, moving averages, volatility and streaks, and shows how each one was calculated from the rows on the page. Figures only, from the page you're on: no forecasts, no signals, and not financial advice.

HOW TO USE IT
1. Pin Frogbot to your toolbar.
2. Open a finance article or an earnings release.
3. Click the frog and choose Release the frog, or press Alt+Shift+F.
4. Press Esc to put the page back exactly as it was.

A built-in demo page lets you try it straight after installing.

Frogbot is free and open source. It works on most news sites and investor-relations pages; it can't read PDFs yet. Not financial advice.

## Category

- **Chrome Web Store:** Productivity (if it offers sub-categories, "Tools").
- **Edge Add-ons:** Productivity.

## Language

English.

## URLs

- **Homepage / website:** https://dangallagher06.github.io/Frogbot/
- **Support:** https://github.com/DanGallagher06/Frogbot/issues
- **Privacy policy:** https://dangallagher06.github.io/Frogbot/privacy.html

(The website goes live once GitHub Pages is turned on; see the README.)

## Single purpose

Frogbot finds the key financial figures in the article you're reading, highlights them on the page, and lists them on a card you can copy or download.

## Permission justifications

- **activeTab:** Reads the current tab, and only after the user clicks Frogbot or presses its shortcut, so it can find the figures in that article.
- **scripting:** Adds the frog, the highlights and the card of figures to the tab the user asked Frogbot to read.
- **storage:** Remembers Frogbot's own settings locally (the mode, the default mode, the AI summary switch, the frog's speed, the summary's open or closed state, whether the expanded view was last used and its width, the developer view, mode suggestions, and that the welcome page was shown). With "Remember mode per site" turned on (it's off by default), it also keeps the names of sites where a mode was picked, on the user's computer only.

No host permissions are requested.

## Remote code (Chrome)

**No, I am not using remote code.** All code ships in the package; Frogbot makes no network requests.

## Data usage

Collected data types (Chrome's list; tick none):

| Data type | Collected? |
| --- | --- |
| Personally identifiable information | No |
| Health information | No |
| Financial and payment information | No |
| Authentication information | No |
| Personal communications | No |
| Location | No |
| Web history | No |
| User activity | No |
| Website content | No (read in the browser to find figures; never stored or sent) |

Certifications (tick all three):

- I do not sell or transfer user data to third parties, outside of the approved use cases.
- I do not use or transfer user data for purposes that are unrelated to my item's single purpose.
- I do not use or transfer user data to determine creditworthiness or for lending purposes.

Edge: declare that the extension collects no user data, and give the privacy policy URL above.

## Edge search terms (7 terms, 13 words)

financial figures · earnings release · stock news · investor relations · highlight numbers · finance summary · export to Excel

## Notes for certification / reviewers

Frogbot runs only when the user clicks its toolbar button and chooses "Release the frog", or presses Alt+Shift+F. To try it without finding an article, use the welcome page that opens on install (or the popup's "Help" link) and choose "Try it on the demo page": a built-in, fictional earnings release with a "Release the frog" button. Press Esc to remove the frog, highlights and card. No account or sign-in is needed. The AI summary uses the browser's built-in Summarizer API where available, and falls back to a rules-based summary otherwise.
