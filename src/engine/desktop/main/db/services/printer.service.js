// COPY of mmPosApp/src/main/db/services/printer.service.js (npm run engine). Do not edit here.
import { db } from '../../../../platform/database.js'
import { now, toDbBool, newId } from './serviceUtils.js'
import { rowWriter } from './rowWriter.js'
import {
  DESIGN_DEFAULTS,
  DESIGN_PARTS,
  designParts,
  isDefaultFooter,
  isDefaultStationTitle
} from './ticketDefaults.js'

const designRows = rowWriter('ticket_design', (row) => row, { keep: ['id'] })

/** A design as its table keeps it: what `input` does not say comes from the defaults. */
const designRow = (id, input, defaults) => ({
  id,
  headerText: input.headerText ?? defaults.headerText,
  ...Object.fromEntries(
    DESIGN_PARTS.map((part) => [part, toDbBool(input[part], toDbBool(defaults[part]))])
  ),
  footerText: input.footerText ?? defaults.footerText,
  updatedAt: now()
})

export class PrinterService {
  // ─── PRINTERS ────────────────────────────────────────────────────────────────

  async getAll() {
    return db.all(`
      SELECT * FROM printer
      WHERE deletedAt IS NULL
      ORDER BY isDefault DESC, createdAt DESC
    `)
  }

  async getById(id) {
    return db.get(`SELECT * FROM printer WHERE id = ? LIMIT 1`, [id])
  }

  async createLocal(input) {
    const name = input?.name?.trim()
    if (!name) throw new Error('Printer name is required')

    const ts = now()
    const record = {
      id: input.id ?? newId(),
      name,
      station: input.station?.trim() || null,
      type: input.type ?? 'receipt',
      connection: input.connection ?? 'usb',
      address: input.address?.trim() || null,
      port: Number(input.port ?? 9100),
      systemName: input.systemName?.trim() || null,
      isDefault: toDbBool(input.isDefault, 0),
      isActive: 1,
      paperWidth: Number(input.paperWidth ?? 80),
      copies: Number(input.copies ?? 1),
      deletedAt: null,
      createdAt: ts,
      updatedAt: ts
    }

    const tx = db.transaction(() => {
      if (record.isDefault) {
        db.run(`UPDATE printer SET isDefault = 0 WHERE deletedAt IS NULL`)
      }
      db.run(
        `INSERT INTO printer (id, name, station, type, connection, address, port, systemName, isDefault, isActive, paperWidth, copies, deletedAt, createdAt, updatedAt)
         VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
        [
          record.id,
          record.name,
          record.station,
          record.type,
          record.connection,
          record.address,
          record.port,
          record.systemName,
          record.isDefault,
          record.isActive,
          record.paperWidth,
          record.copies,
          record.deletedAt,
          record.createdAt,
          record.updatedAt
        ]
      )
    })
    tx()

    return this.getById(record.id)
  }

  async updateLocal(input) {
    const existing = await this.getById(input.id)
    if (!existing) throw new Error('Printer not found')

    const ts = now()

    const tx = db.transaction(() => {
      if (input.isDefault) {
        db.run(`UPDATE printer SET isDefault = 0 WHERE deletedAt IS NULL`)
      }
      db.run(
        `UPDATE printer SET
           name       = COALESCE(?, name),
           station    = ?,
           type       = COALESCE(?, type),
           connection = COALESCE(?, connection),
           address    = ?,
           port       = COALESCE(?, port),
           systemName = ?,
           isDefault  = ?,
           paperWidth = COALESCE(?, paperWidth),
           copies     = COALESCE(?, copies),
           updatedAt  = ?
         WHERE id = ?`,
        [
          input.name?.trim() ?? null,
          input.station?.trim() ?? null,
          input.type ?? null,
          input.connection ?? null,
          input.address?.trim() ?? null,
          input.port != null ? Number(input.port) : null,
          input.systemName?.trim() ?? null,
          input.isDefault !== undefined ? toDbBool(input.isDefault) : existing.isDefault,
          input.paperWidth != null ? Number(input.paperWidth) : null,
          input.copies != null ? Number(input.copies) : null,
          ts,
          input.id
        ]
      )
    })
    tx()

    return this.getById(input.id)
  }

  async toggle({ id, enabled }) {
    const existing = await this.getById(id)
    if (!existing) throw new Error('Printer not found')

    db.run(`UPDATE printer SET isActive = ?, updatedAt = ? WHERE id = ?`, [
      enabled ? 1 : 0,
      now(),
      id
    ])

    return this.getById(id)
  }

  async setDefault(id) {
    const existing = await this.getById(id)
    if (!existing) throw new Error('Printer not found')

    const tx = db.transaction(() => {
      db.run(`UPDATE printer SET isDefault = 0 WHERE deletedAt IS NULL`)
      db.run(`UPDATE printer SET isDefault = 1, updatedAt = ? WHERE id = ?`, [now(), id])
    })
    tx()

    return this.getAll()
  }

  async deleteLocal(id) {
    const existing = await this.getById(id)
    if (!existing) throw new Error('Printer not found')

    const ts = now()
    db.run(`UPDATE printer SET deletedAt = ?, updatedAt = ? WHERE id = ?`, [ts, ts, id])

    return { success: true }
  }

  // ─── TICKET DESIGN ───────────────────────────────────────────────────────────
  // Designs are keyed by kind + device posType (e.g. "final__RESTAURANT") so a
  // retail and a restaurant device never share the same customized receipt —
  // switching a device's posType (Settings → Device) switches which design it
  // reads/writes, instead of silently reusing whatever the other type had.

  _designRowId(kind, posType) {
    return `${kind}__${String(posType ?? 'RETAIL').toUpperCase()}`
  }

  async getDesign(kind = 'final', posType = 'RETAIL') {
    const defaults = DESIGN_DEFAULTS[kind] ?? DESIGN_DEFAULTS.final
    const id = this._designRowId(kind, posType)
    let design = db.get(`SELECT * FROM ticket_design WHERE id = ?`, [id])

    if (!design) {
      // First time this kind+posType is opened — seed from whatever was
      // configured before designs were posType-scoped (the bare `kind` row
      // from older app versions), so nobody's existing customization
      // silently disappears. Falls back to hardcoded defaults if there's no
      // legacy row either.
      const legacy = db.get(`SELECT * FROM ticket_design WHERE id = ?`, [kind])
      designRows.save(designRow(id, legacy ?? {}, defaults))
      design = db.get(`SELECT * FROM ticket_design WHERE id = ?`, [id])
    }

    // Retail orders never have a table, regardless of what a legacy row (or
    // stale data from before designs were posType-scoped) says — this can't
    // be a per-business preference the way the other toggles are.
    const isRetail = String(posType ?? 'RETAIL').toUpperCase() === 'RETAIL'

    return {
      ...design,
      kind,
      posType,
      ...designParts(design),
      showTableName: isRetail ? false : Boolean(design.showTableName),
      // Stock texts are shown (and printed) in the business language, so the
      // editor gets them empty, with its localized placeholder. A report has
      // no "thank you" at all (see print.service _loadDesign).
      ...((kind === 'kitchen' || kind === 'bar') && isDefaultStationTitle(kind, design.headerText)
        ? { headerText: '' }
        : {}),
      ...(kind === 'shift_close' && isDefaultFooter(design.footerText) ? { footerText: '' } : {})
    }
  }

  async saveDesign(kind = 'final', posType = 'RETAIL', input) {
    const defaults = DESIGN_DEFAULTS[kind] ?? DESIGN_DEFAULTS.final
    const isRetail = String(posType ?? 'RETAIL').toUpperCase() === 'RETAIL'

    const row = designRow(this._designRowId(kind, posType), input, defaults)
    designRows.save(isRetail ? { ...row, showTableName: 0 } : row)

    return this.getDesign(kind, posType)
  }
}
