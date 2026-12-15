// Frogbot: fact records (milestone 2, step 10). One clean record per figure the frog caught,
// the data behind the end-of-run stat card. Pure: it reads the chosen targets' units (from
// extract.js and score.js) and never touches the page.
(() => {
  const Score =
    (typeof window !== "undefined" && window.FrogbotScore) ||
    (typeof require !== "undefined" ? require("./score.js") : null);

  // ---------------------------------------------------------------------------
  // Vocabulary
  // ---------------------------------------------------------------------------

  // Finance terms and their canonical labels. Specific terms come first: on the same end
  // position the longer match wins anyway ("gross margin" over "margin").
  const TERMS = [
    ["Effective tax rate", /\beffective tax rates?\b/gi],
    ["Tax rate", /\btax rates?\b/gi],
    ["Free cash flow", /\bfree cash flows?\b/gi],
    ["Operating cash flow", /\b(?:operating cash flows?|cash (?:flow )?from operations|net cash (?:provided by|from|generated (?:by|from)) operating activities)\b/gi],
    ["Gross margin", /\bgross margins?\b/gi],
    ["Operating margin", /\boperating margins?\b/gi],
    ["Net margin", /\bnet (?:profit )?margins?\b/gi],
    // EBITDA and EBIT are their own metrics, not operating income ("Adjusted EBITDA" is EBITDA,
    // qualified "adjusted").
    ["EBITDA", /\bEBITDA\b/g],
    ["EBIT", /\bEBIT\b/g],
    ["Gross profit", /\bgross profits?\b/gi],
    ["Operating income", /\b(?:operating (?:income|profits?|loss)|income from operations)\b/gi],
    ["Operating expenses", /\b(?:operating expenses?|opex)\b/gi],
    ["Net income", /\bnet (?:income|profits?|earnings|loss)\b/gi],
    ["EPS", /\b(?:EPS|(?:net )?(?:income|earnings) per (?:diluted |basic )?(?:common )?share|earnings per (?:diluted |basic )?(?:common )?share)\b/gi],
    ["Capital expenditure", /\b(?:capital (?:expenditures?|spending)|capex)\b/gi],
    ["Dividend", /\bdividends?\b/gi],
    ["Buyback", /\b(?:buybacks?|share repurchases?|repurchases?)\b/gi],
    ["Revenue", /\b(?:revenues?|net sales|sales|turnover)\b/gi],
    ["Cash", /\bcash(?: and (?:cash )?equivalents)?\b/gi],
    // Net debt, debt and net cash are different figures; the longer match wins, so "net debt"
    // is never just "Debt".
    ["Net debt", /\bnet debt\b/gi],
    ["Net cash", /\bnet cash(?: position)?\b/gi],
    ["Debt", /\b(?:total |gross )?debt\b/gi],
    ["Margin", /\bmargins?\b/gi],
    ["Profit", /\bprofits?\b/gi],
    ["Earnings", /\bearnings\b/gi],
    ["Market cap", /\bmarket (?:cap|capitalization|value)\b/gi],
  ];
  // Market figures in news: index moves, share-price moves, futures, bond yields, IPO prices
  // and valuations. Only for moves (percentages and points) and, for money, prices and
  // valuations; and only when no company metric is nearer the figure. Labels are built from the
  // match: "S&P 500 futures", "Nvidia shares", "10-year Treasury yield".
  const INDEX_NAME = {
    "dow jones industrial average": "Dow", "dow jones": "Dow", dow: "Dow", "s&p": "S&P 500", "s&p 500": "S&P 500",
    nasdaq: "Nasdaq", "nasdaq composite": "Nasdaq", "nasdaq 100": "Nasdaq 100", "nasdaq-100": "Nasdaq 100",
    "s&p/asx 200": "S&P/ASX 200", "hang seng index": "Hang Seng", "nikkei": "Nikkei 225", "vix": "VIX",
  };
  const MARKET_TERMS = [
    {
      moves: true,
      re: /\b(S&P\/ASX 200|S&P 500|S&P|Nasdaq(?:[ -]100| Composite)?|Dow Jones Industrial Average|Dow Jones|Dow|FTSE 100|FTSE 250|Kospi|Nikkei(?: 225)?|Topix|DAX|Stoxx 600|Euro Stoxx 50|Hang Seng(?: Index)?|CSI 300|CAC 40|Russell 2000|Shanghai Composite|Sensex|Nifty 50|VIX)(\s+futures)?\b/g,
      label: (m) => (INDEX_NAME[m[1].toLowerCase()] || m[1]) + (m[2] ? " futures" : ""),
    },
    {
      moves: true,
      re: /\b(\d{1,2}-year)\s+(?:(Treasury|gilt|Bund|bond|note)\s+)?yields?\b|\byields? on (?:the )?(\d{1,2}-year)\s+(Treasury|gilt|Bund|bond|note)s?\b/gi,
      label: (m) => `${m[1] || m[3]} ${(m[2] || m[4] || "Treasury").replace(/^treasury$/i, "Treasury")} yield`,
    },
    {
      moves: true,
      prices: true,
      shares: true,
      // "Shares of Nvidia", "Nvidia shares", "Anthropic’s stock (price)", "the stock", "the AI
      // lab’s stock". A price ("$122.90 per share", "a price of $118.62") is "<Name> share price".
      re: /\b[Ss]hares of ((?:[A-Z][\w&.'’-]*)(?:\s+[A-Z][\w&.'’-]*){0,2})|\b([A-Z][\w&.'’-]*(?:\s+[A-Z][\w&.'’-]*){0,2}?)(?:['’]s)?\s+(?:shares|stock)(?:\s+price)?\b|\b(?:[Ss]hare|[Ss]tock) price\b|\b(?:[Tt]he|[Ii]ts|[Tt]heir)\s+(?:[\w-]+\s+){0,2}?(?:[\w-]+['’]s\s+)?(?:stock|shares)(?:\s+price)?\b/g,
      label: (m, price) => {
        const name = cleanName(collapse(m[1] || m[2] || ""));
        const named = name && !/^(?:The|Its|Their|Class|Common|A|An)$/i.test(name);
        if (price) return named ? `${name.replace(/['’]s$/, "")} share price` : "Share price";
        return named ? `${name.replace(/['’]s$/, "")} shares` : "Shares";
      },
    },
    { prices: true, re: /\b(?:initial public offering|IPO|offering|listing)(?:\s*\(IPO\))?\s+price\b|\bpriced (?:its |the )?(?:IPO|shares|offering) at\b|\b(?:expected to be )?priced (?:above|below|within|at the (?:top|bottom) of)\b[^.;]{0,30}\brange\b|\b(?:price|pricing|marketed) range\b/gi, label: () => "IPO price" },
    { prices: true, re: /\bvaluation\b|\bvalued at\b|\bvaluing (?:it|the company) at\b/gi, label: () => "Valuation" },
  ];

  // The market term ending closest before `pos` within [from, pos), for a figure of this type.
  // pricey: the words make the figure a share price ("$122.90 per share", "a price of", "at",
  // "below"); without them, money next to "Nvidia shares" isn't a price ("repurchased 1.1
  // million shares for $48.5 million"). sharesOnly: only the shares/stock terms.
  const PRICE_WORDS = /\b(?:price of|priced at|high of|low of|at|below|above|under|past|to)\s+(?:the\s+|a\s+|an\s+|its\s+)?(?:about\s+|around\s+|nearly\s+|roughly\s+)?$/i;
  function marketTermBefore(text, from, pos, type, pricey = false, sharesOnly = false) {
    const move = type === "percent" || type === "percentagePoints" || type === "basisPoints";
    const price = type === "money" || type === "perShare";
    const slice = text.slice(from, pos);
    let best = null;
    for (const t of MARKET_TERMS) {
      if (!((move && t.moves) || (price && t.prices))) continue;
      if (sharesOnly && !t.shares) continue;
      t.re.lastIndex = 0;
      for (const m of slice.matchAll(t.re)) {
        if (price && !move && t.moves && !/\bprice\b/i.test(m[0]) && !(t.shares && (type === "perShare" || pricey))) continue;
        const end = m.index + m[0].length;
        if (!best || end > best.end) best = { label: t.label(m, price && t.shares), start: from + m.index, end: from + end, length: m[0].length, market: true };
      }
    }
    return best;
  }
  // Growth drivers: "Approx. 4% currency tailwind", "Approx. 4% headwind from acquisitions and
  // divestitures". Tailwinds push growth up, headwinds down.
  const DRIVER_AFTER = /^\s*(currency|foreign exchange|FX|structural|price\/mix|pricing)?\s*(tailwind|headwind)s?(?:\s+from\s+([^.;,(]+?))?(?:\d+)?(?=$|[.;,(\s]*$|\s*[.;,(])/i;
  function driverFor(after) {
    const m = after.match(DRIVER_AFTER);
    if (!m) return null;
    const what = collapse((m[1] || m[3] || "").replace(/\d+$/, ""));
    let label;
    if (/currency|foreign exchange|\bfx\b/i.test(what)) label = "Currency impact";
    else if (/acquisition|divestiture|structural/i.test(what)) label = "Acquisitions/divestitures impact";
    else if (what) label = `${what.charAt(0).toUpperCase()}${what.slice(1)} impact`;
    else return null;
    return { label, direction: /tailwind/i.test(m[2]) ? "up" : "down" };
  }

  // A clause's subject before its change word, when no metric is named: "Sparkling flavors grew
  // 3%" (a category), "CoreWeave advanced 8%" (a company's shares, on a page that isn't one
  // company's own).
  const SUBJECT_MOVE = /^([A-Z][\w&.'’-]*(?:\s+[\w&.'’-]+){0,4}?)\s+(grew|increased|decreased|declined|rose|fell|was up|was down|were up|were down|advanced|gained|climbed|jumped|slipped|shed|slid|dropped|rallied|tumbled|surged|sank|soared|plunged|added|lost)\s+(?:by\s+)?(?:about\s+|approximately\s+|nearly\s+|over\s+|more than\s+|almost\s+|roughly\s+)?$/;
  const MARKET_VERB = /^(?:advanced|gained|climbed|jumped|slipped|shed|slid|dropped|rallied|tumbled|surged|sank|soared|plunged|added|lost)$/i;
  const SUBJECT_STOP_WORD = /^(?:The|It|Its|This|That|These|Those|They|We|Our|Their|He|She|His|Her|There|Which|What|Shares|Stocks|Stock|Prices?|Revenue|Sales|Volume|Growth)$/;
  function clauseSubject(before, pageCompany) {
    const s = before.replace(/^[\s,;:·•▪*–—-]+/, "").replace(/^(?:while|and|but|whereas|as|with|although|though)\s+/i, "");
    const m = s.match(SUBJECT_MOVE);
    if (!m) return null;
    const words = m[1].split(/\s+/);
    if (SUBJECT_STOP_WORD.test(words[0]) || words.some((w) => /^(?:the|a|an|of|in|for|to|was|were|is|its|their|our)$/i.test(w))) return null;
    const proper = words.every((w) => /^[A-Z0-9]/.test(w));
    if (proper && MARKET_VERB.test(m[2]) && !pageCompany) return { label: `${m[1].replace(/['’]s$/, "")} shares`, market: true };
    return { label: m[1].charAt(0) + m[1].slice(1), subject: true };
  }

  // "with heavyweights Samsung Electronics and SK Hynix climbing 4.47% and 5.83% respectively":
  // each company's own move.
  const NAMES_RESPECTIVELY = /\b([A-Z][\w&.-]*(?:\s+[A-Z][\w&.-]*){0,2})\s+and\s+([A-Z][\w&.-]*(?:\s+[A-Z][\w&.-]*){0,2})\s+(?:were\s+)?(climbing|rising|gaining|advancing|falling|sliding|dropping|losing|shedding|jumping|rose|fell|gained|climbed|advanced|dropped|lost|shed|jumped|up|down)\b(?:[^.;]|\.\d)*?\brespectively\b/;

  // Economic data in news: exports, imports, shipments, GDP, inflation, jobs. Labelled with the
  // country (from the clause, else its paragraph): "Japan semiconductor equipment exports",
  // "Japan exports to China".
  const ECON_NOUN = /\b(exports?|imports?|shipments?|GDP|gross domestic product|inflation|consumer prices|CPI|unemployment(?: rate)?|jobless rate|retail sales|industrial (?:production|output)|factory output|trade (?:surplus|deficit)|payrolls)\b/gi;
  const COUNTRY = [
    ["Japan", /\b(?:Japan(?:ese)?|Tokyo)(?:['’]s)?\b/],
    ["China", /\b(?:China|Chinese|Beijing|mainland)(?:['’]s)?\b/],
    ["US", /\b(?:U\.S\.|United States|America(?:n)?|Washington)(?:['’]s)?(?=\W|$)/],
    ["UK", /\b(?:U\.K\.|UK|Britain|British|London)(?:['’]s)?(?=\W|$)/],
    ["Germany", /\b(?:German(?:y)?|Berlin)(?:['’]s)?\b/],
    ["Eurozone", /\b(?:euro ?zone|Eurozone)(?:['’]s)?\b/i],
    ["South Korea", /\b(?:South Korea(?:n)?|Seoul)(?:['’]s)?\b/],
    ["India", /\b(?:India(?:n)?)(?:['’]s)?\b/],
    ["Australia", /\b(?:Australia(?:n)?)(?:['’]s)?\b/],
    ["Canada", /\b(?:Canada|Canadian)(?:['’]s)?\b/],
    ["France", /\b(?:France|French)(?:['’]s)?\b/],
    ["Taiwan", /\b(?:Taiwan(?:ese)?)(?:['’]s)?\b/],
  ];
  const countryIn = (text, not) => {
    for (const [name, re] of COUNTRY) if (name !== not && re.test(text || "")) return name;
    return null;
  };
  function economyLabel(clauseBefore, paragraph) {
    ECON_NOUN.lastIndex = 0;
    const nouns = [...clauseBefore.matchAll(ECON_NOUN)];
    if (!nouns.length) return null;
    const to = clauseBefore.match(/\b(?:shipments|exports)\s+to\s+((?:the\s+)?[A-Z][\w.]*(?:\s+[A-Z][\w.]*)?)/);
    if (to) {
      const dest = to[1].replace(/^the\s+/, "");
      const destName = countryIn(dest) || dest;
      // Not another destination ("climbed 23.9% to the U.S."): the exporter.
      const notDestinations = (s) => String(s || "").replace(/\bto\s+(?:the\s+)?(?:U\.S\.|U\.K\.|[A-Z][\w.]*)/g, " ");
      const from = countryIn(notDestinations(clauseBefore.replace(to[0], "")), destName) || countryIn(notDestinations(paragraph), destName);
      return `${from ? `${from} ` : ""}exports to ${destName}`.replace(/^e/, (c) => (from ? c : c.toUpperCase()));
    }
    const country = countryIn(clauseBefore) || countryIn(paragraph);
    const of = clauseBefore.match(/\b(?:shipments|exports|imports)\s+of\s+([a-z][\w\s-]{2,40}?)(?=\s+(?:that|which|have|has|were|was|rose|fell|jumped|climbed|grew)\b|$)/i);
    const noun = nouns[nouns.length - 1][1].toLowerCase();
    const kind = /shipment|export/.test(noun) || /\bexports?\b/i.test(clauseBefore) ? "exports" : noun;
    const label = of ? `${of[1].trim()} ${/import/.test(noun) ? "imports" : "exports"}` : /^(?:gdp|cpi)$/.test(noun) ? noun.toUpperCase() : kind;
    const text = `${country ? `${country} ` : ""}${label}`;
    return text.charAt(0).toUpperCase() + text.slice(1);
  }

  // The company a figure is about, when the words right around it name one: "just below Meta at
  // $1.6 trillion", "Meta’s market cap of $1.6T", "Alphabet’s revenue was $94.9B". Repeats of a
  // figure only merge for the same subject, so two companies' figures never become one.
  const SUBJECT_STOP = /^(?:The|This|That|These|Those|It|Its|Their|Our|We|A|An|In|On|At|For|By|As|And|But|Or|Of|To|With|From|After|Before|While|Shares?|Stock|Revenues?|Sales|Net|Gross|Operating|Total|Diluted|Basic|Adjusted|Comparable|Organic|Reported|Free|Cash|Market|GAAP|IFRS|EPS|IPO|EBITDA|EBIT|Q[1-4]|FY\d*|H[12]|Fiscal|Full|Third|Second|First|Fourth|January|February|March|April|May|June|July|August|September|October|November|December|Monday|Tuesday|Wednesday|Thursday|Friday|Saturday|Sunday|EST|ET|GMT|UK|US|U\.S\.|Guidance|Outlook)$/;
  const NAME = String.raw`([A-Z][\w&.-]*(?:\s+[A-Z][\w&.-]*){0,2})`;
  const SUBJECT_AT = new RegExp(String.raw`\b${NAME}(?:['’]s)?\s+(?:at|was|were|is|stood at|sits at|ended at|closed at|reached|hit|valued at)\s+(?:about\s+|nearly\s+|around\s+|roughly\s+|almost\s+|approximately\s+|over\s+)?$`);
  const SUBJECT_OWNS = new RegExp(String.raw`\b${NAME}['’]s\s+$`);
  function subjectOf(text, cs, pos, term) {
    const named = (m) => {
      if (!m) return null;
      const name = collapse(m[1]);
      return name.split(" ").some((w) => SUBJECT_STOP.test(w)) ? null : name;
    };
    return named(text.slice(cs, pos).match(SUBJECT_AT)) || (term && term.start >= cs ? named(text.slice(cs, term.start).match(SUBJECT_OWNS)) : null);
  }
  // "the $83 IPO price": the term follows the figure.
  const IPO_AFTER = /^\s*(?:IPO|initial public offering|offering|listing)\s+price\b/i;

  // A share price's direction from its wording: "hit an all-time high of $122.90" (up), "a
  // record low of" (down).
  const PRICE_HIGH = /\b(?:all[\s-]time|record|new|fresh|52[\s-]week)\s+highs?\b[^.;,]{0,20}$/i;
  const PRICE_LOW = /\b(?:all[\s-]time|record|new|fresh|52[\s-]week)\s+lows?\b[^.;,]{0,20}$/i;

  const TOPIC_OF_LABEL = {
    Revenue: "revenue/sales",
    "Gross profit": "gross profit",
    "Operating income": "operating income",
    "Net income": "net income",
    Profit: "net income",
    Earnings: "net income",
    EPS: "EPS/per share",
    "Gross margin": "margin",
    "Operating margin": "margin",
    "Net margin": "margin",
    Margin: "margin",
    EBITDA: "EBIT/EBITDA",
    EBIT: "EBIT/EBITDA",
    "Free cash flow": "cash flow",
    "Operating cash flow": "cash flow",
    Debt: "debt",
    "Net debt": "debt",
    "Net cash": "debt",
    Dividend: "dividend/buyback",
    Buyback: "dividend/buyback",
  };
  const PER_SHARE_LABELS = new Set(["EPS", "Dividend"]);
  // Metrics that are percentages themselves: a percentage of one is the level, not its growth.
  const RATE_METRICS = new Set(["Gross margin", "Operating margin", "Net margin", "Margin", "Effective tax rate", "Tax rate"]);
  // Words between a metric and a guided percentage that make it the metric's growth.
  const GROWTH_BETWEEN = /\b(?:growth|grow|grows|growing|increase|increases|decline|declines|up|down)\b/i;
  // A lower-case line of business just before the metric ("cloud and software revenue").
  const BUSINESS_LINE = String.raw`(?:cloud|software|services?|subscriptions?|products?|hardware|advertising|licen[cs]es?)`;
  const GROWTH_LEAD = new RegExp(String.raw`\b(${BUSINESS_LINE}(?:\s+and\s+${BUSINESS_LINE})?)\s+$`, "i");

  // Words that change a figure's meaning. Segment names are found separately.
  const FIXED_QUALIFIER = /^(?:GAAP|non-GAAP|adjusted|diluted|basic|organic|constant-currency|comparable|underlying|currency-neutral)$/i;
  // Capitalised words that aren't segment names when they sit before a finance term.
  const NOT_SEGMENT = /^(?:The|A|An|Its|Their|Our|His|Her|This|That|Total|Net|Quarterly|Annual|Record|New|Strong|Overall|Company|Group|Full-year|Fiscal|Second-quarter|Third-quarter|Fourth-quarter|First-quarter|Q[1-4]|H[12]|GAAP|Non-GAAP|Adjusted|Diluted|Basic|Chief|Executive|Officer|Financial|Chair|Chairman|Chairwoman|President|Director|CEO|CFO|COO)$/;
  // Speakers and job titles: never a segment or a qualifier.
  const PERSON_TITLE = /\b(?:Chief|Executive|Officer|Chair(?:man|woman)?|President|Director|CEO|CFO|COO|said|says)\b/;
  // Headings that are section titles rather than segment names.
  const GENERIC_HEADING = /^(?:highlights?|summary|overview|outlook|results?|financial|quarterly|full[\s-]year|fourth|third|second|first|q[1-4]|recent|business|key|about|forward|conference|cfo|commentary|earnings|segments?|performance|guidance|dividends?|capital|returns?|news|update)\b/i;

  const KEY_TYPES = new Set(["money", "perShare", "percent", "basisPoints", "percentagePoints", "multiple"]);
  const WHEN_TYPES = new Set(["period", "date", "year"]);
  const POINTS_OR_PERCENT = new Set(["percent", "basisPoints", "percentagePoints"]);
  const CHANGE_BEFORE =
    /\b(?:up|down|rose|rise|fell|fall|grew|grow|increased?|decreased?|declined?|jumped|climbed|slipped|gained|lost|expanded|contracted|improved|widened|narrowed|dropped|surged|soared|plunged|slid|raised|cut|lowered|boosted|trimmed|added|rallied|tumbled|slumped|sank|shed|retreated|advanced|popped|spiked|rocketed|skyrocketed|leapt|leaped|rebounded|dipped|tanked|sagged|surging|soaring|jumping|climbing|rising|rallying|gaining|popping|spiking|rebounding|falling|sliding|tumbling|slumping|sinking|plunging|dropping|dipping|tanking|by|increase of|decrease of|decline of|growth(?: rate)? of|gain of|drop of|rise of|(?:increase|decrease|decline|growth|gain|drop|rise) (?:was|were|is)(?:\s+at)?)\s+(?:by\s+)?(?:about\s+|approximately\s+|roughly\s+|nearly\s+|almost\s+|more than\s+|over\s+|just over\s+|just under\s+|under\s+|around\s+|some\s+|less than\s+|close to\s+)?$/i;
  const CHANGE_AFTER = /^\s*(?:(?:year|quarter)[\s-](?:over|on)[\s-](?:year|quarter)|sequential(?:ly)?\b|from\b|higher|lower|increase|decrease|growth|rise|gain|jump|drop|decline)/i;
  const CHANGE_HEADER = /\b(?:change|chg|q\/q|y\/y|yoy|qoq|growth|vs\.?|increase|decrease|%)\b|%/i;
  // Estimates: "Analysts expected revenue of $10.2B" (an analyst subject, no comma between),
  // "the consensus estimate of $1.35", or "the $2.98 consensus" / "the 29.2% expectation".
  // "above consensus estimates, with 24% having reported" is not an estimate.
  const ESTIMATE_SUBJECT = /\b(?:analysts?|Wall Street|the Street|economists?|forecasters?)\b[^.;,]{0,40}$/i;
  const ESTIMATE_DIRECT = /\b(?:consensus|estimates?|expectations?|forecasts?)\s+(?:estimates?\s+)?(?:of|for|at|was|were|is|stood at|calls? for|called for)\s+(?:about\s+|around\s+|approximately\s+|roughly\s+)?$/i;
  const ESTIMATE_AFTER = /^\s*(?:consensus|analyst|estimate|expectation|expected by analysts)/i;
  const CLAUSE_BREAK = /;|:\s|,\s*(?:and|but|yet|while|whereas|although|though)\s|\s(?:while|whereas|but)\s/gi;
  const COMPARISON_MARKER = /over|on[\s-]year|sequential|yoy|qoq|[yq]\/[yq]/i;

  // Direction (step 11). A word must make the direction plain; anything else gives none.
  // "Flip" words change meaning with their subject ("the loss narrowed", "the decline
  // eased"), so for now they give no direction either.
  const UP_WORD = /^(?:rose|rise|rises|rising|grew|grow|grows|growing|growth|increased|increase|increases|increasing|jumped|jump|jumps|climbed|climb|climbs|surged|surge|surges|gained|gain|gains|improved|improve|improves|expanded|expand|expands|up|higher|beat|beats|topped|tops|exceeded|exceeds|record|added|adds|rallied|rally|rallies|advanced|advances|soared|soars|popped|pops|spiked|spikes|rocketed|skyrocketed|leapt|leaped|rebounded|rebounds|surging|soaring|jumping|climbing|rallying|gaining|advancing|popping|spiking|rebounding|leaping)$/i;
  const DOWN_WORD = /^(?:fell|fall|falls|falling|declined|decline|declines|declining|decreased|decrease|decreases|dropped|drop|drops|slipped|slips|slid|slide|slides|shrank|shrink|shrinks|shrunk|contracted|contracts|contraction|down|lower|missed|miss|misses|tumbled|tumbles|slumped|slumps|lost|loses|shed|sheds|sank|sinks|plunged|plunges|retreated|retreats|dipped|dips|tanked|tanks|sagged|sags|sliding|tumbling|slumping|sinking|plunging|dropping|dipping|tanking|shedding|losing|retreating|slipping)$/i;
  const FLAT_WORD = /^(?:unchanged|flat|steady|stable)$/i;
  const FLIP_WORD = /^(?:narrowed|narrowing|narrows|widened|widening|widens|eased|easing|eases|moderated|moderating|softened|softening|slowed|slowing|slows|deepened|deepening|accelerated|accelerating|decelerated|decelerating)$/i;
  const NEGATION = /^(?:not|no|never|without|failed|fail|fails|longer|cannot)$|n['’]t$/i;
  // The earlier value in a comparison: "up 14.2% from $422.6 million".
  // "from $4.8 billion", "versus 32.0%", "up from its previous range of $1.80 billion".
  const PRIOR_BEFORE =
    /\b(?:from|compared (?:with|to)|versus|vs\.?|against)\s+(?:(?:its|the|our|a)\s+)?(?:(?:previous|prior|earlier|original)\s+)?(?:(?:range|guidance|forecast|outlook|estimate|target)\s+(?:of\s+)?)?(?:about\s+|approximately\s+|roughly\s+|around\s+|c\.\s?)?$/i;
  // "(2025: €21.02 billion)", "(FY 2025/26: £3.1bn)": last year's figure in brackets.
  const PRIOR_YEAR_LABEL = /\(\s*(?:FY\s?)?(?:19|20)\d{2}(?:\/\d{2})?\s*:\s*$/i;
  // Words after a value that make it an earlier one: "$1.12 reported a year earlier", "32.0% in
  // the prior year", "$4.1 billion in the year-ago quarter". The words become its period.
  const PRIOR_AFTER =
    /^\s*,?\s*(?:(?:reported|recorded|posted|achieved|delivered)\s+)?(?:(?:in|for|during|over)\s+)?(?:the\s+)?(a\s+year\s+(?:earlier|ago|before)|(?:prior|previous)[\s-](?:year|quarter|period)(?:['’]s)?(?:\s+(?:quarter|period))?|year[\s-]ago(?:\s+(?:quarter|period))?|last\s+year|same\s+(?:quarter|period)\s+(?:last|a)\s+year)\b/i;
  // A table cell showing a fall: "(3)%", "($1.2)", "(2.7) pts", "(62" (some tables put the
  // closing bracket in the next cell), "-3%", "−0.4". Not a footnote marker like "(1)".
  const NEGATIVE_CELL =
    /^(?:\(\s*[$€£¥]?\s?(?:\d[\d,]*\.\d+|\d{2,}[\d,]*|\d+(?=\s*\)?\s*(?:%|pts?|bps)))\s*\)?\s*(?:%|pts?|bps)?|[-−]\s?[$€£¥]?\d[\d,.]*\s*(?:%|pts?|bps)?)$/;
  // A share of a group, not a metric: "83% of S&P 500 companies", "78% of companies",
  // "24% having released results". And "the five-year average of 78%" beside one of those.
  const SHARE_AFTER =
    /^\s*(?:of\s+(?:[\w&.-]+\s+){0,3}?(?:companies|firms|stocks|members|constituents|respondents|analysts|investors|businesses|households|people|issuers|them|those|these)\b|(?:having|have|has|had)\s+(?:already\s+)?(?:reported|released|beaten|beat|missed|topped|exceeded|posted))/i;
  const AVERAGE_BEFORE = /\baverage(?:\s+of)?\s+$/i;
  const TOLERANCE_BEFORE = /(?:plus or minus|\+\/-|\+\/−|±)\s*$/i;
  const ESTIMATE_NOUN = String.raw`(?:consensus|estimates?|expectations?|forecasts?|analysts?|the Street|Wall Street)`;
  const ABOVE_ESTIMATE = new RegExp(String.raw`\b(?:beat|beats|beating)\b|\b(?:above|ahead of|topped|exceeded|surpassed)\s+(?:[\w-]+\s+){0,2}?` + ESTIMATE_NOUN + String.raw`\b`, "i");
  // A surprise against estimates, written right after the figure: "5.9% above estimates",
  // "$0.12 short of consensus". The figure is the size of the beat or miss, not the metric.
  const SURPRISE_AFTER = new RegExp(
    String.raw`^\s*(above|ahead of|better than|below|short of|behind|worse than)\s+(?:[\w-]+\s+){0,2}?` + ESTIMATE_NOUN + String.raw`\b`,
    "i"
  );
  const BELOW_ESTIMATE = new RegExp(String.raw`\b(?:missed|misses|missing)\b|\b(?:below|short of|behind)\s+(?:[\w-]+\s+){0,2}?` + ESTIMATE_NOUN + String.raw`\b`, "i");
  // Sentiment: which way is good, for canonical metrics only.
  const UP_IS_GOOD = new Set([
    "Revenue", "EBITDA", "EBIT", "Net margin", "Net cash", "Gross profit", "Operating income", "Net income", "Profit", "Earnings", "EPS", "Gross margin",
    "Operating margin", "Margin", "Free cash flow", "Operating cash flow", "Cash", "Dividend", "Buyback",
  ]);
  const UP_IS_BAD = new Set(["Operating expenses", "Debt", "Net debt"]);
  const NEUTRAL_METRIC = new Set(["Capital expenditure"]);

  const CURRENCY_SYMBOL = { USD: "$", GBP: "£", EUR: "€", JPY: "¥", INR: "₹", CAD: "C$", AUD: "A$", HKD: "HK$" };
  const SCALE_FACTOR = { thousand: 1e3, million: 1e6, billion: 1e9, trillion: 1e12 };
  const CONFIDENCE_RANK = { high: 3, medium: 2, low: 1 };
  const PERIOD_CONFIDENCE = { clause: "high", sentence: "medium", table: "medium", listIntro: "medium", heading: "medium", page: "low" };

  // ---------------------------------------------------------------------------
  // Helpers
  // ---------------------------------------------------------------------------

  const collapse = (s) => (s || "").replace(/\s+/g, " ").trim();

  // [start, end) ranges of the clauses in a text.
  function clauses(text) {
    const cuts = [0];
    CLAUSE_BREAK.lastIndex = 0;
    for (const m of text.matchAll(CLAUSE_BREAK)) cuts.push(m.index + 1);
    cuts.push(text.length);
    const out = [];
    for (let i = 0; i < cuts.length - 1; i++) out.push([cuts[i], cuts[i + 1]]);
    return out;
  }
  const clauseIndex = (ranges, pos) => ranges.findIndex(([s, e]) => pos >= s && pos < e);

  // The finance term ending closest before `pos` within [from, pos): { label, start, end }.
  function termBefore(text, from, pos) {
    const slice = text.slice(from, pos);
    let best = null;
    for (const [label, re] of TERMS) {
      re.lastIndex = 0;
      for (const m of slice.matchAll(re)) {
        const end = m.index + m[0].length;
        if (!best || end > best.end || (end === best.end && m[0].length > best.length)) {
          best = { label, start: from + m.index, end: from + end, length: m[0].length };
        }
      }
    }
    return best;
  }

  // Qualifiers written directly before a term: "non-GAAP", "diluted", or a segment name
  // ("Data Center", "Gaming"); plus "<Name> segment" anywhere earlier in the clause.
  function qualifiersBefore(text, clauseStart, termStart) {
    const words = text.slice(clauseStart, termStart).replace(/\bcurrency\s+neutral\b/gi, "currency-neutral").trim().split(/\s+/).filter(Boolean);
    const fixed = [];
    const segment = [];
    for (let i = words.length - 1; i >= 0 && words.length - i <= 4; i--) {
      const w = words[i].replace(/[,()·•▪◦‣●■]/g, ""); // "•GAAP" (a bullet drawn as text) is GAAP
      if (FIXED_QUALIFIER.test(w)) fixed.unshift(w);
      else if (/^[A-Z][\w&.-]*$/.test(w) && !NOT_SEGMENT.test(w) && !/'s$|’s$/.test(w) && !fixed.length) segment.unshift(w);
      else break;
    }
    const seg = segmentPhrase(text.slice(clauseStart, termStart));
    // A ticker repeating the name adds nothing: "Meta Platforms META earnings".
    const named = segment.filter((w, i) => !segment.slice(0, i).some((x) => x.toUpperCase() === w.toUpperCase()));
    const segmentName = named.length ? named.join(" ") : seg || leadingSegment(text.slice(clauseStart, termStart));
    return [...fixed.map(normaliseQualifier), ...(segmentName ? [segmentName] : [])];
  }
  // A short name opening the clause right before the term: "Microsoft 365 consumer cloud"
  // revenue, "XBOX content and services" revenue, "Search and advertising" revenue. Only a
  // phrase of names and nouns (no verbs, articles or possessives), starting with a capital.
  const LEAD_STOP = /^(?:was|were|is|are|be|been|has|have|had|of|the|a|an|its|our|their|his|her|in|for|with|from|by|to|at|as|on|that|which|this|these|those|total|net|gross|operating|reported|reports|said|per|we|it|they|and\/or|while|but|also|record|quarterly|annual|fiscal|after|before|since|when|than|then|shares?|stocks?|expects?|sees?|rose|fell|grew|guides?|posts?|delivers?|reaches|reach|says|see|forecasts?|projects?|anticipates?|analysts?|economists?|estimates?|consensus)$/i;
  const INDEX_LEAD = /^(?:S&P|Nasdaq|Dow|FTSE|Kospi|Nikkei|Topix|DAX|Stoxx|Euro|Hang|CSI|CAC|Russell|Shanghai|Sensex|Nifty|VIX)\b/;
  function leadingSegment(lead) {
    const words = lead.replace(/^[\s·•▪*–—-]+/, "").replace(/\bcurrency\s+neutral\b/gi, "currency-neutral").trim().split(/\s+/).filter(Boolean)
      .map((w) => w.replace(/[,()]/g, ""))
      .filter((w) => w && !FIXED_QUALIFIER.test(w));
    if (!words.length || words.length > 6) return null;
    if (!/^[A-Z][\w&.-]*$/.test(words[0]) || NOT_SEGMENT.test(words[0]) || INDEX_LEAD.test(words[0])) return null;
    // Names and nouns only: no verbs ("expected", "rose"), prepositions or possessives.
    if (words.some((w) => LEAD_STOP.test(w) || /['’]s$/.test(w) || (/[a-z]ed$/i.test(w) && w.length > 4) || (/\d%|^\$|^\(?\d+\)?$/.test(w) && !/^\d+$/.test(w)))) return null;
    if (words.some((w) => /^(?:19|20)\d{2}$/.test(w))) return null;
    return words.join(" ");
  }
  // "<Name> segment" -> "Name", without a leading "The"/"Its".
  function segmentPhrase(text) {
    const m = text.match(/\b((?:[A-Z][\w&-]*\s){1,4})segment\b/);
    if (!m) return null;
    const words = m[1].trim().split(/\s+/);
    while (words.length && NOT_SEGMENT.test(words[0])) words.shift();
    return words.length ? words.join(" ") : null;
  }

  const normaliseQualifier = (q) => (/^non-gaap$/i.test(q) ? "non-GAAP" : /^gaap$/i.test(q) ? "GAAP" : /^currency-neutral$/i.test(q) ? "currency neutral" : q.toLowerCase());
  // "(non-GAAP)" written right after the metric: "operating income (non-GAAP) grew 14%".
  const QUALIFIER_AFTER = /^\s*\((non-GAAP|GAAP|adjusted|underlying|comparable)\)/i;

  // "GAAP and non-GAAP gross margins were 72.4% and 72.7%, respectively": qualifier per figure.
  function respectively(text, clauseRange) {
    const clause = text.slice(...clauseRange);
    if (!/respectively/i.test(clause)) return null;
    const m = clause.match(/\b(GAAP|non-GAAP|adjusted|basic|diluted)\s+and\s+(GAAP|non-GAAP|adjusted|basic|diluted)\b/i);
    return m ? [normaliseQualifier(m[1]), normaliseQualifier(m[2])] : null;
  }

  const labelFrom = (qualifiers, base) => {
    const lowerBase = /^(?:EPS|[A-Z]{2,})\b/.test(base) ? base : base.charAt(0).toLowerCase() + base.slice(1);
    const text = qualifiers.length ? `${qualifiers.join(" ")} ${lowerBase}` : base;
    return text.charAt(0).toUpperCase() + text.slice(1);
  };

  // A table row's header cell, cleaned: "Diluted earnings per share (1)" -> "Diluted earnings per share".
  const cleanRowHeader = (s) => collapse(s.replace(/\(\s*\d+\s*\)|\[\s*\d+\s*\]|\d+$/g, "").replace(/[:*†‡]+$/, ""));

  // Canonical label and qualifiers for a row header ("Diluted earnings per share" -> EPS, diluted).
  function labelForText(text) {
    const term = termBefore(text, 0, text.length);
    if (!term) return { base: text, qualifiers: [] };
    const qualifiers = qualifiersBefore(text, 0, term.start);
    const after = text.slice(term.end).match(QUALIFIER_AFTER);
    if (after && !qualifiers.includes(normaliseQualifier(after[1]))) qualifiers.unshift(normaliseQualifier(after[1]));
    return { base: term.label, qualifiers };
  }

  function periodOf(n) {
    if (!n) return null;
    return { text: n.raw, value: typeof n.value === "number" ? n.value : null };
  }
  const isPeriodNumber = (n) => !n.junk && WHEN_TYPES.has(n.type) && !n.decade && !COMPARISON_MARKER.test(n.raw);
  // The best period in a list intro or heading (real periods first, then the one nearest the end).
  function periodIn(text) {
    if (!text) return null;
    const found = Score.detectNumbers(text).filter(isPeriodNumber);
    return found.length ? bestPeriod(found, { start: text.length }) : null;
  }
  // "H1 2026/27" and "H1 26/27" are the same period.
  // ("third-quarter" and "third quarter" too.)
  const periodKey = (p) => (p ? collapse(p.text).toLowerCase().replace(/\b(?:19|20)(\d{2})\/(\d{2})\b/g, "$1/$2").replace(/(?<=[a-z])-(?=[a-z])/g, " ") : "");

  function symbol(currency) {
    if (!currency) return "";
    return CURRENCY_SYMBOL[currency] || `${currency} `;
  }

  function formatMoney(v, currency, perShare, decimals = null) {
    const sign = v < 0 ? "−" : "";
    const a = Math.abs(v);
    const sym = symbol(currency);
    if (perShare) return `${sign}${sym}${a.toFixed(Math.max(2, decimals || 0))}`;
    const one = (x) => (decimals == null ? x.toFixed(1).replace(/\.0$/, "") : x.toFixed(decimals));
    if (a >= 1e12) return `${sign}${sym}${one(a / 1e12)}T`;
    if (a >= 1e9) return `${sign}${sym}${one(a / 1e9)}B`;
    if (a >= 1e6) return `${sign}${sym}${one(a / 1e6)}M`;
    return `${sign}${sym}${a.toLocaleString("en-US", { maximumFractionDigits: 2 })}`;
  }

  function formatValue(v, f, decimals = null) {
    if (f.type === "money" || f.type === "perShare") return formatMoney(v, f.currency, f.perShare, decimals);
    const sign = f.signed && v > 0 ? "+" : v < 0 ? "−" : "";
    const a = Math.abs(v);
    // Counts a business reports read with separators and their unit: "486,000", "13.7 GWh".
    // With the page's decimal places when known ("71.0%" stays "71.0%", never "71%").
    const n = decimals == null ? String(a) : a.toFixed(decimals);
    const counted = decimals == null ? a.toLocaleString("en-US", { maximumFractionDigits: 2 }) : a.toLocaleString("en-US", { minimumFractionDigits: decimals, maximumFractionDigits: decimals });
    if (f.type === "count" && f.measure) return `${sign}${counted} ${f.measure}`;
    if (f.type === "count") return `${sign}${counted}`;
    if (f.type === "percent") return `${sign}${n}%`;
    if (f.type === "basisPoints") return `${sign}${n} bps`;
    if (f.type === "percentagePoints") return `${sign}${n} pts`;
    if (f.type === "multiple") return `${n}x`;
    return `${sign}${n}`;
  }

  function display(f) {
    if (f.low != null && f.high != null) {
      // Both ends at the page's precision ("$1.70 billion to $1.75 billion" -> "$1.70B–$1.75B",
      // "71.0% and 72.0%" -> "71.0%–72.0%"); "$1.86 billion to $1.88 billion" mustn't become
      // "$1.9B–$1.9B" either way: add a decimal if needed.
      const places = pagePlaces(f, true);
      let lo = formatValue(f.low, f, places);
      let hi = formatValue(f.high, { ...f, signed: false }, places);
      if (lo === hi) {
        lo = formatValue(f.low, f, 2);
        hi = formatValue(f.high, { ...f, signed: false }, 2);
      }
      return `${lo}–${hi}`;
    }
    return formatValue(f.value, f, pagePlaces(f));
  }

  // Decimal places as the page wrote them, so no digit the page states is rounded away:
  // "$54.0 billion" -> "$54.0B", "$1.75 billion" -> "$1.75B", "71.0%" -> "71.0%". Money only
  // when the display unit is the unit the page used (a table's "$46,743" in millions still
  // reads "$46.7B"). A range takes the most places either end shows.
  function pagePlaces(f, range = false) {
    if (!f.raw || !PLACES_TYPES.has(f.type)) return null;
    const raw = String(f.raw).split(/\s*(?:±|\+\/-|plus or minus)/i)[0];
    const found = [...raw.matchAll(/\d[\d,]*(?:\.(\d+))?/g)].slice(0, range ? 2 : 1);
    const places = Math.max(0, ...found.map((m) => (m[1] ? m[1].length : 0)));
    if (!places || places > 4) return null;
    if (f.type === "money" && f.perShare) return places;
    if (f.type === "money") {
      if (!f.scale) return null;
      const a = Math.max(Math.abs(range ? f.high : f.value), Math.abs(range ? f.low : 0));
      const unit = a >= 1e12 ? 1e12 : a >= 1e9 ? 1e9 : a >= 1e6 ? 1e6 : null;
      return unit === SCALE_FACTOR[f.scale] ? places : null;
    }
    if (f.type === "count" && f.scale) return null;
    return places;
  }
  const PLACES_TYPES = new Set(["money", "perShare", "percent", "basisPoints", "percentagePoints", "multiple", "count"]);

  // Same figure for merging: money compares significant digits within 0.5% (a table's
  // "$46,743" in millions is "$46.7 billion"); everything else must match exactly.
  // The size of the last digit a money figure shows: "$1.6T" -> 0.1T, "$482.6M" -> 0.1M, "$83" -> 1.
  const SHOWN_SCALE = { T: 1e12, B: 1e9, M: 1e6, K: 1e3 };
  function shownStep(f) {
    const m = String(f.display || "").split(/\s+±/)[0].match(/(\d[\d,]*)(?:\.(\d+))?\s*([TBMK])?(?![\w.])/);
    if (!m) return null;
    return (SHOWN_SCALE[m[3]] || 1) / 10 ** (m[2] ? m[2].length : 0);
  }
  // Of two money figures, the more precise one when the other is it rounded to the precision
  // shown ($1.58T is $1.6T to one decimal); else null.
  function roundedTwin(a, b) {
    const money = (t) => t === "money" || t === "perShare";
    if (!money(a.type) || !money(b.type) || (a.currency || null) !== (b.currency || null)) return null;
    if (a.low != null || b.low != null || typeof a.value !== "number" || typeof b.value !== "number") return null;
    const sa = shownStep(a);
    const sb = shownStep(b);
    if (!sa || !sb || sa === sb) return null;
    const [coarse, fine, step] = sa > sb ? [a, b, sa] : [b, a, sb];
    return Math.abs(Math.round(fine.value / step) * step - coarse.value) < step * 1e-6 ? fine : null;
  }

  function sameFigure(a, b) {
    const group = (t) => (t === "money" || t === "perShare" ? "money" : t);
    if (group(a.type) !== group(b.type)) return false;
    if (a.value === 0 || b.value === 0) return a.value === b.value;
    if (group(a.type) !== "money") return a.value === b.value;
    const digits = (v) => Math.abs(v) / 10 ** Math.floor(Math.log10(Math.abs(v)));
    return Math.abs(digits(a.value) - digits(b.value)) <= digits(b.value) * 0.005;
  }

  // ---------------------------------------------------------------------------
  // Facts from one unit
  // ---------------------------------------------------------------------------

  function factsFromUnit(unit, ctx) {
    const numbers = unit.numbers || Score.detectNumbers(unit.text, { inTable: unit.kind === "row" });
    const groups = Score.figureGroups(numbers, unit.text);
    if (!groups.length) return [];
    return unit.kind === "row" ? rowFacts(unit, numbers, groups, ctx) : sentenceFacts(unit, numbers, groups, ctx);
  }

  function baseFact(unit, n, ctx) {
    const scale = n.scale || null;
    return {
      id: null,
      label: null,
      topic: null,
      qualifiers: [],
      value: n.value,
      low: n.low ?? null,
      high: n.high ?? null,
      type: n.type,
      currency: n.currency || null,
      scale,
      display: null,
      raw: n.raw,
      role: "level",
      period: null,
      periodSource: null,
      sentence: unit.text,
      blockIndex: unit.blockIndexes ? unit.blockIndexes[0] : null,
      matchStart: (unit.sentence ? unit.sentence.start : 0) + n.start,
      matchEnd: (unit.sentence ? unit.sentence.start : 0) + n.end,
      sources: [],
      labelConfidence: "low",
      periodConfidence: null,
      confidence: "low",
      periodInferred: false,
      showOnCard: false,
      score: unit.finalScore ?? unit.score ?? null,
      direction: null,
      directionSource: null,
      sentiment: null,
      vsEstimate: null,
      tolerance: null,
      priorPeriod: false,
      prior: null,
      kind: unit.kind,
      measure: n.measure || null,
      listed: Boolean(unit._listed),
      _highlight: Boolean(unit._highlight),
      signed: /^\+/.test(n.raw),
      _unit: unit,
      _n: n,
    };
  }

  // Is the forecast in this sentence someone else's? The words before its first forecast word
  // name analysts, economists, an industry, investors or the market.
  const FORECAST_WORD = /\b(?:expects?|expected|expecting|forecasts?|forecasted|projects?|projected|predicts?|predicted|anticipates?|anticipated|guidance|outlook|sees|targeting)\b/i;
  const OTHERS = /\b(?:analysts?|economists?|forecasters?|strategists?|industry|investors|traders|Wall Street|the Street|consensus|polled|survey|markets?)\b/i;
  function othersForecast(text) {
    const m = text.match(FORECAST_WORD);
    return Boolean(m && OTHERS.test(text.slice(Math.max(0, m.index - 80), m.index)));
  }

  // The date of a market move, in its own clause: "on Tuesday", "this week", "so far this year".
  const MARKET_DATE_ELSEWHERE = /\b(?:after|following|on the back of|amid|ahead of|because|ending|ended|results?|outlook|guidance|forecast)\b/i;
  const MARKET_DAY = /\b(?:on\s+)?((?:Monday|Tuesday|Wednesday|Thursday|Friday|Saturday|Sunday)(?:\s+(?:morning|afternoon|evening))?|(?:this|last) (?:week|month|year)|so far this (?:week|month|year)|today|yesterday|overnight|year[\s-]to[\s-]date)\b/i;

  // "included a contribution of €49 million from the acquisitions": not the company's revenue.
  const CONTRIBUTION = /\bcontribut(?:ion|ions|ed|es|ing)\b/i;
  // "an average exchange rate of $1.13", "assumes a euro/dollar rate of 1.08": an assumption.
  const ASSUMPTION_BEFORE =
    /(?:\bassum(?:es|ed|ing|ptions?)\b[^.;]{0,50}|\bexchange rates?\b[^.;]{0,40}|\b(?:euro|eur|usd|dollar|sterling|gbp|yen)\s*\/\s*(?:dollar|usd|euro|eur|sterling|gbp|yen)\b[^.;]{0,30}|\boil prices?\b[^.;]{0,30})$/i;

  function sentenceFacts(unit, numbers, groups, ctx) {
    const text = unit.text;
    const ranges = clauses(text);
    const periods = numbers.filter(isPeriodNumber);
    // Guidance is the company's own: a forecast by analysts, economists, the industry or the
    // market isn't ("the tech industry is expected to spend $765bn").
    const isGuidance = Score.topicOf(text) === "guidance/outlook/forecast" && !othersForecast(text);
    const facts = [];
    const tolerances = [];
    const shares = new Set(groups.map((g) => g.figure).filter((n) => n.type === "percent" && SHARE_AFTER.test(text.slice(n.end))));

    // A figure's period: attached / same clause, then elsewhere in the sentence, then the
    // line that introduces the list, then the nearest heading (or the page title before any
    // heading), then the page's. Guidance never takes the page's period. Periods in `skip`
    // belong to another figure (an earlier value's own "in 2024").
    function assignPeriod(f, group, ci, skip) {
      const n = group.figure;
      const usable = periods.filter((p) => !skip.includes(p));
      const inClause = usable.filter((p) => clauseIndex(ranges, p.start) === ci);
      const attached = group.extras.filter((x) => isPeriodNumber(x) && !skip.includes(x));
      const candidates = [...new Set([...attached, ...inClause])];
      let intro;
      let heading;
      f.period = null;
      f.periodSource = null;
      // A market move only ever takes a date from its own clause ("on Tuesday", "this week"),
      // never the earnings period of the sentence, the heading or the page.
      if (f.topic === "market") {
        // Words between the move and a date that make the date someone else's: "after its
        // third-quarter results", "an outlook for the fiscal year ending in January 2028".
        const ownDate = (start, end) => !MARKET_DATE_ELSEWHERE.test(start > n.end ? text.slice(n.end, start) : text.slice(end, n.start));
        const [cs, ce] = ranges[ci];
        const dayMatch = [...text.slice(cs, ce).matchAll(new RegExp(MARKET_DAY.source, "gi"))].find((m) => ownDate(cs + m.index, cs + m.index + m[0].length));
        const day = dayMatch || null;
        // A date, or a year the move happened in ("rose 40% in 2025").
        const dated = candidates.filter((p) => (p.type === "date" || (p.type === "year" && /\b(?:in|during|since|for)\s+$/i.test(text.slice(Math.max(0, p.start - 8), p.start)))) && ownDate(p.start, p.end));
        if (dated.length) {
          f.period = periodOf(bestPeriod(dated, n));
          f.periodSource = "clause";
        } else if (day) {
          f.period = { text: day[1], value: null };
          f.periodSource = "clause";
        }
        return;
      }
      if (candidates.length) {
        f.period = periodOf(bestPeriod(candidates, n));
        f.periodSource = "clause";
      } else if (usable.length) {
        f.period = periodOf(bestPeriod(usable, n));
        f.periodSource = "sentence";
      } else if ((intro = periodIn(unit.listIntro))) {
        f.period = periodOf(intro);
        f.periodSource = "listIntro";
      } else if ((heading = periodIn(unit.heading || unit.pageTitle))) {
        f.period = periodOf(heading);
        f.periodSource = "heading";
      } else if (ctx.pagePeriod && f.role !== "guidance") {
        f.period = { ...ctx.pagePeriod };
        f.periodSource = "page";
      }
    }

    groups.forEach((group, gi) => {
      const n = group.figure;
      const ci = clauseIndex(ranges, n.start);
      const [cs, ce] = ranges[ci];
      const before = text.slice(cs, n.start);
      const after = text.slice(n.end, ce);
      // "plus or minus 2%" on a guidance figure is its tolerance, not a fact of its own.
      if (isGuidance && gi > 0 && POINTS_OR_PERCENT.has(n.type) && (/^±/.test(n.raw) || TOLERANCE_BEFORE.test(before))) {
        tolerances.push({ n, ci });
        return;
      }
      const f = baseFact(unit, n, ctx);
      // The text between this figure and its neighbours in the clause.
      const prevEnd = Math.max(cs, ...groups.map((g) => g.figure.end).filter((e) => e <= n.start));
      const nextStart = Math.min(ce, ...groups.map((g) => g.figure.start).filter((st) => st >= n.end));
      const near = text.slice(prevEnd, n.start);
      const nearAfter = text.slice(n.end, nextStart);

      // Label: the nearest finance term before the figure in its clause, else in an earlier
      // clause of the sentence (medium), else a guidance metric, else a snippet (low).
      // A share of a group of companies takes no metric label from the words around it.
      const isShare = shares.has(n) || (shares.size > 0 && n.type === "percent" && AVERAGE_BEFORE.test(before));
      let labelSource = "term";
      let term = isShare ? null : termBefore(text, cs, n.start);
      // An operational count names itself ("delivered over 486,000 vehicles" is Deliveries).
      if (n.operational) term = { label: n.operational, start: n.start, end: n.start, length: 0, operational: true };
      // A market figure ("Shares of Nvidia jumped 4%", "S&P 500 futures added 0.7%") when its
      // market term is nearer than any company metric in the clause.
      const pricey = PRICE_WORDS.test(text.slice(cs, n.start)) || /^\s*(?:per|a) share\b/i.test(after);
      let market = !n.operational && !isShare ? marketTermBefore(text, cs, n.start, n.type, pricey) : null;
      const ipoAfter = !n.operational && (n.type === "money" || n.type === "perShare") && IPO_AFTER.test(after);
      if (ipoAfter) market = { label: "IPO price", start: n.start, end: n.start + 0.5, length: 0, market: true, fixedPrice: true };
      // Two named companies' moves, "respectively": each its own.
      const clauseText = text.slice(cs, ce);
      const pair = POINTS_OR_PERCENT.has(n.type) ? clauseText.match(NAMES_RESPECTIVELY) : null;
      if (pair && cs + pair.index < n.start && !NOT_SEGMENT.test(pair[1]) && !NOT_SEGMENT.test(pair[2])) {
        const after = groups.map((g) => g.figure).filter((x) => x.start > cs + pair.index && x.start < ce && POINTS_OR_PERCENT.has(x.type));
        const idx = after.indexOf(n);
        // Both moves share the verb: "climbing 4.47% and 5.83% respectively" are both rises.
        const verb = UP_WORD.test(pair[3]) ? "up" : DOWN_WORD.test(pair[3]) ? "down" : null;
        if (idx >= 0 && idx < 2) market = { label: `${pair[idx + 1]} shares`, start: n.start, end: n.start + 0.5, length: 0, market: true, shared: verb };
      }
      // A growth driver ("4% currency tailwind").
      const driver = n.type === "percent" ? driverFor(text.slice(n.end, ce)) : null;
      if (driver) market = null;
      // A price with no term in its clause takes the stock named earlier in the sentence
      // ("Anthropic’s stock price ended at $97.17, ..., eventually falling below the $83").
      if (!market && !n.operational && !isShare && pricey && (n.type === "money" || n.type === "perShare") && !termBefore(text, cs, n.start)) {
        market = marketTermBefore(text, 0, n.start, n.type, true, true);
      }
      if (market && (!term || market.end > term.end)) term = market;
      if (driver) term = { label: driver.label, start: n.start, end: n.start, length: 0, driver };
      // No metric named: the clause's subject ("Sparkling flavors grew 3%", "CoreWeave advanced 8%"),
      // or economic data ("exports jumped 49.7%").
      if (!term && POINTS_OR_PERCENT.has(n.type)) {
        const before = text.slice(cs, n.start);
        const econ = economyLabel(before, unit.blockText || text);
        const subject = econ ? null : clauseSubject(before, ctx.pageCompany);
        if (econ) term = { label: econ, start: n.start, end: n.start, length: 0, economy: true };
        else if (subject && subject.market) term = { label: subject.label, start: cs, end: n.start, length: 0, market: true };
        else if (subject) {
          term = { label: subject.label, start: n.start, end: n.start, length: 0, subject: true };
          labelSource = "sentence"; // a subject read from the words: medium confidence
        }
      }
      // Economic activity after a money figure: "contributes approximately $85 billion in
      // annual economic activity in the United States".
      if (!term && (n.type === "money")) {
        const m = text.slice(n.end, ce).match(/^\s*(?:in|of)\s+((?:annual|yearly)\s+)?economic\s+(activity|impact|output|value)\b(?:\s+(?:in|across)\s+(?:the\s+)?([A-Z][\w.]*(?:\s+[A-Z][\w.]*)?))?/i);
        if (m) {
          const where = m[3] ? countryIn(m[3]) || m[3] : null;
          const label = `${where ? `${where} ` : ""}${m[1] ? "annual " : ""}economic ${m[2].toLowerCase()}`;
          term = { label: label.charAt(0).toUpperCase() + label.slice(1), start: n.start, end: n.start, length: 0, economy: true };
        }
      }
      if (!term) {
        // A clause about the stock doesn't borrow an earlier clause's metric ("revenue
        // forecast fell short, yet the stock rose 5%").
        term = isShare || /\b(?:stock|shares|share price)\b/i.test(before) ? null : termBefore(text, 0, cs);
        // A clause with no subject of its own ("…, and increased 17% on a reported basis") is
        // about the sentence's subject: its first metric, not the nearest word like "revenue
        // recognition".
        if (term && /^\s*,?\s*(?:and|but|while)?\s*(?:increased|decreased|grew|rose|fell|declined|was|were|is|reached|totaled|totalled|came in at)\b/i.test(text.slice(cs, n.start))) {
          const first = termBefore(text, 0, (ranges.find(([s, e]) => termBefore(text, s, e)) || [0, cs])[1]);
          const earliest = TERMS.map(([label, re]) => {
            re.lastIndex = 0;
            const m = re.exec(text.slice(0, cs));
            return m ? { label, start: m.index, end: m.index + m[0].length, length: m[0].length } : null;
          }).filter(Boolean).sort((a, b) => a.start - b.start)[0];
          if (earliest) term = earliest;
          else if (first) term = first;
        }
        labelSource = term ? "sentence" : "fallback";
      }
      let qualifiers = term && !term.driver && !term.economy && !term.subject ? qualifiersBefore(text, term.start >= cs ? cs : 0, term.start) : [];
      // "(non-GAAP)" after the metric, and "revenue in Devices and Consumer was $15.5 billion".
      if (term && !term.market && !term.driver && !term.economy && !term.subject) {
        const after = text.slice(term.end, n.start).match(QUALIFIER_AFTER);
        if (after && !qualifiers.includes(normaliseQualifier(after[1]))) qualifiers.push(normaliseQualifier(after[1]));
        const inSegment = text.slice(term.end, n.start).match(/^\s+(?:in|from|at|for)\s+(?:the\s+)?([A-Z][\w&-]*(?:\s+(?:and|&|[A-Z][\w&-]*)){0,4})\s+(?:was|were|is|of|grew|increased|decreased|rose|fell|totaled|totalled|reached|came in at)\b/);
        if (inSegment && !qualifiers.some((q) => /^[A-Z]/.test(q) && !/^(?:GAAP|non-GAAP)$/.test(q))) qualifiers.push(inSegment[1]);
      }
      // A segment named before the figure in its own clause ("the Garden Water segment grew").
      if (term && term.start < cs) {
        const seg = segmentPhrase(text.slice(cs, n.start));
        if (seg && !qualifiers.includes(seg)) qualifiers = [...qualifiers.filter((q) => !/^[A-Z]/.test(q) || FIXED_QUALIFIER.test(q)), seg];
      }
      const resp = respectively(text, ranges[ci]);
      if (resp) {
        const inClause = groups.filter((g) => clauseIndex(ranges, g.figure.start) === ci);
        const idx = inClause.indexOf(group);
        if (idx >= 0 && idx < resp.length) {
          qualifiers = [resp[idx], ...qualifiers.filter((q) => !FIXED_QUALIFIER.test(q))];
        }
      }
      // The heading as a segment name ("Data Center" above "Second-quarter revenue was ...").
      if (term && !qualifiers.some((q) => /^[A-Z]/.test(q) && !/^(?:GAAP|non-GAAP)$/.test(q)) && unit.heading) {
        const h = collapse(unit.heading);
        const titleCase = h.split(" ").every((w) => /^(?:and|&|of|the|for)$/.test(w) || /^[A-Z]/.test(w));
        // Not a speaker or a person's title ("Ken Murphy, Chief Executive:").
        const speaker = /[,:]/.test(h) || PERSON_TITLE.test(h);
        if (h.split(" ").length <= 4 && titleCase && !speaker && !GENERIC_HEADING.test(h) && !/\d/.test(h)) qualifiers.push(h);
      }

      // Role.
      // A market move is never guidance, even in a sentence about guidance ("Shares were up 4%
      // after a strong revenue guidance").
      const guided = isGuidance && !(term && term.market);
      const surprise = !guided && (n.type === "percent" || n.type === "money" || n.type === "perShare") ? after.match(SURPRISE_AFTER) : null;
      if (guided) f.role = "guidance";
      else if (surprise) {
        f.role = "estimate";
        f.vsEstimate = /^(?:above|ahead|better)/i.test(surprise[1]) ? "above" : "below";
      } else if (ESTIMATE_SUBJECT.test(before) || ESTIMATE_DIRECT.test(before) || ESTIMATE_AFTER.test(after)) f.role = "estimate";
      else if (isChange(n, before, after)) f.role = "change";
      // An assumption behind the outlook: off the card, in "Also caught".
      const assumption = ASSUMPTION_BEFORE.test(text.slice(Math.max(cs, n.start - 90), n.start));
      if (assumption) f.role = "assumption";

      // Label text.
      let base = term ? term.label : null;
      if (assumption) base = /exchange|euro|eur\b|usd|dollar|sterling|gbp|yen/i.test(text.slice(Math.max(cs, n.start - 90), n.start)) ? "Exchange rate assumption" : "Assumption";
      // A contribution to a metric isn't the metric: "Acquisition contribution", else a snippet.
      else if (base && !(term && (term.market || term.operational)) && CONTRIBUTION.test(text.slice(term.end, n.start))) {
        base = /\bacqui(?:sition|sitions|red)\b/i.test(text) ? "Acquisition contribution" : null;
        qualifiers = [];
        if (!base) labelSource = "fallback";
      }
      // "2x net debt to EBITDA": a leverage multiple, never EBITDA itself.
      if (n.type === "multiple" && (base === "EBITDA" || /\bleverage\b/i.test(text.slice(cs, n.start + 40)))) {
        base = "Leverage (net debt/EBITDA)";
        qualifiers = [];
      }
      // A percentage in guidance on an amount metric is its growth, never the metric itself:
      // "cloud revenue … up 23% to 25%" is cloud revenue growth, "operating expense growth is
      // expected to be in the high-30% range" operating expense growth. Rates (margins, tax
      // rates) are percentages already.
      if (guided && n.type === "percent" && base && term && !term.market && !term.operational && !term.driver && !term.economy && !term.subject && !assumption && !RATE_METRICS.has(base)
        && (isChange(n, before, after) || GROWTH_BETWEEN.test(text.slice(term.end, n.start)))) {
        const lead = text.slice(Math.max(0, term.start - 40), term.start).match(GROWTH_LEAD);
        const noun = base === "Operating expenses" ? "Operating expense" : base;
        base = lead ? `${lead[1].charAt(0).toUpperCase()}${lead[1].slice(1).toLowerCase()} ${noun.charAt(0).toLowerCase()}${noun.slice(1)} growth` : `${noun} growth`;
      }
      f._base = base;
      f._loss = Boolean(term && /\b(?:loss|losses|deficit)\b/i.test(text.slice(term.start, term.end)));
      if (term && (term.operational || term.market || term.driver || term.economy || term.subject) && !assumption) {
        f.label = base;
        f.topic = term.market ? "market" : term.driver ? "drivers" : term.economy ? "economy" : term.subject ? "other" : "operations";
        qualifiers = [];
      } else if (base && (assumption || /^(?:Acquisition contribution|Leverage \(net debt\/EBITDA\))$/.test(base))) {
        f.label = base;
        f.topic = base.startsWith("Leverage") ? "debt" : "other";
      } else if (base) {
        f.label = labelFrom(qualifiers, base);
        f.topic = TOPIC_OF_LABEL[base] || "other";
      } else {
        // A share reads best from the words after it ("of S&P 500 companies are").
        const words = collapse(before).split(" ").filter((w) => /\w/.test(w)).slice(-5);
        const following = collapse(after).split(" ").filter((w) => /\w/.test(w)).slice(0, 5).join(" ");
        const snippet = (!isShare || !following) && words.length >= 2 ? words.join(" ") : following;
        f.label = snippet.replace(/[,(.;:]+$/, "") || n.raw;
        f.topic = "other";
      }
      if (f.role === "guidance") f.label = `Guidance: ${f.label}`;
      if (f.role === "guidance") f.topic = "guidance/outlook/forecast";
      if (surprise && base) f.label = `${f.label} vs estimates`;
      f.qualifiers = qualifiers;
      f.perShare = n.type === "perShare" || (base && PER_SHARE_LABELS.has(base) && Math.abs(n.value) < 1000);

      // Period: attached / same clause, then elsewhere in the sentence, then the line that
      // introduces the list, then the nearest heading (or the page title before any
      // heading), then the page's. Guidance never takes the page's period: it's usually the
      // quarter just reported, not the one being guided.
      assignPeriod(f, group, ci, []);

      // Direction: an explicit sign, a change word, or "from $X to $Y". The earlier value in
      // a comparison has none of its own: "versus 32.0%", "up from $4.8 billion", "(2025: X)",
      // "(from £1.6bn)" (an earlier guidance figure), "$1.12 reported a year earlier".
      const priorWords = gi > 0 ? nearAfter.match(PRIOR_AFTER) : null;
      // "(2025: " is split from the figure by the clause break at the colon, so look back past it.
      const lookBack = text.slice(Math.max(0, n.start - 30), n.start);
      const yearLabel = lookBack.match(PRIOR_YEAR_LABEL);
      f._prior = (f.role === "level" || f.role === "guidance") && (PRIOR_BEFORE.test(near) || Boolean(yearLabel) || Boolean(priorWords));
      f._priorWhen = priorWords ? collapse(priorWords[1]) : null;
      // The label's year is the earlier value's own period.
      f._priorLabel = yearLabel ? periods.filter((p) => p.start >= n.start - yearLabel[0].length && p.end <= n.start) : [];
      if (!f._prior) {
        const words = directionFromWords(near, nearAfter);
        // "$5.2 billion, up from $4.8 billion": the words give the direction, and the two
        // values must agree with them.
        const upDownFrom = nearAfter.match(/^\s*,?\s*(up|down)\s+from\s+(?:about\s+|approximately\s+|roughly\s+|around\s+)?$/i);
        const fromFigure = upDownFrom && groups[groups.indexOf(group) + 1] && groups[groups.indexOf(group) + 1].figure;
        if (f.role === "change" && /^[+]/.test(n.raw)) setDirection(f, "up", "sign");
        else if (f.role === "change" && /^[-−]/.test(n.raw)) setDirection(f, "down", "sign");
        else if (fromFigure) {
          const said = upDownFrom[1].toLowerCase();
          if (!comparable(n, fromFigure) || compare(n.value, fromFigure.value) === said) setDirection(f, said, "fromTo");
          else f._dirBlocked = true;
        } else if (words.blocked) f._dirBlocked = true;
        else if (words.direction) setDirection(f, words.direction, "verb");
        else if (term && term.driver) setDirection(f, term.driver.direction, "verb");
        else if (term && term.shared) {
          f.role = "change";
          setDirection(f, term.shared, "verb");
        }
        else if (term && term.market && PRICE_HIGH.test(near)) setDirection(f, "up", "verb");
        else if (term && term.market && PRICE_LOW.test(near)) setDirection(f, "down", "verb");
        else {
          const other = fromToPartner(text, groups, group, cs, ce);
          if (other && comparable(n, other)) setDirection(f, compare(n.value, other.value), "fromTo");
        }
        // An IPO price is fixed: the stock falling below it doesn't move it.
        if (term && term.fixedPrice) setDirection(f, null, null);
      }
      // Against estimates: the words must be about this figure, so after it, or before it
      // with no comma in between ("Revenue beat estimates at $10B", not "earnings were above
      // estimates, with 24% having reported").
      if (base && f.role !== "estimate" && f.role !== "guidance") {
        const vs = (re) => re.test(nearAfter) || (re.test(near) && !/,/.test(near.slice(near.search(re))));
        if (vs(ABOVE_ESTIMATE)) f.vsEstimate = "above";
        else if (vs(BELOW_ESTIMATE)) f.vsEstimate = "below";
      }

      f._labelSource = labelSource;
      f._clause = ci;
      f._subject = subjectOf(text, cs, n.start, term);
      // Another company's market cap, valuation or IPO price says whose: "Meta market cap".
      if (f._subject && /^(?:Market cap|Valuation|IPO price)$/.test(f.label)) {
        f.label = `${f._subject} ${f.label.charAt(0).toLowerCase()}${f.label.slice(1)}`.replace(/ iPO /, " IPO ");
        f._base = f.label;
      }
      facts.push(f);
    });

    // Tolerances attach to the guidance figures before them in their clause ("73.3% and
    // 73.5%, respectively, plus or minus 50 basis points"), else the nearest one before.
    for (const t of tolerances) {
      const open = facts.filter((f) => f.role === "guidance" && !f.tolerance && f._n.start < t.n.start);
      const inClause = open.filter((f) => f._clause === t.ci);
      const targets = inClause.length ? inClause : open.slice(-1);
      const value = Math.abs(t.n.value);
      const dp = (String(t.n.raw).match(/\d\.(\d+)/) || [, ""])[1].length; // "±2.0%" keeps its ".0"
      const shown = dp ? value.toFixed(dp) : String(value);
      const tolerance = { value, type: t.n.type, display: t.n.type === "percent" ? `±${shown}%` : `±${shown} bps` };
      for (const f of targets) f.tolerance = tolerance;
    }

    // An earlier value is the prior of the current figure it's compared with: the nearest
    // figure of the same kind (and metric, when both have one) before it in the sentence, else
    // after it ("From $4B in 2025, revenue rose to $5B"). It stays off the card and out of
    // "Also caught", and takes its own period: one written right after it, else the words that
    // made it earlier ("prior year"), else "previous guidance" for guidance. Without a current
    // figure to belong to, it stays an ordinary figure.
    const kind = (x) => (x.type === "perShare" ? "money" : x.type);
    const priorsOwn = []; // periods that belong to earlier values ("2025" in "(2025: €21.02 billion)")
    for (const p of facts) {
      if (!p._prior) continue;
      const fits = (c) => c !== p && !c._prior && (c.role === "level" || c.role === "guidance") && kind(c) === kind(p) && (!p._base || !c._base || p._base === c._base);
      const current =
        facts.filter((c) => fits(c) && c._n.start < p._n.start).sort((a, b) => b._n.start - a._n.start)[0] ||
        facts.find((c) => fits(c) && c._n.start > p._n.start);
      if (!current) continue;
      p.priorPeriod = true;
      p._current = current;
      if (!current._priorOf) current._priorOf = p;
      const next = Math.min(text.length, ...groups.map((g) => g.figure.start).filter((st) => st > p._n.start));
      const own = p._priorLabel.length ? p._priorLabel : periods.filter((q) => q.start >= p._n.end && q.start < next);
      if (own.length) {
        p.period = periodOf(bestPeriod(own, p._n));
        p.periodSource = "clause";
        priorsOwn.push(...own);
      } else if (p._priorWhen || current.role === "guidance") {
        p.period = { text: p._priorWhen || "previous guidance", value: null };
        p.periodSource = "clause";
      } else {
        p.period = null;
        p.periodSource = null;
      }
      // "33.4% versus 32.0% in the prior year": the values say which way it moved.
      if (!current.direction && !current._dirBlocked && comparable(current, p)) setDirection(current, compare(current.value, p.value), "fromTo");
    }
    // No other figure takes an earlier value's own period ("$400 billion this year, up from $230
    // billion in 2024" isn't 2024; neither is the growth after "(2025: €21.02 billion)").
    if (priorsOwn.length) {
      const ownKeys = new Set(priorsOwn.map((q) => periodKey(periodOf(q))));
      for (const f of facts) {
        if (f.priorPeriod || !f.period || (f.periodSource !== "clause" && f.periodSource !== "sentence") || !ownKeys.has(periodKey(f.period))) continue;
        const g = groups.find((x) => x.figure === f._n);
        if (g) assignPeriod(f, g, f._clause, priorsOwn);
      }
    }

    // Changes link to the level in the same clause with the same label (not an earlier value
    // it's compared with).
    for (const c of facts) {
      if (c.role !== "change") continue;
      const level = facts
        .filter((l) => l.role === "level" && !l._prior && l._clause === c._clause && l.label === c.label)
        .sort((a, b) => Math.abs(a._n.start - c._n.start) - Math.abs(b._n.start - c._n.start))[0];
      // "€25.8 – 26.2 billion (2025: €21.02 billion), up 23% to 25%": the change belongs to the
      // figure the earlier value is compared with, not to the earlier value.
      const viaPrior = level ? null : facts.find((l) => l._prior && l._current && l._clause === c._clause && l.label === c.label);
      if (level) link(level, c);
      else if (viaPrior) link(viaPrior._current, c);
    }
    return facts;
  }

  function setDirection(f, direction, source) {
    f.direction = direction;
    f.directionSource = direction ? source : null;
  }
  const compare = (now, before) => (now > before ? "up" : now < before ? "down" : "flat");
  const wordsOf = (s) => s.match(/[A-Za-z][A-Za-z'’]*/g) || [];

  function wordKind(word, next) {
    if (FLIP_WORD.test(word)) return "flip";
    if (/^up$/i.test(word) && next && /^to$/i.test(next)) return null; // "up to $5 billion" is a limit
    if (/^held$/i.test(word)) return next && /^(?:steady|flat|unchanged|stable|at)$/i.test(next) ? "flat" : null;
    if (UP_WORD.test(word)) return "up";
    if (DOWN_WORD.test(word)) return "down";
    if (FLAT_WORD.test(word)) return "flat";
    return null;
  }

  // The nearest change word before the figure (up to 10 words back, not past the previous
  // figure), else one of the two words right after it. A negation in the three words before
  // the change word, or a flip word, blocks a direction.
  function directionFromWords(before, after) {
    const words = wordsOf(before).slice(-10);
    for (let i = words.length - 1; i >= 0; i--) {
      const kind = wordKind(words[i], words[i + 1]);
      if (!kind) continue;
      // "record" describes the figure only when it's next to it ("a record $4.3 billion",
      // "record revenue of"), not "a record fiscal year, with revenue reaching".
      if (/^record$/i.test(words[i]) && i < words.length - 3) continue;
      if (kind === "flip" || words.slice(Math.max(0, i - 3), i).some((w) => NEGATION.test(w))) return { blocked: true };
      return { direction: kind };
    }
    // Comparison words don't count towards the two: "35.1% year-on-year revenue increase".
    const next = wordsOf(after).filter((w, i, all) => !all.slice(0, i + 1).every((x) => /^(?:year|quarter|over|on|to|date)$/i.test(x))).slice(0, 2);
    for (let i = 0; i < next.length; i++) {
      const kind = wordKind(next[i], next[i + 1]);
      if (kind === "flip") return { blocked: true };
      if (kind) return { direction: kind };
    }
    return {};
  }

  // The earlier value for "from $X to $Y" (when the figure is $Y) or "to $Y from $X".
  function fromToPartner(text, groups, group, cs, ce) {
    const i = groups.indexOf(group);
    const n = group.figure;
    const prev = groups[i - 1] && groups[i - 1].figure;
    const next = groups[i + 1] && groups[i + 1].figure;
    if (prev && prev.start >= cs && /^\s*to\s+(?:about\s+)?$/i.test(text.slice(prev.end, n.start)) && /\bfrom\s+(?:about\s+)?$/i.test(text.slice(cs, prev.start))) {
      return prev;
    }
    if (next && next.end <= ce && /^\s*,?\s*(?:up |down )?from\s+(?:about\s+)?$/i.test(text.slice(n.end, next.start))) return next;
    return null;
  }
  const comparable = (a, b) =>
    a.type === b.type && (a.currency || null) === (b.currency || null) && typeof a.value === "number" && typeof b.value === "number";

  function isChange(n, before, after) {
    if (n.type === "multiple") return false;
    if (/^[+\-−]/.test(n.raw)) return true;
    // Before the to/at check: "the increase was at 36%" is a change, "rose to $83B" isn't.
    if (CHANGE_BEFORE.test(before)) return true;
    if (/\bto\s+$/i.test(before) || /\bat\s+$/i.test(before)) return false;
    // Basis points and percentage points are almost always a change ("up 180 basis points").
    if (POINTS_OR_PERCENT.has(n.type)) return CHANGE_AFTER.test(after) || n.type !== "percent";
    return false;
  }

  function rowFacts(unit, numbers, groups, ctx) {
    const cells = unit.cells || [];
    const cellAt = (pos) => cells.find((c) => pos >= c.start && pos < c.end);
    const headerCell = cells[0];
    const firstHasFigure = groups.some((g) => cellAt(g.figure.start) === headerCell);
    const rowHeader = headerCell && !firstHasFigure ? cleanRowHeader(headerCell.text) : null;
    const { base, qualifiers: rowQualifiers } = rowHeader ? labelForText(rowHeader) : { base: null, qualifiers: [] };
    const titleQualifier = (unit.tableTitle || "").match(/\b(non-GAAP|GAAP|adjusted)\b/i);
    const qualifiers = [...(titleQualifier ? [normaliseQualifier(titleQualifier[1])] : []), ...rowQualifiers];
    const facts = [];

    for (const group of groups) {
      const n = group.figure;
      const f = baseFact(unit, n, ctx);
      const cell = cellAt(n.start);
      const header = cell && cell.header ? collapse(cell.header) : null;
      f.matchStart = n.start;
      f.matchEnd = n.end;

      if (base) {
        f.label = labelFrom(qualifiers, base === rowHeader ? rowHeader : base);
        f.topic = TOPIC_OF_LABEL[base] || "other";
      } else {
        f.label = rowHeader || n.raw;
        f.topic = "other";
      }
      f.qualifiers = qualifiers;
      f._labelSource = rowHeader ? "row" : "fallback";
      // A reconciliation table's columns are different measures of the same line ("As
      // Reported", "Adjustments", "As Adjusted (non-GAAP)"): never on the card, and only in
      // "Also caught" when the column heading says which measure it is.
      if (unit.tableReconciliation) {
        f.reconciliation = true;
        const measure = header && /[a-z]{3}/i.test(header) && !CHANGE_HEADER.test(header) && !Score.detectNumbers(header).some(isPeriodNumber) ? header : null;
        if (measure && rowHeader) f.label = `${f.label} (${measure})`;
        else f._labelSource = "fallback";
      }
      // The column names the figure when the row doesn't: "Deliveries" (with the row, "Model
      // 3/Y", as qualifier; "Total" adds nothing), or a share like "Subject to operating lease
      // accounting".
      const rowQualifier = rowHeader && !/^(?:total|all|overall)\b/i.test(rowHeader) ? [rowHeader] : [];
      const columnLabel = header && !CHANGE_HEADER.test(header) && !Score.detectNumbers(header).some(isPeriodNumber) && /[a-z]{3}/i.test(header) ? header : null;
      if (n.operational) {
        f.label = labelFrom(rowQualifier, n.operational);
        f.topic = "operations";
        f.qualifiers = rowQualifier;
        f._labelSource = "row";
        f.role = "level";
      } else if (!unit.tableReconciliation && columnLabel && rowHeader && (!base || base === rowHeader) && !TERMS.some(([, re]) => (re.lastIndex = 0, re.test(rowHeader)))) {
        f.label = labelFrom(rowQualifier, columnLabel);
        f.topic = "other";
        f.qualifiers = rowQualifier;
        f._labelSource = "row";
        // Named only by its column ("Subject to operating lease accounting"): listed in the
        // sections, not a headline for the card.
        f.listed = true;
      }
      if (unit.tableQuotes && rowHeader) {
        f.label = rowHeader;
        f.topic = "quotes";
        f.qualifiers = [];
        f.quote = true;
        f._labelSource = "row";
      }
      f._base = n.operational ? n.operational : base;
      f._loss = Boolean(rowHeader && /\b(?:loss|losses|deficit)\b/i.test(rowHeader));

      if (/^[+\-−]/.test(n.raw) || (header && CHANGE_HEADER.test(header) && !Score.detectNumbers(header).some(isPeriodNumber))) {
        f.role = "change";
      }
      f.perShare = n.type === "perShare" || (base && PER_SHARE_LABELS.has(base));
      // A table "in millions": scale money that has no scale word of its own.
      if (unit.tableScale && n.type === "money" && !n.scale && !f.perShare) {
        const factor = SCALE_FACTOR[unit.tableScale];
        f.value = n.value * factor;
        if (f.low != null) f.low *= factor;
        if (f.high != null) f.high *= factor;
        f.scale = unit.tableScale;
      }

      const headerPeriod = header ? Score.detectNumbers(header).find(isPeriodNumber) : null;
      const attached = group.extras.filter(isPeriodNumber);
      let heading;
      if (attached.length) {
        // A period in the figure's own cell: "US$215.9 billion (FY26)".
        f.period = periodOf(bestPeriod(attached, n));
        f.periodSource = "clause";
      } else if (headerPeriod) {
        f.period = { text: header, value: typeof headerPeriod.value === "number" ? headerPeriod.value : null };
        f.periodSource = "table";
      } else if (f.role === "change") {
        // A "Change" column compares two periods; it has no single period of its own.
      } else if ((heading = periodIn(unit.heading || unit.pageTitle))) {
        f.period = periodOf(heading);
        f.periodSource = "heading";
      } else if (ctx.pagePeriod) {
        f.period = { ...ctx.pagePeriod };
        f.periodSource = "page";
      }
      f._clause = 0;
      facts.push(f);
    }

    // Change columns: a signed or bracketed value says which way ("+8%", "(3)%", "-3%", "0%").
    for (const c of facts) {
      if (c.role !== "change") continue;
      if (/^\+/.test(c.raw) && c.value > 0) setDirection(c, "up", "changeColumn");
      else if (c.value < 0 || /^[-−(]/.test(c.raw)) setDirection(c, "down", "changeColumn");
      else if (c.value === 0) setDirection(c, "flat", "changeColumn");
    }
    const columns = tableColumnDirection(facts);
    // An unsigned change ("31%" under "Q/Q") counts as up only when the page shows its falls
    // with brackets or minus signs, and the period columns it compares agree.
    if (columns && ctx.negativesShown) {
      for (const c of facts) {
        if (c.role !== "change" || c.direction || c.value <= 0) continue;
        const cell = cells.find((x) => c._n.start >= x.start && c._n.start < x.end);
        const header = cell && cell.header ? cell.header : "";
        const prior = /q\/q|qoq|sequential|quarter/i.test(header) ? columns.sequential : /y\/y|yoy|year/i.test(header) ? columns.yearAgo : columns.prior;
        if (prior && columns.current.value > prior.value) setDirection(c, "up", "changeColumn");
      }
    }

    // Row changes ("+14.2%" under "Change") link to the row's first level (the current period).
    const firstLevel = facts.find((x) => x.role === "level");
    for (const c of facts) if (c.role === "change" && firstLevel) link(firstLevel, c);
    return facts;
  }

  // A row with current and prior period columns ("Q3 2026" and "Q3 2025"): the current
  // figure's direction is how it compares with the prior one (the same period a year earlier
  // if there is one, else the latest before it). Only when the headers are the same apart
  // from their dates, so they clearly name comparable periods.
  function tableColumnDirection(facts) {
    const levels = facts
      .filter((f) => f.role === "level" && f.periodSource === "table")
      .map((f) => ({ f, p: columnPeriod(f.period.text) }))
      .filter((x) => x.p);
    if (levels.length < 2) return null;
    const current = levels.reduce((a, b) => (b.p.key > a.p.key ? b : a));
    const currents = levels.filter((x) => x.p.key === current.p.key && x.p.shape === current.p.shape);
    if (currents.length > 1) {
      // Several sets of columns side by side ("IFRS: Q3 2026 | Q3 2025 | non-IFRS: Q3 2026 |
      // Q3 2025"): every earlier column is a comparison, and each current one is compared with
      // the earlier columns that follow it, up to the next current one.
      const byPosition = levels.slice().sort((a, b) => a.f._n.start - b.f._n.start);
      for (const x of levels) if (x.p.shape === current.p.shape && x.p.key < current.p.key) x.f.priorPeriod = true;
      currents.forEach((c) => {
        const after = byPosition.slice(byPosition.indexOf(c) + 1);
        const stop = after.findIndex((x) => currents.includes(x));
        const group = (stop < 0 ? after : after.slice(0, stop)).filter((x) => x.p.shape === c.p.shape && x.p.key < c.p.key);
        const prior = group.find((x) => x.p.key === c.p.key - 4) || group.reduce((a, b) => (!a || b.p.key > a.p.key ? b : a), null);
        if (!prior) return;
        c.f._priorOf = prior.f;
        if (comparable(c.f, prior.f)) setDirection(c.f, compare(c.f.value, prior.f.value), "tableColumns");
      });
      return null;
    }
    const same = levels.filter((x) => x !== current && x.p.shape === current.p.shape && x.p.key < current.p.key);
    if (!same.length) return null;
    const yearAgo = same.find((x) => x.p.key === current.p.key - 4);
    const sequential = same.reduce((a, b) => (b.p.key > a.p.key ? b : a));
    const prior = yearAgo || sequential;
    // The earlier columns are comparisons: they stay off the card, and the current figure
    // carries the one it's compared with ("vs $422.6M in Q3 2025").
    for (const x of same) x.f.priorPeriod = true;
    current.f._priorOf = prior.f;
    if (!comparable(current.f, prior.f)) return null;
    setDirection(current.f, compare(current.f.value, prior.f.value), "tableColumns");
    const usable = (x) => (x && comparable(current.f, x.f) ? x.f : null);
    return { current: current.f, prior: prior.f, yearAgo: usable(yearAgo), sequential: usable(sequential) };
  }

  const ORDINAL_QUARTER = { first: 1, second: 2, third: 3, fourth: 4 };
  const MONTHS = /\b(?:jan|feb|mar|apr|may|jun|jul|aug|sep|sept|oct|nov|dec)[a-z]*\.?/g;
  function columnPeriod(text) {
    const t = collapse(text).toLowerCase();
    const shape = t.replace(MONTHS, "M").replace(/\d+/g, "#");
    // A fiscal year across two calendar years ("H1 26/27", "2026/27"): keyed by the year it ends.
    const split = t.match(/\b(?:h([12])\s?)?(?:fy\s?)?((?:19|20)?\d{2})\/(\d{2})\b/);
    if (split) {
      const year = 2000 + Number(split[3]);
      const half = split[1] ? Number(split[1]) * 2 : null;
      return { year, q: half, key: year * 4 + (half || 0), shape };
    }
    let q = null;
    let m = t.match(/\bq([1-4])\b/) || t.match(/\b([1-4])q\b/);
    if (m) q = Number(m[1]);
    m = t.match(/\b(first|second|third|fourth)[\s-]quarter\b/);
    if (m) q = ORDINAL_QUARTER[m[1]];
    m = t.match(/\b(?:fy|fiscal(?: year)?)\s*['’]?(\d{4}|\d{2})\b/) || t.match(/\b((?:19|20)\d{2})\b/) || t.match(/['’](\d{2})\b/);
    if (!m) return null;
    const year = m[1].length === 2 ? 2000 + Number(m[1]) : Number(m[1]);
    // Headers must match apart from their numbers and months: "Q2 FY26" / "Q1 FY26".
    return { year, q, key: year * 4 + (q || 0), shape };
  }

  // Sentiment for canonical metrics: which way is good. Unknown metrics get none.
  function sentimentOf(f) {
    const polarity = f._loss ? "bad" : UP_IS_GOOD.has(f._base) ? "good" : UP_IS_BAD.has(f._base) ? "bad" : NEUTRAL_METRIC.has(f._base) ? "neutral" : null;
    if (!polarity) return null;
    if (f.vsEstimate && polarity !== "neutral") {
      const beat = f.vsEstimate === "above";
      return beat === (polarity === "good") ? "good" : "bad";
    }
    if (!f.direction) return null;
    if (f.direction === "flat" || polarity === "neutral") return "neutral";
    return (f.direction === "up") === (polarity === "good") ? "good" : "bad";
  }

  // high: a table row header, or a finance term in the figure's own clause with nothing
  // added. medium: a label with qualifiers or a segment, a term from an earlier clause, or a
  // guidance label. low: a snippet of the text before the figure.
  function labelConfidenceOf(f) {
    if (f._labelSource === "fallback") return "low";
    if (f._labelSource === "row") return "high";
    if (f.role === "guidance" || f._labelSource === "sentence" || f.qualifiers.length) return "medium";
    return "high";
  }

  // Every change records its level. The level shows the first change it was given, or the
  // first percentage if that came later ("$68.1 billion, exceeding guidance by $3 billion, up
  // 20%" shows 20%).
  function link(level, change) {
    if (change._linkedTo) return;
    const percent = (c) => POINTS_OR_PERCENT.has(c.type);
    if (!level._changeOf || (percent(change) && !percent(level._changeOf))) level._changeOf = change;
    change._linkedTo = level;
  }

  // Of several candidate periods, prefer a real period ("second quarter") over a year, and a
  // year over a date ("July 27, 2025"); then the one nearest the figure.
  const PERIOD_RANK = { period: 0, year: 1, date: 2 };
  function bestPeriod(list, n) {
    return list
      .slice()
      .sort((a, b) => PERIOD_RANK[a.type] - PERIOD_RANK[b.type] || Math.abs(a.start - n.start) - Math.abs(b.start - n.start))[0];
  }

  // ---------------------------------------------------------------------------
  // The page's dominant period
  // ---------------------------------------------------------------------------

  // The most common period among the chosen targets: their own periods (not guidance) and,
  // for table rows, periods in their cells or the column headers above their figures. Only
  // real periods count ("Q3 2026", "FY26"), not one-off dates or bare years. Ties go to the
  // first seen.
  function dominantPeriod(units) {
    const counts = new Map();
    const add = (text, value) => {
      const key = collapse(text).toLowerCase();
      const entry = counts.get(key) || { text: collapse(text), value, count: 0, order: counts.size };
      entry.count += 1;
      counts.set(key, entry);
    };
    for (const unit of units) {
      if (unit.kind === "row") {
        for (const n of unit.numbers || []) if (isPeriodNumber(n) && n.type === "period") add(n.raw, typeof n.value === "number" ? n.value : null);
        for (const cell of unit.cells || []) {
          if (!cell.header) continue;
          const p = Score.detectNumbers(cell.header).find((x) => isPeriodNumber(x) && x.type === "period");
          if (p && Score.detectNumbers(cell.text, { inTable: true }).some((x) => !x.junk && KEY_TYPES.has(x.type))) {
            add(cell.header, typeof p.value === "number" ? p.value : null);
          }
        }
        continue;
      }
      if (Score.topicOf(unit.text) === "guidance/outlook/forecast") continue;
      for (const n of unit.numbers || []) if (isPeriodNumber(n) && n.type === "period") add(n.raw, typeof n.value === "number" ? n.value : null);
    }
    let best = null;
    for (const e of counts.values()) {
      if (!best || e.count > best.count || (e.count === best.count && e.order < best.order)) best = e;
    }
    return best ? { text: best.text, value: best.value } : null;
  }

  // ---------------------------------------------------------------------------
  // Public: buildFacts
  // ---------------------------------------------------------------------------

  // targets: [{ units }] from main.js (chosen units grouped by element). blocks is accepted
  // for symmetry with the rest of the pipeline. context: { pagePeriod } overrides the page's
  // dominant period (tests). Returns fact records in page order (see README "Fact records").
  // A target marked { listed: true } holds units the frog doesn't hop to: their facts are
  // listed (the expanded view's sections and the exports), never on the card or in the summary.
  function buildFacts(targets, blocks, context = {}) {
    const units = targets
      .flatMap((t) => (t.units || []).map((u) => (t.listed ? Object.assign(u, { _listed: true }) : u)))
      .sort((a, b) => (a.order ?? 0) - (b.order ?? 0));
    const pagePeriod = context.pagePeriod !== undefined ? context.pagePeriod : dominantPeriod(units);
    // The page's texts (or, without blocks, the units'), for its company and period end dates.
    // context.page: { title, jsonld, meta } read from the page by extract.js.
    const texts = (blocks || []).length ? blocks.map((b) => b.text) : units.map((u) => u.blockText || u.text);
    const pageInfo = context.page || {};
    const page = pageIdentity({ ...pageInfo, texts });
    const ends = periodEnds(texts, pageInfo.title || "");
    // Does the page write falls as "(3)%" or "-3%" in its tables? Then an unsigned change is a rise.
    const negativesShown =
      context.negativesShown !== undefined
        ? context.negativesShown
        : (blocks || []).some((b) => b.type === "table" && NEGATIVE_CELL.test(collapse(b.text))) ||
          units.some((u) => (u.cells || []).some((c) => NEGATIVE_CELL.test(collapse(c.text))));
    const ctx = { pagePeriod, negativesShown, pageCompany: page.company };
    const all = units.flatMap((unit) => factsFromUnit(unit, ctx));

    for (const f of all) {
      f.display = display(f) + (f.tolerance ? ` ${f.tolerance.display}` : "");
      f.labelConfidence = labelConfidenceOf(f);
      f.periodConfidence = f.periodSource ? PERIOD_CONFIDENCE[f.periodSource] : null;
      // Overall: the lower of the two (a missing period doesn't lower it).
      f.confidence =
        f.periodConfidence && CONFIDENCE_RANK[f.periodConfidence] < CONFIDENCE_RANK[f.labelConfidence] ? f.periodConfidence : f.labelConfidence;
      f.periodInferred = f.periodConfidence === "low";
      f.sources = [{ blockIndex: f.blockIndex, kind: f.kind, text: f.sentence, matchStart: f.matchStart, matchEnd: f.matchEnd }];
    }

    // Merge repeats: same figure, label, qualifiers, period and role. Keep the best-labelled
    // record (highest confidence; prose before table on ties) and list every source. A figure
    // that's a rounded form of another ($1.6T and $1.58T, $483M and $482.6M) is a repeat too, and
    // the more precise one is kept.
    const kept = [];
    for (const f of all) {
      const alike = (k) =>
        (k._subject || null) === (f._subject || null) &&
        k.label.toLowerCase() === f.label.toLowerCase() &&
        k.role === f.role &&
        k.qualifiers.join("|").toLowerCase() === f.qualifiers.join("|").toLowerCase() &&
        periodKey(k.period) === periodKey(f.period);
      const twin = kept.find((k) => alike(k) && sameFigure(k, f)) || kept.find((k) => alike(k) && roundedTwin(k, f));
      // Of a rounded pair, the more precise figure wins.
      const precise = twin ? roundedTwin(twin, f) : null;
      if (!twin) {
        kept.push(f);
        continue;
      }
      // (A reconciliation table's copy never wins: the figure's own statement keeps it on the card.)
      // The frog's own catch wins over a listed copy (it keeps its place on the card and its link
      // to its level); then the more precise figure; then the reconciliation and confidence rules.
      const better = Boolean(twin.listed) !== Boolean(f.listed)
        ? Boolean(twin.listed)
        : precise
        ? precise === f
        : Boolean(twin.reconciliation) !== Boolean(f.reconciliation)
          ? Boolean(twin.reconciliation)
          : CONFIDENCE_RANK[f.confidence] > CONFIDENCE_RANK[twin.confidence] ||
            (CONFIDENCE_RANK[f.confidence] === CONFIDENCE_RANK[twin.confidence] && f.kind === "sentence" && twin.kind === "row");
      const winner = better ? f : twin;
      const loser = better ? twin : f;
      // Listed only if every copy is: a figure the frog caught somewhere stays a card figure.
      winner.listed = Boolean(twin.listed && f.listed);
      winner.sources = [...twin.sources, ...f.sources].sort((a, b) => (a.blockIndex ?? 0) - (b.blockIndex ?? 0));
      loser._mergedInto = winner;
      if (better) kept[kept.indexOf(twin)] = f;
    }
    const resolve = (f) => {
      while (f && f._mergedInto) f = f._mergedInto;
      return f;
    };

    kept.forEach((f, i) => {
      f.id = `f${i + 1}`;
    });
    // A linked change passes its direction to its level. If the level's own wording or
    // columns disagree, or a negation blocked it, the level gets none.
    for (const f of kept) {
      const change = resolve(f._changeOf);
      if (!change || !kept.includes(change) || !change.direction || f._dirBlocked) continue;
      if (f.direction && f.direction !== change.direction) setDirection(f, null, null);
      else if (!f.direction) setDirection(f, change.direction, change.directionSource);
    }
    for (const f of kept) f.sentiment = sentimentOf(f);
    for (const f of kept) {
      const change = resolve(f._changeOf);
      if (change && kept.includes(change)) {
        f.change = {
          value: change.value,
          type: change.type,
          display: change.display,
          factId: change.id,
          direction: change.direction,
          directionSource: change.directionSource,
          sentiment: change.sentiment,
        };
      }
      const level = resolve(f._linkedTo);
      if (level && kept.includes(level)) f.linkedTo = level.id;
    }
    // The stat card shows levels, guidance and changes with no level to sit beside, when the
    // label is a real one. Linked changes show with their level; snippet labels go in the
    // card's "Also caught" section.
    // On a company's own release, a segment's growth named in the opening highlights ("Azure
    // revenue increased 48%") is a headline figure: it can reach the card.
    for (const f of kept) {
      if (f.listed && f._highlight && page.company && (f.role === "change" || f.role === "level") && f.qualifiers.some(isSegment)) {
        f.listed = false;
        f.promoted = true; // on the card, though the frog didn't hop to it
      }
    }

    // A bare "Shares" or "Share price" ("the stock remained up 6.1%") takes a company: the stock
    // named earlier in its sentence, else the page's company, else the name the page's other
    // share figures use most.
    const NAMED_STOCK = /\b[Ss]hares of ((?:[A-Z][\w&.-]*)(?:\s+[A-Z][\w&.-]*){0,2})|\b([A-Z][\w&.-]*(?:\s+[A-Z][\w&.-]*){0,2}?)(?:['’]s)?\s+(?:shares|stock)\b/g;
    const nameCounts = new Map();
    for (const f of kept) {
      const m = f.topic === "market" && f.label.match(/^(.+?)(?:['’]s)? (?:shares|share price)$/);
      if (m) nameCounts.set(m[1], (nameCounts.get(m[1]) || 0) + 1);
    }
    const usual = [...nameCounts.entries()].sort((a, b) => b[1] - a[1])[0];
    const shortCompany = (c) => (c ? c.replace(/,?\s+(?:Inc\.?|Corp\.?|Corporation|PBC|plc|PLC|Ltd\.?|Limited|Holdings|Group|Co\.?|N\.V\.|S\.A\.|AG|SE)$/, "") : null);
    for (const f of kept) {
      if (f.topic !== "market" || !/^(?:Shares|Share price)$/.test(f.label)) continue;
      const named = [...String(f.sentence || "").matchAll(NAMED_STOCK)]
        .map((m) => cleanName(collapse(m[1] || m[2] || "")))
        .filter((n) => n && !/^(?:The|Its|Their|Class|Common|A|An)$/i.test(n));
      const name = named[0] || shortCompany(page.company) || (usual && usual[0]);
      if (!name) continue;
      f.label = f.label === "Shares" ? `${name} shares` : `${name} share price`;
      f._base = f.label;
    }

    for (const f of kept) {
      const roleOk = f.role === "level" || f.role === "guidance" || (f.role === "change" && !f.linkedTo);
      f.showOnCard = f.labelConfidence !== "low" && roleOk && !f.priorPeriod && !f.reconciliation;
      const prior = resolve(f._priorOf);
      if (prior) f.prior = { display: prior.display, period: prior.period ? prior.period.text : null, value: prior.value, unit: unitOf(prior) };
      // For exports: the metric on its own ("Operating income", with "non-GAAP" in qualifiers),
      // its unit, the period's end date, and the company (the sentence's own, else the page's).
      // A low-confidence label is a snippet of text, not a metric: no metric then.
      f.metric = f.labelConfidence === "low" ? null : f._base || f.label;
      f.unit = unitOf(f);
      f.periodEnd = periodEndFor(f.periodInferred ? null : f.period, ends);
      const own = companyIn(f.sentence);
      f.company = own ? own.company : page.company;
      f.ticker = own ? own.ticker : page.ticker;
      // A figure about another company named beside it ("Meta at $1.6 trillion") is that company's.
      if (f._subject && !(f.company && f.company.toLowerCase().startsWith(f._subject.toLowerCase()))) {
        f.company = f._subject;
        f.ticker = null;
      }
    }
    const internal = new Set(["kind", "perShare", "signed"]);
    return kept.map((f) => Object.fromEntries(Object.entries(f).filter(([k]) => !k.startsWith("_") && !internal.has(k))));
  }

  // ---------------------------------------------------------------------------
  // Card order (shared by the card and the summary)
  // ---------------------------------------------------------------------------

  const VISIBLE_ROWS = 7;
  // Importance on the card: headline metrics by topic, then guidance, then segment figures
  // ("Data Center revenue"), then everything else.
  const TOPIC_ORDER = ["revenue/sales", "gross profit", "operating income", "EBIT/EBITDA", "net income", "EPS/per share", "margin", "cash flow", "debt"];
  const isSegment = (q) => /^[A-Z]/.test(q) && !/^(?:GAAP|non-GAAP)$/.test(q);

  function cardRank(f) {
    // Trade Analysis's quote figures (content/quote.js) come first, in their own order.
    if (f.trade) return -100 + (f.trade.order >= 0 ? f.trade.order : 99);
    if (f.role === "guidance") return TOPIC_ORDER.length;
    const i = TOPIC_ORDER.indexOf(f.topic);
    if (i < 0) return TOPIC_ORDER.length + 2;
    return (f.qualifiers || []).some(isSegment) ? TOPIC_ORDER.length + 1 : i;
  }

  // How recent a period is, for picking a metric's main row: "Q3 2026" > "FY26" > "2025".
  // A range counts by its last year; a period with no year comes after dated ones.
  function recency(f) {
    if (!f.period) return -Infinity;
    const t = f.period.text.toLowerCase();
    const years = [...t.matchAll(/\b(?:fy|fiscal(?: year)?)\s*['’]?(\d{4}|\d{2})\b|\b((?:19|20)\d{2})\b/g)].map((m) =>
      m[1] ? (m[1].length === 2 ? 2000 + Number(m[1]) : Number(m[1])) : Number(m[2])
    );
    if (!years.length) return -1e9;
    const q = t.match(/\bq([1-4])\b/) || t.match(/\b(first|second|third|fourth)[\s-]quarter\b/);
    const quarter = q ? Number(q[1]) || ORDINAL_QUARTER[q[1]] : 0;
    return Math.max(...years) * 10 + quarter;
  }

  // The card's rows: one main row per metric (label, which carries its qualifiers, plus
  // role), by importance, levels before standalone changes, each followed by that metric's
  // other rows. A standalone change with a level for the same label and period only appears
  // under "Show all". `primary` marks each metric's main row; `visible` the first 7 of those.
  // `also`: the rest, apart from changes shown beside their level and earlier table columns.
  // options.listed: include the listed facts (the expanded view's sections and the exports);
  // the card and the summary leave them out. exportRows(facts): the exports' order: the card's
  // rows (main, then "Show all"), then the listed figures, then "Also caught".
  function cardRows(all, options = {}) {
    // The card and the summary: the frog's own catches, never quote boards.
    const facts = options.listed ? all : all.filter((f) => !f.listed && !f.quote);
    const position = new Map(facts.map((f, i) => [f, i]));
    const firstSeen = new Map();
    facts.forEach((f, i) => {
      if (!firstSeen.has(f.label)) firstSeen.set(f.label, i);
    });
    const shown = facts.filter((x) => x.showOnCard);
    const periodText = (f) => (f.period ? f.period.text.toLowerCase() : "");
    const hasLevel = (c) => shown.some((l) => l.role === "level" && l.label === c.label && periodText(l) === periodText(c));
    const metrics = new Map();
    const tucked = new Map(); // level metric key -> its standalone changes, "Show all" only
    for (const f of shown) {
      if (f.role === "change" && hasLevel(f)) {
        const key = `${f.label}|level`;
        if (!tucked.has(key)) tucked.set(key, []);
        tucked.get(key).push(f);
        continue;
      }
      const key = `${f.label}|${f.role}`;
      if (!metrics.has(key)) metrics.set(key, []);
      metrics.get(key).push(f);
    }
    const best = (a, b) =>
      recency(b) - recency(a) ||
      CONFIDENCE_RANK[b.labelConfidence] - CONFIDENCE_RANK[a.labelConfidence] ||
      (CONFIDENCE_RANK[b.periodConfidence] || 0) - (CONFIDENCE_RANK[a.periodConfidence] || 0) ||
      (b.score ?? 0) - (a.score ?? 0) ||
      position.get(a) - position.get(b);
    const groups = [...metrics.entries()].map(([key, list]) => {
      list.sort(best);
      return Object.assign(list, { extra: (tucked.get(key) || []).sort(best) });
    });
    const roleRank = (f) => (f.role === "change" ? 1 : 0);
    groups.sort(
      (a, b) =>
        cardRank(a[0]) - cardRank(b[0]) ||
        roleRank(a[0]) - roleRank(b[0]) ||
        firstSeen.get(a[0].label) - firstSeen.get(b[0].label) ||
        (b[0].score ?? 0) - (a[0].score ?? 0) ||
        position.get(a[0]) - position.get(b[0])
    );
    // Guidance always has a place in the main table: if ranking put the best guidance row
    // below the visible rows, it takes the last visible slot. More guidance follows the ranking.
    const guidance = groups.findIndex((list) => list[0].role === "guidance");
    if (guidance >= VISIBLE_ROWS) groups.splice(VISIBLE_ROWS - 1, 0, ...groups.splice(guidance, 1));
    const rows = [];
    groups.forEach((list, i) => {
      list.forEach((f, j) => rows.push({ fact: f, primary: j === 0, visible: j === 0 && i < VISIBLE_ROWS }));
      for (const f of list.extra) rows.push({ fact: f, primary: false, visible: false });
    });
    const also = facts.filter((f) => !f.showOnCard && !f.linkedTo && !f.priorPeriod && !(f.reconciliation && f.labelConfidence === "low"));
    return { rows, also };
  }

  // ---------------------------------------------------------------------------
  // Reading figures in other text (used by the summary's number checker)
  // ---------------------------------------------------------------------------

  // The finance term starting earliest within [from, to): { label, start, end }.
  function termAfter(text, from, to) {
    const slice = text.slice(from, to);
    let best = null;
    for (const [label, re] of TERMS) {
      re.lastIndex = 0;
      const m = re.exec(slice);
      if (m && (!best || m.index < best.start - from || (m.index === best.start - from && m[0].length > best.length))) {
        best = { label, start: from + m.index, end: from + m.index + m[0].length, length: m[0].length };
      }
    }
    return best;
  }

  const clauseAround = (text, pos) => {
    const ranges = clauses(text);
    const i = clauseIndex(ranges, Math.min(Math.max(pos, 0), Math.max(text.length - 1, 0)));
    return ranges[i] || [0, text.length];
  };

  // The metric a figure at [start, end) in a sentence is about: the nearest finance term before
  // it in its clause, else the first one after it ("$482.6 million in revenue"). Returns the
  // canonical label and its qualifiers ({ label: "Operating income", qualifiers: ["non-GAAP"] })
  // or null.
  function metricNear(text, start, end = start) {
    const [cs, ce] = clauseAround(text, start);
    const term = termBefore(text, cs, start) || termAfter(text, end, ce);
    if (!term) return null;
    return { label: term.label, qualifiers: qualifiersBefore(text, cs, term.start) };
  }

  // The direction a sentence gives a figure at [start, end) ("rose", "fell", "unchanged"...),
  // looking no further back than `from` (the previous figure) or ahead than `to`. Null when it
  // says nothing, or a negation or flip word makes it unclear.
  function directionNear(text, start, end, from = 0, to = text.length) {
    const [cs, ce] = clauseAround(text, start);
    const words = directionFromWords(text.slice(Math.max(cs, from), start), text.slice(end, Math.min(ce, to)));
    return words.direction || null;
  }

  // ---------------------------------------------------------------------------
  // The page's company and ticker, and period end dates
  // ---------------------------------------------------------------------------

  const EXCHANGE = String.raw`(?:NASDAQ|Nasdaq|NYSE(?:\s+(?:American|Arca|MKT))?|AMEX|LSE|LON|TSX(?:-V)?|ASX|OTC(?:QX|QB)?|Euronext|XETRA|HKEX|SGX|NSE|BSE|TSE|JSE)`;
  const TICKER = String.raw`[A-Z][A-Z0-9]{0,5}(?:\.[A-Z]{1,2})?`;
  // "(NASDAQ: NVDA)", "Nasdaq: AAPL", "LSE: BP."
  const EXCHANGE_TICKER = new RegExp(String.raw`\(?\b${EXCHANGE}\s*:\s*(${TICKER})(?![a-z])\.?\)?`, "g");
  // "Meta Platforms (META)": a name in capitals followed by a bare ticker.
  const NAME_WORD = String.raw`(?:[A-Z][\w&'’.-]*|&|and|of|plc|p\.l\.c\.|inc\.?|ltd\.?|corp\.?|co\.)`;
  const NAMED_TICKER = new RegExp(String.raw`([A-Z][\w&'’.-]*(?:,?\s+${NAME_WORD})*)\s*\((${TICKER})\)`, "g");
  // Capitals in brackets that aren't tickers.
  const NOT_TICKER = /^(?:GAAP|EPS|CEO|CFO|COO|CTO|AI|US|USA|UK|EU|USD|GBP|EUR|IPO|ETF|ESG|R&D|LLC|LP|PLC|NA|N\/A|FY|Q[1-4]|H[12]|YOY|TTM|EBITDA?|EBIT|FCF|ADR|SEC|IRS|FED|OPEC|GDP|CPI|PCE)$/;
  const NAME_BEFORE = new RegExp(String.raw`([A-Z][\w&'’.-]*(?:,?\s+${NAME_WORD})*)\s*$`);
  // Words before a name that aren't part of it: "Shares of Coca-Cola", "The Company".
  const NAME_STOP = /^(?:(?:The|Shares|Stock|Company|Today|On|of)\s+)+/;
  // "Microsoft Corp.", "Tesco PLC", "SAP SE", "Siemens AG", "Unilever N.V.", "BHP Group Ltd".
  const LEGAL_NAME = /\b((?:[A-Z][\w&'’-]*\s+){0,3}[A-Z][\w&'’-]*),?\s+(Corp\.|Corporation|Inc\.|Incorporated|PLC|plc|SE|AG|N\.V\.|S\.A\.|Ltd\.?|Limited)(?![\w.])/g;

  const cleanName = (name) => collapse(name).replace(NAME_STOP, "").replace(/,$/, "");
  const tickerOf = (s) => (s || "").replace(/\.$/, "").toUpperCase();

  // Companies named with a ticker in a text: [{ name, ticker, exchange }].
  function tickersIn(text) {
    const found = [];
    for (const m of text.matchAll(EXCHANGE_TICKER)) {
      const before = text.slice(Math.max(0, m.index - 80), m.index);
      const name = (before.match(NAME_BEFORE) || [])[1];
      found.push({ name: name ? cleanName(name) : null, ticker: tickerOf(m[1]), exchange: true });
    }
    for (const m of text.matchAll(NAMED_TICKER)) {
      if (NOT_TICKER.test(m[2]) || found.some((f) => f.ticker === m[2])) continue;
      found.push({ name: cleanName(m[1]), ticker: m[2], exchange: false });
    }
    return found;
  }

  // The page's company and ticker: { company, ticker, confidence } from, in order, exchange
  // tickers in the text ("(NASDAQ: NVDA)"), structured data (JSON-LD with a ticker symbol, or an
  // article "about" one company; never the publisher), and a "<Company> Reports ... Results"
  // title. When several companies are equally likely, both are left blank rather than guessed.
  // page: { texts, title, jsonld: [objects], meta: { name: content } }.
  function pageIdentity(page = {}) {
    const texts = page.texts || [];
    const title = collapse(page.title || "");
    const blank = { company: null, ticker: null, confidence: null };
    const titleName = () => {
      const bare = title.split(/\s+[|–—-]\s+/)[0];
      return bare && bare.split(" ").length <= 4 ? bare : null;
    };

    // 0. A company infobox describes the page's own subject: its "Traded as" row's first ticker
    //    ("Nasdaq: NVDA"), with the infobox's name, else the title's.
    const box = page.infobox;
    const boxed = box && box.tradedAs ? [...box.tradedAs.matchAll(EXCHANGE_TICKER)] : [];
    if (boxed.length) return { company: box.name || titleName(), ticker: tickerOf(boxed[0][1]), confidence: "medium" };

    // 1. Exchange tickers in the text.
    const counts = new Map();
    for (const text of texts) {
      for (const t of tickersIn(text).filter((x) => x.exchange)) {
        const entry = counts.get(t.ticker) || { ticker: t.ticker, name: null, count: 0 };
        entry.count += 1;
        entry.name = entry.name || t.name;
        counts.set(t.ticker, entry);
      }
    }
    if (counts.size) {
      const ranked = [...counts.values()].sort((a, b) => b.count - a.count);
      if (ranked[1] && ranked[1].count === ranked[0].count) return blank;
      const top = ranked[0];
      const name = top.name || titleName();
      return { company: name || null, ticker: top.ticker, confidence: top.name ? "high" : "medium" };
    }

    // 2. Structured data: a company with a ticker symbol, or the one company an article is about.
    const objects = [];
    const walk = (o) => {
      if (!o || typeof o !== "object") return;
      if (Array.isArray(o)) return o.forEach(walk);
      objects.push(o);
      if (o["@graph"]) walk(o["@graph"]);
    };
    walk(page.jsonld || []);
    const types = (o) => [].concat(o["@type"] || []).map(String);
    const withTicker = objects.filter((o) => o.tickerSymbol && o.name);
    const about = objects
      .filter((o) => types(o).some((t) => /Article|NewsArticle|Report/.test(t)))
      .flatMap((o) => [].concat(o.about || []))
      .filter((o) => o && typeof o === "object" && types(o).some((t) => /Organization|Corporation/.test(t)) && o.name);
    const structured = withTicker.length ? withTicker : about;
    const names = [...new Set(structured.map((o) => collapse(o.name)))];
    if (names.length === 1) {
      const o = structured[0];
      const ticker = o.tickerSymbol ? tickerOf(String(o.tickerSymbol).split(/[\s:]+/).pop()) : null;
      return { company: names[0], ticker, confidence: "medium" };
    }
    if (names.length > 1) return blank;
    const meta = page.meta || {};
    const metaTicker = meta.ticker || meta["stock-ticker"] || meta["og:ticker"];
    if (meta.company || metaTicker) return { company: meta.company || null, ticker: metaTicker ? tickerOf(metaTicker) : null, confidence: "medium" };

    // 3. A company with its ticker in the title: "... :: The Coca-Cola Company (KO)".
    const titled = tickersIn(title).filter((t) => t.name);
    const titledTickers = [...new Set(titled.map((t) => t.ticker))];
    if (titledTickers.length === 1) return { company: titled[0].name, ticker: titledTickers[0], confidence: "medium" };

    // 4. A company name with a legal suffix in the headline or the opening lines: "Microsoft
    //    Corp. today announced", "Tesco PLC", "SAP SE". Several different ones: blank.
    const opening = [page.headline || "", ...texts.slice(0, 4)].join(" \n ");
    const legal = [...new Set([...opening.matchAll(LEGAL_NAME)].map((x) => `${cleanName(x[1])} ${x[2]}`))];
    if (legal.length === 1) return { company: legal[0], ticker: null, confidence: "medium" };
    if (legal.length > 1) return blank;

    // 5. An investor-relations site's name: "Recent Results | SAP Investor Relations",
    //    "FY27 Q1 - Press Releases - Investor Relations - Microsoft".
    const ir = /\binvestor relations\b/i.test(title) || /^(?:https?:\/\/)?(?:investors?|ir)\./i.test(page.url || "") || /\/(?:investors?|investor-relations)(?:\/|$)/i.test(page.url || "");
    if (ir) {
      const site = collapse((meta["og:site_name"] || "").replace(/\binvestor relations\b/i, ""));
      const parts = title.split(/\s+[|–—-]\s+|\s*::\s*/).map((x) => collapse(x.replace(/\binvestor relations\b/i, ""))).filter(Boolean);
      const named = /investor relations/i.test(title) ? title.split(/\s+[|–—-]\s+|\s*::\s*/).find((x) => /investor relations/i.test(x)) : null;
      const fromTitle = named && collapse(named.replace(/\binvestor relations\b/i, "")) ? collapse(named.replace(/\binvestor relations\b/i, "")) : parts[parts.length - 1];
      const name = site || fromTitle;
      if (name && name.split(" ").length <= 4) return { company: name, ticker: null, confidence: "low" };
    }

    // 6. The title: "NVIDIA Announces Financial Results for ...", "Apple reports fourth quarter results".
    const m = title.match(/^(.+?)\s+(?:announces|reports|posts|delivers|releases|reveals)\b.*\b(?:results|earnings)\b/i);
    if (m) return { company: cleanName(m[1]), ticker: null, confidence: "low" };
    return blank;
  }

  // The company a sentence itself names with a ticker ("Meta Platforms (META) earnings ..."), if
  // it names exactly one.
  function companyIn(text) {
    const found = tickersIn(text || "");
    const tickers = [...new Set(found.map((f) => f.ticker))];
    if (tickers.length !== 1) return null;
    const named = found.find((f) => f.name) || found[0];
    return { company: named.name, ticker: tickers[0] };
  }

  const MONTH = { january: 1, february: 2, march: 3, april: 4, may: 5, june: 6, july: 7, august: 8, september: 9, october: 10, november: 11, december: 12 };
  const MONTH_NAME = String.raw`(?:January|February|March|April|May|June|July|August|September|October|November|December|Jan|Feb|Mar|Apr|Jun|Jul|Aug|Sep|Sept|Oct|Nov|Dec)\.?`;
  const DATE_TEXT = String.raw`(?:${MONTH_NAME}\s+\d{1,2},?\s+\d{4}|\d{1,2}\s+${MONTH_NAME}\s+\d{4})`;
  const ENDED = new RegExp(
    String.raw`\b(?:(first|second|third|fourth)\s+(?:fiscal\s+)?quarter|(three|six|nine|twelve)\s+months|(fiscal\s+year|year))\s+(?:ended|ending)(?:\s+on)?\s+(${DATE_TEXT})`,
    "gi"
  );

  // "July 27, 2025" / "27 July 2025" -> "2025-07-27".
  function isoDate(text) {
    const t = collapse(text).replace(/\./g, "");
    let m = t.match(/^([A-Za-z]+)\s+(\d{1,2}),?\s+(\d{4})$/);
    let month;
    let day;
    let year;
    if (m) [, month, day, year] = m;
    else {
      m = t.match(/^(\d{1,2})\s+([A-Za-z]+)\s+(\d{4})$/);
      if (!m) return null;
      [, day, month, year] = m;
    }
    const key = Object.keys(MONTH).find((k) => k.startsWith(month.toLowerCase().slice(0, 3)));
    if (!key) return null;
    return `${year}-${String(MONTH[key]).padStart(2, "0")}-${String(day).padStart(2, "0")}`;
  }

  // The quarter and year a period names: "Q2 FY26" -> { quarter: 2, fiscal: 2026 },
  // "Q3 2026" -> { quarter: 3, year: 2026 }, "second quarter" -> { quarter: 2 }.
  function periodParts(text) {
    const t = collapse(text).toLowerCase();
    const q = t.match(/\bq([1-4])\b/) || t.match(/\b(first|second|third|fourth)[\s-]+(?:fiscal\s+)?quarter\b/);
    const fy = t.match(/\bfy\s*['’]?(\d{4}|\d{2})\b/) || t.match(/\bfiscal(?:\s+year)?\s+(\d{4})\b/);
    const year = t.match(/\b((?:19|20)\d{2})\b/);
    const toYear = (y) => (y.length === 2 ? 2000 + Number(y) : Number(y));
    return {
      quarter: q ? Number(q[1]) || ORDINAL_QUARTER[q[1]] : null,
      fiscal: fy ? toYear(fy[1]) : null,
      year: !fy && year ? Number(year[1]) : null,
      months: /\b(?:three|six|nine|twelve)\s+months\b/.test(t),
    };
  }

  // "Quarter ended July 27, 2025" phrases on the page: [{ quarter, year (of the end date),
  // fiscal (from the same sentence, or a title naming the same quarter), date }].
  function periodEnds(texts, title = "") {
    const out = [];
    const titleParts = periodParts(title || "");
    for (const text of texts) {
      for (const m of text.matchAll(ENDED)) {
        const date = isoDate(m[4]);
        if (!date) continue;
        const quarter = m[1] ? ORDINAL_QUARTER[m[1].toLowerCase()] : m[2] && m[2].toLowerCase() === "three" ? "months" : null;
        const sentence = text.slice(Math.max(0, m.index - 120), m.index + m[0].length);
        const own = periodParts(sentence);
        const fiscal = own.fiscal || (typeof quarter === "number" && titleParts.quarter === quarter ? titleParts.fiscal : null);
        out.push({ quarter, yearly: Boolean(m[3]) || (m[2] && m[2].toLowerCase() === "twelve"), year: Number(date.slice(0, 4)), fiscal, date });
      }
    }
    return out;
  }

  // The end date of a fact's period: a date in its own period text ("Three Months Ended July 27,
  // 2025"), else a matching "quarter ended" phrase from the page (same quarter, and the same
  // calendar or fiscal year when the period names one; a period with no year matches only when
  // one phrase fits).
  function periodEndFor(period, ends) {
    if (!period) return null;
    const own = period.text.match(new RegExp(String.raw`\b(?:ended|ending)(?:\s+on)?\s+(${DATE_TEXT})`, "i"));
    if (own) return isoDate(own[1]);
    const p = periodParts(period.text);
    const fits = ends.filter((e) => {
      if (p.quarter) {
        if (e.quarter !== p.quarter) return false;
      } else if (!e.yearly) return false;
      if (p.fiscal) return e.fiscal === p.fiscal;
      if (p.year) return e.year === p.year || e.fiscal === p.year;
      return true;
    });
    const dates = [...new Set(fits.map((e) => e.date))];
    return dates.length === 1 ? dates[0] : null;
  }

  // The unit a figure is measured in, for exports.
  function unitOf(f) {
    if (f.type === "perShare" || (f.type === "money" && f.perShare)) return "per_share";
    return { money: "money", percent: "percent", basisPoints: "basis_points", percentagePoints: "percentage_points", multiple: "multiple", count: "count" }[f.type] || f.type;
  }

  // ---- The expanded view (step 21): short periods and sections ----

  // A period in short form for the expanded view: "second quarter of fiscal 2027" -> "Q2 FY27",
  // "third quarter of 2026" -> "Q3 2026", "first half 2026/27" -> "H1 26/27", "full-year 2026"
  // -> "FY 2026", "Thursday morning" -> "Thu AM". Anything else is left as written ("this week",
  // "26 weeks to 24 August 2026").
  const SHORT_ORDINAL = { first: 1, second: 2, third: 3, fourth: 4 };
  const SHORT_TIME = { morning: "AM", afternoon: "PM", evening: "PM" };
  function shortPeriod(text) {
    if (!text) return "";
    return String(text)
      .trim()
      .replace(/^the\s+/i, "")
      .replace(/\b(first|second|third|fourth)[\s-]quarter\b/gi, (_, o) => `Q${SHORT_ORDINAL[o.toLowerCase()]}`)
      .replace(/\b(first|second)[\s-]half\b/gi, (_, o) => `H${SHORT_ORDINAL[o.toLowerCase()]}`)
      .replace(/\bfull[\s-]year\b/gi, "FY")
      .replace(/\bfiscal(?:\s+year)?\s+(?:19|20)(\d{2})\b(?!\/)/gi, (_, yy) => `FY${yy}`)
      .replace(/\b(Q[1-4]|H[12]|FY)\s+of\s+(?:the\s+)?/g, "$1 ")
      .replace(/\b(Q[1-4]|H[12]|FY)\s+(?:19|20)(\d{2})\/(\d{2})\b/g, "$1 $2/$3")
      .replace(/\b(Mon|Tues?|Wed(?:nes)?|Thu(?:rs)?|Fri|Sat(?:ur)?|Sun)day(?:\s+(morning|afternoon|evening))?\b/gi,
        (_, d, t) => `${d.slice(0, 3)}${t ? ` ${SHORT_TIME[t.toLowerCase()]}` : ""}`)
      .replace(/\s+/g, " ");
  }

  // The expanded view's sections, in order. Each card row goes to one by its role and topic;
  // "Also caught" is the card's own list of low-confidence and off-card figures. The first four
  // only ever hold Trade Analysis's quote figures (content/quote.js).
  const VIEW_SECTIONS = [
    ["quote", "Quote"],
    ["ranges", "Ranges"],
    ["valuation", "Valuation"],
    ["history", "Price history"],
    ["results", "Reported results"],
    ["guidance", "Guidance and outlook"],
    ["market", "Markets and valuation"],
    ["quotes", "Quotes"],
    ["economy", "Economy"],
    ["operations", "Operations"],
    ["estimates", "Estimates and comparisons"],
    ["also", "Also caught"],
  ];
  // Market cap, valuations, share prices, index levels and yields: markets, never results.
  const MARKET_LABEL = /\b(?:market cap|valuation|IPO price|shares|share price|yield|futures)$/i;
  function viewSection(f) {
    if (f.trade) return f.trade.section;
    if (f.quote || f.topic === "quotes") return "quotes";
    if (f.role === "guidance") return "guidance";
    if (f.topic === "market" || (f.labelConfidence !== "low" && MARKET_LABEL.test(f.metric || f.label))) return "market";
    if (f.topic === "economy") return "economy";
    if (f.topic === "operations") return "operations";
    if (f.role === "estimate" || f.vsEstimate) return "estimates";
    return "results";
  }
  // [{ key, title, facts }] for the sections that have figures, each in page order.
  function viewGroups(facts) {
    const { rows, also } = cardRows(facts, { listed: true });
    const pageOrder = (a, b) => (a.blockIndex ?? 0) - (b.blockIndex ?? 0) || (a.matchStart ?? 0) - (b.matchStart ?? 0);
    const lists = new Map(VIEW_SECTIONS.map(([key]) => [key, []]));
    for (const r of rows) lists.get(viewSection(r.fact)).push(r.fact);
    lists.get("also").push(...also);
    return VIEW_SECTIONS.map(([key, title]) => ({ key, title, facts: lists.get(key).sort(pageOrder) })).filter((s) => s.facts.length);
  }

  // ---- Coverage (step 22 part 2): every number found, and the ones not shown ----

  // The numbers that count: money, percentages, basis and percentage points, per-share amounts,
  // multiples, and counts with a label (operational figures). Never junk, periods or dates.
  const COUNTED = new Set(["money", "percent", "basisPoints", "percentagePoints", "perShare", "multiple"]);
  const counted = (n) => !n.junk && (COUNTED.has(n.type) || (n.type === "count" && Boolean(n.operational)));
  // units: every unit built from the extracted content (sentences and table rows); facts: the
  // run's fact records. Returns { found, shown, numbers: [{ key, blockIndex, start, end, raw,
  // type, text, factId, unit, n }], others } where key is "blockIndex:offset" (as facts' sources
  // and the page's marks record them), factId the fact that has the number (any fact, including
  // priors and linked changes: caught right there, or the same figure caught elsewhere, such as
  // "$61.3 million" in prose and "$61.3" in the table), shown the card's rows, and others the
  // numbers no fact has, in page order.
  const kindOf = (type) => (type === "perShare" ? "money" : type);
  const writtenNumber = (raw) => {
    const m = String(raw || "").match(/\d[\d,]*(?:\.\d+)?/);
    return m ? m[0].replace(/,/g, "") : null;
  };
  function coverage(units, facts) {
    const caught = new Map();
    const figures = new Map(); // "kind|number as written" -> fact id
    for (const f of facts) {
      for (const s of f.sources || []) caught.set(`${s.blockIndex}:${s.matchStart}`, f.id);
      const w = writtenNumber(f.raw);
      if (w && !figures.has(`${kindOf(f.type)}|${w}`)) figures.set(`${kindOf(f.type)}|${w}`, f.id);
    }
    const seen = new Set();
    const numbers = [];
    for (const unit of units) {
      const blockIndex = unit.blockIndexes ? unit.blockIndexes[0] : 0;
      const base = unit.kind === "row" || !unit.sentence ? 0 : unit.sentence.start;
      for (const n of unit.numbers || []) {
        if (!counted(n)) continue;
        const key = `${blockIndex}:${base + n.start}`;
        if (seen.has(key)) continue;
        seen.add(key);
        const factId = caught.get(key) || figures.get(`${kindOf(n.type)}|${writtenNumber(n.raw)}`) || null;
        numbers.push({ key, blockIndex, start: base + n.start, end: base + n.end, raw: n.raw, type: n.type, text: collapse(unit.text), factId, unit, n });
      }
    }
    numbers.sort((a, b) => a.blockIndex - b.blockIndex || a.start - b.start);
    // Showing: every figure in the expanded view's sections.
    const shown = viewGroups(facts).reduce((n, g) => n + g.facts.length, 0);
    return { found: numbers.length, shown, numbers, others: numbers.filter((x) => !x.factId) };
  }
  // "Found 42 numbers · showing the 12 that matter".
  const coverageLine = (c) => (c ? `Found ${c.found} number${c.found === 1 ? "" : "s"} · showing the ${c.shown} that matter` : "");

  function exportRows(facts) {
    const card = cardRows(facts);
    const all = cardRows(facts, { listed: true });
    const onCard = new Set(card.rows.map((r) => r.fact));
    return { rows: [...card.rows, ...all.rows.filter((r) => !onCard.has(r.fact))], also: all.also };
  }

  const FrogbotFacts = { coverage, coverageLine, exportRows, buildFacts, dominantPeriod, cardRows, metricNear, directionNear, pageIdentity, periodEnds, periodEndFor, isoDate, symbol, shortPeriod, viewGroups, viewSection, VIEW_SECTIONS };
  if (typeof window !== "undefined" && !window.FrogbotFacts) window.FrogbotFacts = FrogbotFacts;
  if (typeof module !== "undefined" && module.exports) module.exports = FrogbotFacts;
})();
