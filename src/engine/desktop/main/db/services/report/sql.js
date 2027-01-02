// COPY of mmPosApp/src/main/db/services/report/sql.js (npm run engine). Do not edit here.
import { db } from '../../../../../platform/database.js'
import { toNumber, roundMoney } from './values.js'

export const ORDER_DATE = 'COALESCE(o.paidAt, o.completedAt, o.updatedAt, o.createdAt)'
// A paid sale voided afterwards keeps its payments but is not a sale, as in the server's reports.
export const PAID_ORDER = `o.status <> 'CANCELED' AND (
  o.status IN ('PAID', 'COMPLETED')
  OR EXISTS (
    SELECT 1
    FROM order_payment op_paid
    WHERE op_paid.orderId = o.id
      AND op_paid.deletedAt IS NULL
      AND COALESCE(op_paid.amount, 0) > 0
  )
)`
export const PENDING_STATUSES = "'PENDING', 'IN_PROGRESS', 'SERVED', 'BILLING'"

// A sale only contributes to profit/margin when its cost is actually known
// and the item isn't variable-price (a typed-in-per-sale price has no
// meaningful fixed cost to compare it against). Sales that don't qualify
// still count toward revenue/quantity — they're just excluded from the
// cost/profit/margin figures instead of silently costing $0 (which used to
// read as a false 100% margin).
export const COSTED_WITH_VARIATION =
  'COALESCE(oi.cost, iv.cost, i.cost) IS NOT NULL AND i.variablePrice = 0'
export const COSTED_ITEM_ONLY = 'COALESCE(oi.cost, i.cost) IS NOT NULL AND i.variablePrice = 0'

// The order discount is stored on the order (total = items − discount); each
// line carries its share of it, in proportion to its amount.
const DISCOUNT_FACTOR =
  'COALESCE(CAST(o.total AS REAL) / NULLIF(CAST(o.total AS REAL) + COALESCE(o.discount, 0), 0), 0)'

// What the business really got for a sold line, for profit: its amount with
// paid extras (modifiers), minus its share of the order discount. Without the
// tax collected when the business deducts it; with it when the owner keeps it.
// Same rule as the backend report.
export const lineRevenueSql = (deductTax) =>
  `(oi.${deductTax ? 'subtotal' : 'total'} * ${DISCOUNT_FACTOR})`

// Business setting (synced): does profit leave out the tax collected? Default yes.
export function deductsTax() {
  const row = db.get(
    `SELECT deductTaxFromProfit FROM business WHERE deletedAt IS NULL ORDER BY updatedAt DESC LIMIT 1`
  )
  return row?.deductTaxFromProfit === undefined || row?.deductTaxFromProfit === null
    ? true
    : Boolean(row.deductTaxFromProfit)
}

export const realOrderCondition = (alias = 'o') => `(
  COALESCE(${alias}.total, 0) > 0
  OR EXISTS (
    SELECT 1
    FROM order_item oi_real
    WHERE oi_real.orderId = ${alias}.id
      AND oi_real.deletedAt IS NULL
      AND oi_real.isActive = 1
  )
  OR EXISTS (
    SELECT 1
    FROM order_payment op_real
    WHERE op_real.orderId = ${alias}.id
      AND op_real.deletedAt IS NULL
  )
)`

/** One line of the products sold, with its profit. */
export const soldProduct = (row) => {
  const itemRevenue = roundMoney(row.itemRevenue)
  const totalCost = roundMoney(row.totalCost)
  const grossProfit = roundMoney(itemRevenue - totalCost)
  return {
    itemId: row.itemId,
    variationId: row.variationId,
    name: row.name ?? 'Unknown item',
    categoryName: row.categoryName ?? 'Uncategorized',
    quantity: toNumber(row.quantity),
    netSales: roundMoney(row.netSales),
    averagePrice: roundMoney(row.averagePrice),
    itemRevenue,
    totalCost,
    grossProfit,
    marginPct: itemRevenue > 0 ? roundMoney((grossProfit / itemRevenue) * 100) : 0,
    hasCost: toNumber(row.costedUnits) > 0
  }
}
