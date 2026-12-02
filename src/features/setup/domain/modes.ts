/**
 * The ways one mmPos Mobile install can be used as a SECONDARY device
 * (docs/mobile-plan.md, D17). Every one connects to a main device over the LAN;
 * only the future "main" mode is offline-first and keeps its own database.
 * Pure data + rules: the UI decides icons, i18n decides words.
 */
export const DEVICE_MODES = ['manager', 'handheld', 'kitchen', 'display'] as const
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
  kitchen: '/kitchen',
  display: '/display'
} as const
export type ModeRoute = (typeof MODE_ROUTES)[DeviceMode]
export const SETUP_ROUTE = '/setup' as const

export const MODE_DEFINITIONS: readonly ModeDefinition[] = [
  { id: 'manager', module: 'reports', route: MODE_ROUTES.manager, available: true },
  { id: 'handheld', module: 'pos', route: MODE_ROUTES.handheld, available: true },
  { id: 'kitchen', module: 'inventory', route: MODE_ROUTES.kitchen, available: true },
  { id: 'display', module: 'shift', route: MODE_ROUTES.display, available: true }
]

export function isDeviceMode(value: unknown): value is DeviceMode {
  return typeof value === 'string' && (DEVICE_MODES as readonly string[]).includes(value)
}

/** Where the app opens: the chosen mode's home, or the mode picker. */
export function startRouteFor(mode: unknown): ModeRoute | typeof SETUP_ROUTE {
  return isDeviceMode(mode) ? MODE_ROUTES[mode] : SETUP_ROUTE
}
