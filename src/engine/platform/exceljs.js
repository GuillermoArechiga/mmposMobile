/** The part of `exceljs` the desktop's print.service.js uses, small enough for a phone: one plain .xlsx workbook. */
import { strToU8, zipSync } from 'fflate'

const XML = '<?xml version="1.0" encoding="UTF-8" standalone="yes"?>'
const MAIN = 'http://schemas.openxmlformats.org/spreadsheetml/2006/main'
const RELS = 'http://schemas.openxmlformats.org/officeDocument/2006/relationships'
const PACKAGE = 'http://schemas.openxmlformats.org/package/2006'
const OFFICE = 'application/vnd.openxmlformats-officedocument.spreadsheetml'
const DAY_MS = 24 * 60 * 60 * 1000
/** Excel counts days from here. */
const DAY_ZERO = Date.UTC(1899, 11, 30)
/** Numbers below this are Excel's own formats. */
const FIRST_FORMAT = 164
const BOLD = 1

const escapeXml = (value) =>
  String(value)
    // Not allowed in XML, and a scanner can leave them in a name.
    .replace(/[\u0000-\u0008\u000b\u000c\u000e-\u001f]/g, '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')

/** 0 → A, 26 → AA. */
const letters = (index) => (index < 26 ? '' : letters(Math.floor(index / 26) - 1)) + String.fromCharCode(65 + (index % 26))

function cell(at, value, style) {
  if (value === null || value === undefined || value === '') return ''
  const open = `<c r="${at}"${style ? ` s="${style}"` : ''}`
  if (value instanceof Date) return Number.isNaN(value.getTime()) ? '' : `${open}><v>${(value.getTime() - DAY_ZERO) / DAY_MS}</v></c>`
  if (typeof value === 'number') return Number.isFinite(value) ? `${open}><v>${value}</v></c>` : ''
  return `${open} t="inlineStr"><is><t xml:space="preserve">${escapeXml(value)}</t></is></c>`
}

class Worksheet {
  columns = []
  rows = []
  firstRow = {}
  constructor(name) {
    this.name = name
  }
  /** Only the headers are ever styled. */
  getRow() {
    return this.firstRow
  }
  getColumn(key) {
    return this.columns.find((column) => column.key === key)
  }
  addRow(values) {
    this.rows.push(values)
  }

  xml(styleOf) {
    const line = (number, cells) => `<row r="${number}">${cells.join('')}</row>`
    const head = this.columns.map((column, index) => cell(`${letters(index)}1`, column.header, this.firstRow.font?.bold ? BOLD : 0))
    const body = this.rows.map((row, at) => line(at + 2, this.columns.map((column, index) => cell(`${letters(index)}${at + 2}`, row[column.key], styleOf(column.numFmt)))))
    const widths = this.columns.map((column, index) => `<col min="${index + 1}" max="${index + 1}" width="${column.width ?? 10}" customWidth="1"/>`)
    return `${XML}<worksheet xmlns="${MAIN}"><cols>${widths.join('')}</cols><sheetData>${line(1, head)}${body.join('')}</sheetData></worksheet>`
  }
}

class Workbook {
  sheets = []
  xlsx = { writeBuffer: async () => this.bytes() }
  addWorksheet(name) {
    const sheet = new Worksheet(name)
    this.sheets.push(sheet)
    return sheet
  }

  bytes() {
    const formats = [...new Set(this.sheets.flatMap((sheet) => sheet.columns.map((column) => column.numFmt).filter(Boolean)))]
    const styleOf = (format) => (format ? formats.indexOf(format) + BOLD + 1 : 0)
    const styles =
      `${XML}<styleSheet xmlns="${MAIN}">` +
      `<numFmts count="${formats.length}">${formats.map((format, index) => `<numFmt numFmtId="${FIRST_FORMAT + index}" formatCode="${escapeXml(format)}"/>`).join('')}</numFmts>` +
      `<fonts count="2"><font><sz val="11"/><name val="Calibri"/></font><font><b/><sz val="11"/><name val="Calibri"/></font></fonts>` +
      `<fills count="2"><fill><patternFill patternType="none"/></fill><fill><patternFill patternType="gray125"/></fill></fills>` +
      `<borders count="1"><border><left/><right/><top/><bottom/><diagonal/></border></borders>` +
      `<cellStyleXfs count="1"><xf numFmtId="0" fontId="0" fillId="0" borderId="0"/></cellStyleXfs>` +
      `<cellXfs count="${formats.length + 2}"><xf numFmtId="0" fontId="0" fillId="0" borderId="0" xfId="0"/><xf numFmtId="0" fontId="1" fillId="0" borderId="0" xfId="0" applyFont="1"/>` +
      `${formats.map((_, index) => `<xf numFmtId="${FIRST_FORMAT + index}" fontId="0" fillId="0" borderId="0" xfId="0" applyNumberFormat="1"/>`).join('')}</cellXfs></styleSheet>`
    const stylesId = `rId${this.sheets.length + 1}`
    const files = {
      '[Content_Types].xml':
        `${XML}<Types xmlns="${PACKAGE}/content-types"><Default Extension="rels" ContentType="application/vnd.openxmlformats-package.relationships+xml"/><Default Extension="xml" ContentType="application/xml"/>` +
        `<Override PartName="/xl/workbook.xml" ContentType="${OFFICE}.sheet.main+xml"/><Override PartName="/xl/styles.xml" ContentType="${OFFICE}.styles+xml"/>` +
        `${this.sheets.map((_, index) => `<Override PartName="/xl/worksheets/sheet${index + 1}.xml" ContentType="${OFFICE}.worksheet+xml"/>`).join('')}</Types>`,
      '_rels/.rels': `${XML}<Relationships xmlns="${PACKAGE}/relationships"><Relationship Id="rId1" Type="${RELS}/officeDocument" Target="xl/workbook.xml"/></Relationships>`,
      'xl/workbook.xml': `${XML}<workbook xmlns="${MAIN}" xmlns:r="${RELS}"><sheets>${this.sheets.map((sheet, index) => `<sheet name="${escapeXml(sheet.name)}" sheetId="${index + 1}" r:id="rId${index + 1}"/>`).join('')}</sheets></workbook>`,
      'xl/_rels/workbook.xml.rels':
        `${XML}<Relationships xmlns="${PACKAGE}/relationships">${this.sheets.map((_, index) => `<Relationship Id="rId${index + 1}" Type="${RELS}/worksheet" Target="worksheets/sheet${index + 1}.xml"/>`).join('')}` +
        `<Relationship Id="${stylesId}" Type="${RELS}/styles" Target="styles.xml"/></Relationships>`,
      'xl/styles.xml': styles,
      ...Object.fromEntries(this.sheets.map((sheet, index) => [`xl/worksheets/sheet${index + 1}.xml`, sheet.xml(styleOf)]))
    }
    return zipSync(Object.fromEntries(Object.entries(files).map(([name, text]) => [name, strToU8(text)])))
  }
}

export default { Workbook }
