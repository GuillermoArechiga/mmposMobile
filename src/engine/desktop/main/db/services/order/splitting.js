// COPY of mmPosApp/src/main/db/services/order/splitting.js (npm run engine). Do not edit here.
import { db } from '../../../../../platform/database.js'

/** Splitting the bill. */
export const orderSplit = {
  calculateEvenSplit(orderId, numWays) {
    if (!orderId) throw new Error('orderId required')
    if (!numWays || numWays < 2) throw new Error('Minimum 2 ways to split')
    const order = db.get(`SELECT total FROM "order" WHERE id = ? AND deletedAt IS NULL`, [orderId])
    if (!order) throw new Error('Order not found')
    const share = Math.floor((order.total / numWays) * 100) / 100
    const lastShare = Math.round((order.total - share * (numWays - 1)) * 100) / 100
    return { total: order.total, numWays, share, lastShare }
  },

  async calculateItemSplit(orderId, groups) {
    if (!orderId) throw new Error('orderId required')
    const order = await this.getById(orderId)
    if (!order) throw new Error('Order not found')

    const priceOf = (items) =>
      items.reduce((sum, i) => {
        const extras = (i.modifiers ?? []).reduce((ms, m) => ms + (m.price ?? 0), 0)
        return sum + ((i.unitPrice ?? 0) + extras) * (i.quantity ?? 1)
      }, 0)
    const menuTotal = priceOf(order.items)
    const round = (amount) => Math.round(amount * 100) / 100

    // Each group owes the same part of the order's total as of its menu prices: tax (inside the prices or on top)
    // and the discount are already in that total.
    return groups.map((g) => {
      const itemsSubtotal = priceOf(order.items.filter((i) => g.itemIds.includes(i.id)))
      const part = menuTotal > 0 ? itemsSubtotal / menuTotal : 0
      return {
        id: g.id,
        name: g.name,
        total: round(Number(order.total ?? 0) * part),
        itemsSubtotal,
        tax: round(Number(order.tax ?? 0) * part)
      }
    })
  }
}
