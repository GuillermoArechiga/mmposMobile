import { FEATURES, type Feature } from '../../../shared/config/features.ts'

/**
 * The ways one mmPos Mobile install can be used: the admin (cloud), the location's
 * main POS (D32: offline-first, its own database, one per location), or a
 * secondary device that connects to a main over the LAN (D17).
 * Pure data + rules: the UI decides icons, i18n decides words.
 */
export const DEVICE_MODES = ['manager', 'main', 'handheld', 'inventory', 'kitchen', 'display'] as const
export type DeviceMode = (typeof DEVICE_MODES)[number]

export type ModeNeeds = 'account' | 'main'

export type ModeDefinition = {
  id: DeviceMode
  /** Design-system module gradient used for the mode's icon. */
  module: 'reports' | 'pos' | 'inventory' | 'shift'
  route: ModeRoute
  /** What it works with: the mmPOS account, or the main device on the same Wi-Fi. */
  needs: ModeNeeds
  /** Built yet? An unbuilt mode shows as not selectable in the picker. */
  available: boolean
  /** Left out completely while this switch is off (shared/config/features.ts). */
  feature?: Feature
}

export const MODE_ROUTES = {
  manager: '/manager',
  main: '/main',
  handheld: '/handheld',
  inventory: '/stock',
  kitchen: '/kitchen',
  display: '/display'
} as const
export type ModeRoute = (typeof MODE_ROUTES)[DeviceMode]
export const SETUP_ROUTE = '/setup' as const

export const MODE_DEFINITIONS: readonly ModeDefinition[] = [
  { id: 'manager', module: 'reports', route: MODE_ROUTES.manager, needs: 'account', available: true },
  { id: 'main', module: 'pos', route: MODE_ROUTES.main, needs: 'account', available: true, feature: 'mainPos' },
  { id: 'handheld', module: 'pos', route: MODE_ROUTES.handheld, needs: 'main', available: true },
  { id: 'inventory', module: 'inventory', route: MODE_ROUTES.inventory, needs: 'main', available: true },
  { id: 'kitchen', module: 'inventory', route: MODE_ROUTES.kitchen, needs: 'main', available: true },
  { id: 'display', module: 'shift', route: MODE_ROUTES.display, needs: 'main', available: true }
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

/** The modes this build offers. */
export const offeredModes = (features: Record<Feature, boolean> = FEATURES): readonly ModeDefinition[] =>
  MODE_DEFINITIONS.filter((mode) => !mode.feature || features[mode.feature])

export type ModeGroup = { needs: ModeNeeds; /** Signed in, or linked: its modes open without asking for anything. */ ready: boolean; modes: ModeDefinition[] }

/**
 * The main menu: the modes by what they need, without those the linked main has no use for. A phone that is only linked
 * to a main sees those first.
 */
export function menuGroups({ linked, signedIn, posType }: { linked: boolean; signedIn: boolean; posType: string | null }, features: Record<Feature, boolean> = FEATURES): ModeGroup[] {
  const modes = offeredModes(features).filter((mode) => !(linked && isModeOffFor(mode.id, posType)))
  const group = (needs: ModeNeeds, ready: boolean): ModeGroup => ({ needs, ready, modes: modes.filter((mode) => mode.needs === needs) })
  const groups = [group('account', signedIn), group('main', linked)]
  return linked && !signedIn ? groups.reverse() : groups
}

/** Where the app opens: the chosen mode's home, or the main menu. */
export function startRouteFor(mode: unknown, features: Record<Feature, boolean> = FEATURES): ModeRoute | typeof SETUP_ROUTE {
  return isDeviceMode(mode) && offeredModes(features).some((m) => m.id === mode) ? MODE_ROUTES[mode] : SETUP_ROUTE
}
