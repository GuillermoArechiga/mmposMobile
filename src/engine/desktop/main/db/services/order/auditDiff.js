// COPY of mmPosApp/src/main/db/services/order/auditDiff.js (npm run engine). Do not edit here.
const AUDIT_DIFF_IGNORE_FIELDS = new Set(['updatedAt', 'version'])

export function serializeAuditValue(value) {
  if (value === undefined) return null
  return JSON.stringify(value)
}

export function buildAuditDiff(before = {}, after = {}) {
  const beforeObj = before ?? {}
  const afterObj = after ?? {}
  const keys = new Set([...Object.keys(beforeObj), ...Object.keys(afterObj)])
  const diff = {}

  for (const key of keys) {
    if (AUDIT_DIFF_IGNORE_FIELDS.has(key)) continue

    const beforeValue = beforeObj[key] ?? null
    const afterValue = afterObj[key] ?? null

    if (JSON.stringify(beforeValue) !== JSON.stringify(afterValue)) {
      diff[key] = { before: beforeValue, after: afterValue }
    }
  }

  return Object.keys(diff).length ? diff : null
}
