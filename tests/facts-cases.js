// Fact-record test cases for content/facts.js (buildFacts), run by tests/run-tests.html and
// tools/run_tests.py as the "Facts" section.
//
// A case gives one or more units and the facts expected from them, in order. Every fact
// produced must be expected; only the fields listed are checked.
//   unit:   a sentence string, { text, heading } (sentence under a heading), or
//           { row: [cells], headers: [column headers], title, scale } (a table row)
//   context: { pagePeriod: { text, value } } stands in for the page's dominant period
//   expect: [{ label, display, role, period (text or null), periodSource, confidence,
//              qualifiers, change (display of the linked change), linked (true), sources (count),
//              sentenceStarts (start of the kept record's sentence), metric, unit, company,
//              ticker, periodEnd, priorValue }]
//   context.page: { title, jsonld, meta, infobox } stands in for what extract.js reads from the page
//           (the units' texts stand in for the page's text)
(() => {
  const Q3 = { pagePeriod: { text: "Q3 2026", value: 2026 } };
  const cases = [
    // ---- Several figures in one sentence each get their own label ----
    {
      units: ["Revenue rose to $12.4B while net income fell to $2.1B in Q3 2026."],
      expect: [
        { label: "Revenue", display: "$12.4B", role: "level", period: "Q3 2026", periodSource: "sentence", confidence: "medium" },
        { label: "Net income", display: "$2.1B", role: "level", period: "Q3 2026", periodSource: "clause", confidence: "high" },
      ],
    },
    {
      units: ["Gross profit was $209.9 million and operating income was $84.0 million in Q3 2026."],
      expect: [
        { label: "Gross profit", display: "$209.9M", period: "Q3 2026", periodSource: "clause" },
        { label: "Operating income", display: "$84.0M", period: "Q3 2026", periodSource: "clause", confidence: "high" },
      ],
    },
    {
      units: ["Net income for Q3 2026 was $61.3 million, compared with $47.9 million in Q3 2025."],
      expect: [
        { label: "Net income", display: "$61.3M", period: "Q3 2026", periodSource: "clause", confidence: "high" },
        { label: "Net income", display: "$47.9M", period: "Q3 2025", periodSource: "clause", confidence: "high" },
      ],
    },
    {
      units: ["Free cash flow of $55.8 million; cash and equivalents of $310.2 million at quarter end."],
      context: Q3,
      expect: [
        { label: "Free cash flow", display: "$55.8M", period: "Q3 2026", periodSource: "page", confidence: "low" },
        { label: "Cash", display: "$310.2M", period: "Q3 2026", periodSource: "page", confidence: "low" },
      ],
    },
    {
      units: ["Operating income of $84.0 million, an operating margin of 17.4%."],
      expect: [
        { label: "Operating income", display: "$84.0M", role: "level" },
        { label: "Operating margin", display: "17.4%", role: "level" },
      ],
    },

    // ---- Qualifiers and segments ----
    {
      units: ["For the quarter, GAAP and non-GAAP gross margins were 72.4% and 72.7%, respectively."],
      expect: [
        { label: "GAAP gross margin", display: "72.4%", qualifiers: ["GAAP"] },
        { label: "Non-GAAP gross margin", display: "72.7%", qualifiers: ["non-GAAP"] },
      ],
    },
    {
      units: ["Second-quarter Gaming revenue was $4.3 billion, up 14% from the previous quarter."],
      expect: [
        { label: "Gaming revenue", display: "$4.3B", role: "level", qualifiers: ["Gaming"], change: "14%" },
        { label: "Gaming revenue", display: "14%", role: "change", linked: true },
      ],
    },
    {
      units: ["NVIDIA’s Blackwell Data Center revenue grew 17% sequentially."],
      expect: [{ label: "Blackwell Data Center revenue", display: "17%", role: "change", period: null }],
    },
    {
      units: [{ text: "Second-quarter revenue was $601 million, up 18% from the previous quarter.", heading: "Professional Visualization" }],
      expect: [
        { label: "Professional Visualization revenue", display: "$601M", change: "18%" },
        { label: "Professional Visualization revenue", display: "18%", role: "change", linked: true },
      ],
    },
    {
      // A section heading isn't a segment name.
      units: [{ text: "Revenue was $5.1 billion.", heading: "Highlights" }],
      expect: [{ label: "Revenue", display: "$5.1B", qualifiers: [] }],
    },
    { units: ["Adjusted EPS was $2.15."], expect: [{ label: "Adjusted EPS", display: "$2.15", qualifiers: ["adjusted"] }] },
    { units: ["Diluted earnings per share were $1.27."], expect: [{ label: "Diluted EPS", display: "$1.27", qualifiers: ["diluted"] }] },
    {
      units: ["The Outdoor Living segment generated revenue of $331.4 million, up 11.8%, while the newer Garden Water segment grew 19.7% to $151.2 million."],
      expect: [
        { label: "Outdoor Living revenue", display: "$331.4M", role: "level", change: "11.8%" },
        { label: "Outdoor Living revenue", display: "11.8%", role: "change", linked: true },
        { label: "Garden Water revenue", display: "19.7%", role: "change", linked: true },
        { label: "Garden Water revenue", display: "$151.2M", role: "level", change: "19.7%", confidence: "medium" },
      ],
    },

    // ---- GAAP vs non-GAAP tables ----
    {
      units: [{ row: ["Net income", "$26,422", "$18,775"], headers: [null, "Q2 FY26", "Q1 FY26"], title: "GAAP", scale: "million" }],
      expect: [
        { label: "GAAP net income", display: "$26.4B", period: "Q2 FY26", periodSource: "table", confidence: "medium" },
        { label: "GAAP net income", display: "$18.8B", period: "Q1 FY26", periodSource: "table" },
      ],
    },
    {
      // Same value in the GAAP and non-GAAP tables: never merged.
      units: [
        { row: ["Revenue", "$46,743"], headers: [null, "Q2 FY26"], title: "GAAP", scale: "million" },
        { row: ["Revenue", "$46,743"], headers: [null, "Q2 FY26"], title: "Non-GAAP", scale: "million" },
      ],
      expect: [
        { label: "GAAP revenue", display: "$46.7B", qualifiers: ["GAAP"], sources: 1 },
        { label: "Non-GAAP revenue", display: "$46.7B", qualifiers: ["non-GAAP"], sources: 1 },
      ],
    },
    {
      units: [{ row: ["EBITDA", "$1,234"], headers: [null, "FY2025"], title: "Adjusted", scale: "million" }],
      expect: [{ label: "Adjusted EBITDA", display: "$1.2B", period: "FY2025", qualifiers: ["adjusted"] }],
    },
    {
      // "except per share": per-share rows aren't scaled by "in millions".
      units: [{ row: ["Diluted earnings per share", "$1.08", "$0.76"], headers: [null, "Q2 FY26", "Q1 FY26"], title: "GAAP", scale: "million" }],
      expect: [
        { label: "GAAP diluted EPS", display: "$1.08", period: "Q2 FY26" },
        { label: "GAAP diluted EPS", display: "$0.76", period: "Q1 FY26" },
      ],
    },

    // ---- Ranges ----
    {
      units: ["Revenue is expected to be between $1.86 billion and $1.88 billion."],
      expect: [{ label: "Guidance: Revenue", display: "$1.86B–$1.88B", role: "guidance" }],
    },
    {
      units: ["The company expects gross margin of 42% to 44% for the fourth quarter."],
      expect: [{ label: "Guidance: Gross margin", display: "42%–44%", role: "guidance", period: "fourth quarter", periodSource: "clause" }],
    },

    // ---- Guidance ----
    {
      units: ["For the fourth quarter of 2026, Lilypad expects revenue between $505 million and $525 million and diluted EPS between $1.30 and $1.38."],
      expect: [
        { label: "Guidance: Revenue", display: "$505M–$525M", role: "guidance", period: "fourth quarter of 2026", periodSource: "clause", labelConfidence: "medium", periodConfidence: "high", confidence: "medium", showOnCard: true },
        { label: "Guidance: Diluted EPS", display: "$1.30–$1.38", role: "guidance", period: "fourth quarter of 2026" },
      ],
    },
    {
      units: ["Revenue is expected to be $54.0 billion, plus or minus 2%."],
      expect: [
        { label: "Guidance: Revenue", display: "$54.0B ±2%", role: "guidance" },
      ],
    },
    {
      units: ["The company is raising its full-year 2026 revenue guidance to $1.86 billion."],
      expect: [{ label: "Guidance: Revenue", display: "$1.86B", role: "guidance", period: "full-year 2026", periodSource: "clause" }],
    },
    {
      // Guidance never takes the page's (backward-looking) period.
      units: ["The company expects revenue of about $9 billion."],
      context: Q3,
      expect: [{ label: "Guidance: Revenue", display: "$9B", period: null }],
    },

    // ---- Estimates ----
    {
      units: ["Diluted EPS was $3.05, beating the $2.98 consensus."],
      expect: [
        { label: "Diluted EPS", display: "$3.05", role: "level" },
        { label: "Diluted EPS", display: "$2.98", role: "estimate" },
      ],
    },
    { units: ["Analysts expected revenue of $10.2 billion."], expect: [{ label: "Revenue", display: "$10.2B", role: "estimate" }] },
    {
      units: ["EPS of $1.42 beat the consensus estimate of $1.35."],
      expect: [
        { label: "EPS", display: "$1.42", role: "level" },
        { label: "EPS", display: "$1.35", role: "estimate" },
      ],
    },

    // ---- Changes linked to levels ----
    {
      units: ["Revenue rose 14.2% to $482.6 million."],
      expect: [
        { label: "Revenue", display: "14.2%", role: "change", linked: true },
        { label: "Revenue", display: "$482.6M", role: "level", change: "14.2%" },
      ],
    },
    {
      units: ["Gross margin expanded 180 basis points to 43.5%."],
      expect: [
        { label: "Gross margin", display: "180 bps", role: "change", linked: true },
        { label: "Gross margin", display: "43.5%", role: "level", change: "180 bps" },
      ],
    },
    {
      units: ["Operating expenses increased by $3 million to $45 million."],
      expect: [
        { label: "Operating expenses", display: "$3M", role: "change", linked: true },
        { label: "Operating expenses", display: "$45M", role: "level", change: "$3M" },
      ],
    },
    {
      units: ["The dividend was raised 4% to $0.26 per share."],
      expect: [
        { label: "Dividend", display: "4%", role: "change", linked: true },
        { label: "Dividend", display: "$0.26", role: "level", change: "4%" },
      ],
    },
    {
      units: [{ row: ["Revenue", "$482.6", "$422.6", "+14.2%"], headers: [null, "Q3 2026", "Q3 2025", "Change"], scale: "million" }],
      expect: [
        { label: "Revenue", display: "$482.6M", period: "Q3 2026", periodSource: "table", change: "+14.2%" },
        { label: "Revenue", display: "$422.6M", period: "Q3 2025" },
        { label: "Revenue", display: "+14.2%", role: "change", linked: true, period: null },
      ],
    },
    {
      // A change about a different metric isn't linked.
      units: ["Revenue was $5 billion and operating income rose 12%."],
      expect: [
        { label: "Revenue", display: "$5B", role: "level" },
        { label: "Operating income", display: "12%", role: "change" },
      ],
    },

    // ---- Period sources ----
    {
      units: ["In Q3 2026, revenue was $5 billion, and net income was $1 billion."],
      expect: [
        { label: "Revenue", display: "$5B", period: "Q3 2026", periodSource: "clause", confidence: "high" },
        { label: "Net income", display: "$1B", period: "Q3 2026", periodSource: "sentence", confidence: "medium" },
      ],
    },
    { units: ["Revenue rose to $482.6 million."], context: Q3, expect: [{ label: "Revenue", period: "Q3 2026", periodSource: "page", confidence: "low" }] },
    { units: ["Revenue was $5 billion."], expect: [{ label: "Revenue", period: null, periodSource: null, periodConfidence: null, labelConfidence: "high", confidence: "high", periodInferred: false }] },
    {
      // A period in the figure's own cell beats the column header.
      units: [{ row: ["Revenue", "US$215.9 billion (FY26)"], headers: [] }],
      expect: [{ label: "Revenue", display: "$215.9B", period: "FY26", periodSource: "clause", confidence: "high" }],
    },
    {
      // A real period is preferred over a date in the same clause.
      units: ["NVIDIA reported revenue for the second quarter ended July 27, 2025, of $46.7 billion."],
      expect: [{ label: "Revenue", display: "$46.7B", period: "second quarter", periodSource: "clause" }],
    },

    // ---- Fallback labels are low confidence ----
    { units: ["The figure came in at $5 billion."], expect: [{ display: "$5B", confidence: "low" }] },
    { units: ["The stock trades at 25 times forward earnings."], expect: [{ display: "25x", role: "level", confidence: "low" }] },

    // ---- Junk is never a fact ----
    { units: ["Call (555) 014-7781 about the $2 million fund."], expect: [{ display: "$2M" }] },
    { units: ["© 2025 Apple Inc. All rights reserved."], expect: [] },
    // (Headcount is an operational figure since step 19b part 2; "12 countries" isn't.)
    { units: ["The company has 4,000 employees in 12 countries."], expect: [{ label: "Employees", display: "4,000", unit: "count", card: true }] },

    // ---- Fixes found on real pages ----
    {
      // "35% quarter-over-quarter" is a change, and both changes link to the level.
      units: ["GAAP net income rose 94% year-over-year and 35% quarter-over-quarter to approximately $43 billion."],
      expect: [
        { label: "GAAP net income", display: "94%", role: "change", linked: true },
        { label: "GAAP net income", display: "35%", role: "change", linked: true },
        { label: "GAAP net income", display: "$43B", role: "level", change: "94%" },
      ],
    },
    {
      // "above consensus estimates" describes the 83%, it doesn't make the 24% an estimate.
      units: ["According to FactSet, 83% of S&P 500 companies are reporting earnings above consensus estimates, with 24% having released results."],
      expect: [{ display: "83%", role: "level" }, { display: "24%", role: "level" }],
    },
    {
      units: ["The blended growth rate for the quarter is 29.5% year-over-year, slightly above the 29.2% expectation."],
      expect: [{ display: "29.5%", role: "change" }, { display: "29.2%", role: "estimate" }],
    },
    {
      // A section heading in sentence case isn't a segment name.
      units: [{ text: "Its revenue rose 2% to $83 billion.", heading: "Criticism and controversies" }],
      expect: [
        { label: "Revenue", display: "2%", role: "change", qualifiers: [] },
        { label: "Revenue", display: "$83B", role: "level", qualifiers: [] },
      ],
    },
    {
      units: ["Annual sales increased from $775,000 to $118 million, a growth rate of 533%."],
      expect: [
        { label: "Revenue", display: "$775,000", role: "level" },
        { label: "Revenue", display: "$118M", role: "level" },
        { label: "Revenue", display: "533%", role: "change", linked: true },
      ],
    },

    {
      units: ["Revenue was lower than in 2021, where the increase was at 36%."],
      expect: [{ label: "Revenue", display: "36%", role: "change" }],
    },

    // ---- List-intro and heading periods ----
    {
      // Nvidia's outlook bullets: the period is in the line that introduces the list.
      units: [{ text: "Revenue is expected to be $54.0 billion, plus or minus 2%.", listIntro: "NVIDIA's outlook for the third quarter of fiscal 2026 is as follows:" }],
      expect: [
        { label: "Guidance: Revenue", display: "$54.0B ±2%", role: "guidance", period: "third quarter of fiscal 2026", periodSource: "listIntro", periodConfidence: "medium", showOnCard: true },
      ],
    },
    {
      // The list intro comes before the heading.
      units: [{ text: "Gross margin of 72.5%.", listIntro: "For the fourth quarter of 2026:", heading: "Q3 2026 Results" }],
      expect: [{ label: "Gross margin", display: "72.5%", period: "fourth quarter of 2026", periodSource: "listIntro" }],
    },
    {
      units: [{ text: "Revenue was $41.1 billion, up 5% from the previous quarter.", heading: "Fiscal 2026 Highlights" }],
      expect: [
        { label: "Revenue", display: "$41.1B", period: "Fiscal 2026", periodSource: "heading", periodConfidence: "medium", qualifiers: [] },
        { label: "Revenue", display: "5%", role: "change", periodSource: "heading" },
      ],
    },
    {
      // A release's title is a heading until the first real heading.
      units: [{ text: "Revenue rose to $482.6 million, up 14.2% year over year.", pageTitle: "Lilypad Holdings Reports Third Quarter 2026 Results" }],
      context: { pagePeriod: { text: "Q3 2026", value: null } },
      expect: [
        { label: "Revenue", display: "$482.6M", period: "Third Quarter 2026", periodSource: "heading", periodInferred: false, showOnCard: true, qualifiers: [] },
        { display: "14.2%", role: "change", linked: true, showOnCard: false },
      ],
    },
    {
      // A heading period applies to table rows with no period in their column headers.
      units: [{ row: ["Revenue", "$1,204"], headers: ["", "Amount"], heading: "Fiscal 2025 Results" }],
      expect: [{ label: "Revenue", period: "Fiscal 2025", periodSource: "heading", labelConfidence: "high", periodConfidence: "medium" }],
    },
    {
      // Guidance never takes the page's period; a level in the same run does.
      units: ["Revenue is expected to be about $54 billion.", "Net income was $26.4 billion."],
      context: { pagePeriod: { text: "Q2 FY26", value: null } },
      expect: [
        { label: "Guidance: Revenue", role: "guidance", period: null, periodSource: null, periodInferred: false, showOnCard: true },
        { label: "Net income", period: "Q2 FY26", periodSource: "page", periodConfidence: "low", periodInferred: true, confidence: "low", labelConfidence: "high", showOnCard: true },
      ],
    },

    {
      // Change columns in a table don't take the heading's period.
      units: [{ row: ["Net income", "$61.3", "+28.0%"], headers: ["", "Amount", "Change"], heading: "Fiscal 2025 Results" }],
      expect: [
        { label: "Net income", period: "Fiscal 2025", periodSource: "heading" },
        { role: "change", period: null, periodSource: null },
      ],
    },
    {
      units: ["Meta Platforms META earnings came in at $9.9 billion."],
      expect: [{ label: "Meta Platforms earnings", display: "$9.9B" }],
    },

    // ---- Split confidence ----
    {
      // Qualifiers make the label medium; a period elsewhere in the sentence is medium.
      units: ["In the third quarter, GAAP net income was $26.4 billion; operating income was $2 billion."],
      expect: [
        { label: "GAAP net income", labelConfidence: "medium", periodSource: "clause", periodConfidence: "high", confidence: "medium" },
        { label: "Operating income", labelConfidence: "high", periodSource: "sentence", periodConfidence: "medium", confidence: "medium" },
      ],
    },
    {
      units: [{ text: "Second-quarter revenue was $41.1 billion.", heading: "Data Center" }],
      expect: [{ label: "Data Center revenue", labelConfidence: "medium", periodConfidence: "high", showOnCard: true }],
    },
    {
      // A term borrowed from an earlier clause is medium.
      units: ["Revenue was flat in the quarter, while it reached $5 billion for the year."],
      expect: [{ label: "Revenue", display: "$5B", labelConfidence: "medium" }],
    },

    // ---- Card eligibility ----
    {
      // A snippet label stays off the card even with a good period.
      units: ["In 2020, Nvidia agreed to buy Arm from SoftBank Group for $40 billion."],
      expect: [{ display: "$40B", labelConfidence: "low", periodConfidence: "high", confidence: "low", showOnCard: false }],
    },
    {
      // A change with no level to link to gets its own row.
      units: ["Operating income rose 12% in the third quarter."],
      expect: [{ label: "Operating income", role: "change", linked: false, showOnCard: true }],
    },
    {
      // Estimates aren't card rows.
      units: ["Analysts expected revenue of $10.2 billion."],
      expect: [{ display: "$10.2B", role: "estimate", showOnCard: false }],
    },
    {
      // Linked changes sit with their level, in tables too.
      units: [{ row: ["Net income", "$61.3", "$47.9", "+28.0%"], headers: ["", "Q3 2026", "Q3 2025", "Change"], scale: "million" }],
      expect: [
        { label: "Net income", display: "$61.3M", showOnCard: true, prior: "$47.9M in Q3 2025" },
        { label: "Net income", display: "$47.9M", showOnCard: false, priorPeriod: true },
        { label: "Net income", display: "+28.0%", role: "change", linked: true, showOnCard: false },
      ],
    },

    // ---- Direction: change columns ----
    {
      units: [{ row: ["Revenue", "$482.6", "$422.6", "+14.2%"], headers: ["", "Q3 2026", "Q3 2025", "Change"], scale: "million" }],
      expect: [
        { display: "$482.6M", direction: "up", directionSource: "tableColumns", sentiment: "good", changeDirection: "up" },
        { display: "$422.6M", direction: null, sentiment: null },
        { display: "+14.2%", role: "change", direction: "up", directionSource: "changeColumn", sentiment: "good" },
      ],
    },
    {
      // A bracketed change is a fall; lower operating expenses are good.
      units: [{ row: ["Operating expenses", "$45.0", "$48.0", "(6.3)%"], headers: ["", "Q3 2026", "Q3 2025", "Change"], scale: "million" }],
      expect: [
        { label: "Operating expenses", direction: "down", sentiment: "good" },
        { direction: null },
        { role: "change", direction: "down", directionSource: "changeColumn", sentiment: "good" },
      ],
    },
    {
      units: [{ row: ["Net income", "$10.0", "$10.3", "-3%"], headers: ["", "Q3 2026", "Q3 2025", "Y/Y"], scale: "million" }],
      expect: [{ direction: "down", sentiment: "bad" }, { direction: null }, { role: "change", direction: "down", directionSource: "changeColumn" }],
    },
    {
      units: [{ row: ["Gross margin", "42%", "42%", "0%"], headers: ["", "Q3 2026", "Q3 2025", "Change"] }],
      expect: [{ direction: "flat", sentiment: "neutral" }, { direction: null }, { role: "change", direction: "flat", directionSource: "changeColumn", sentiment: "neutral" }],
    },
    {
      // An unsigned change column doesn't say which way; the period columns do.
      units: [{ row: ["Revenue", "$46,743", "$30,040", "56%"], headers: ["", "Q2 FY26", "Q2 FY25", "Y/Y"], scale: "million" }],
      expect: [
        { display: "$46.7B", direction: "up", directionSource: "tableColumns", sentiment: "good" },
        { direction: null },
        { role: "change", direction: null, sentiment: null },
      ],
    },

    // ---- Direction: unsigned change columns (step 12) ----
    {
      // Falls are shown in brackets on this page and the columns agree: unsigned means up.
      units: [{ row: ["GAAP net income", "$26,422", "$18,775", "$16,599", "41%", "59%"], headers: ["", "Q2 FY26", "Q1 FY26", "Q2 FY25", "Q/Q", "Y/Y"], scale: "million" }],
      context: { negativesShown: true },
      expect: [
        { direction: "up", directionSource: "tableColumns" },
        { direction: null },
        { direction: null },
        { display: "41%", role: "change", direction: "up", directionSource: "changeColumn", sentiment: "good" },
        { display: "59%", role: "change", direction: "up", directionSource: "changeColumn" },
      ],
    },
    {
      // A bracketed fall in another row of the run counts as the page showing its falls.
      units: [
        { row: ["Operating expenses", "$4,000", "$4,100", "(2)%"], headers: ["", "Q2 FY26", "Q2 FY25", "Y/Y"], scale: "million" },
        { row: ["Revenue", "$46,743", "$30,040", "56%"], headers: ["", "Q2 FY26", "Q2 FY25", "Y/Y"], scale: "million" },
      ],
      expect: [
        { direction: "down" },
        { direction: null },
        { role: "change", direction: "down" },
        { display: "$46.7B", direction: "up" },
        { direction: null },
        { display: "56%", role: "change", direction: "up", directionSource: "changeColumn" },
      ],
    },
    {
      // No sign of how falls are written: unsigned stays unknown.
      units: [{ row: ["Revenue", "$46,743", "$30,040", "56%"], headers: ["", "Q2 FY26", "Q2 FY25", "Y/Y"], scale: "million" }],
      context: { negativesShown: false },
      expect: [{ direction: "up" }, { direction: null }, { role: "change", direction: null }],
    },
    {
      // The Q/Q column compares with last quarter, which was higher: no direction.
      units: [{ row: ["Revenue", "$100", "$110", "$90", "9%", "11%"], headers: ["", "Q2 FY26", "Q1 FY26", "Q2 FY25", "Q/Q", "Y/Y"], scale: "million" }],
      context: { negativesShown: true },
      expect: [
        { direction: "up" },
        { direction: null },
        { direction: null },
        { display: "9%", role: "change", direction: null },
        { display: "11%", role: "change", direction: "up", directionSource: "changeColumn" },
      ],
    },

    {
      // Nvidia-style falls: "(2.7) pts", and "(62" with its bracket closed in the next cell.
      units: [
        { row: ["Gross margin", "72.4%", "75.1%", "(2.7) pts"], headers: ["", "Q2 FY26", "Q2 FY25", "Y/Y"] },
        { row: ["Revenue", "$46,743", "$30,040", "56%"], headers: ["", "Q2 FY26", "Q2 FY25", "Y/Y"], scale: "million" },
      ],
      expect: [{ direction: "down" }, { direction: null }, {}, { direction: "up" }, { direction: null }, { display: "56%", direction: "up", directionSource: "changeColumn" }],
    },
    {
      // A footnote marker "(1)" isn't a fall.
      units: [
        { row: ["Other items", "(1)", "$5", "$4"], headers: ["", "Note", "Q2 FY26", "Q2 FY25"], scale: "million" },
        { row: ["Revenue", "$46,743", "$30,040", "56%"], headers: ["", "Q2 FY26", "Q2 FY25", "Y/Y"], scale: "million" },
      ],
      expect: [{}, {}, { display: "$46.7B", direction: "up" }, { direction: null }, { display: "56%", direction: null }],
    },

    // ---- Direction: "up from" / "down from" (step 12) ----
    {
      units: ["Revenue was $5.2 billion, up from $4.8 billion."],
      expect: [
        { display: "$5.2B", direction: "up", directionSource: "fromTo", sentiment: "good" },
        { display: "$4.8B", direction: null },
      ],
    },
    {
      units: ["Operating expenses were $3.1 billion, down from $3.5 billion."],
      expect: [{ display: "$3.1B", direction: "down", directionSource: "fromTo", sentiment: "good" }, { display: "$3.5B", direction: null }],
    },
    {
      // The values contradict the words: no direction.
      units: ["Revenue was $4.5 billion, up from $4.8 billion."],
      expect: [{ display: "$4.5B", direction: null, sentiment: null }, { display: "$4.8B", direction: null }],
    },

    // ---- Prior-period columns (step 12 tweaks) ----
    {
      // Earlier columns stay off the card; the current figure carries the year-ago one.
      units: [{ row: ["GAAP net income", "$26,422", "$18,775", "$16,599"], headers: ["", "Q2 FY26", "Q1 FY26", "Q2 FY25"], scale: "million" }],
      expect: [
        { display: "$26.4B", showOnCard: true, priorPeriod: false, prior: "$16.6B in Q2 FY25" },
        { display: "$18.8B", showOnCard: false, priorPeriod: true, prior: null },
        { display: "$16.6B", showOnCard: false, priorPeriod: true },
      ],
    },
    {
      // No year-ago column: the previous quarter is the comparison.
      units: [{ row: ["Revenue", "$46,743", "$44,062"], headers: ["", "Q2 FY26", "Q1 FY26"], scale: "million" }],
      expect: [{ prior: "$44.1B in Q1 FY26", direction: "up" }, { priorPeriod: true, showOnCard: false }],
    },
    {
      // Headers that aren't comparable periods: no prior columns.
      units: [{ row: ["Revenue", "$10.0", "$30.0"], headers: ["", "Three months ended Sept. 30, 2026", "Nine months ended Sept. 30, 2025"], scale: "million" }],
      expect: [{ priorPeriod: false, prior: null, showOnCard: true }, { priorPeriod: false, showOnCard: true }],
    },

    // ---- Direction: period columns ----
    {
      // Current quarter against the same quarter a year earlier.
      units: [{ row: ["GAAP net income", "$26,422", "$18,775", "$16,599"], headers: ["", "Q2 FY26", "Q1 FY26", "Q2 FY25"], scale: "million" }],
      expect: [{ direction: "up", directionSource: "tableColumns" }, { direction: null }, { direction: null }],
    },
    {
      // Year-over-year wins over sequential when they disagree.
      units: [{ row: ["Revenue", "$100", "$110", "$90"], headers: ["", "Q2 FY26", "Q1 FY26", "Q2 FY25"], scale: "million" }],
      expect: [{ direction: "up", directionSource: "tableColumns" }, { direction: null }, { direction: null }],
    },
    {
      // The current column needn't come first.
      units: [{ row: ["Revenue", "$10.0", "$12.0"], headers: ["", "Q3 2025", "Q3 2026"], scale: "million" }],
      expect: [{ direction: null }, { direction: "up", directionSource: "tableColumns" }],
    },
    {
      // Three months against nine months aren't comparable.
      units: [{ row: ["Revenue", "$10.0", "$30.0"], headers: ["", "Three months ended Sept. 30, 2026", "Nine months ended Sept. 30, 2025"], scale: "million" }],
      expect: [{ direction: null }, { direction: null }],
    },
    {
      units: [{ row: ["Revenue", "$10.0", "$12.0"], headers: ["", "Actual", "Budget"], scale: "million" }],
      expect: [{ direction: null }, { direction: null }],
    },

    // ---- Direction: signs ----
    {
      units: ["Revenue growth was +12.5% in the quarter."],
      expect: [{ label: "Revenue", role: "change", direction: "up", directionSource: "sign", sentiment: "good" }],
    },
    {
      units: ["Operating margin changed by -3.1% year over year."],
      expect: [{ label: "Operating margin", role: "change", direction: "down", directionSource: "sign", sentiment: "bad" }],
    },

    {
      // The level shows a percentage change over an amount.
      units: ["Revenue was a record $68.1 billion, exceeding guidance by approximately $3 billion, up 20% from the previous quarter."],
      expect: [
        { display: "$68.1B", change: "20%" },
        { display: "$3B", linked: true },
        { display: "20%", linked: true },
      ],
    },

    // ---- Direction: change words ----
    {
      units: ["Revenue rose to $482.6 million, up 14.2% year over year."],
      expect: [
        { display: "$482.6M", direction: "up", directionSource: "verb", sentiment: "good", changeDirection: "up" },
        { display: "14.2%", direction: "up", directionSource: "verb" },
      ],
    },
    {
      // The level takes its linked change's direction.
      units: ["Net income fell 8% to $12 million."],
      expect: [
        { display: "8%", role: "change", direction: "down", directionSource: "verb", sentiment: "bad" },
        { display: "$12M", role: "level", direction: "down", directionSource: "verb", sentiment: "bad" },
      ],
    },
    { units: ["Gross margin was unchanged at 42%."], expect: [{ direction: "flat", directionSource: "verb", sentiment: "neutral" }] },
    {
      // A change word right after the figure.
      units: ["Revenue was $41.1 billion, up 5% from the previous quarter."],
      expect: [{ display: "$41.1B", direction: "up", directionSource: "verb" }, { display: "5%", direction: "up" }],
    },
    { units: ["Sales slipped 2% in the quarter."], expect: [{ label: "Revenue", direction: "down", sentiment: "bad" }] },
    { units: ["Gaming revenue was a record $4.3 billion."], expect: [{ direction: "up", directionSource: "verb", sentiment: "good" }] },
    {
      // Rising costs are bad.
      units: ["Operating expenses rose 12% to $3.1 billion."],
      expect: [
        { label: "Operating expenses", role: "change", direction: "up", sentiment: "bad" },
        { label: "Operating expenses", role: "level", direction: "up", sentiment: "bad" },
      ],
    },
    { units: ["Debt increased to $5 billion."], expect: [{ label: "Debt", direction: "up", sentiment: "bad" }] },
    { units: ["Capital expenditure rose to $9.8 billion."], expect: [{ label: "Capital expenditure", direction: "up", sentiment: "neutral" }] },
    { units: ["The net loss rose to $40 million."], expect: [{ direction: "up", sentiment: "bad" }] },
    { units: ["The dividend held steady at $0.26 per share."], expect: [{ label: "Dividend", direction: "flat", sentiment: "neutral" }] },
    {
      units: ["S&P 500 earnings are on pace for 29.5% growth."],
      expect: [{ label: "Earnings", role: "change", direction: "up", directionSource: "verb", sentiment: "good" }],
    },
    { units: ["The S&P 500 fell 0.5%."], expect: [{ display: "0.5%", direction: "down", sentiment: null }] },

    // ---- Direction: negation and flipped meanings give none ----
    { units: ["Revenue did not rise, holding at $10 billion."], expect: [{ display: "$10B", direction: null, sentiment: null }] },
    { units: ["Net income failed to grow, coming in at $5 million."], expect: [{ display: "$5M", direction: null }] },
    { units: ["Gross margin is no longer increasing, at 40%."], expect: [{ display: "40%", direction: null }] },
    { units: ["The net loss narrowed to $12 million."], expect: [{ display: "$12M", direction: null, sentiment: null }] },
    { units: ["The decline eased to 2% in the quarter."], expect: [{ display: "2%", direction: null }] },
    { units: ["Revenue growth slowed to 3%."], expect: [{ display: "3%", direction: null }] },

    // ---- Direction: from/to ----
    {
      units: ["Sales went from $422.6 million to $482.6 million."],
      expect: [
        { display: "$422.6M", direction: null },
        { display: "$482.6M", direction: "up", directionSource: "fromTo", sentiment: "good" },
      ],
    },
    {
      units: ["Operating income was $66.3 million, from $84.0 million a year earlier."],
      expect: [
        { display: "$66.3M", direction: "down", directionSource: "fromTo", sentiment: "bad" },
        { display: "$84.0M", direction: null },
      ],
    },
    {
      // The earlier value isn't linked to the change.
      units: ["Revenue of $482.6 million, up 14.2% from $422.6 million."],
      expect: [
        { display: "$482.6M", direction: "up", change: "14.2%", changeDirection: "up" },
        { display: "14.2%", role: "change", direction: "up", linked: true },
        { display: "$422.6M", direction: null, change: null },
      ],
    },

    // ---- Direction must stay null ----
    { units: ["Revenue was $5 billion."], expect: [{ direction: null, directionSource: null, sentiment: null }] },
    { units: ["The board approved buybacks of up to $5 billion."], expect: [{ display: "$5B", direction: null }] },
    { units: ["The company held $5 billion at the end of the quarter."], expect: [{ display: "$5B", direction: null }] },

    // ---- Against estimates ----
    {
      units: ["EPS of $1.85 beat consensus estimates."],
      expect: [{ label: "EPS", display: "$1.85", vsEstimate: "above", sentiment: "good", direction: "up" }],
    },
    {
      units: ["Revenue of $10.1 billion missed analyst estimates."],
      expect: [{ label: "Revenue", vsEstimate: "below", sentiment: "bad" }],
    },
    {
      // A surprise against estimates is an estimate, not the level of revenue.
      units: ["Revenue came in 5.9% above estimates."],
      expect: [{ label: "Revenue vs estimates", role: "estimate", vsEstimate: "above", sentiment: "good", direction: null, showOnCard: false }],
    },
    {
      units: ["Revenue for the companies that have reported is 5.9% above estimates, and the blended revenue growth rate stands at 6.4%."],
      expect: [
        { label: "Revenue vs estimates", display: "5.9%", role: "estimate", vsEstimate: "above", showOnCard: false },
        { label: "Revenue", display: "6.4%", showOnCard: true },
      ],
    },
    {
      units: ["Diluted EPS came in $0.12 short of consensus."],
      expect: [{ label: "Diluted EPS vs estimates", display: "$0.12", role: "estimate", vsEstimate: "below", sentiment: "bad" }],
    },
    {
      // A level that beat estimates stays a level.
      units: ["EPS of $1.85 beat consensus estimates."],
      expect: [{ label: "EPS", role: "level", vsEstimate: "above" }],
    },
    {
      // Costs below consensus are good.
      units: ["Operating expenses of $3 billion came in below consensus."],
      expect: [{ label: "Operating expenses", vsEstimate: "below", sentiment: "good" }],
    },

    {
      // The estimate words describe something else.
      units: ["According to FactSet, 83% of S&P 500 companies are reporting earnings above consensus estimates, with 24% having released results."],
      expect: [
        { display: "83%", label: "of S&P 500 companies are", labelConfidence: "low", showOnCard: false },
        { display: "24%", label: "having released results", labelConfidence: "low", vsEstimate: null, showOnCard: false },
      ],
    },
    {
      units: ["Meta Platforms (META) earnings came in below estimates, driven largely by a $9.89 billion charge."],
      expect: [{ display: "$9.89B", vsEstimate: null }],
    },
    {
      units: ["Revenue beat forecasts with $10.2 billion in sales."],
      expect: [{ display: "$10.2B", vsEstimate: "above", sentiment: "good" }],
    },
    {
      // A stock move isn't revenue, and isn't against estimates: it's a share move (step 22).
      units: ["The second-quarter revenue forecast fell short of market estimates, yet the company's stock rose 5%."],
      expect: [{ display: "5%", label: "Shares", vsEstimate: null, direction: "up" }],
    },
    {
      units: ["Our results capped off a record fiscal year, with revenue reaching $416 billion."],
      expect: [{ display: "$416B", direction: null }],
    },
    {
      units: ["TSMC reported a 35.1% year-on-year revenue increase for the quarter."],
      expect: [{ display: "35.1%", direction: "up", directionSource: "verb" }],
    },

    // ---- Shares of a group of companies (step 12) ----
    { units: ["So far, 78% of companies have beaten earnings estimates."], expect: [{ display: "78%", labelConfidence: "low", showOnCard: false }] },
    {
      // A real metric percentage in the same sentence keeps its label.
      units: ["Revenue grew 12% in the quarter, and 70% of companies beat estimates."],
      expect: [
        { label: "Revenue", display: "12%", labelConfidence: "high", direction: "up" },
        { display: "70%", label: "of companies beat estimates", labelConfidence: "low" },
      ],
    },
    {
      units: ["The blended earnings growth rate is 29.5%, with 24% of companies having reported."],
      expect: [
        { label: "Earnings", display: "29.5%", labelConfidence: "high" },
        { display: "24%", labelConfidence: "low", showOnCard: false },
      ],
    },
    {
      // An average beside a share of companies is a share too.
      units: ["So far, 83% of them have beaten analyst estimates for earnings per share, above the five-year average of 78%."],
      expect: [{ display: "83%", labelConfidence: "low" }, { display: "78%", label: "above the five-year average of", labelConfidence: "low", showOnCard: false }],
    },
    {
      // "of" a metric isn't a group.
      units: ["Gross margin was 42% of revenue."],
      expect: [{ label: "Gross margin", display: "42%", labelConfidence: "high" }],
    },

    // ---- Guidance tolerance ----
    {
      units: ["Gross margin is expected to be 73.5%, plus or minus 50 basis points."],
      expect: [{ label: "Guidance: Gross margin", display: "73.5% ±50 bps", tolerance: "±50 bps" }],
    },
    {
      units: ["GAAP and non-GAAP gross margins are expected to be 73.3% and 73.5%, respectively, plus or minus 50 basis points."],
      expect: [
        { label: "Guidance: GAAP gross margin", display: "73.3% ±50 bps" },
        { label: "Guidance: Non-GAAP gross margin", display: "73.5% ±50 bps" },
      ],
    },
    { units: ["Revenue is expected to be $2.0 billion ±2%."], expect: [{ display: "$2.0B ±2%", tolerance: "±2%" }] },
    { units: ["Revenue is expected to be $2.0 billion, +/- 2%."], expect: [{ display: "$2.0B ±2%", tolerance: "±2%" }] },
    {
      // Only guidance has a tolerance.
      units: ["Revenue was $5 billion, plus or minus 2% for currency."],
      expect: [{ display: "$5B", tolerance: null }, { display: "2%" }],
    },

    // ---- Merging ----
    {
      // The same revenue in a sentence and the table: one fact, two sources; the table's
      // period (medium) beats the sentence's page-default period (low).
      units: ["Revenue rose to $482.6 million.", { row: ["Revenue", "$482.6"], headers: [null, "Q3 2026"], scale: "million" }],
      context: Q3,
      expect: [{ label: "Revenue", display: "$482.6M", sources: 2, confidence: "medium", periodSource: "table" }],
    },
    {
      // Different periods: not the same fact.
      units: [{ row: ["Revenue", "$482.6"], headers: [null, "Q3 2026"], scale: "million" }, "Revenue was $482.6 million in Q3 2025."],
      expect: [
        { label: "Revenue", period: "Q3 2026", sources: 1 },
        { label: "Revenue", period: "Q3 2025", sources: 1 },
      ],
    },
    {
      // Equal confidence: the prose record is kept, with both sources.
      units: ["In Q2 FY26, the company reported strong results, and revenue was $46.7 billion.", { row: ["Revenue", "$46,743"], headers: [null, "Q2 FY26"], scale: "million" }],
      expect: [{ label: "Revenue", display: "$46.7B", sources: 2, confidence: "medium", sentenceStarts: "In Q2 FY26" }],
    },
    // ---- Step 17: EBITDA, EBIT, debt, net debt, net cash and net margin are separate metrics ----
    {
      units: ["Adjusted EBITDA rose 12% to $1.2 billion in Q3 2026."],
      expect: [
        { label: "Adjusted EBITDA", display: "12%", role: "change", metric: "EBITDA", qualifiers: ["adjusted"], unit: "percent" },
        { label: "Adjusted EBITDA", display: "$1.2B", role: "level", metric: "EBITDA", qualifiers: ["adjusted"], unit: "money", direction: "up", sentiment: "good" },
      ],
    },
    {
      units: ["EBITDA was $4.1 billion and EBIT was $3.0 billion for the quarter."],
      context: Q3,
      expect: [
        { label: "EBITDA", display: "$4.1B", metric: "EBITDA" },
        { label: "EBIT", display: "$3.0B", metric: "EBIT" },
      ],
    },
    {
      // Never folded into operating income.
      units: ["Operating income was $2.2 billion, while EBITDA reached $2.9 billion."],
      context: Q3,
      expect: [
        { label: "Operating income", display: "$2.2B" },
        { label: "EBITDA", display: "$2.9B" },
      ],
    },
    {
      units: ["The company ended the quarter with net debt of $3.4 billion and total debt of $5.1 billion."],
      context: Q3,
      expect: [
        { label: "Net debt", display: "$3.4B", metric: "Net debt" },
        { label: "Debt", display: "$5.1B", metric: "Debt" },
      ],
    },
    {
      // Net debt falling is good.
      units: ["Net debt fell 8% to $3.4 billion in Q3 2026."],
      expect: [
        { label: "Net debt", display: "8%", role: "change" },
        { label: "Net debt", display: "$3.4B", direction: "down", sentiment: "good" },
      ],
    },
    {
      units: ["It had a net cash position of $1.6 billion at the end of Q3 2026."],
      expect: [{ label: "Net cash", display: "$1.6B", metric: "Net cash" }],
    },
    {
      units: ["Net margin of 18% compared with a gross margin of 41% in Q3 2026."],
      expect: [
        { label: "Net margin", display: "18%", metric: "Net margin", unit: "percent" },
        { label: "Gross margin", display: "41%" },
      ],
    },
    {
      units: ["Net profit margin widened to 12.5% in Q3 2026."],
      expect: [{ label: "Net margin", display: "12.5%" }],
    },
    {
      units: ["Net cash provided by operating activities was $15.4 billion in Q2 FY26."],
      expect: [{ label: "Operating cash flow", display: "$15.4B", metric: "Operating cash flow" }],
    },

    // ---- Step 17: export fields: the metric without qualifiers, unit, prior value ----
    {
      units: [{ row: ["Non-GAAP operating income", "$30,165", "$19,937"], headers: [null, "Q2 FY26", "Q2 FY25"], scale: "million" }],
      expect: [
        { label: "Non-GAAP operating income", display: "$30.2B", metric: "Operating income", qualifiers: ["non-GAAP"], unit: "money", priorValue: 19937000000 },
        { label: "Non-GAAP operating income", display: "$19.9B", priorPeriod: true },
      ],
    },
    {
      units: ["Diluted earnings per share were $1.27 in Q3 2026."],
      expect: [{ label: "Diluted EPS", metric: "EPS", unit: "per_share", qualifiers: ["diluted"] }],
    },

    // ---- Step 17: the page's company and ticker ----
    {
      // An exchange ticker in the text names the page's company; every fact inherits it.
      units: [
        "Lilypad Holdings, Inc. (NASDAQ: LILY) today announced results for Q3 2026.",
        "Revenue was $482.6 million in Q3 2026.",
      ],
      expect: [{ display: "$482.6M", company: "Lilypad Holdings, Inc.", ticker: "LILY" }],
    },
    {
      units: ["Shares of Coca-Cola (NYSE: KO) rose after revenue of $12.4 billion in Q3 2026."],
      expect: [{ display: "$12.4B", company: "Coca-Cola", ticker: "KO" }],
    },
    {
      units: ["BP p.l.c. (LSE: BP.) reported a profit of $2.6 billion in Q3 2026."],
      expect: [{ display: "$2.6B", company: "BP p.l.c.", ticker: "BP" }],
    },
    {
      // A ticker with no name before it takes the name from the title.
      units: ["Nasdaq: AAPL", "Revenue was $102.5 billion in Q4 2025."],
      context: { page: { title: "Apple Inc. | Investor Relations" } },
      expect: [{ display: "$102.5B", company: "Apple Inc.", ticker: "AAPL" }],
    },
    {
      // Several companies equally likely: both blank, not a guess.
      units: [
        "Alphabet (NASDAQ: GOOGL) and Microsoft (NASDAQ: MSFT) both report this week.",
        "Earnings for the S&P 500 are expected to grow 7% in Q3 2026.",
      ],
      expect: [{ display: "7%", company: null, ticker: null }],
    },
    {
      // A sentence naming its own company with a ticker takes that, over the page's.
      units: [
        "Alphabet (NASDAQ: GOOGL) leads the busiest week, ahead of Amazon (NASDAQ: AMZN).",
        "Meta Platforms (META) earnings are expected to be $9.89 billion in Q3 2026.",
        "Revenue for the group rose to $50 billion in Q3 2026.",
      ],
      expect: [
        { display: "$9.89B", company: "Meta Platforms", ticker: "META" },
        { display: "$50B", company: null, ticker: null },
      ],
    },
    {
      // Capitals in brackets that aren't tickers.
      units: ["Earnings per share (EPS) were $1.42 on a GAAP basis (GAAP) in Q3 2026."],
      expect: [{ display: "$1.42", company: null, ticker: null }],
    },
    {
      // Structured data: a company with a ticker symbol.
      units: ["Revenue was $46.7 billion in Q2 FY26."],
      context: { page: { jsonld: [{ "@context": "https://schema.org", "@graph": [{ "@type": "Corporation", name: "NVIDIA", tickerSymbol: "NASDAQ NVDA" }] }] } },
      expect: [{ display: "$46.7B", company: "NVIDIA", ticker: "NVDA" }],
    },
    {
      // Structured data: the one company an article is about (never its publisher).
      units: ["Revenue was $46.7 billion in Q2 FY26."],
      context: { page: { jsonld: [{ "@type": "NewsArticle", publisher: { "@type": "Organization", name: "Daily Wire" }, about: { "@type": "Organization", name: "NVIDIA" } }] } },
      expect: [{ display: "$46.7B", company: "NVIDIA", ticker: null }],
    },
    {
      units: ["Revenue was $46.7 billion in Q2 FY26."],
      context: { page: { jsonld: [{ "@type": "NewsArticle", about: [{ "@type": "Organization", name: "NVIDIA" }, { "@type": "Organization", name: "AMD" }] }] } },
      expect: [{ display: "$46.7B", company: null, ticker: null }],
    },
    {
      // The title: "<Company> reports ... results".
      units: ["Revenue was $102.5 billion in the fourth quarter."],
      context: { page: { title: "Apple reports fourth quarter results - Apple Newsroom" } },
      expect: [{ display: "$102.5B", company: "Apple", ticker: null }],
    },
    {
      // A publisher's headline names no company.
      units: ["Revenue was $102.5 billion in Q4 2025."],
      context: { page: { title: "The busiest week of earnings season | Forbes" } },
      expect: [{ display: "$102.5B", company: null, ticker: null }],
    },

    // ---- Step 17: a company infobox ("Traded as" on Wikipedia) ----
    {
      // The infobox's first ticker and its name; it isn't article text.
      units: ["Revenue was $130.5 billion in fiscal 2025."],
      context: { page: { title: "Nvidia - Wikipedia", infobox: { name: "Nvidia Corporation", tradedAs: "Nasdaq: NVDA Nasdaq-100 component DJIA component S&P 100 component" } } },
      expect: [{ display: "$130.5B", company: "Nvidia Corporation", ticker: "NVDA" }],
    },
    {
      // No name in the infobox: the title's.
      units: ["Revenue was $391 billion in fiscal 2024."],
      context: { page: { title: "Apple Inc. - Wikipedia", infobox: { name: null, tradedAs: "Nasdaq : AAPL" } } },
      expect: [{ display: "$391B", company: "Apple Inc.", ticker: "AAPL" }],
    },
    {
      // Several share classes: the first is the page's ticker.
      units: ["Revenue was $350 billion in 2024."],
      context: { page: { title: "Alphabet Inc. - Wikipedia", infobox: { name: "Alphabet Inc.", tradedAs: "Nasdaq: GOOGL (Class A) Nasdaq: GOOG (Class C)" } } },
      expect: [{ display: "$350B", company: "Alphabet Inc.", ticker: "GOOGL" }],
    },
    {
      // An infobox with no "Traded as" row (a private company) gives nothing on its own.
      units: ["Revenue was $5 billion in 2024."],
      context: { page: { title: "Mars Inc. - Wikipedia", infobox: { name: "Mars, Incorporated", tradedAs: null } } },
      expect: [{ display: "$5B", company: null, ticker: null }],
    },

    // ---- Step 17: a snippet label is not a metric ----
    {
      units: ["About 83% of S&P 500 companies have beaten estimates in Q3 2026."],
      expect: [{ display: "83%", labelConfidence: "low", metric: null }],
    },
    {
      units: ["Revenue was $5.2 billion in Q3 2026."],
      expect: [{ display: "$5.2B", labelConfidence: "high", metric: "Revenue" }],
    },

    // ---- Step 19b: earlier values in prose are the current figure's prior, never a row ----
    {
      units: ["Operating margin was 33.4% versus 32.0% in the prior year."],
      context: Q3,
      expect: [
        { display: "33.4%", priorOf: "32.0% in prior year", direction: "up", card: true },
        { display: "32.0%", priorPeriod: true, period: "prior year", card: false },
      ],
    },
    {
      units: ["Diluted earnings per share were $1.27, ahead of the $1.12 reported a year earlier."],
      context: Q3,
      expect: [
        { label: "Diluted EPS", display: "$1.27", priorOf: "$1.12 in a year earlier", direction: "up" },
        { display: "$1.12", priorPeriod: true, card: false },
      ],
    },
    {
      // A raised guidance figure: the old one is its prior, not a second guidance row.
      units: ["We are raising our FY 2026/27 capital expenditure guidance to c.£1.7bn (from c.£1.6bn)."],
      expect: [
        { label: "Guidance: Capital expenditure", display: "£1.7B", role: "guidance", period: "FY 2026/27", priorOf: "£1.6B in previous guidance", card: true },
        { display: "£1.6B", role: "guidance", priorPeriod: true, card: false },
      ],
    },
    {
      units: ["Cloud revenue reached €25.9 billion (2025: €21.02 billion) in the third quarter."],
      expect: [
        { display: "€25.9B", period: "third quarter", priorOf: "€21.02B in 2025", card: true },
        { display: "€21.02B", priorPeriod: true, period: "2025" },
      ],
    },
    {
      // The current figure doesn't take its prior's period.
      units: ["Capital expenditure will reach $400 billion this year, up from about $230 billion in 2024."],
      context: Q3,
      expect: [
        { label: "Capital expenditure", display: "$400B", period: "Q3 2026", periodSource: "page", direction: "up", priorOf: "$230B in 2024" },
        { display: "$230B", period: "2024", priorPeriod: true, card: false },
      ],
    },
    {
      // "compared with" a period: the earlier one is the prior, off the card.
      units: ["Net income for Q3 2026 was $61.3 million, compared with $47.9 million in Q3 2025."],
      expect: [
        { display: "$61.3M", period: "Q3 2026", priorOf: "$47.9M in Q3 2025", card: true },
        { display: "$47.9M", period: "Q3 2025", priorPeriod: true, card: false },
      ],
    },
    {
      // No current figure to belong to: an ordinary figure.
      units: ["Net income was $47.9 million in the prior-year quarter."],
      context: Q3,
      expect: [{ display: "$47.9M", priorPeriod: false }],
    },

    {
      // Two sets of columns side by side (IFRS and non-IFRS): each current column's prior is
      // the earlier column after it; every earlier column stays off the card.
      units: [{ row: ["Cloud revenue", "€6,712m", "€5,301m", "€6,750m", "€5,330m"], headers: [null, "Q3 2026", "Q3 2025", "Q3 2026", "Q3 2025"] }],
      expect: [
        { display: "€6.7B", period: "Q3 2026", priorOf: "€5.3B in Q3 2025", direction: "up", card: true },
        { display: "€5.3B", priorPeriod: true, card: false },
        { display: "€6.8B", period: "Q3 2026", priorOf: "€5.3B in Q3 2025", card: true },
        { display: "€5.3B", priorPeriod: true, card: false },
      ],
    },
    {
      // In an outlook every figure is guidance; the growth range doesn't take last year's "2025".
      units: ["Cloud revenue is expected to be €25.8 – 26.2 billion (2025: €21.02 billion), up 23% to 25%."],
      expect: [
        { display: "€25.8B–€26.2B", role: "guidance", period: null, priorOf: "€21.02B in 2025", card: true },
        { display: "€21.02B", priorPeriod: true, period: "2025" },
        { display: "23%–25%", role: "guidance", period: null },
      ],
    },
    {
      // Outside an outlook, the growth after "(2025: X)" is the current figure's change.
      units: ["Cloud revenue reached €25.9 billion (2025: €21.02 billion), up 23% in the third quarter."],
      expect: [
        { display: "€25.9B", period: "third quarter", change: "23%", direction: "up", card: true },
        { display: "€21.02B", priorPeriod: true, period: "2025" },
        { display: "23%", role: "change", linked: true, card: false },
      ],
    },
    {
      // The same figure in prose and in a reconciliation table: the prose copy stays on the card.
      units: ["GAAP operating income was $77.5 billion in Q3 FY27.", { row: ["GAAP operating income", "$77,512"], headers: [null, "Q3 FY27"], scale: "million", reconciliation: true }],
      expect: [{ label: "GAAP operating income", display: "$77.5B", card: true, reconciliation: false, sources: 2 }],
    },
    {
      // "up from its previous range of": the old range is the new one's prior.
      units: ["The company is raising its full-year 2026 revenue guidance to $1.86 billion to $1.88 billion, up from its previous range of $1.80 billion to $1.84 billion."],
      expect: [
        { label: "Guidance: Revenue", display: "$1.86B–$1.88B", role: "guidance", period: "full-year 2026", priorOf: "$1.80B–$1.84B in previous guidance", card: true },
        { display: "$1.80B–$1.84B", priorPeriod: true, card: false },
      ],
    },
    // ---- Step 19b part 2: market figures in news ----
    {
      units: ["Nasdaq-100 futures were up 1.4%, while S&P 500 futures added 0.7%."],
      expect: [
        { label: "Nasdaq 100 futures", display: "1.4%", direction: "up", sentiment: null, card: true },
        { label: "S&P 500 futures", display: "0.7%", direction: "up", sentiment: null, card: true },
      ],
    },
    {
      units: ["Shares of Nvidia jumped 4% in extended trading after the results."],
      expect: [{ label: "Nvidia shares", display: "4%", role: "change", direction: "up", card: true }],
    },
    {
      // A share move in a sentence about guidance is still a share move.
      units: ["Shares of Nvidia were last up more than 4% on the back of a strong revenue guidance."],
      expect: [{ label: "Nvidia shares", display: "4%", role: "change" }],
    },
    {
      units: ["The stock tumbled 6% on Tuesday, while the Kospi slumped 2.1%."],
      expect: [
        { label: "Shares", display: "6%", direction: "down" },
        { label: "Kospi", display: "2.1%", direction: "down" },
      ],
    },
    {
      units: ["The 10-year Treasury yield rose 8 basis points to 4.6%."],
      expect: [
        { label: "10-year Treasury yield", display: "8 bps", role: "change" },
        { label: "10-year Treasury yield", display: "4.6%", direction: "up" },
      ],
    },
    {
      units: ["The IPO price will be between $70 and $78 a share, giving the company a valuation of $350 billion."],
      expect: [
        { label: "IPO price", display: "$70.00–$78.00", card: true },
        { label: "Valuation", display: "$350B", card: true },
      ],
    },
    {
      // A company metric nearer the figure wins over a market word earlier in the sentence.
      units: ["Nvidia shares rose after revenue climbed 56% to $46.7 billion in Q2 FY26."],
      expect: [
        { label: "Revenue", display: "56%" },
        { label: "Revenue", display: "$46.7B" },
      ],
    },
    {
      // Money next to "shares" isn't a price.
      units: ["The company repurchased 1.1 million shares for $48.5 million in Q3 2026."],
      expect: [{ display: "$48.5M", labelConfidence: "low" }],
    },

    {
      // "third-quarter" and "third quarter" are the same period: one fact, two sources.
      units: ["Shares of Nvidia rose 4% after its third-quarter results.", "Shares of Nvidia rose 4% after third quarter results."],
      expect: [{ label: "Nvidia shares", display: "4%", sources: 2 }],
    },
    // ---- Step 19b part 2: operational figures ----
    {
      units: ["In the third quarter, we produced over 464,000 vehicles, delivered over 486,000 vehicles and deployed 13.7 GWh of energy storage products."],
      expect: [
        { label: "Production", display: "464,000", unit: "count", period: "third quarter", card: true },
        { label: "Deliveries", display: "486,000", unit: "count", card: true },
        { label: "Energy storage", display: "13.7 GWh", unit: "count", card: true },
      ],
    },
    {
      units: ["We added 2.1 million subscribers and opened 12 new stores in Q3 2026."],
      expect: [
        { label: "Subscribers added", display: "2,100,000" },
        { label: "Stores opened", display: "12" },
      ],
    },

    // ---- Step 19b part 2: roles ----
    {
      // An industry forecast isn't the company's guidance.
      units: ["This year, the tech industry is expected to spend a combined $765bn on AI infrastructure."],
      context: Q3,
      expect: [{ display: "$765B", role: "level" }],
    },
    {
      units: ["Economists expect GDP growth of 2.1% in 2027."],
      expect: [{ display: "2.1%", role: "estimate" }],
    },
    {
      // The company's own outlook still is.
      units: ["Revenue is expected to be $5.0 billion in Q4 2026."],
      expect: [{ label: "Guidance: Revenue", display: "$5.0B", role: "guidance" }],
    },
    {
      units: ["Total revenue in the third quarter included a contribution of €49 million from the acquisitions of two software firms."],
      expect: [{ label: "Acquisition contribution", display: "€49M" }],
    },
    {
      units: ["Our 2026 outlook assumes a euro/dollar rate of 1.08 and an average exchange rate of $1.13 to the euro."],
      expect: [{ label: "Exchange rate assumption", role: "assumption", card: false }],
    },
    {
      units: ["The outlook is based on an average exchange rate of US$1.13 per euro for 2026."],
      expect: [{ label: "Exchange rate assumption", display: "$1.13", role: "assumption", card: false }],
    },

    // ---- Step 19b part 2: quirks ----
    {
      units: ["Net debt to EBITDA was 2x at the end of H1 26/27."],
      expect: [{ label: "Leverage (net debt/EBITDA)", display: "2x", unit: "multiple" }],
    },
    {
      units: ["Leverage was 1.9x net debt to EBITDA in H1 26/27."],
      expect: [{ label: "Leverage (net debt/EBITDA)", display: "1.9x" }],
    },
    {
      // A speaker's name above a quote isn't a qualifier.
      units: [{ text: "Online revenue grew to £500 million in the half.", heading: "Ken Murphy, Chief Executive:" }],
      context: Q3,
      expect: [{ label: "Online revenue", display: "£500M" }],
    },
    // ---- Step 20: first-person company guidance ----
    {
      units: ["We expect revenue of $5.2 billion to $5.4 billion for the full year."],
      expect: [{ label: "Guidance: Revenue", display: "$5.2B–$5.4B", role: "guidance", card: true }],
    },
    {
      units: ["For the fourth quarter, we now expect revenue of approximately $1.2 billion."],
      expect: [{ label: "Guidance: Revenue", display: "$1.2B", role: "guidance", period: "fourth quarter" }],
    },
    {
      units: ["We see capital expenditures of about $40 billion next year."],
      expect: [{ label: "Guidance: Capital expenditure", display: "$40B", role: "guidance" }],
    },
    {
      units: ["We are targeting free cash flow of $3 billion in 2027."],
      expect: [{ label: "Guidance: Free cash flow", display: "$3B", role: "guidance", period: "2027" }],
    },
    {
      units: ["We anticipate an operating margin of 18% next quarter."],
      expect: [{ label: "Guidance: Operating margin", display: "18%", role: "guidance" }],
    },
    {
      units: ["We forecast EBITDA of £2.1 billion for fiscal 2027."],
      expect: [{ label: "Guidance: EBITDA", display: "£2.1B", role: "guidance" }],
    },
    {
      units: ["Lilypad expects revenue of $2.0 billion for fiscal 2027."],
      expect: [{ label: "Guidance: Revenue", display: "$2.0B", role: "guidance" }],
    },
    {
      // Analysts' forecasts stay excluded, first person or not.
      units: ["Analysts expect revenue of $5.0 billion next quarter."],
      expect: [{ display: "$5.0B", role: "estimate" }],
    },
    {
      // Without a future period it isn't guidance ("we see" about the quarter just reported).
      units: ["We see revenue of $3.1 billion as a strong result."],
      expect: [{ label: "Revenue", display: "$3.1B", role: "level" }],
    },

    // ---- Step 20: a market move takes no period from another clause ----
    {
      units: ["Shares of Nvidia jumped 4% on Tuesday after its third-quarter results."],
      expect: [{ label: "Nvidia shares", display: "4%", period: "Tuesday" }],
    },
    {
      units: ["After the third-quarter results, S&P 500 futures added 0.7%."],
      expect: [{ label: "S&P 500 futures", display: "0.7%", period: null }],
    },
    {
      units: ["The Kospi slumped 2.1% this week."],
      context: Q3,
      expect: [{ label: "Kospi", display: "2.1%", period: "this week" }],
    },
    {
      // The fiscal year belongs to the outlook, not the share move.
      units: ["Shares of Nvidia were last up more than 4% on the back of a strong revenue growth outlook for the fiscal year ending in January 2028."],
      expect: [{ label: "Nvidia shares", display: "4%", period: null }],
    },
    {
      units: ["On Tuesday, the Kospi slumped 2.1%."],
      expect: [{ label: "Kospi", display: "2.1%", period: "Tuesday" }],
    },
    {
      units: ["Tesla shares rose 40% in 2025."],
      expect: [{ label: "Tesla shares", display: "40%", period: "2025" }],
    },

    // ---- Step 21: market moves with a change word get a direction ----
    {
      units: ["Anthropic's shares rose 9% on Thursday morning."],
      expect: [{ label: "Anthropic shares", display: "9%", role: "change", direction: "up", period: "Thursday morning" }],
    },
    {
      units: ["The S&P 500 fell 1.2% on Tuesday."],
      expect: [{ label: "S&P 500", display: "1.2%", role: "change", direction: "down", period: "Tuesday" }],
    },
    {
      units: ["Shares of Nvidia were up 4% in early trading on Wednesday."],
      expect: [{ label: "Nvidia shares", display: "4%", role: "change", direction: "up", period: "Wednesday" }],
    },
    {
      units: ["Anthropic's shares were trading 9% higher on Thursday morning."],
      expect: [{ label: "Anthropic shares", display: "9%", role: "change", direction: "up", period: "Thursday morning" }],
    },
    {
      units: ["Anthropic's shares popped 9% on Thursday morning."],
      expect: [{ label: "Anthropic shares", display: "9%", role: "change", direction: "up" }],
    },
    {
      units: ["The Nasdaq edged up 0.3% today."],
      expect: [{ label: "Nasdaq", display: "0.3%", role: "change", direction: "up", period: "today" }],
    },
    {
      units: ["The stock opened 9% higher on Thursday."],
      expect: [{ label: "Shares", display: "9%", role: "change", direction: "up", period: "Thursday" }],
    },
    {
      units: ["The Kospi was down 2.1% on Friday."],
      expect: [{ label: "Kospi", display: "2.1%", role: "change", direction: "down", period: "Friday" }],
    },
    {
      units: ["Shares of Reedline were 7% lower in afternoon trading."],
      expect: [{ label: "Reedline shares", display: "7%", role: "change", direction: "down" }],
    },
    {
      units: ["Anthropic's shares ticked down 0.5% on Thursday afternoon."],
      expect: [{ label: "Anthropic shares", display: "0.5%", role: "change", direction: "down", period: "Thursday afternoon" }],
    },

    // ---- Step 21: the expanded view's sections and short periods ----
    {
      units: ["Revenue for the third quarter of 2026 was $482.6 million, up 14.2% year over year."],
      expect: [
        { label: "Revenue", display: "$482.6M", section: "results", short: "Q3 2026" },
        { display: "14.2%", section: null },
      ],
    },
    {
      units: [{ text: "Revenue is expected to be $54.0 billion, plus or minus 2%.", listIntro: "NVIDIA's outlook for the second quarter of fiscal 2027 is as follows:" }],
      expect: [{ label: "Guidance: Revenue", section: "guidance", short: "Q2 FY27" }],
    },
    {
      units: [{ row: ["Sales", "£33,776m", "£33,051m"], headers: [null, "first half 2026/27", "first half 2025/26"] }],
      expect: [
        { label: "Revenue", section: "results", short: "H1 26/27" },
        { priorPeriod: true, section: null },
      ],
    },
    {
      units: ["Shares of Nvidia jumped 4% on Tuesday."],
      expect: [{ label: "Nvidia shares", section: "market", short: "Tue" }],
    },
    {
      units: ["In the third quarter, we delivered over 486,000 vehicles."],
      expect: [{ label: "Deliveries", section: "operations", short: "Q3" }],
    },
    {
      units: ["Adjusted EPS of $1.35 beat analysts' estimates in Q3 2026."],
      expect: [{ display: "$1.35", section: "estimates", short: "Q3 2026" }],
    },
    {
      units: ["The outlook is based on an average exchange rate of US$1.13 per euro for 2026."],
      expect: [{ label: "Exchange rate assumption", section: "also" }],
    },
    {
      units: ["Full-year revenue guidance for fiscal 2027 is $9.5 billion."],
      expect: [{ label: "Guidance: Revenue", short: "FY27" }],
    },

    // ---- Step 22: a stock's day (Forbes, Anthropic): moves, prices, market cap ----
    {
      // "surging over 9%" is a rise; the market cap is a market figure.
      units: ["Anthropic’s stock hit an all time high on Thursday morning, surging over 9% and reaching a market capitalization of nearly $1.6 trillion—just below Meta’s market cap—shortly after the frontier artificial intelligence lab went public."],
      expect: [
        { display: "9%", role: "change", direction: "up", section: "market" },
        { label: "Market cap", display: "$1.6T", section: "market" },
      ],
    },
    {
      // $1.6T and $1.58T are the same market cap, one rounded: one fact, the precise figure kept.
      // "Meta at $1.6 trillion" is Meta's: its own fact, never a source of Anthropic's.
      units: ["Anthropic’s stock hit an all time high on Thursday morning, surging over 9% and reaching a market capitalization of nearly $1.6 trillion—just below Meta’s market cap—shortly after the frontier artificial intelligence lab went public.", "The surging stock price added billions to the company’s market capitalization, which now sits at about $1.58 trillion as of 2:45 p.m.—just below Meta at $1.6 trillion."],
      expect: [
        { display: "9%", role: "change", direction: "up" },
        { label: "Market cap", display: "$1.58T", sources: 2, section: "market" },
        { label: "Meta market cap", display: "$1.6T", sources: 1, company: "Meta", section: "market" },
      ],
    },
    {
      // Two companies with identical figures stay separate.
      units: ["Apple’s market capitalization was $3.2 trillion on Monday.", "Microsoft’s market capitalization was $3.2 trillion on Monday."],
      expect: [
        { label: "Apple market cap", display: "$3.2T", company: "Apple", sources: 1 },
        { label: "Microsoft market cap", display: "$3.2T", company: "Microsoft", sources: 1 },
      ],
    },
    {
      units: ["Apple’s revenue was $94.9 billion in Q3 2026.", "Alphabet’s revenue was $94.9 billion in Q3 2026."],
      expect: [
        { label: "Revenue", display: "$94.9B", company: "Apple", sources: 1 },
        { label: "Revenue", display: "$94.9B", company: "Alphabet", sources: 1 },
      ],
    },
    {
      // ...while the same company's figure, said twice, still merges.
      units: ["Apple’s revenue was $94.9 billion in Q3 2026.", "In Q3 2026, Apple’s revenue was $94.9 billion."],
      expect: [{ label: "Revenue", display: "$94.9B", company: "Apple", sources: 2 }],
    },
    {
      // Share prices with their direction from the wording, and the AI lab’s stock named.
      units: ["Anthropic stock hit an all-time high of $122.90 per share on Thursday morning before paring back, but the AI lab’s stock remained up 6.1% with a price of $118.62 per share as of 2:45 p.m. EST."],
      expect: [
        { label: "Anthropic share price", display: "$122.90", direction: "up", period: "Thursday morning", short: "Thu AM", section: "market", card: true },
        { label: "Anthropic shares", display: "6.1%", role: "change", direction: "up", section: "market", card: true },
        { label: "Anthropic share price", display: "$118.62", direction: null, section: "market", card: true },
      ],
    },
    {
      units: ["Anthropic’s stock price ended the day at $97.17 per share, but was volatile for several trading sessions in a row, eventually falling below the $83 IPO price."],
      expect: [
        { label: "Anthropic share price", display: "$97.17", direction: null, section: "market", card: true },
        // "the $83 IPO price": the IPO price, which doesn't move.
        { label: "IPO price", display: "$83", direction: null, section: "market", card: true },
      ],
    },
    {
      // "The stock" takes the page's company.
      units: ["The stock closed at $45.10 a share on Friday."],
      context: { page: { title: "Reedline Systems stock closes higher", meta: { company: "Reedline Systems Inc." } } },
      expect: [{ label: "Reedline Systems share price", display: "$45.10", period: "Friday", section: "market" }],
    },
    {
      // Rounded duplicates merge, keeping the precise figure ($483M is $482.6M rounded).
      units: ["Revenue was $483 million in Q3 2026.", "Revenue for Q3 2026 came to $482.6 million."],
      expect: [{ label: "Revenue", display: "$482.6M", sources: 2 }],
    },
    {
      // ...but not figures that only look alike ($1.5T isn't $1.58T rounded).
      units: ["Its market capitalization was $1.5 trillion on Monday.", "Its market capitalization was $1.58 trillion on Monday."],
      expect: [{ label: "Market cap", display: "$1.5T" }, { label: "Market cap", display: "$1.58T" }],
    },
    {
      // The repurchase is still money, not a share price.
      units: ["The company repurchased 1.1 million shares for $48.5 million in Q3 2026."],
      expect: [{ display: "$48.5M", labelConfidence: "low" }],
    },

    // ---- Step 22 part 2: SAP's outlook ranges are guidance ----
    {
      units: [{ text: "To generate cloud and software revenue towards the upper end of the outlook range of €36.3 – 36.8 billion at constant currencies (2025: €32.54 billion), up 12% to 13% at constant currencies.", listIntro: "For 2026, SAP is updating its cloud revenue and cloud and software revenue outlook and now expects:" }],
      expect: [
        { display: "€36.3B–€36.8B", role: "guidance", period: "2026", section: "guidance" },
        { display: "€32.54B", priorPeriod: true },
        { display: "12%–13%", role: "guidance" },
      ],
    },

    // ---- Step 28: a guided percentage on an amount metric is its growth, never the metric ----
    {
      units: [{ text: "To generate cloud revenue towards the upper end of the outlook range of €25.8 – 26.2 billion at constant currencies (2025: €21.02 billion), up 23% to 25% at constant currencies.", listIntro: "For 2026, SAP is updating its cloud revenue and cloud and software revenue outlook and now expects:" }],
      expect: [
        { label: "Guidance: Revenue", display: "€25.8B–€26.2B", role: "guidance", metric: "Revenue" },
        { display: "€21.02B", priorPeriod: true },
        { label: "Guidance: Cloud revenue growth", display: "23%–25%", role: "guidance", metric: "Cloud revenue growth" },
      ],
    },
    {
      units: [{ text: "To generate cloud and software revenue towards the upper end of the outlook range of €36.3 – 36.8 billion at constant currencies (2025: €32.54 billion), up 12% to 13% at constant currencies.", listIntro: "For 2026, SAP is updating its cloud revenue and cloud and software revenue outlook and now expects:" }],
      expect: [
        { display: "€36.3B–€36.8B", metric: "Revenue" },
        { display: "€32.54B" },
        { label: "Guidance: Cloud and software revenue growth", display: "12%–13%", metric: "Cloud and software revenue growth" },
      ],
    },
    {
      units: ["Full year fiscal 2026 operating expense growth is expected to be in the high-30% range."],
      expect: [{ label: "Guidance: Operating expense growth", role: "guidance", metric: "Operating expense growth" }],
    },
    {
      units: ["Revenue is expected to grow 8% to 10% in fiscal 2027."],
      expect: [{ label: "Guidance: Revenue growth", display: "8%–10%", metric: "Revenue growth" }],
    },
    {
      // Rates stay themselves: a guided margin or tax rate is its level.
      units: ["For the full year fiscal 2027, NVIDIA expects GAAP and non-GAAP tax rates to be between 16.0% and 18.0%."],
      expect: [{ label: "Guidance: Non-GAAP tax rate", display: "16.0%–18.0%", metric: "Tax rate", period: "fiscal 2027" }],
    },
    {
      units: ["Gross margin is expected to be 71.5%, up from 70.1% in the third quarter."],
      expect: [{ label: "Guidance: Gross margin", display: "71.5%", metric: "Gross margin" }, { display: "70.1%" }],
    },

    {
      // A bullet drawn as text, stuck to the first word ("•GAAP"), doesn't hide the qualifier.
      units: [{ text: "•GAAP gross margin is expected to be between 43.0% and 44.0%.", listIntro: "Lilypad's outlook for the fourth quarter of fiscal 2027 is as follows:" }],
      expect: [{ label: "Guidance: GAAP gross margin", display: "43.0%–44.0%", period: "fourth quarter of fiscal 2027", periodSource: "listIntro" }],
    },

    // ---- Step 28: displays keep every digit the page states ----
    {
      units: ["Revenue is expected to be between $1.70 billion and $1.75 billion for fiscal 2027."],
      expect: [{ display: "$1.70B–$1.75B" }],
    },
    { units: ["Revenue was $1.75 billion in the third quarter of 2026."], expect: [{ display: "$1.75B" }] },
    { units: ["Revenue was $482.6 million in the third quarter of 2026."], expect: [{ display: "$482.6M" }] },
    { units: ["Revenue is expected to be $54.0 billion, plus or minus 2.0%."], expect: [{ display: "$54.0B ±2.0%", tolerance: "±2.0%" }] },
    {
      units: ["GAAP and non-GAAP gross margins are expected to be between 71.0% and 72.0% in the fourth quarter of fiscal 2027."],
      expect: [{ display: "71.0%–72.0%" }],
    },
    { units: ["Operating margin was 33.0% in the third quarter of 2026."], expect: [{ display: "33.0%" }] },
    { units: ["The board declared a quarterly dividend of $0.795 per share."], expect: [{ display: "$0.795" }] },
    { units: ["Operating margin expanded 120 basis points to 18.25% in the third quarter of 2026."], expect: [{ display: "120 bps" }, { display: "18.25%" }] },

    // ---- Step 23: segment and product growth (Microsoft, Coca-Cola) ----
    {
      units: ["· Azure revenue increased 48%"],
      expect: [{ label: "Azure revenue", display: "48%", role: "change", direction: "up", section: "results" }],
    },
    {
      units: ["· Microsoft 365 consumer cloud revenue increased 17% (up 16% in constant currency)"],
      expect: [
        { label: "Microsoft 365 consumer cloud revenue", display: "17%", role: "change", direction: "up" },
        { display: "16%" },
      ],
    },
    {
      units: ["· Industry solutions cloud revenue increased 10%"],
      expect: [{ label: "Industry solutions cloud revenue", display: "10%", direction: "up" }],
    },
    {
      units: ["· XBOX content and services revenue decreased 2% (down 1% in constant currency)"],
      expect: [
        { label: "XBOX content and services revenue", display: "2%", direction: "down" },
        { display: "1%" },
      ],
    },
    {
      units: ["Revenue in Devices and Consumer was $15.5 billion and decreased 3%, with the following business highlights:"],
      expect: [
        { label: "Devices and Consumer revenue", display: "$15.5B", direction: "down", change: "3%" },
        { display: "3%", role: "change", linked: true },
      ],
    },
    {
      units: [{ row: ["XBOX content and services revenue", "(2)%", "1%", "(1)%"], headers: [null, "Percentage change", "Currency impact", "Constant currency"] }],
      expect: [
        { label: "XBOX content and services revenue", display: "−2%", role: "change", direction: "down" },
        {}, {},
      ],
    },
    {
      units: ["Sparkling flavors grew 3%, driven by growth in Asia Pacific, Latin America and Europe."],
      expect: [{ label: "Sparkling flavors", display: "3%", direction: "up", labelConfidence: "medium" }],
    },
    {
      // Plain words aren't a segment: "Analysts expected revenue" is revenue.
      units: ["Net revenues grew 7% to $13.4 billion."],
      expect: [{ label: "Revenue", display: "7%" }, { label: "Revenue", display: "$13.4B" }],
    },

    {
      // The reported growth in a later clause keeps the segment named at the start.
      units: ["· Microsoft 365 commercial cloud revenue increased 18% (up 19% in constant currency) on an adjusted basis, normalized for a 1-point benefit from in-period revenue recognition in the prior year, and increased 17% (up 18% in constant currency) on a reported basis"],
      expect: [
        // (The constant-currency 18% of the reported figure is the same as the adjusted 18%: one fact.)
        { label: "Microsoft 365 commercial cloud revenue", display: "18%", sources: 2 },
        { display: "19%" },
        { label: "Microsoft 365 commercial cloud revenue", display: "17%", direction: "up" },
      ],
    },
    {
      // Economic activity after the figure.
      units: ["The Coca-Cola system supports nearly 1 million jobs throughout the value chain and contributes approximately $85 billion in annual economic activity in the United States."],
      expect: [{ label: "US annual economic activity", display: "$85B", section: "economy" }],
    },

    // ---- Step 23: non-GAAP and bridge items (Coca-Cola) ----
    {
      units: ["Comparable currency neutral operating income (non-GAAP) grew 14%, primarily driven by organic revenue (non-GAAP) growth."],
      expect: [{ label: "Comparable currency neutral non-GAAP operating income", display: "14%", qualifiers: ["comparable", "currency neutral", "non-GAAP"], direction: "up" }],
    },
    {
      units: [{ row: ["Underlying effective tax rate (non-GAAP)", "19.7%", "19.9%"], headers: [null, "Q3 2026", "Q3 2025"] }],
      expect: [
        { label: "Non-GAAP underlying effective tax rate", display: "19.7%", qualifiers: ["non-GAAP", "underlying"], priorOf: "19.9% in Q3 2025" },
        { display: "19.9%", priorPeriod: true },
      ],
    },
    {
      units: ["Approx. 4% currency tailwind"],
      expect: [{ label: "Currency impact", display: "4%", direction: "up", section: "results" }],
    },
    {
      units: ["Approx. 4% headwind from acquisitions and divestitures"],
      expect: [{ label: "Acquisitions/divestitures impact", display: "4%", direction: "down", section: "results" }],
    },

    // ---- Step 23: market moves and economic data (CNBC) ----
    {
      units: ["Australia’s S&P/ASX 200 was down 0.39%."],
      expect: [{ label: "S&P/ASX 200", display: "0.39%", direction: "down", section: "market" }],
    },
    {
      units: ["Hong Kong’s Hang Seng Index was 0.48% lower, while mainland China’s CSI 300 was down 0.19%."],
      expect: [
        { label: "Hang Seng", display: "0.48%", direction: "down" },
        { label: "CSI 300", display: "0.19%", direction: "down" },
      ],
    },
    {
      units: ["CoreWeave advanced 8%, while Nebius Group gained 10%."],
      expect: [
        { label: "CoreWeave shares", display: "8%", direction: "up", section: "market" },
        { label: "Nebius Group shares", display: "10%", direction: "up", section: "market" },
      ],
    },
    {
      units: ["The Kospi was 2.9% higher, with heavyweights Samsung Electronics and SK Hynix climbing 4.47% and 5.83% respectively."],
      expect: [
        { label: "Kospi", display: "2.9%", direction: "up" },
        { label: "Samsung Electronics shares", display: "4.47%", direction: "up" },
        { label: "SK Hynix shares", display: "5.83%", direction: "up" },
      ],
    },
    {
      units: ["Dow Jones Industrial Average futures traded up 139 points, or 0.3%."],
      expect: [{ label: "Dow futures", display: "0.3%", direction: "up" }],
    },
    {
      units: ["The AI giant’s shares are expected to be priced above the current range between $70 and $78, multiple sources told CNBC’s David Faber on Tuesday."],
      expect: [{ label: "IPO price", display: "$70–$78", section: "market" }],
    },
    {
      units: ["Shipments of semiconductor equipment that have been propping up Tokyo’s exports jumped 49.7% by value."],
      expect: [{ label: "Japan semiconductor equipment exports", display: "49.7%", direction: "up", section: "economy" }],
    },
    {
      units: [{ text: "In terms of destinations, shipments to China rose 13.3%, while they climbed 23.9% to the U.S.", heading: null }],
      expect: [{ label: "Exports to China", display: "13.3%", direction: "up", section: "economy" }, { display: "23.9%" }],
    },
    {
      // A company's own release: "Gaming grew 5%" is a segment, not shares.
      units: ["Gaming grew 5% in Q3 2026."],
      context: { page: { title: "Lilypad Holdings Reports Third Quarter 2026 Results", meta: { company: "Lilypad Holdings, Inc." } } },
      expect: [{ label: "Gaming", display: "5%", direction: "up", section: "results" }],
    },

    // ---- Step 19b: UK column headers, split fiscal years, change columns ----
    {
      units: [{ row: ["Sales", "£33,776m", "£33,051m", "2.0%", "1.6%"], headers: [null, "H1 26/27", "H1 25/26", "Change at actual rates", "Change at constant rates"] }],
      expect: [
        { label: "Revenue", display: "£33.8B", period: "H1 26/27", direction: "up", priorOf: "£33.1B in H1 25/26", change: "2.0%", card: true },
        { display: "£33.1B", period: "H1 25/26", priorPeriod: true, card: false },
        { display: "2.0%", role: "change", linked: true },
        { display: "1.6%", role: "change", linked: true },
      ],
    },
    {
      units: ["Group sales for 2026/27 were £70.1 billion."],
      expect: [{ display: "£70.1B", period: "2026/27" }],
    },
    {
      units: ["Sales for the 26 weeks to 24 August 2026 were £33.8 billion."],
      expect: [{ display: "£33.8B", period: "26 weeks to 24 August 2026" }],
    },

    // ---- Step 19b: table scale and reconciliation tables ----
    {
      units: [{ row: ["Revenue", "$92,279", "$77,673"], headers: [null, "2026", "2025"], scale: "million" }],
      expect: [
        { display: "$92.3B", card: true },
        { display: "$77.7B", priorPeriod: true },
      ],
    },
    {
      // Per-share figures in a scaled table aren't scaled.
      units: [{ row: ["Diluted earnings per share", "$4.92", "$3.72"], headers: [null, "2026", "2025"], scale: "million" }],
      expect: [{ display: "$4.92", unit: "per_share" }, { display: "$3.72" }],
    },
    {
      // Reconciliation: never on the card; labelled by column only when the column names a measure.
      units: [{ row: ["Net income", "$36,629", "$(207)", "$36,422"], headers: [null, "As Reported (GAAP)", "Impact from OpenAI", "As Adjusted (non-GAAP)"], scale: "million", reconciliation: true }],
      expect: [
        { label: "Net income (As Reported (GAAP))", display: "$36.6B", reconciliation: true, card: false, labelConfidence: "high" },
        { label: "Net income (Impact from OpenAI)", display: "−$207M", card: false },
        { label: "Net income (As Adjusted (non-GAAP))", display: "$36.4B", card: false },
      ],
    },
    {
      units: [{ row: ["Net income", "$36,629", "$27,747"], headers: [null, "2026", "2025"], scale: "million", reconciliation: true }],
      expect: [
        { display: "$36.6B", reconciliation: true, card: false, labelConfidence: "low" },
        { display: "$27.7B", card: false },
      ],
    },
    {
      // The headline non-GAAP figure stated in prose still counts.
      units: ["Non-GAAP net income was $36.4 billion in Q1."],
      expect: [{ label: "Non-GAAP net income", display: "$36.4B", card: true, reconciliation: false }],
    },

    // ---- Step 19b: currency conversions and percentage points ----
    {
      units: ["At most brokers the minimum investment is $250 (£189) for the shares."],
      context: Q3,
      expect: [{ display: "$250" }],
    },
    {
      units: [{ row: ["Gross margin", "74.8%", "75.0%", "(0.2) pts", "1.4 pts"], headers: [null, "Q3 FY27", "Q2 FY27", "Q/Q", "Y/Y"] }],
      context: { negativesShown: true },
      expect: [
        { display: "74.8%", period: "Q3 FY27", change: "−0.2 pts" },
        { display: "75.0%", priorPeriod: true },
        { display: "−0.2 pts", role: "change", direction: "down", unit: "percentage_points" },
        { display: "1.4 pts", role: "change", unit: "percentage_points" },
      ],
    },
    {
      units: ["Gross margin rose by 1.4 percentage points to 43.5% in Q3 2026."],
      expect: [
        { display: "1.4 pts", role: "change", unit: "percentage_points" },
        { display: "43.5%", change: "1.4 pts", direction: "up" },
      ],
    },

    // ---- Step 19b: company names ----
    {
      units: ["Revenue was $12.4 billion in Q3 2026."],
      context: { page: { title: "Coca-Cola Reports Third Quarter 2026 Results :: The Coca-Cola Company (KO)" } },
      expect: [{ display: "$12.4B", company: "Coca-Cola Company", ticker: "KO" }],
    },
    {
      units: ["Tesco PLC today reported sales of £33.8 billion for H1 26/27."],
      expect: [{ display: "£33.8B", company: "Tesco PLC", ticker: null }],
    },
    {
      units: ["Revenue was $92.3 billion in Q1."],
      context: { page: { headline: "Microsoft Corp. announces results", title: "Earnings release" } },
      expect: [{ display: "$92.3B", company: "Microsoft Corp.", ticker: null }],
    },
    {
      units: ["Cloud revenue grew 27% in the third quarter."],
      context: { page: { title: "Recent Results | SAP Investor Relations", url: "https://www.sap.com/investors/en/recent-results.html" } },
      expect: [{ display: "27%", company: "SAP", ticker: null }],
    },
    {
      units: ["Revenue was $92.3 billion in Q1."],
      context: { page: { title: "FY27 Q1 - Press Releases - Investor Relations - Microsoft" } },
      expect: [{ display: "$92.3B", company: "Microsoft", ticker: null }],
    },
    {
      // Several companies with legal names: blank.
      units: ["Siemens AG and Unilever PLC both reported revenue of €20 billion in Q3 2026."],
      expect: [{ display: "€20B", company: null, ticker: null }],
    },

    // ---- Step 17: period end dates ----
    {
      units: [
        "NVIDIA today reported revenue for the second quarter ended July 27, 2025, of $46.7 billion.",
        "Gross margin was 72.4% in Q2 FY26.",
      ],
      context: { page: { title: "NVIDIA Announces Financial Results for Second Quarter Fiscal 2026" } },
      expect: [
        { display: "$46.7B", periodEnd: "2025-07-27" },
        { display: "72.4%", period: "Q2 FY26", periodEnd: "2025-07-27" },
      ],
    },
    {
      // The date in a table's own period header.
      units: [{ row: ["Revenue", "$46,743", "$30,040"], headers: [null, "Three Months Ended July 27, 2025", "Three Months Ended July 28, 2024"], scale: "million" }],
      expect: [
        { display: "$46.7B", periodEnd: "2025-07-27" },
        { display: "$30B", periodEnd: "2024-07-28" },
      ],
    },
    {
      // "Third quarter ended September 30, 2026" fits Q3 2026 only, not Q3 2025.
      units: [
        "Lilypad announced results for the third quarter ended September 30, 2026.",
        "Net income was $61.3 million in Q3 2026, compared with $47.9 million in Q3 2025.",
      ],
      expect: [
        { display: "$61.3M", periodEnd: "2026-09-30" },
        { display: "$47.9M", periodEnd: null },
      ],
    },
    {
      units: ["Apple announced financial results for its fiscal 2025 fourth quarter ended September 27, 2025, posting revenue of $102.5 billion."],
      expect: [{ display: "$102.5B", periodEnd: "2025-09-27" }],
    },
    {
      // No end date on the page: blank.
      units: ["Revenue was $482.6 million in Q3 2026."],
      expect: [{ display: "$482.6M", periodEnd: null }],
    },
  ];

  if (typeof window !== "undefined") window.FrogbotFactsCases = cases;
  if (typeof module !== "undefined" && module.exports) module.exports = cases;
})();
