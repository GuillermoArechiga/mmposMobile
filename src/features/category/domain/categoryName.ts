export const MAX_CATEGORY_NAME = 60

/** Trimmed name, or an i18n key (namespace `products`) saying what is wrong. */
export function validateCategoryName(
  raw: string,
  existing: readonly { id: string; name: string }[],
  editingId: string | null
): { ok: true; name: string } | { ok: false; error: 'categoryNameRequired' | 'categoryNameTaken' } {
  const name = raw.trim().replace(/\s+/g, ' ')
  if (!name) return { ok: false, error: 'categoryNameRequired' }
  const taken = existing.some((c) => c.id !== editingId && c.name.trim().toLowerCase() === name.toLowerCase())
  if (taken) return { ok: false, error: 'categoryNameTaken' }
  return { ok: true, name: name.slice(0, MAX_CATEGORY_NAME) }
}
