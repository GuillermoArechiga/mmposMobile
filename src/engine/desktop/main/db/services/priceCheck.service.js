// COPY of mmPosApp/src/main/db/services/priceCheck.service.js (npm run engine). Do not edit here.
import { ItemService } from './item.service.js'
import { calcItemAmounts, getTaxConfig } from './saleAmounts.js'

const RESULTS_LIMIT = 20

/**
 * "How much is this?" at a checkout. Only reads the catalog: it never opens an order, so looking up a price leaves
 * nothing behind that would have to be finished before the shift can close.
 */
export class PriceCheckService {
  constructor(items = new ItemService()) {
    this.items = items
  }

  /**
   * `query` is a scanned code or typed text. A SKU / barcode answers that one product (or that one variation);
   * anything else searches the products sold at this location. Prices are what the customer pays, tax included.
   */
  check({ query, locationId = null } = {}) {
    const term = String(query ?? '').trim()
    const tax = getTaxConfig(locationId)
    const { taxRate, taxInclusive } = tax
    const taxAdded = taxRate > 0 && !taxInclusive
    if (!term) return { exact: false, taxAdded, results: [] }

    const priceOf = (price) => calcItemAmounts(price, 1, 0, tax).total
    const match = this.items.findByCode({ code: term, locationId, activeOnly: true })
    if (match?.item) {
      const options = match.variation ? [match.variation] : []
      return { exact: true, taxAdded, results: [toResult(match.item, options, priceOf)] }
    }

    const results = this.items
      .searchMenu({ search: term, locationId, activeOnly: true, limit: RESULTS_LIMIT })
      .map((item) => ({ item, options: sellableVariations(item) }))
      // A product sold by variation with none on sale has no price to give.
      .filter(({ item, options }) => item.productType !== 'VARIATION' || options.length > 0)
      .map(({ item, options }) => toResult(item, options, priceOf))
    return { exact: false, taxAdded, results }
  }
}

// Variations of a SINGLE product are kept but never sold.
const sellableVariations = (item) =>
  item.productType === 'SINGLE'
    ? []
    : (item.variations ?? []).filter((v) => v.isActive && !v.deletedAt)

const toResult = (item, options, priceOf) => ({
  id: item.id,
  name: item.name,
  photoId: item.photoId ?? null,
  price: priceOf(item.price),
  soldByWeight: Boolean(item.soldByWeight),
  // The cashier types the price when selling it, so there is none to show.
  variablePrice: Boolean(item.variablePrice) && options.length === 0,
  options: options.map((v) => ({
    id: v.id,
    name: v.name,
    photoId: v.photoId ?? null,
    price: priceOf(v.price)
  }))
})
