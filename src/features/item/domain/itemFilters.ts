export type ItemStatus = 'active' | 'off'
/** '' = every category; NO_CATEGORY = products without one. */
export const ALL_CATEGORIES = ''
export const NO_CATEGORY = '__none__'

/** A product with no locations of its own is sold in all of them. */
export const isSoldAt = (item: { locationIds: readonly string[] }, locationId: string | null): boolean => !locationId || item.locationIds.length === 0 || item.locationIds.includes(locationId)

type Filterable = { isActive: boolean; categoryId: string | null }

const inStatus = (item: Filterable, status: ItemStatus) => (status === 'off' ? !item.isActive : item.isActive)
const inCategory = (item: Filterable, categoryId: string) =>
  categoryId === ALL_CATEGORIES || (categoryId === NO_CATEGORY ? !item.categoryId : item.categoryId === categoryId)

/** The products shown: the chosen status and category (search is done by the server). */
export function filterItems<T extends Filterable>(items: readonly T[], input: { status: ItemStatus; categoryId: string }): T[] {
  return items.filter((i) => inStatus(i, input.status) && inCategory(i, input.categoryId))
}

/** How many products each status would show within the chosen category. */
export function statusCounts(items: readonly Filterable[], categoryId: string): Record<ItemStatus, number> {
  const inCat = items.filter((i) => inCategory(i, categoryId))
  return { active: inCat.filter((i) => i.isActive).length, off: inCat.filter((i) => !i.isActive).length }
}

/** How many products each category would show within the chosen status (keys: category id, ALL_CATEGORIES, NO_CATEGORY). */
export function categoryCounts(items: readonly Filterable[], status: ItemStatus): Record<string, number> {
  const counts: Record<string, number> = { [ALL_CATEGORIES]: 0, [NO_CATEGORY]: 0 }
  for (const item of items) {
    if (!inStatus(item, status)) continue
    counts[ALL_CATEGORIES] += 1
    const key = item.categoryId || NO_CATEGORY
    counts[key] = (counts[key] ?? 0) + 1
  }
  return counts
}
