// COPY of mmPosApp/src/main/db/services/report.service.js (npm run engine). Do not edit here.
import { normalizeLimit, percentChange } from './report/values.js'
import { reportRange } from './report/range.js'
import { reportTotals } from './report/totals.js'
import { reportBreakdowns } from './report/breakdowns.js'
import { reportProducts } from './report/products.js'
import { reportOrders } from './report/orders.js'
import { reportStock } from './report/stock.js'

export class ReportService {
  async getSummary(filters = {}) {
    const range = this.resolveRange(filters)
    const locationId = filters.locationId || null
    const limit = normalizeLimit(filters.limit)
    const previousRange = this.previousRange(range)

    const read = {
      totals: this.getSalesTotals(range, locationId),
      previousTotals: this.getSalesTotals(previousRange, locationId),
      profit: this.getProfitTotals(range, locationId),
      previousProfit: this.getProfitTotals(previousRange, locationId),
      paymentMethods: this.getPaymentMethods(range, locationId),
      salesTrend: this.getSalesTrend(range, locationId),
      topItems: this.getTopSelling(range, locationId, limit),
      categorySales: this.getCategorySales(range, locationId),
      orderStatuses: this.getOrderStatuses(range, locationId),
      hourlySales: this.getHourlySales(range, locationId),
      staffSales: this.getStaffSales(range, locationId),
      tableSales: this.getTableSales(range, locationId),
      locationSales: this.getLocationSales(range, locationId),
      inventory: this.getInventorySummary(range, locationId),
      catalog: this.getCatalogSummary(),
      cancellations: this.getCancellations(range, locationId),
      drawerExpenses: this.getDrawerExpenses(range, locationId),
      previousDrawerExpenses: this.getDrawerExpenses(previousRange, locationId, 1)
    }
    const results = await Promise.all(Object.values(read))
    const {
      totals,
      previousTotals,
      profit,
      previousProfit,
      drawerExpenses,
      previousDrawerExpenses,
      ...sections
    } = Object.fromEntries(Object.keys(read).map((name, i) => [name, results[i]]))

    // The cash spent from the drawer in the same period, as information. It is
    // not subtracted (products bought with it are already costed in gross
    // profit), so netProfit equals grossProfit.
    const withExpenses = (p, d) => ({
      ...p,
      drawerExpenses: d.total,
      drawerExpenseCount: d.count,
      netProfit: p.grossProfit
    })
    const profitNet = withExpenses(profit, drawerExpenses)
    const previousProfitNet = withExpenses(previousProfit, previousDrawerExpenses)

    return {
      range: {
        preset: range.preset,
        groupBy: range.groupBy,
        startDate: range.startDate,
        endDate: range.endDate
      },
      filters: {
        locationId,
        limit
      },
      totals,
      profit: profitNet,
      drawerExpenses,
      comparison: {
        previous: previousTotals,
        netSalesChange: percentChange(totals.netSales, previousTotals.netSales),
        orderCountChange: percentChange(totals.paidOrders, previousTotals.paidOrders),
        averageTicketChange: percentChange(totals.averageTicket, previousTotals.averageTicket),
        grossProfitChange: percentChange(profit.grossProfit, previousProfit.grossProfit),
        netProfitChange: percentChange(profitNet.netProfit, previousProfitNet.netProfit)
      },
      ...sections
    }
  }
}

Object.assign(
  ReportService.prototype,
  reportRange,
  reportTotals,
  reportBreakdowns,
  reportProducts,
  reportOrders,
  reportStock
)
