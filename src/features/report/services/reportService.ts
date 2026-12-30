import { gql } from '../../../shared/api/gql.ts'
import { REPORT_QUERY } from '../../dashboard/services/dashboardService.ts'
import { buildRangeInput, type ReportFilters } from '../domain/reportFilters.ts'
import {
  productsResponseSchema,
  recentOrdersResponseSchema,
  reportResponseSchema,
  type ProductRow,
  type Report,
  type ReportOrder
} from '../schemas.ts'

export const REPORT_ORDERS_PAGE = 30
export const REPORT_PRODUCTS_PAGE = 20
export const TOP_PRODUCTS_COUNT = 20

const RECENT_ORDERS = `
  query RecentOrders($filters: ReportFiltersInput, $page: Int, $limit: Int) {
    recentOrders(filters: $filters, page: $page, limit: $limit) {
      items {
        id status subtotal tax discount total reportedAt createdAt locationName tableName userName paymentMethods
        items { id itemId variationId name variationName modifiers { id name action price } quantity unitPrice subtotal total isActive deletedAt }
        auditLogs { id action entityType entityId summary userName userRole createdAt diff metadata }
      }
      total page limit pages
    }
  }
`
const PRODUCTS = `
  query Products($filters: ReportFiltersInput, $page: Int, $limit: Int, $search: String) {
    products(filters: $filters, page: $page, limit: $limit, search: $search) {
      items { itemId variationId name categoryName quantity netSales averagePrice itemRevenue totalCost grossProfit marginPct hasCost }
      total page limit pages
    }
  }
`

type Scope = { filters: ReportFilters; locationId: string | null; timezone: string }
type Paged<T> = { items: T[]; total: number; page: number; pages: number }

export const reportService = {
  async report(s: Scope): Promise<Report> {
    const input = { ...buildRangeInput(s.filters, s.locationId, s.timezone), limit: s.filters.limit }
    return (await gql.request(REPORT_QUERY, { filters: input }, { schema: reportResponseSchema })).report
  },
  /** Kept separate from report() so paging through sales does not re-run the whole KPI query set. */
  async orders(s: Scope, page: number): Promise<Paged<ReportOrder>> {
    const r = await gql.request(RECENT_ORDERS, { filters: buildRangeInput(s.filters, s.locationId, s.timezone), page, limit: REPORT_ORDERS_PAGE }, { schema: recentOrdersResponseSchema })
    return r.recentOrders
  },
  async products(s: Scope, page: number, search: string, limit = REPORT_PRODUCTS_PAGE): Promise<Paged<ProductRow>> {
    const r = await gql.request(PRODUCTS, { filters: buildRangeInput(s.filters, s.locationId, s.timezone), page, limit, search }, { schema: productsResponseSchema })
    return r.products
  }
}
