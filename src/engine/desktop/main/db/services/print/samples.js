// COPY of mmPosApp/src/main/db/services/print/samples.js (npm run engine). Do not edit here.
import { DeviceService } from '../device.service.js'
import { ticketText } from './words.js'

export function thisLocationId() {
  try {
    return new DeviceService().getSelf()?.locationId ?? null
  } catch {
    return null
  }
}

/** A made-up shift, to design its report before there is a real one. */
export function sampleShift({ operator, location }) {
  const closedAt = new Date()
  const openedAt = new Date(closedAt.getTime() - 8 * 3600 * 1000)
  return {
    shift: {
      id: 'preview-shift-0000',
      openedAt: openedAt.toISOString(),
      closedAt: closedAt.toISOString()
    },
    cashSession: {
      openingCash: 500,
      cashSales: 1250,
      expectedCash: 1750,
      closingCash: 1750,
      difference: 0
    },
    expenses: [],
    expensesTotal: 0,
    totals: {
      cash: 1250,
      card: 840,
      wallet: 0,
      other: 0,
      total: 2090,
      byMethod: { CASH: 1250, CARD: 840 }
    },
    extras: {
      sales: {
        gross: 2090,
        discount: 0,
        discountCount: 0,
        net: 2090,
        tax: 0,
        paidCount: 18,
        averageTicket: 2090 / 18
      },
      topProducts: [],
      canceled: { count: 0, total: 0, orders: [] },
      removed: { count: 0, total: 0, lines: [] }
    },
    openedBy: operator ? { name: operator.name, lastName: '' } : null,
    location,
    orderCount: 18,
    paidOrderCount: 18
  }
}

/** A made-up sale of these products (or of a generic one): two of the first and one of each other. */
export function sampleSale({ type, locale, products, operator }) {
  const sold = products.length ? products : [{ name: ticketText(locale, 'item'), price: 10 }]
  const items = sold.map((product, i) => {
    const quantity = i === 0 ? 2 : 1
    const total = Number(product.price) * quantity
    return {
      itemName: product.name,
      quantity,
      unitPrice: Number(product.price),
      total,
      subtotal: total,
      modifiers: []
    }
  })
  const total = items.reduce((sum, item) => sum + item.total, 0)
  return {
    order: {
      id: 'preview-000000',
      total,
      subtotal: total,
      tax: 0,
      discount: 0,
      tableName: type === 'RESTAURANT' ? `${ticketText(locale, 'table')} 1` : null,
      userName: operator?.name ?? null
    },
    items,
    payments: [{ method: 'CASH', amount: total }],
    operator
  }
}
