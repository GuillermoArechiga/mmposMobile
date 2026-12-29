/**
 * The web admin's sidebar (mmPosWeb/src/app/Layout.jsx): same sections, order, names and role rules.
 * Pure data: the UI picks icons and colours, i18n (namespace `nav`) picks the words.
 */
import { FEATURES, type Feature } from '../../../shared/config/features.ts'

export type MenuEntry = {
  id: string
  /** i18n key in `nav`. */
  label: string
  route: string
  /** Routes that also highlight this entry (Settings covers Users and Business). */
  activeRoutes?: readonly string[]
  /** Identity hue of the entry (icon tile and active state), the same as the web's sidebar. */
  hue: 'emerald' | 'sky' | 'pink' | 'violet' | 'amber' | 'teal' | 'rose' | 'indigo' | 'orange'
  /** A section behind a switch (shared/config/features): shown greyed out while it is off. */
  feature?: Feature
}
type MenuItem = MenuEntry & { roles: readonly string[] }

export type MenuSection<T extends MenuEntry = MenuEntry> = { id: string; /** Without one the entries are a single list. */ label?: string; items: readonly T[] }

export const MENU: readonly MenuSection<MenuItem>[] = [
  {
    id: 'insights',
    label: 'sections.insights',
    items: [
      { id: 'statistics', label: 'statistics', route: '/manager', roles: ['ADMIN', 'SUPER_ADMIN'], hue: 'emerald' },
      { id: 'reports', label: 'reports', route: '/manager/reports', roles: ['ADMIN', 'SUPER_ADMIN'], hue: 'sky' },
      { id: 'expenses', label: 'expenses', route: '/manager/expenses', roles: ['ADMIN'], hue: 'pink' }
    ]
  },
  {
    id: 'operations',
    label: 'sections.operations',
    items: [
      { id: 'orders', label: 'orders', route: '/manager/orders', roles: ['ADMIN'], hue: 'violet' },
      { id: 'products', label: 'products', route: '/manager/items', roles: ['ADMIN'], hue: 'amber' },
      { id: 'inventory', label: 'inventory', route: '/manager/inventory', activeRoutes: ['/manager/inventory', '/manager/quick-inventory'], roles: ['ADMIN'], hue: 'teal' },
      { id: 'locations', label: 'locations', route: '/manager/locations', roles: ['ADMIN'], hue: 'rose' },
      { id: 'integrations', label: 'integrations', route: '/manager/integrations', roles: ['ADMIN'], hue: 'indigo', feature: 'integrations' }
    ]
  },
  {
    id: 'admin',
    label: 'sections.admin',
    items: [
      {
        id: 'settings',
        label: 'settings',
        route: '/manager/settings',
        activeRoutes: ['/manager/settings', '/manager/users', '/manager/business'],
        roles: ['ADMIN', 'SUPER_ADMIN'],
        hue: 'orange'
      }
    ]
  }
]

/** Sections with only the entries this role may see; empty sections are dropped (as the web does). */
export function menuFor(role: string | null | undefined): MenuSection[] {
  return MENU.map((section) => ({ ...section, items: section.items.filter((item) => Boolean(role) && item.roles.includes(role as string)) })).filter(
    (section) => section.items.length > 0
  )
}

/** Their path is the beginning of every other one. */
const HOMES = ['/manager', '/main']

/** Is `pathname` inside this entry? Home matches only itself; the others match their subpaths too. */
export function isMenuItemActive(item: MenuEntry, pathname: string): boolean {
  const routes = item.activeRoutes ?? [item.route]
  return routes.some((route) => pathname === route || (!HOMES.includes(route) && pathname.startsWith(`${route}/`)))
}

/** Can the entry be opened? Off-switch sections stay in the menu, greyed out. */
export const isMenuItemEnabled = (item: Pick<MenuEntry, 'feature'>, features: Record<Feature, boolean> = FEATURES): boolean => !item.feature || features[item.feature]
