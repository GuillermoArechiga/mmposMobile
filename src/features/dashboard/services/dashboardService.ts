import { gql } from '../../../shared/api/gql.ts'
import { breakEvenResponseSchema, type BreakEven } from '../../expense/schemas.ts'
import { dayPaceSchema, reportResponseSchema, todayOrdersSchema, type DayPace, type FeedOrder, type Report } from '../../report/schemas.ts'

export const REPORT_QUERY = `
  query Report($filters: ReportFiltersInput) {
    report(filters: $filters) {
      range { preset groupBy startDate endDate }
      totals { totalOrders paidOrders pendingOrders canceledOrders grossSales discounts tax netSales averageTicket largestTicket }
      profit { itemRevenue totalCost grossProfit marginPct hasCost unitsWithoutCost costedSalesPct drawerExpenses drawerExpenseCount netProfit }
      comparison { netSalesChange orderCountChange averageTicketChange grossProfitChange netProfitChange }
      drawerExpenses { total count items { id amount note createdAt shiftId userName locationName } }
      paymentMethods { method orderCount total }
      salesTrend { bucket orderCount netSales averageTicket }
      topItems { itemId variationId name categoryName quantity netSales averagePrice itemRevenue totalCost grossProfit marginPct hasCost }
      categorySales { id name orderCount quantity netSales }
      orderStatuses { status count total }
      hourlySales { hour label orderCount netSales }
      staffSales { id name role orderCount netSales averageTicket }
      tableSales { id name area orderCount netSales averageTicket }
      locationSales { id name orderCount netSales averageTicket }
      shiftSales {
        id status openedAt closedAt userName locationName totalOrders paidOrders netSales averageTicket
        cashSales cardSales walletSales otherSales openingCash closingCash difference expenses
      }
      cancellations {
        count amount
        byUser { id name count total }
        orders { id canceledAt total reason canceledByName userName tableName }
      }
      inventory {
        trackedItems stockUnits lowStockCount inventoryValue
        lowStock { id name locationName quantity minStock }
        reorderPriority { id name locationName quantity soldQty velocityPerDay daysRemaining }
        deadStock { id name locationName quantity value }
      }
      catalog { activeItems activeCategories activeUsers activeLocations }
    }
  }
`

const DAY_PACE_QUERY = `
  query DayPace($filters: ReportFiltersInput) {
    dayPace(filters: $filters) {
      date lastWeekDate currentHour
      today { hour label orderCount netSales }
      yesterday { hour label orderCount netSales }
      lastWeek { hour label orderCount netSales }
    }
  }
`

// A light version of the orders list for the live feed: line items, no audit logs.
const TODAY_ORDERS_QUERY = `
  query TodayOrders($filters: ReportFiltersInput, $page: Int, $limit: Int) {
    recentOrders(filters: $filters, page: $page, limit: $limit) {
      items {
        id status discount total reportedAt createdAt tableName userName paymentMethods
        items { id name variationName modifiers { id name action price } quantity unitPrice total deletedAt }
      }
      total
    }
  }
`

const EXPENSE_BREAK_EVEN_QUERY = `
  query ExpenseBreakEven($month: String, $timezone: String) {
    expenseBreakEven(month: $month, timezone: $timezone) {
      month isCurrentMonth expensesTotal fixedExpensesTotal drawerExpensesTotal drawerExpenseCount revenue grossProfit
      marginPct marginSource breakEvenRevenue remainingRevenue coveredPct profitAfterExpenses reached daysInMonth
      daysElapsed daysRemaining dailyRevenueTarget requiredDailyRevenue averageDailyRevenue projectedRevenue
      projectedProfit paidOrders averageTicket ordersNeeded
    }
  }
`

const TOP_LIST_SIZE = 8
const FEED_SIZE = 10

export const timezone = (): string => Intl.DateTimeFormat().resolvedOptions().timeZone

export type TodayData = {
  report: Report
  pace: DayPace
  orders: FeedOrder[]
  ordersTotal: number
  breakEven: BreakEven | null
}

export const dashboardService = {
  /** Everything the Today dashboard shows, in parallel; the daily goal is a bonus that never blocks the rest. */
  async getToday(locationId: string | null): Promise<TodayData> {
    const tz = timezone()
    const loc = locationId ?? undefined
    const filters = { preset: 'today', timezone: tz, locationId: loc, limit: TOP_LIST_SIZE }
    const [report, pace, feed, breakEven] = await Promise.all([
      gql.request(REPORT_QUERY, { filters }, { schema: reportResponseSchema }),
      gql.request(DAY_PACE_QUERY, { filters: { timezone: tz, locationId: loc } }, { schema: dayPaceSchema }),
      gql.request(TODAY_ORDERS_QUERY, { filters, page: 1, limit: FEED_SIZE }, { schema: todayOrdersSchema }),
      gql.request(EXPENSE_BREAK_EVEN_QUERY, { timezone: tz }, { schema: breakEvenResponseSchema }).catch(() => null)
    ])
    return {
      report: report.report,
      pace: pace.dayPace,
      orders: feed.recentOrders.items,
      ordersTotal: feed.recentOrders.total,
      breakEven: breakEven?.expenseBreakEven ?? null
    }
  }
}
