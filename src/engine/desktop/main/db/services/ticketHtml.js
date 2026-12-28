// COPY of mmPosApp/src/main/db/services/ticketHtml.js (npm run engine). Do not edit here.
// The page a system printer (Windows / macOS driver) prints. Everything is pure
// black: a thermal head draws grey as scattered dots.

// Where the ticket sits on the paper, in mm. A driver may start the page at the
// edge of the paper or at the edge of its printable area (48 mm of 58, 72 mm of
// 80), so the content only uses what is printable in both cases.
const PAPER = {
  58: { left: 7, content: 41 },
  80: { left: 8, content: 64 }
}

const DOTS_PER_MM = 8

// Font sizes in pt. ticketStyle.js scales every "pt" for the large text option.
const SIZES = {
  58: { body: 8, small: 7, name: 13, title: 9, meta: 8, bold: 10, total: 14, kitchen: 11 },
  80: { body: 9, small: 8, name: 17, title: 10, meta: 9, bold: 11.5, total: 18, kitchen: 14 }
}

export const escapeHtml = (value) =>
  String(value ?? '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')

const esc = escapeHtml
const logoHtml = (logo) =>
  logo
    ? `<img class="business-logo" src="${esc(logo.dataUrl)}" style="width:${logo.width / DOTS_PER_MM}mm" alt="">`
    : ''
const div = (className, content) => (content ? `<div class="${className}">${content}</div>` : '')
const row = (className, label, value) =>
  `<div class="row ${className}"><span>${esc(label)}</span><span>${esc(value)}</span></div>`

function itemHtml({ qty, name, amount, detail, modifiers = [], notes }) {
  const details = [
    detail && `<div class="sub">${esc(detail)}</div>`,
    ...modifiers.map((label) => `<div class="sub">${esc(label)}</div>`),
    notes && `<div class="sub note">${esc(notes)}</div>`
  ]
    .filter(Boolean)
    .join('')
  return (
    `<div class="item${amount === null ? ' kitchen' : ''}">` +
    (qty === null ? '' : `<span class="qty">${esc(qty)}</span>`) +
    `<div class="what"><div class="name">${esc(name)}</div>${details}</div>` +
    (amount === null ? '' : `<span class="amount">${esc(amount)}</span>`) +
    `</div>`
  )
}

function styles(mm) {
  const { left, content } = PAPER[mm]
  const s = SIZES[mm]
  const narrow = mm === 58
  return `
@page{margin:0;size:${mm}mm auto}
*{margin:0;padding:0;box-sizing:border-box;-webkit-print-color-adjust:exact;print-color-adjust:exact}
body{font-family:Arial,Helvetica,sans-serif;font-size:${s.body}pt;line-height:1.35;width:${mm}mm;padding:3mm 0 10mm;color:#000;background:#fff;-webkit-text-stroke:.1pt #000}
.ticket{width:${content}mm;margin-left:${left}mm;overflow-wrap:anywhere}
.business{text-align:center;padding-bottom:2.5mm;font-size:${s.small}pt}
.business-logo{display:block;margin:0 auto 1.5mm;max-width:100%;height:auto;image-rendering:pixelated}
.business-name{font-size:${s.name}pt;font-weight:700;line-height:1.1;padding-bottom:1mm}
.ticket-title{background:#000;color:#fff;-webkit-text-stroke:0;border-radius:1mm;text-align:center;font-size:${s.title}pt;font-weight:700;letter-spacing:.06em;line-height:1.25;padding:1mm 2mm}
.row{display:flex;justify-content:space-between;align-items:baseline;gap:2mm}
.row>span:first-child{flex:1 1 0;min-width:35%}
.row>span:last-child{flex:0 1 auto;text-align:right;font-variant-numeric:tabular-nums}
.meta{padding-top:2mm;font-size:${s.meta}pt}
.meta .row>span:first-child{flex:1 0 auto;min-width:0;max-width:50%}
.meta .row>span:last-child{font-weight:700}
.items{border-top:.3mm solid #000;margin-top:2mm;padding:1.5mm 0 .5mm}
.item{display:flex;align-items:baseline;gap:1.5mm;padding-bottom:1.5mm;break-inside:avoid}
.qty{white-space:nowrap}
.what{flex:1 1 0;min-width:0}
.name{font-weight:700}
.amount{flex:0 0 auto;font-weight:700;white-space:nowrap;font-variant-numeric:tabular-nums}
.sub{font-size:${s.small}pt;line-height:1.35}
.note{font-style:italic}
.kitchen{display:table-row;font-size:${s.kitchen}pt;font-weight:700;line-height:1.25}
.kitchen>*{display:table-cell;padding-bottom:1.5mm}
.kitchen .qty{padding-right:2.5mm}
.totals{border-top:.3mm solid #000;padding-top:1.5mm}
.totals .row{padding-bottom:.3mm}
.totals .row>span:last-child{white-space:nowrap}
.total-bold{font-size:${s.bold}pt;font-weight:700;line-height:1.25;border-top:.3mm solid #000;border-bottom:.3mm solid #000;padding:1mm 0;margin:1mm 0}
.totals>.total-bold:first-child{border-top:none;margin-top:0;padding-top:0}
.customer .total-bold{font-size:${s.total}pt;line-height:1.1;border-top:none;border-bottom:.6mm solid #000;padding:.5mm 0 1.5mm;margin:0 0 1.5mm}
.invoice{display:flex;${narrow ? 'flex-direction:column;text-align:center;' : ''}align-items:center;gap:2mm;border:.3mm solid #000;border-radius:2mm;margin-top:3mm;padding:2mm;break-inside:avoid}
.invoice-text{flex:1 1 auto;min-width:0;font-size:${s.small}pt}
.invoice-title{font-size:${s.bold}pt;font-weight:700;line-height:1.2;padding-bottom:1mm}
.invoice-deadline{font-weight:700;padding-top:1mm}
.qr-img{display:block;flex:0 0 auto;width:30mm;height:30mm;image-rendering:pixelated}
.footer{text-align:center;font-weight:700;padding-top:3mm}
.brand{text-align:center;font-size:${s.small}pt;padding-top:3mm}
.brand-logo{display:block;margin:0 auto .5mm;height:${narrow ? 4.5 : 5.5}mm;width:auto;max-width:100%}
.brand-name{font-size:${s.body}pt;font-weight:700}
`
}

/**
 * Every value arrives ready to print (amounts already formatted):
 *   business { logo, name, lines }, rows [[label, value]], items [{ name, amount,
 *   detail, modifiers, notes }] (a kitchen line has qty and a null amount), totals [{ label,
 *   value, bold }], invoice { title, text, deadline, qr }, brand { name, url, logo }.
 */
export function renderTicketHtml({
  paperWidth,
  title,
  business,
  rows = [],
  items = [],
  totals = [],
  invoice = null,
  footer = '',
  brand = null
}) {
  const mm = paperWidth === 58 ? 58 : 80
  const body = [
    div(
      'business',
      logoHtml(business?.logo) +
        div('business-name', esc(business?.name)) +
        (business?.lines ?? []).map((line) => `<div>${esc(line)}</div>`).join('')
    ),
    div('ticket-title', esc(title)),
    div('meta', rows.map(([label, value]) => row('', label, value)).join('')),
    div('items', items.map(itemHtml).join('')),
    div('totals', totals.map((t) => row(t.bold ? 'total-bold' : '', t.label, t.value)).join('')),
    invoice &&
      div(
        'invoice',
        `<div class="invoice-text"><div class="invoice-title">${esc(invoice.title)}</div>${esc(invoice.text)}${div('invoice-deadline', esc(invoice.deadline))}</div>` +
          `<img class="qr-img" src="${esc(invoice.qr)}" alt="">`
      ),
    div('footer', esc(footer)),
    brand &&
      div(
        'brand',
        (brand.logo
          ? `<img class="brand-logo" src="${esc(brand.logo)}" alt="${esc(brand.name)}">`
          : `<div class="brand-name">${esc(brand.name)}</div>`) + `<div>${esc(brand.url)}</div>`
      )
  ]
    .filter(Boolean)
    .join('\n')

  return `<!DOCTYPE html><html><head><meta charset="utf-8"><style>${styles(mm)}</style></head><body>
<div class="ticket${brand ? ' customer' : ''}">
${body}
</div>
</body></html>`
}
