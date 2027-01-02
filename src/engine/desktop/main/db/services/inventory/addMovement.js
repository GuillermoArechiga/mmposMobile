// COPY of mmPosApp/src/main/db/services/inventory/addMovement.js (npm run engine). Do not edit here.
import { db } from '../../../../../platform/database.js'
import { addToOutbox, newId } from '../serviceUtils.js'

/** Writes one movement of the stock ledger and queues it for upload. Call it inside the transaction that moves stock. */
export function addMovement({
  variationId = null,
  reason = null,
  referenceId = null,
  createdById = null,
  updatedAt,
  createdAt = updatedAt,
  ...movement
}) {
  const row = {
    id: newId(),
    ...movement,
    variationId,
    reason,
    referenceId,
    createdById,
    version: 1,
    createdAt,
    updatedAt
  }
  const columns = Object.keys(row)
  db.run(
    `INSERT INTO inventory_movement (${columns.join(', ')}) VALUES (${columns.map(() => '?').join(', ')})`,
    Object.values(row)
  )
  const saved = db.get(`SELECT * FROM inventory_movement WHERE id = ?`, [row.id])
  if (saved) addToOutbox('inventory_movement', 'CREATE', saved)
}
