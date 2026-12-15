// Analyst analysis cases (content/analysis.js, step 28). Every expected figure is worked out by
// hand from the units' figures (the sums are in the comments). See tests/harness.js
// (runAnalysisTests) for the format.
(() => {
  const Q3 = ["", "Q3 2026", "Q3 2025", "Change"];
  const Q3_NO_CHANGE = ["", "Q3 2026", "Q3 2025"];
  const LILYPAD_ROWS = [
    { row: ["Revenue", "$482.6", "$422.6", "+14.2%"], headers: Q3, scale: "million" },
    { row: ["Gross profit", "$209.9", "$176.2", "+19.1%"], headers: Q3, scale: "million" },
    { row: ["Operating income", "$84.0", "$66.3", "+26.7%"], headers: Q3, scale: "million" },
    { row: ["Net income", "$61.3", "$47.9", "+28.0%"], headers: Q3, scale: "million" },
  ];
  const NO_COMPARISON_500 = "Revenue ($500M) has no prior period or change anywhere on the page.";

  const cases = [
    // ---- Comparison and margins ----
    {
      kind: "comparison",
      name: "a results table with its own change column: the page's changes, margins calculated",
      units: LILYPAD_ROWS,
      expect: {
        sections: ["comparison", "margins"],
        tables: {
          "Comparison: GAAP / reported": [
            ["Revenue", "$482.6M", "$422.6M", "+14.2%"],
            ["Gross profit", "$209.9M", "$176.2M", "+19.1%"],
            ["Operating income", "$84.0M", "$66.3M", "+26.7%"],
            ["Net income", "$61.3M", "$47.9M", "+28.0%"],
          ],
          // 209.9/482.6 = 43.49%, 176.2/422.6 = 41.69%; 84.0/482.6 = 17.41%, 66.3/422.6 = 15.69%;
          // 61.3/482.6 = 12.70%, 47.9/422.6 = 11.33%.
          "Margins and ratios: GAAP / reported": [
            ["Gross margin", "43.5% (calculated)", "41.7% (calculated)"],
            ["Operating margin", "17.4% (calculated)", "15.7% (calculated)"],
            ["Net margin", "12.7% (calculated)", "11.3% (calculated)"],
          ],
        },
        // Stated growth within rounding of the calculated: 482.6/422.6 = +14.198%, 209.9/176.2 =
        // +19.126%, 84.0/66.3 = +26.697%, 61.3/47.9 = +27.975%: no flags.
        checks: [],
      },
    },
    {
      kind: "comparison",
      name: "no change on the page: the change and revenue growth are calculated (and marked)",
      units: [
        { row: ["Revenue", "$120.0", "$100.0"], headers: Q3_NO_CHANGE, scale: "million" },
        { row: ["Operating income", "$30.0", "$20.0"], headers: Q3_NO_CHANGE, scale: "million" },
      ],
      expect: {
        sections: ["comparison", "margins"],
        tables: {
          // 120/100 = +20.0%; 30/20 = +50.0%.
          "Comparison: GAAP / reported": [
            ["Revenue", "$120.0M", "$100.0M", "+20.0% (calculated)"],
            ["Operating income", "$30.0M", "$20.0M", "+50.0% (calculated)"],
          ],
          // 30/120 = 25.0%, 20/100 = 20.0%.
          "Margins and ratios: GAAP / reported": [
            ["Operating margin", "25.0% (calculated)", "20.0% (calculated)"],
            ["Revenue growth", "+20.0% (calculated)", ""],
          ],
        },
        checks: [],
      },
    },
    {
      kind: "margins",
      name: "a page-stated margin is shown as stated; within rounding of the calculated one, no flag",
      units: [
        "Revenue was $482.6 million in the third quarter of 2026.",
        "Operating income was $84.0 million in the third quarter of 2026.",
        "Operating margin was 17.4% in the third quarter of 2026.",
      ],
      expect: {
        // 84.0/482.6 = 17.406% (17.39%-17.42% from the rounded inputs): 17.4% is just rounding.
        tables: { "Margins and ratios: GAAP / reported": [["Operating margin", "17.4%"]] },
        checks: [NO_COMPARISON_500.replace("$500M", "$482.6M")],
      },
    },
    {
      kind: "margins",
      name: "a table in millions against a sentence in billions: scaled correctly",
      units: [
        "Revenue was $1.2 billion in the third quarter of 2026.",
        { row: ["Operating income", "$300"], headers: ["", "Q3 2026"], scale: "million" },
      ],
      expect: {
        // 300 million / 1.2 billion = 25.0% (not 300 / 1.2).
        tables: { "Margins and ratios: GAAP / reported": [["Operating margin", "25.0% (calculated)"]] },
      },
    },
    {
      kind: "skipped",
      name: "different periods: no margin",
      units: ["Revenue was $500 million in the third quarter of 2026.", "Operating income was $100 million in the second quarter of 2026."],
      expect: { sections: ["checks"], absent: ["Margins and ratios: GAAP / reported"], checks: [NO_COMPARISON_500] },
    },
    {
      kind: "skipped",
      name: "different bases (GAAP revenue, non-GAAP operating income): no margin",
      units: ["Revenue was $500 million in the third quarter of 2026.", "Non-GAAP operating income was $100 million in the third quarter of 2026."],
      expect: { sections: ["checks"], absent: ["Margins and ratios: GAAP / reported", "Margins and ratios: Non-GAAP / adjusted"], checks: [NO_COMPARISON_500] },
    },
    {
      kind: "skipped",
      name: "different currencies: no margin",
      units: ["Revenue was €500 million in the third quarter of 2026.", "Operating income was $100 million in the third quarter of 2026."],
      expect: { sections: ["checks"], absent: ["Margins and ratios: GAAP / reported"], checks: ["Revenue (€500M) has no prior period or change anywhere on the page."] },
    },
    {
      kind: "skipped",
      name: "an EPS-labelled figure in millions isn't per share: no GAAP vs non-GAAP gap from it (as on Microsoft's page)",
      units: [
        { text: "Diluted earnings per share was $4.92 on a GAAP basis.", heading: "First Quarter Fiscal Year 2027" },
        { text: "Non-GAAP diluted earnings per share excludes net gains of $207 million.", heading: "First Quarter Fiscal Year 2027" },
      ],
      expect: { absent: ["GAAP vs non-GAAP"] },
    },

    // ---- Segments ----
    {
      kind: "segments",
      name: "segments that add up: each one's share of total revenue",
      units: [
        "Revenue was $500 million in the third quarter of 2026.",
        { text: "Revenue was $300 million in the third quarter of 2026.", heading: "Pond Liners" },
        { text: "Revenue was $200 million in the third quarter of 2026.", heading: "Garden Pumps" },
      ],
      expect: {
        sections: ["segments", "checks"],
        // 300/500 = 60.0%, 200/500 = 40.0%; 300 + 200 = 500.
        tables: { "Segments (Q3 2026)": [["Pond Liners", "$300M", "60.0% (calculated)", ""], ["Garden Pumps", "$200M", "40.0% (calculated)", ""]] },
        notes: { "Segments (Q3 2026)": ["Total revenue $500M"] },
        checks: [NO_COMPARISON_500],
      },
    },
    {
      kind: "segments",
      name: "segments that don't add up (300 + 150 = 450 against 500, 10% short): the note and a flag",
      units: [
        "Revenue was $500 million in the third quarter of 2026.",
        { text: "Revenue was $300 million in the third quarter of 2026.", heading: "Pond Liners" },
        { text: "Revenue was $150 million in the third quarter of 2026.", heading: "Garden Pumps" },
      ],
      expect: {
        tables: { "Segments (Q3 2026)": [["Pond Liners", "$300M", "60.0% (calculated)", ""], ["Garden Pumps", "$150M", "30.0% (calculated)", ""]] },
        notes: { "Segments (Q3 2026)": ["Total revenue $500M", "Segments listed here don't add up to total revenue; the page may list only some of them."] },
        checks: ["Segment revenue listed for Q3 2026 adds up to $450M, against total revenue of $500M.", NO_COMPARISON_500],
      },
    },
    {
      kind: "segments",
      name: "segments within 2% of the total (300 + 192 = 492, 1.6% short): no note, no flag",
      units: [
        "Revenue was $500 million in the third quarter of 2026.",
        { text: "Revenue was $300 million in the third quarter of 2026.", heading: "Pond Liners" },
        { text: "Revenue was $192 million in the third quarter of 2026.", heading: "Garden Pumps" },
      ],
      expect: {
        // 192/500 = 38.4%.
        tables: { "Segments (Q3 2026)": [["Pond Liners", "$300M", "60.0% (calculated)", ""], ["Garden Pumps", "$192M", "38.4% (calculated)", ""]] },
        notes: { "Segments (Q3 2026)": ["Total revenue $500M"] },
        checks: [NO_COMPARISON_500],
      },
    },
    {
      kind: "segments",
      name: "two breakdowns (products and a region): the ones that add up, the other listed apart",
      units: [
        "Revenue was $500 million in the third quarter of 2026.",
        { text: "Revenue was $300 million in the third quarter of 2026.", heading: "Pond Liners" },
        { text: "Revenue was $200 million in the third quarter of 2026.", heading: "Garden Pumps" },
        { text: "Revenue was $120 million in the third quarter of 2026.", heading: "International" },
      ],
      expect: {
        // 120/500 = 24.0%.
        tables: { "Segments (Q3 2026)": [["Pond Liners", "$300M", "60.0% (calculated)", ""], ["Garden Pumps", "$200M", "40.0% (calculated)", ""], ["International", "$120M", "24.0% (calculated)", ""]] },
        notes: { "Segments (Q3 2026)": ["Total revenue $500M", "Pond Liners and Garden Pumps add up to total revenue; International is a separate breakdown."] },
        checks: [NO_COMPARISON_500],
      },
    },

    // ---- GAAP vs non-GAAP ----
    {
      kind: "gaap",
      name: "GAAP and non-GAAP tables (as in Nvidia's): both comparisons, the gap, the GAAP margin",
      units: [
        { row: ["Revenue", "$46,743", "$30,040", "56%"], headers: ["", "Q2 FY26", "Q2 FY25", "Y/Y"], title: "GAAP", scale: "million" },
        { row: ["Operating income", "$28,440", "$18,642", "53%"], headers: ["", "Q2 FY26", "Q2 FY25", "Y/Y"], title: "GAAP", scale: "million" },
        { row: ["Operating income", "$30,165", "$19,937", "51%"], headers: ["", "Q2 FY26", "Q2 FY25", "Y/Y"], title: "Non-GAAP", scale: "million" },
      ],
      expect: {
        sections: ["comparison", "margins", "gaap"],
        tables: {
          // Stated: 46,743/30,040 = +55.6% (56%), 28,440/18,642 = +52.6% (53%), 30,165/19,937 = +51.3% (51%): rounding only.
          "Comparison: GAAP / reported": [["Revenue", "$46.7B", "$30B", "56%"], ["Operating income", "$28.4B", "$18.6B", "53%"]],
          "Comparison: Non-GAAP / adjusted": [["Operating income", "$30.2B", "$19.9B", "51%"]],
          // 28,440/46,743 = 60.84%; 18,642/30,040 = 62.06%. No non-GAAP revenue, so no non-GAAP margin.
          "Margins and ratios: GAAP / reported": [["Operating margin", "60.8% (calculated)", "62.1% (calculated)"]],
          // 30,165 - 28,440 = 1,725 ($1.7B); 1,725/28,440 = +6.07%.
          "GAAP vs non-GAAP": [["Operating income", "$28.4B", "$30.2B", "$1.7B (calculated)", "+6.1% (calculated)"]],
        },
        absent: ["Margins and ratios: Non-GAAP / adjusted"],
        checks: [],
      },
    },
    {
      kind: "gaap",
      name: "the basis from the sentence (\"on a GAAP basis ... on a non-GAAP basis\", as in Microsoft's)",
      units: [{ text: "Net income was $36.6 billion and increased 32% on a GAAP basis, and was $36.4 billion and increased 18% on a non-GAAP basis.", heading: "First Quarter Fiscal Year 2027" }],
      expect: {
        // 36.4 - 36.6 = -0.2 billion; -0.2/36.6 = -0.55%.
        tables: { "GAAP vs non-GAAP": [["Net income", "$36.6B", "$36.4B", "−$200M (calculated)", "−0.5% (calculated)"]] },
        checks: [],
      },
    },
    {
      kind: "gaap",
      name: "adjustment items from a reconciliation table, and a one-off charge in the prose",
      units: [
        { row: ["Stock-based compensation expense", "$2,500", "$2,100"], headers: Q3_NO_CHANGE, scale: "million", reconciliation: true, title: "Reconciliation of GAAP to non-GAAP measures" },
        { row: ["Restructuring charges", "$310", "$45"], headers: Q3_NO_CHANGE, scale: "million", reconciliation: true, title: "Reconciliation of GAAP to non-GAAP measures" },
        "The results included a $9.89 billion charge related to a legal settlement in the third quarter of 2026.",
      ],
      expect: {
        sections: ["gaap"],
        tables: {
          "Adjustment items": [["Stock-based compensation expense", "$2.5B (Q3 2026), $2.1B (Q3 2025)"], ["Restructuring charges", "$310M (Q3 2026), $45M (Q3 2025)"]],
          "One-off items mentioned": [["$9.89B", "The results included a $9.89 billion charge related to a legal settlement in the third quarter of 2026."]],
        },
      },
    },

    // ---- Guidance ----
    {
      kind: "guidance",
      name: "new guidance, and raised guidance compared by both ends of the range",
      units: [
        "For the fourth quarter of 2026, Lilypad expects revenue between $505 million and $525 million.",
        "The company is raising its full-year 2026 revenue guidance to $1.86 billion to $1.88 billion, up from its previous range of $1.80 billion to $1.84 billion.",
      ],
      expect: {
        tables: { Guidance: [["Revenue", "Q4 2026", "$505M–$525M", "", "New"], ["Revenue", "FY 2026", "$1.86B–$1.88B", "$1.80B–$1.84B", "Raised"]] },
        checks: [],
      },
    },
    {
      kind: "guidance",
      name: "lowered guidance (both ends down)",
      units: ["The company is lowering its full-year 2026 revenue guidance to $1.70 billion to $1.75 billion, down from its previous range of $1.80 billion to $1.84 billion."],
      expect: { tables: { Guidance: [["Revenue", "FY 2026", "$1.70B–$1.75B", "$1.80B–$1.84B", "Lowered"]] } },
    },
    {
      kind: "guidance",
      name: "held guidance (the same range as before)",
      units: ["The company reaffirmed its full-year 2026 revenue guidance of $1.80 billion to $1.84 billion, unchanged from its previous range of $1.80 billion to $1.84 billion."],
      expect: { tables: { Guidance: [["Revenue", "FY 2026", "$1.80B–$1.84B", "$1.80B–$1.84B", "Held"]] } },
    },
    {
      kind: "guidance",
      name: "guidance with no period: flagged as found",
      units: ["The company expects revenue of about $2.0 billion."],
      expect: { checks: ["No period found with this guidance: revenue $2.0B."] },
    },

    {
      kind: "segments",
      name: "a quarter written with no year (a 'First Quarter' heading) takes the page's own year when it's the same quarter",
      units: [
        { text: "Revenue was $92.3 billion.", heading: "First Quarter" },
        "Revenue in Agents and Infra was $76.8 billion.",
        "Revenue in Devices and Consumer was $15.5 billion.",
      ],
      context: { pagePeriod: { text: "first quarter of fiscal year 2027", value: 2027 } },
      // 76.8/92.3 = 83.21%, 15.5/92.3 = 16.79%; 76.8 + 15.5 = 92.3.
      expect: { tables: { "Segments (Q1 FY27)": [["Agents and Infra", "$76.8B", "83.2% (calculated)", ""], ["Devices and Consumer", "$15.5B", "16.8% (calculated)", ""]] } },
    },
    {
      kind: "skipped",
      name: "a quarter with no year on a page about another quarter: not given that year, so no shares",
      units: [
        { text: "Revenue was $92.3 billion.", heading: "First Quarter" },
        "Revenue in Agents and Infra was $76.8 billion.",
        "Revenue in Devices and Consumer was $15.5 billion.",
      ],
      context: { pagePeriod: { text: "second quarter of fiscal year 2027", value: 2027 } },
      expect: { notes: { "Segments (Q2 FY27)": ["No total revenue for this period on the page, so no shares."] } },
    },
    {
      kind: "segments",
      name: "a change and its constant-currency version in one sentence: neither taken as the segment's change",
      units: [
        "Revenue was $92.3 billion in the first quarter of fiscal year 2027.",
        "Microsoft Cloud revenue was $63.9 billion in the first quarter of fiscal year 2027 and increased 30% (up 31% in constant currency).",
        "Revenue in Devices and Consumer was $15.5 billion in the first quarter of fiscal year 2027.",
      ],
      expect: { tables: { "Segments (Q1 FY27)": [["Microsoft Cloud", "$63.9B", "69.2% (calculated)", ""], ["Devices and Consumer", "$15.5B", "16.8% (calculated)", ""]] } },
    },
    {
      kind: "guidance",
      name: "last year's result beside the guidance ('(2025: €21.02 billion)') isn't previous guidance: New, not Raised",
      units: ["SAP expects cloud revenue of €25.8 billion to €26.2 billion in 2026 (2025: €21.02 billion)."],
      expect: { tables: { Guidance: [["Revenue", "2026", "€25.8B–€26.2B", "", "New"]] } },
    },
    {
      kind: "guidance",
      name: "SAP's outlook: each growth range is its own metric's growth, never Revenue (and never conflicts with the revenue range)",
      units: [
        { text: "To generate cloud revenue towards the upper end of the outlook range of €25.8 – 26.2 billion at constant currencies (2025: €21.02 billion), up 23% to 25% at constant currencies.", listIntro: "For 2026, SAP is updating its cloud revenue and cloud and software revenue outlook and now expects:" },
        { text: "To generate cloud and software revenue towards the upper end of the outlook range of €36.3 – 36.8 billion at constant currencies (2025: €32.54 billion), up 12% to 13% at constant currencies.", listIntro: "For 2026, SAP is updating its cloud revenue and cloud and software revenue outlook and now expects:" },
      ],
      expect: {
        tables: {
          Guidance: [
            ["Revenue", "2026", "€25.8B–€26.2B", "", "New"],
            ["Cloud revenue growth", "2026", "23%–25%", "", "New"],
            ["Revenue", "2026", "€36.3B–€36.8B", "", "New"],
            ["Cloud and software revenue growth", "2026", "12%–13%", "", "New"],
          ],
        },
        checks: [],
      },
    },
    {
      kind: "guidance",
      name: "guidance bullets under an intro line ('outlook for the fourth quarter of fiscal 2027 … as follows:') take its period: no 'No period found' flag",
      units: [
        { text: "Revenue is expected to be $130.0 billion, plus or minus 3%.", listIntro: "NVIDIA's outlook for the fourth quarter of fiscal 2027, which includes an additional week, is as follows:" },
        { text: "GAAP and non-GAAP gross margins are expected to be between 71.0% and 72.0%.", listIntro: "NVIDIA's outlook for the fourth quarter of fiscal 2027, which includes an additional week, is as follows:" },
        { text: "GAAP and non-GAAP operating expenses are expected to be approximately $11.0 billion and $10.7 billion, respectively.", listIntro: "NVIDIA's outlook for the fourth quarter of fiscal 2027, which includes an additional week, is as follows:" },
      ],
      expect: { checks: [] },
    },
    // ---- Worth checking ----
    {
      kind: "checks",
      name: "two columns of one table row (IFRS and non-IFRS side by side) with different values: no flag",
      units: [{ row: ["Operating profit", "€2,930", "€3,030"], headers: ["", "Q3 2026", "Q3 2026"], scale: "million" }],
      expect: { checks: [] },
    },
    {
      kind: "checks",
      name: "the size of an effect ('negative impacts of €0.1 billion') isn't the metric: no flag",
      units: [
        { row: ["Operating profit", "€2,487"], headers: ["", "Q3 2025"], scale: "million" },
        "Operating profit growth benefited from prior year negative impacts of €0.1 billion recorded in the third quarter of 2025.",
      ],
      expect: { checks: [] },
    },
    {
      kind: "checks",
      name: "the same figure in prose and a table with different values: flagged",
      units: ["Revenue was $482.6 million in the third quarter of 2026.", { row: ["Revenue", "$480.1"], headers: ["", "Q3 2026"], scale: "million" }],
      expect: { checks: ["Revenue for Q3 2026 appears as $482.6M and $480.1M.", NO_COMPARISON_500.replace("$500M", "$482.6M")] },
    },
    {
      kind: "checks",
      name: "the same figure rounded differently ($36.6 billion and $36,629 million): no flag",
      units: ["Revenue was $36.6 billion in the third quarter of 2026.", { row: ["Revenue", "$36,629"], headers: ["", "Q3 2026"], scale: "million" }],
      expect: { checks: [NO_COMPARISON_500.replace("$500M", "$36.6B")] },
    },
    {
      kind: "checks",
      name: "a stated margin beyond rounding of the calculated one (20.0% against 90/500 = 18.0%): flagged",
      units: [
        "Revenue was $500 million in the third quarter of 2026.",
        "Operating income was $90 million in the third quarter of 2026.",
        "Operating margin was 20.0% in the third quarter of 2026.",
      ],
      expect: {
        tables: { "Margins and ratios: GAAP / reported": [["Operating margin", "20.0%"]] },
        checks: ["Operating margin for Q3 2026 is stated as 20.0%; from operating income $90M (Q3 2026) and revenue $500M (Q3 2026) it works out at 18.0%.", NO_COMPARISON_500],
      },
    },
    {
      kind: "checks",
      name: "a stated margin one rounding step off (17.5% against 84.0/482.6 = 17.39%-17.42%): flagged",
      units: [
        "Revenue was $482.6 million in the third quarter of 2026.",
        "Operating income was $84.0 million in the third quarter of 2026.",
        "Operating margin was 17.5% in the third quarter of 2026.",
      ],
      expect: {
        checks: [
          "Operating margin for Q3 2026 is stated as 17.5%; from operating income $84.0M (Q3 2026) and revenue $482.6M (Q3 2026) it works out at 17.4%.",
          NO_COMPARISON_500.replace("$500M", "$482.6M"),
        ],
      },
    },
    {
      kind: "checks",
      name: "stated growth beyond rounding of the calculated growth (+25.0% against 120/100 = +20.0%): flagged",
      units: [{ row: ["Revenue", "$120.0", "$100.0", "+25.0%"], headers: Q3, scale: "million" }],
      expect: { checks: ["Revenue growth for Q3 2026 is stated as +25.0%; $120.0M against $100.0M works out at +20.0%."] },
    },

    // ---- The number checker never accepts calculated figures ----
    {
      kind: "checker",
      name: "an AI sentence with a calculated margin is dropped; one with page figures is kept",
      units: LILYPAD_ROWS,
      summary: "Net margin was 12.7% in Q3 2026. Gross profit rose 19.1% to $209.9M in Q3 2026.",
      keep: [false, true],
      calculated: ["12.7%"],
    },
    {
      kind: "checker",
      name: "an AI sentence with a calculated GAAP vs non-GAAP gap is dropped",
      units: [
        { row: ["Operating income", "$28,440", "$18,642"], headers: ["", "Q2 FY26", "Q2 FY25"], title: "GAAP", scale: "million" },
        { row: ["Operating income", "$30,165", "$19,937"], headers: ["", "Q2 FY26", "Q2 FY25"], title: "Non-GAAP", scale: "million" },
      ],
      summary: "Non-GAAP operating income was $1.7B above GAAP operating income in Q2 FY26.",
      keep: [false],
      calculated: ["$1.7B"],
    },
  ];

  if (typeof window !== "undefined") window.FrogbotAnalysisCases = cases;
  if (typeof module !== "undefined" && module.exports) module.exports = cases;
})();
