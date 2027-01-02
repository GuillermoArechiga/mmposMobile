// COPY of mmPosApp/src/main/db/services/print/kitchenPrinting.js (npm run engine). Do not edit here.
import { db } from '../../../../../platform/database.js'
import { notifyDisplayChange } from '../../../lib/displayChangeEmitter.js'
import { listStations, stationForItem } from '../kitchen.service.js'
import { kitchenQtyLabel, withVariation } from './format.js'
import { isSystemPrinter } from './escpos.js'

/** What the kitchen gets: when each ticket goes out, and to which printer. */
export const kitchenPrinting = {
  /**
   * Called right after a new item is added to an order.
   * Looks up the item's assigned printer, formats an ESC/POS ticket,
   * and sends it to the printer. All errors are caught and logged —
   * this never throws so it can be safely fire-and-forgotten.
   */
  async printOrderItem({ orderId, itemId, orderItemId, quantity = 1, notes = null }) {
    try {
      this._ensureMigrations()
      // 1. Item → printer assignment
      const item = db.get(
        `SELECT id, name, printerId, soldByWeight FROM item WHERE id = ? AND deletedAt IS NULL`,
        [itemId]
      )
      if (!item?.printerId) return

      const printer = db.get(
        `SELECT * FROM printer WHERE id = ? AND isActive = 1 AND deletedAt IS NULL`,
        [item.printerId]
      )
      if (!printer) return

      // 2. The line of the order it went to, with its size and extras
      const line = db.get(
        `SELECT oi.id, iv.name AS variationName
         FROM order_item oi
         LEFT JOIN item_variation iv ON iv.id = oi.variationId
         WHERE oi.orderId = ? AND oi.isActive = 1 AND oi.deletedAt IS NULL
           AND ${orderItemId ? 'oi.id' : 'oi.itemId'} = ?
         ORDER BY oi.createdAt DESC LIMIT 1`,
        [orderId, orderItemId ?? itemId]
      )
      const itemName = withVariation({ itemName: item.name, variationName: line?.variationName })
      const modifiers = line ? (this._modifiersByOrderItem([line.id]).get(line.id) ?? []) : []

      // 3. Order context (table, staff)
      const order = this._kitchenOrder(orderId)

      // 4. Ticket kind from printer station/type
      const kind = this._resolveKind(printer)

      // 5. Ticket design (DB or fallback)
      const design = this._loadDesign(kind)

      // 6. Format and send
      await this._printKitchenTicket(printer, {
        kind,
        design,
        orderId,
        order,
        items: [
          { itemName, modifiers, notes, soldByWeight: !!item.soldByWeight, pendingQty: quantity }
        ]
      })
      console.log(
        `[Print] ✅ "${item.name}" ×${quantity} → "${printer.name}" (${printer.connection})`
      )

      // 7. Track how much was sent so Kitchen button only prints the remainder
      if (line) {
        db.run(`UPDATE order_item SET sentQuantity = sentQuantity + ? WHERE id = ?`, [
          quantity,
          line.id
        ])
        notifyDisplayChange({ kind: 'pos' })
      }
    } catch (err) {
      console.error(`[Print] ❌ printOrderItem failed:`, err.message)
    }
  },

  /**
   * Prints a consolidated kitchen order ticket for all active items in the order.
   * Groups items by their assigned printer and sends one ticket per printer.
   * `failed`: the printers that did not print. Their items stay unsent, so asking again prints those and no others.
   */
  async printKitchenOrder(orderId) {
    const failed = []
    try {
      this._ensureMigrations()
      console.log(`[Print] 🔍 Kitchen button pressed — order: ${orderId}`)

      const allItems = db.all(
        `SELECT oi.id, oi.itemId, oi.quantity, oi.soldByWeight, COALESCE(oi.sentQuantity, 0) AS sentQuantity, oi.notes, i.name AS itemName, i.printerId, i.categoryId,
                iv.name AS variationName
         FROM order_item oi
         JOIN item i ON oi.itemId = i.id
         LEFT JOIN item_variation iv ON iv.id = oi.variationId
         WHERE oi.orderId = ? AND oi.isActive = 1 AND oi.deletedAt IS NULL`,
        [orderId]
      )
      console.log(
        `[Print] 📋 Items in order:`,
        allItems.map(
          (r) =>
            `${r.itemName} qty=${r.quantity} sent=${r.sentQuantity} printer=${r.printerId ?? 'none'}`
        )
      )

      const rows = allItems.filter((r) => r.quantity - r.sentQuantity > 0)
      if (!rows.length) {
        console.log(`[Print] ⚠️  All items already sent to kitchen`)
        return { failed }
      }

      // Fallback: kitchen-type printer for items with no specific printer assigned
      const kitchenFallback = db.get(
        `SELECT * FROM printer WHERE type = 'kitchen' AND isActive = 1 AND deletedAt IS NULL ORDER BY isDefault DESC, createdAt DESC LIMIT 1`
      )
      console.log(
        `[Print] 🖨️  Kitchen fallback printer: ${kitchenFallback ? `"${kitchenFallback.name}" (${kitchenFallback.connection})` : 'none configured'}`
      )

      const order = this._kitchenOrder(orderId)

      const modifiers = this._modifiersByOrderItem(rows.map((row) => row.id))

      // One ticket per place it is prepared: the product's own printer, else its station's (with the station's name
      // on it, as two stations may share a printer), else the kitchen printer. One that was turned off or deleted
      // is passed over, so nothing is left unprinted.
      const stations = listStations()
      const activePrinter = (id) =>
        id
          ? db.get(`SELECT * FROM printer WHERE id = ? AND isActive = 1 AND deletedAt IS NULL`, [
              id
            ])
          : null
      const byPrinter = new Map()
      for (const row of rows) {
        const own = activePrinter(row.printerId)
        const station = own
          ? null
          : stations.find((s) => s.id === stationForItem(row, stations) && s.printerId)
        const stationPrinter = activePrinter(station?.printerId)
        const printer = own ?? stationPrinter ?? kitchenFallback
        if (!printer) continue
        const stationName = stationPrinter ? station.name : null
        const key = `${printer.id}|${stationName ?? ''}`
        if (!byPrinter.has(key)) byPrinter.set(key, { printer, stationName, items: [] })
        byPrinter.get(key).items.push({
          ...row,
          itemName: withVariation(row),
          modifiers: modifiers.get(row.id) ?? [],
          pendingQty: row.quantity - row.sentQuantity
        })
      }

      for (const { printer, stationName, items } of byPrinter.values()) {
        const kind = this._resolveKind(printer)
        const design = this._loadDesign(kind)
        const itemLines = items
          .map((i) => `  · ${kitchenQtyLabel(i.pendingQty, !!i.soldByWeight)} ${i.itemName}`)
          .join('\n')
        console.log(
          `[Print] 🖨️  Sending to "${printer.name}" (${printer.connection}):\n${itemLines}`
        )
        // One printer that is off must not leave the other places without their ticket.
        try {
          await this._printKitchenTicket(printer, {
            kind,
            design,
            stationName,
            items,
            orderId,
            order
          })
        } catch (err) {
          console.error(`[Print] ❌ Kitchen ticket → "${printer.name}" failed:`, err.message)
          failed.push(printer.name)
          continue
        }
        console.log(`[Print] ✅ Kitchen ticket (${items.length} items) → "${printer.name}")`)

        for (const item of items) {
          db.run(`UPDATE order_item SET sentQuantity = quantity WHERE id = ?`, [item.id])
        }
        notifyDisplayChange({ kind: 'pos' }) // the tills mark what was sent
      }
    } catch (err) {
      console.error(`[Print] ❌ printKitchenOrder failed:`, err.message)
    }
    return { failed: [...new Set(failed)] }
  },

  /** The order of a kitchen ticket, with its table and who took it. */
  _kitchenOrder(orderId) {
    return db.get(
      `SELECT o.id,
              rt.name AS tableName,
              u.name  AS userName
       FROM "order" o
       LEFT JOIN restaurant_table rt ON o.tableId = rt.id
       LEFT JOIN "user" u            ON o.userId  = u.id
       WHERE o.id = ?`,
      [orderId]
    )
  },

  /** Writes a kitchen ticket the way its printer takes it and sends it. Throws if it could not print. */
  async _printKitchenTicket(printer, content) {
    const ticket = {
      ...content,
      locale: this._ticketLocale(),
      paperWidth: printer.paperWidth ?? 80
    }
    if (isSystemPrinter(printer)) await this._sendSystem(printer, this._kitchenSystemHtml(ticket))
    else await this._send(printer, this._formatKitchenOrderTicket(ticket))
  },

  _resolveKind(printer) {
    const station = (printer.station ?? '').toLowerCase()
    if (station.includes('bar')) return 'bar'
    // kitchen type or kitchen/expo in station name
    if (printer.type === 'kitchen' || station.includes('kitchen') || station.includes('expo'))
      return 'kitchen'
    return 'kitchen'
  }
}
