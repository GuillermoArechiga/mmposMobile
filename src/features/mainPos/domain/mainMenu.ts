import type { MenuEntry, MenuSection } from '../../shell/domain/menu.ts'
import { staffMay } from '../../../shared/lan/staffPermissions.ts'
import type { StaffUser } from '../../../shared/lan/staffSession.ts'

/**
 * The pages of a main POS, the desktop's (mmPosApp Dashboard, appMenus.js and Settings.jsx), as expo-router names them:
 * file paths under src/app/main. Tabs only render the screens they declare: mainMenu.test.ts checks this list.
 */
export const MAIN_SCREENS = [
  'index',
  'sell',
  'shift',
  'shift-history',
  'receive',
  'items',
  'inventory',
  'quick-inventory',
  'reports',
  'settings',
  'users',
  'device',
  'pairing',
  'business',
  'locations',
  'printers',
  'customer-display',
  'tables',
  'kitchen',
  'payments',
  'taxes',
  'updates',
  'integrations',
  'backups',
  'pins'
] as const
export type MainScreen = (typeof MAIN_SCREENS)[number]

export const isAdmin = (user: StaffUser | null): boolean => user?.role === 'ADMIN' || user?.role === 'SUPER_ADMIN'

/** May whoever is unlocked open this page? The engine checks again whatever they do in it. */
export function mayOpen(user: StaffUser | null, screen: MainScreen): boolean {
  if (!user) return false
  switch (screen) {
    case 'index':
    case 'device':
      return true
    case 'sell':
      return staffMay(user, 'sell')
    case 'shift':
    case 'shift-history':
      return staffMay(user, 'sell') || staffMay(user, 'shift') || staffMay(user, 'expenses')
    case 'receive':
      // Administrators restock from Inventory.
      return staffMay(user, 'receiveStock') && !isAdmin(user)
    case 'pairing':
    case 'printers':
    case 'customer-display':
    case 'pins':
      return isAdmin(user) || staffMay(user, 'setup')
    default:
      return isAdmin(user)
  }
}

type MainMenuEntry = MenuEntry & {
  screen: MainScreen
  /** The dashboard's card: its words (mainAdmin:desc.*) and its colours. */
  card?: {
    description: string
    colors: 'pos' | 'shift' | 'products' | 'inventory' | 'reports' | 'settings'
  }
}

const SETTINGS_ROUTES = [
  'settings',
  'users',
  'device',
  'pairing',
  'business',
  'locations',
  'printers',
  'customer-display',
  'tables',
  'kitchen',
  'payments',
  'taxes',
  'updates',
  'integrations',
  'backups',
  'pins'
].map((name) => `/main/${name}`)

/** The desktop's Dashboard and appMenus.js: the same entries, names and order, and nothing else. */
const MENU: readonly MenuSection<MainMenuEntry>[] = [
  {
    id: 'main',
    items: [
      {
        id: 'home',
        screen: 'index',
        label: 'mainAdmin:menu.dashboard',
        route: '/main',
        hue: 'emerald'
      },
      {
        id: 'sell',
        screen: 'sell',
        label: 'mainAdmin:menu.pos',
        route: '/main/sell',
        hue: 'emerald',
        card: { description: 'pos', colors: 'pos' }
      },
      {
        id: 'shift',
        screen: 'shift',
        label: 'mainAdmin:menu.shifts',
        route: '/main/shift',
        activeRoutes: ['/main/shift', '/main/shift-history'],
        hue: 'sky',
        card: { description: 'shifts', colors: 'shift' }
      },
      {
        id: 'receive',
        screen: 'receive',
        label: 'mainAdmin:menu.receive',
        route: '/main/receive',
        hue: 'teal',
        card: { description: 'receive', colors: 'inventory' }
      },
      {
        id: 'products',
        screen: 'items',
        label: 'mainAdmin:menu.products',
        route: '/main/items',
        hue: 'amber',
        card: { description: 'products', colors: 'products' }
      },
      {
        id: 'stock',
        screen: 'inventory',
        label: 'mainAdmin:menu.inventory',
        route: '/main/inventory',
        activeRoutes: ['/main/inventory', '/main/quick-inventory'],
        hue: 'teal',
        card: { description: 'inventory', colors: 'inventory' }
      },
      {
        id: 'reports',
        screen: 'reports',
        label: 'mainAdmin:menu.reports',
        route: '/main/reports',
        hue: 'violet',
        card: { description: 'reports', colors: 'reports' }
      },
      {
        id: 'settings',
        screen: 'settings',
        label: 'mainAdmin:menu.settings',
        route: '/main/settings',
        activeRoutes: SETTINGS_ROUTES,
        hue: 'orange',
        card: { description: 'settings', colors: 'settings' }
      }
    ]
  }
]

/** The menu with only what this person may open; empty sections disappear. */
export const mainMenuFor = (user: StaffUser | null): MenuSection<MainMenuEntry>[] =>
  MENU.map((section) => ({
    ...section,
    items: section.items.filter((item) => mayOpen(user, item.screen))
  })).filter((section) => section.items.length > 0)

export type MainCard = MainMenuEntry & {
  card: NonNullable<MainMenuEntry['card']>
}
/** The dashboard's cards, in the desktop's order. */
export const mainCardsFor = (user: StaffUser | null): MainCard[] =>
  mainMenuFor(user)
    .flatMap((section) => section.items)
    .filter((item): item is MainCard => Boolean(item.card))

/** Someone who only sells, runs their shift and receives goods: two big buttons instead of a page of cards. */
export function isSimpleRole(cards: readonly Pick<MainCard, 'screen'>[]): boolean {
  const screens = cards.map((card) => card.screen)
  return screens.includes('sell') && screens.includes('shift') && screens.every((screen) => ['sell', 'shift', 'receive'].includes(screen))
}

/** Settings.jsx's cards, in its order; `words` is mainAdmin:settings.<words> and <words>Desc. */
export const SETTINGS_CARDS = [
  { screen: 'users', words: 'users' },
  { screen: 'device', words: 'device' },
  { screen: 'pairing', words: 'pairing' },
  { screen: 'business', words: 'businessInfo' },
  { screen: 'locations', words: 'locations' },
  { screen: 'printers', words: 'printers' },
  { screen: 'customer-display', words: 'customerDisplay' },
  { screen: 'tables', words: 'tables', restaurantOnly: true },
  { screen: 'kitchen', words: 'kitchen', restaurantOnly: true },
  { screen: 'payments', words: 'payments' },
  { screen: 'taxes', words: 'taxes' },
  { screen: 'updates', words: 'appUpdates' },
  { screen: 'integrations', words: 'integrations' },
  { screen: 'backups', words: 'backups' }
] as const satisfies readonly {
  screen: MainScreen
  words: string
  restaurantOnly?: boolean
}[]
export type SettingsCard = (typeof SETTINGS_CARDS)[number]

export const settingsCards = (restaurant: boolean): SettingsCard[] => SETTINGS_CARDS.filter((card) => restaurant || !('restaurantOnly' in card))

/** Where the back arrow of a settings page goes: who cannot open Settings came from "This device". */
export const settingsHome = (user: StaffUser | null): string => (mayOpen(user, 'settings') ? '/main/settings' : '/main/device')
