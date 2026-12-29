import type { Location } from '../schemas.ts'

const TEXTS = ['code', 'address', 'city', 'state', 'zipCode', 'country', 'phone', 'timezone'] as const
type TextKey = (typeof TEXTS)[number]
type Coordinate = 'latitude' | 'longitude'

/** Everything the desktop's location form asks (LocationFormFields.jsx). A till has a page of its own for its taxes. */
export type MainLocationValues = Record<TextKey | Coordinate | 'name', string> & { isActive: boolean }
export type MainLocationInput = Record<TextKey, string | null> & Record<Coordinate, number | null> & { name: string; isActive: boolean }

const texts = <T>(value: (key: TextKey) => T) => Object.fromEntries(TEXTS.map((key) => [key, value(key)])) as Record<TextKey, T>

export const mainLocationValues = (location: Location | null): MainLocationValues => ({
  name: location?.name ?? '',
  isActive: location?.isActive ?? true,
  latitude: String(location?.latitude ?? ''),
  longitude: String(location?.longitude ?? ''),
  ...texts((key) => location?.[key] ?? '')
})

const LIMITS: Record<Coordinate, number> = { latitude: 90, longitude: 180 }
/** "19.4326" or "19,4326"; undefined when it is not a point on the map. */
function coordinate(key: Coordinate, text: string): number | null | undefined {
  if (!text.trim()) return null
  const value = Number(text.trim().replace(',', '.'))
  return Number.isFinite(value) && Math.abs(value) <= LIMITS[key] ? value : undefined
}

/** Errors are `location` i18n keys. */
export function validateMainLocation(values: MainLocationValues): Partial<Record<Coordinate | 'name', string>> {
  return {
    ...(values.name.trim() ? {} : { name: 'errors.nameRequired' }),
    ...(coordinate('latitude', values.latitude) === undefined ? { latitude: 'main.badCoordinate' } : {}),
    ...(coordinate('longitude', values.longitude) === undefined ? { longitude: 'main.badCoordinate' } : {})
  }
}

export const mainLocationInput = (values: MainLocationValues): MainLocationInput => ({
  name: values.name.trim(),
  isActive: values.isActive,
  latitude: coordinate('latitude', values.latitude) ?? null,
  longitude: coordinate('longitude', values.longitude) ?? null,
  ...texts((key) => values[key].trim() || null)
})
