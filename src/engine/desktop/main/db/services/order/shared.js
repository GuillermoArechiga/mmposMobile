// COPY of mmPosApp/src/main/db/services/order/shared.js (npm run engine). Do not edit here.
import { InventoryService } from '../inventory.service.js'

export const inventoryService = new InventoryService()

/** Less than this still owed cannot be charged. The extra millionth absorbs floating-point noise. */
export const HALF_CENT = 0.005 + 1e-6
