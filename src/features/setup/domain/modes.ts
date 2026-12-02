/**
 * The ways one mmPos Mobile install can be used as a SECONDARY device
 * (docs/mobile-plan.md, D17). Every one connects to a main device over the LAN;
 * only the future "main" mode is offline-first and keeps its own database.
 * Pure data + rules: the UI decides icons, i18n decides words.
 */
export const DEVICE_MODES = ['manager', 'handheld', 'inventory', 'kitchen', 'display'] as const
export type DeviceMode = (typeof DEVICE_MODES)[number]

export type ModeDefinition = {
  id: DeviceMode
  /** Design-system module gradient used for the mode's icon. */
  module: 'reports' | 'pos' | 'inventory' | 'shift'
  route: ModeRoute
  /** Built yet? An unbuilt mode shows as not selectable in the picker. */
  available: boolean
}

export const MODE_ROUTES = {
  manager: '/manager',
  handheld: '/handheld',
  inventory: '/stock',
  kitchen: '/kitchen',
  display: '/display'
} as const
export type ModeRoute = (typeof MODE_ROUTES)[DeviceMode]
export const SETUP_ROUTE = '/setup' as const

export const MODE_DEFINITIONS: readonly ModeDefinition[] = [
  { id: 'manager', module: 'reports', route: MODE_ROUTES.manager, available: true },
  { id: 'handheld', module: 'pos', route: MODE_ROUTES.handheld, available: true },
  { id: 'inventory', module: 'inventory', route: MODE_ROUTES.inventory, available: true },
  { id: 'kitchen', module: 'inventory', route: MODE_ROUTES.kitchen, available: true },
  { id: 'display', module: 'shift', route: MODE_ROUTES.display, available: true }
]

export function isDeviceMode(value: unknown): value is DeviceMode {
  return typeof value === 'string' && (DEVICE_MODES as readonly string[]).includes(value)
}

/** What the linked main is, from its POS type; null while unknown (not linked yet). */
export function businessKindOf(posType: string | null | undefined): 'restaurant' | 'retail' | null {
  const type = posType?.toUpperCase()
  return type === 'RESTAURANT' ? 'restaurant' : type === 'RETAIL' ? 'retail' : null
}

/**
 * A mode the linked main's kind of business has no use for (D28): a restaurant does not use the secondary screen, and a
 * store has no kitchen. Unknown turns nothing off.
 */
export function isModeOffFor(mode: DeviceMode, posType: string | null): boolean {
  const kind = businessKindOf(posType)
  return (mode === 'display' && kind === 'restaurant') || (mode === 'kitchen' && kind === 'retail')
}

/** Where the app opens: the chosen mode's home, or the mode picker. */
export function startRouteFor(mode: unknown): ModeRoute | typeof SETUP_ROUTE {
  return isDeviceMode(mode) ? MODE_ROUTES[mode] : SETUP_ROUTE
}
