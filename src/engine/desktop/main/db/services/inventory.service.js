// COPY of mmPosApp/src/main/db/services/inventory.service.js (npm run engine). Do not edit here.
import { stockReading } from './inventory/reading.js'
import { stockMovements } from './inventory/movements.js'
import { stockOrders } from './inventory/orders.js'
import { stockChanges } from './inventory/changes.js'

/** Stock: each part of the job is in its own file under inventory/. */
export class InventoryService {}

Object.assign(InventoryService.prototype, stockReading, stockMovements, stockOrders, stockChanges)
