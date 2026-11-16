export type LocationLike = { id: string }

/**
 * Which location the manager looks at: the one they last picked if it still
 * exists, else the main device's own location, else the first one.
 */
export function pickLocationId(
  locations: readonly LocationLike[],
  saved: string | null,
  deviceLocationId: string | null
): string | null {
  const has = (id: string | null) => Boolean(id) && locations.some((l) => l.id === id)
  if (has(saved)) return saved
  if (has(deviceLocationId)) return deviceLocationId
  return locations[0]?.id ?? null
}
