// Frogbot: a small .xlsx writer for the card's Excel export. Defines window.FrogbotXlsx.
//
// An .xlsx file is a zip of XML parts (Office Open XML, ECMA-376). This writes the fewest parts
// Excel needs for one worksheet: content types, package and workbook relationships, the
// workbook, styles and the sheet. Strings are written inline (no shared-strings part), and the
// zip is "stored" (uncompressed), which every reader accepts. No network, no libraries.
//
// FrogbotXlsx.build({ sheet, columns, rows }) returns the file's bytes (a Uint8Array):
//   sheet:   the worksheet's name
//   columns: [{ header, width, wrap, choices }]: width in characters; wrap wraps long text;
//            choices (["Y", "N"]) makes the column's cells a drop-down list
//   rows:    [[cell, ...]], one per data row; a cell is null (empty), a string, a number, or
//            { value: number, format: "Excel number format" } or { date: "YYYY-MM-DD" } or
//            { dateTime: "ISO 8601 timestamp" } or { formula: "SUM(A2:A9)", format }
// FrogbotXlsx.build({ sheets: [{ sheet, columns, rows }, ...] }) writes several sheets.
// Each sheet's header row is bold and frozen, with filters on. Formulas are calculated by Excel
// when the file is opened.
// A sheet with layout: "free" has no header row, filters or frozen pane: its rows start at row 1
// and columns only set widths. Any cell can be bold: { string: "text", bold: true }, or a number
// cell with bold: true.
(() => {
  if (window.FrogbotXlsx) return;

  const MIME = "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet";
  const NS = "http://schemas.openxmlformats.org/spreadsheetml/2006/main";
  const REL_NS = "http://schemas.openxmlformats.org/officeDocument/2006/relationships";
  const DATE_FORMAT = "yyyy-mm-dd";
  const DATE_TIME_FORMAT = "yyyy-mm-dd hh:mm:ss";

  // ---- XML ----

  // Escapes text for XML, dropping characters XML 1.0 doesn't allow.
  function esc(text) {
    return String(text)
      .replace(/[^\x09\x0A\x0D\x20-퟿-�\u{10000}-\u{10FFFF}]/gu, "")
      .replace(/&/g, "&amp;")
      .replace(/</g, "&lt;")
      .replace(/>/g, "&gt;")
      .replace(/"/g, "&quot;");
  }

  // "A", "B", ... "Z", "AA", ...
  function columnName(index) {
    let name = "";
    for (let n = index + 1; n > 0; n = Math.floor((n - 1) / 26)) name = String.fromCharCode(65 + ((n - 1) % 26)) + name;
    return name;
  }

  // Days since Excel's epoch (1899-12-30), as Excel stores dates.
  const EPOCH = Date.UTC(1899, 11, 30);
  function serial(ms) {
    return (ms - EPOCH) / 86400000;
  }
  function dateSerial(text) {
    const m = String(text || "").match(/^(\d{4})-(\d{2})-(\d{2})$/);
    return m ? serial(Date.UTC(Number(m[1]), Number(m[2]) - 1, Number(m[3]))) : null;
  }
  function dateTimeSerial(text) {
    const ms = Date.parse(text || "");
    return Number.isFinite(ms) ? serial(ms) : null;
  }

  // ---- Styles: one cell format (xf) per distinct number format ----

  function styleTable() {
    const formats = []; // custom number formats, ids from 164
    // cellXfs: 0 default, 1 bold header, 2 wrapped text; the rest are number formats.
    const xfs = [
      '<xf numFmtId="0" fontId="0" fillId="0" borderId="0" xfId="0"/>',
      '<xf numFmtId="0" fontId="1" fillId="0" borderId="0" xfId="0" applyFont="1"/>',
      '<xf numFmtId="0" fontId="0" fillId="0" borderId="0" xfId="0" applyAlignment="1"><alignment vertical="top" wrapText="1"/></xf>',
    ];
    const byFormat = new Map();
    const ids = new Map();
    return {
      HEADER: 1,
      WRAP: 2,
      forFormat(code, bold = false) {
        const key = `${bold ? "b" : ""}|${code}`;
        if (!byFormat.has(key)) {
          if (!ids.has(code)) {
            ids.set(code, 164 + formats.length);
            formats.push(`<numFmt numFmtId="${ids.get(code)}" formatCode="${esc(code)}"/>`);
          }
          byFormat.set(key, xfs.length);
          xfs.push(`<xf numFmtId="${ids.get(code)}" fontId="${bold ? 1 : 0}" fillId="0" borderId="0" xfId="0" applyNumberFormat="1"${bold ? ' applyFont="1"' : ""}/>`);
        }
        return byFormat.get(key);
      },
      xml() {
        return (
          `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>\n<styleSheet xmlns="${NS}">` +
          (formats.length ? `<numFmts count="${formats.length}">${formats.join("")}</numFmts>` : "") +
          '<fonts count="2"><font><sz val="11"/><name val="Calibri"/><family val="2"/></font>' +
          '<font><b/><sz val="11"/><name val="Calibri"/><family val="2"/></font></fonts>' +
          '<fills count="2"><fill><patternFill patternType="none"/></fill><fill><patternFill patternType="gray125"/></fill></fills>' +
          '<borders count="1"><border><left/><right/><top/><bottom/><diagonal/></border></borders>' +
          '<cellStyleXfs count="1"><xf numFmtId="0" fontId="0" fillId="0" borderId="0"/></cellStyleXfs>' +
          `<cellXfs count="${xfs.length}">${xfs.join("")}</cellXfs>` +
          '<cellStyles count="1"><cellStyle name="Normal" xfId="0" builtinId="0"/></cellStyles>' +
          '<dxfs count="0"/><tableStyles count="0" defaultTableStyle="TableStyleMedium2" defaultPivotStyle="PivotStyleLight16"/>' +
          "</styleSheet>"
        );
      },
    };
  }

  // ---- The worksheet ----

  function cellXml(ref, cell, styles, wrap) {
    if (cell == null || cell === "") return "";
    if (typeof cell === "number") return Number.isFinite(cell) ? `<c r="${ref}"><v>${cell}</v></c>` : "";
    if (typeof cell === "object" && cell.formula != null) {
      const style = cell.format ? ` s="${styles.forFormat(cell.format)}"` : "";
      return `<c r="${ref}"${style}><f>${esc(String(cell.formula).replace(/^=/, ""))}</f></c>`;
    }
    if (typeof cell === "object" && cell.string != null) {
      const text = String(cell.string);
      if (!text) return "";
      const space = /^\s|\s$/.test(text) ? ' xml:space="preserve"' : "";
      const style = cell.bold ? ` s="${styles.HEADER}"` : wrap ? ` s="${styles.WRAP}"` : "";
      return `<c r="${ref}"${style} t="inlineStr"><is><t${space}>${esc(text)}</t></is></c>`;
    }
    if (typeof cell === "object") {
      let value = cell.value;
      let format = cell.format;
      if (cell.date != null) [value, format] = [dateSerial(cell.date), DATE_FORMAT];
      if (cell.dateTime != null) [value, format] = [dateTimeSerial(cell.dateTime), DATE_TIME_FORMAT];
      if (typeof value !== "number" || !Number.isFinite(value)) return "";
      const style = format ? ` s="${styles.forFormat(format, Boolean(cell.bold))}"` : cell.bold ? ` s="${styles.HEADER}"` : "";
      return `<c r="${ref}"${style}><v>${value}</v></c>`;
    }
    const text = String(cell);
    const space = /^\s|\s$/.test(text) ? ' xml:space="preserve"' : "";
    const style = wrap ? ` s="${styles.WRAP}"` : "";
    return `<c r="${ref}"${style} t="inlineStr"><is><t${space}>${esc(text)}</t></is></c>`;
  }

  function sheetXml({ columns, rows, layout }, styles, first = true) {
    const last = columnName(columns.length - 1);
    const cols = columns
      .map((c, i) => `<col min="${i + 1}" max="${i + 1}" width="${Number(c.width || 10).toFixed(2)}" customWidth="1"/>`)
      .join("");
    if (layout === "free") {
      const width = Math.max(columns.length, ...rows.map((row) => row.length));
      const body = rows
        .map((row, r) => `<row r="${r + 1}">` + row.map((cell, i) => cellXml(`${columnName(i)}${r + 1}`, cell, styles, columns[i] && columns[i].wrap)).join("") + "</row>")
        .join("");
      return (
        `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>\n<worksheet xmlns="${NS}" xmlns:r="${REL_NS}">` +
        `<dimension ref="A1:${columnName(width - 1)}${Math.max(1, rows.length)}"/>` +
        `<sheetViews><sheetView${first ? ' tabSelected="1"' : ""} showGridLines="0" workbookViewId="0">` +
        '<selection activeCell="A1" sqref="A1"/>' +
        "</sheetView></sheetViews>" +
        '<sheetFormatPr defaultRowHeight="15"/>' +
        `<cols>${cols}</cols>` +
        `<sheetData>${body}</sheetData>` +
        '<pageMargins left="0.7" right="0.7" top="0.75" bottom="0.75" header="0.3" footer="0.3"/>' +
        "</worksheet>"
      );
    }
    const range = `A1:${last}${rows.length + 1}`;
    const header =
      `<row r="1">` +
      columns.map((c, i) => `<c r="${columnName(i)}1" s="${styles.HEADER}" t="inlineStr"><is><t>${esc(c.header)}</t></is></c>`).join("") +
      "</row>";
    const body = rows
      .map((row, r) => `<row r="${r + 2}">` + row.map((cell, i) => cellXml(`${columnName(i)}${r + 2}`, cell, styles, columns[i] && columns[i].wrap)).join("") + "</row>")
      .join("");
    return (
      `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>\n<worksheet xmlns="${NS}" xmlns:r="${REL_NS}">` +
      `<dimension ref="${range}"/>` +
      `<sheetViews><sheetView${first ? ' tabSelected="1"' : ""} workbookViewId="0">` +
      '<pane ySplit="1" topLeftCell="A2" activePane="bottomLeft" state="frozen"/>' +
      '<selection pane="bottomLeft" activeCell="A2" sqref="A2"/>' +
      "</sheetView></sheetViews>" +
      '<sheetFormatPr defaultRowHeight="15"/>' +
      `<cols>${cols}</cols>` +
      `<sheetData>${header}${body}</sheetData>` +
      `<autoFilter ref="${range}"/>` +
      validations(columns, rows.length) +
      '<pageMargins left="0.7" right="0.7" top="0.75" bottom="0.75" header="0.3" footer="0.3"/>' +
      "</worksheet>"
    );
  }

  // Drop-down lists for columns with choices, on every data row.
  function validations(columns, rowCount) {
    const lists = columns
      .map((c, i) => (c.choices && rowCount ? { i, choices: c.choices } : null))
      .filter(Boolean)
      .map(({ i, choices }) => {
        const col = columnName(i);
        return `<dataValidation type="list" allowBlank="1" showErrorMessage="1" sqref="${col}2:${col}${rowCount + 1}">` +
          `<formula1>"${esc(choices.join(","))}"</formula1></dataValidation>`;
      });
    return lists.length ? `<dataValidations count="${lists.length}">${lists.join("")}</dataValidations>` : "";
  }

  const sheetName = (name, i) => String(name || `Sheet${i + 1}`).replace(/[\\/?*[\]:]/g, " ").slice(0, 31);

  function parts(spec) {
    const styles = styleTable();
    const sheets = spec.sheets || [spec];
    // Sheets first, so they register their number formats.
    const xmls = sheets.map((sh, i) => sheetXml(sh, styles, i === 0));
    const names = sheets.map((sh, i) => esc(sheetName(sh.sheet, i)));
    const formulas = sheets.some((sh) => sh.rows.some((row) => row.some((c) => c && typeof c === "object" && c.formula != null)));
    const xml = '<?xml version="1.0" encoding="UTF-8" standalone="yes"?>\n';
    const SHEET_TYPE = "application/vnd.openxmlformats-officedocument.spreadsheetml.worksheet+xml";
    const filters = sheets
      .map((sh, i) => {
        if (sh.layout === "free") return "";
        const range = `$A$1:$${columnName(sh.columns.length - 1)}$${sh.rows.length + 1}`;
        // Excel's own record of the filter range; it's added on save if missing.
        return `<definedName name="_xlnm._FilterDatabase" localSheetId="${i}" hidden="1">'${names[i].replace(/'/g, "''")}'!${range}</definedName>`;
      })
      .join("");
    return [
      [
        "[Content_Types].xml",
        xml +
          '<Types xmlns="http://schemas.openxmlformats.org/package/2006/content-types">' +
          '<Default Extension="rels" ContentType="application/vnd.openxmlformats-package.relationships+xml"/>' +
          '<Default Extension="xml" ContentType="application/xml"/>' +
          '<Override PartName="/xl/workbook.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.sheet.main+xml"/>' +
          sheets.map((sh, i) => `<Override PartName="/xl/worksheets/sheet${i + 1}.xml" ContentType="${SHEET_TYPE}"/>`).join("") +
          '<Override PartName="/xl/styles.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.styles+xml"/>' +
          "</Types>",
      ],
      [
        "_rels/.rels",
        xml +
          '<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships">' +
          '<Relationship Id="rId1" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/officeDocument" Target="xl/workbook.xml"/>' +
          "</Relationships>",
      ],
      [
        "xl/workbook.xml",
        xml +
          `<workbook xmlns="${NS}" xmlns:r="${REL_NS}">` +
          '<bookViews><workbookView xWindow="0" yWindow="0" windowWidth="28800" windowHeight="15000"/></bookViews>' +
          `<sheets>${names.map((n, i) => `<sheet name="${n}" sheetId="${i + 1}" r:id="rId${i + 1}"/>`).join("")}</sheets>` +
          (filters ? `<definedNames>${filters}</definedNames>` : "") +
          (formulas ? '<calcPr calcId="191029" fullCalcOnLoad="1"/>' : "") +
          "</workbook>",
      ],
      [
        "xl/_rels/workbook.xml.rels",
        xml +
          '<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships">' +
          sheets
            .map((sh, i) => `<Relationship Id="rId${i + 1}" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/worksheet" Target="worksheets/sheet${i + 1}.xml"/>`)
            .join("") +
          `<Relationship Id="rId${sheets.length + 1}" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/styles" Target="styles.xml"/>` +
          "</Relationships>",
      ],
      ...xmls.map((sheet, i) => [`xl/worksheets/sheet${i + 1}.xml`, sheet]),
      ["xl/styles.xml", styles.xml()],
    ];
  }

  // ---- Zip (stored, no compression) ----

  const CRC_TABLE = (() => {
    const table = new Uint32Array(256);
    for (let n = 0; n < 256; n++) {
      let c = n;
      for (let k = 0; k < 8; k++) c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1;
      table[n] = c >>> 0;
    }
    return table;
  })();
  function crc32(bytes) {
    let c = 0xffffffff;
    for (let i = 0; i < bytes.length; i++) c = CRC_TABLE[(c ^ bytes[i]) & 0xff] ^ (c >>> 8);
    return (c ^ 0xffffffff) >>> 0;
  }

  function zip(files) {
    const encoder = new TextEncoder();
    const now = new Date();
    const time = (now.getHours() << 11) | (now.getMinutes() << 5) | Math.floor(now.getSeconds() / 2);
    const date = ((now.getFullYear() - 1980) << 9) | ((now.getMonth() + 1) << 5) | now.getDate();
    const chunks = [];
    const central = [];
    let offset = 0;
    for (const [name, text] of files) {
      const nameBytes = encoder.encode(name);
      const data = encoder.encode(text);
      const crc = crc32(data);
      const local = new DataView(new ArrayBuffer(30));
      local.setUint32(0, 0x04034b50, true);
      local.setUint16(4, 20, true); // version needed
      local.setUint16(6, 0x0800, true); // UTF-8 names
      local.setUint16(8, 0, true); // stored
      local.setUint16(10, time, true);
      local.setUint16(12, date, true);
      local.setUint32(14, crc, true);
      local.setUint32(18, data.length, true);
      local.setUint32(22, data.length, true);
      local.setUint16(26, nameBytes.length, true);
      local.setUint16(28, 0, true);
      chunks.push(new Uint8Array(local.buffer), nameBytes, data);
      const entry = new DataView(new ArrayBuffer(46));
      entry.setUint32(0, 0x02014b50, true);
      entry.setUint16(4, 20, true); // made by
      entry.setUint16(6, 20, true);
      entry.setUint16(8, 0x0800, true);
      entry.setUint16(10, 0, true);
      entry.setUint16(12, time, true);
      entry.setUint16(14, date, true);
      entry.setUint32(16, crc, true);
      entry.setUint32(20, data.length, true);
      entry.setUint32(24, data.length, true);
      entry.setUint16(28, nameBytes.length, true);
      entry.setUint32(42, offset, true);
      central.push(new Uint8Array(entry.buffer), nameBytes);
      offset += 30 + nameBytes.length + data.length;
    }
    const centralSize = central.reduce((sum, c) => sum + c.length, 0);
    const end = new DataView(new ArrayBuffer(22));
    end.setUint32(0, 0x06054b50, true);
    end.setUint16(8, files.length, true);
    end.setUint16(10, files.length, true);
    end.setUint32(12, centralSize, true);
    end.setUint32(16, offset, true);
    const all = [...chunks, ...central, new Uint8Array(end.buffer)];
    const out = new Uint8Array(all.reduce((sum, c) => sum + c.length, 0));
    let at = 0;
    for (const c of all) {
      out.set(c, at);
      at += c.length;
    }
    return out;
  }

  window.FrogbotXlsx = {
    MIME,
    build: (spec) => zip(parts(spec)),
    columnName,
    dateSerial,
  };
})();
