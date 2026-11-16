/**
 * The web admin's sidebar (mmPosWeb/src/app/Layout.jsx): same sections, order, names and role rules.
 * Pure data: the UI picks icons and colours, i18n (namespace `nav`) picks the words.
 */
export type MenuItem = {
  id: string
  /** i18n key in `nav`. */
  label: string
  route: string
  /** Routes that also highlight this entry (Settings covers Users and Business). */
  activeRoutes?: readonly string[]
  roles: readonly string[]
  /** Design-system module colour. */
  module: 'pos' | 'shift' | 'products' | 'inventory' | 'reports' | 'settings'
}

export type MenuSection = { id: string; label: string; items: readonly MenuItem[] }

export const MENU: readonly MenuSection[] = [
  {
    id: 'insights',
    label: 'sections.insights',
    items: [
      { id: 'statistics', label: 'statistics', route: '/manager', roles: ['ADMIN', 'SUPER_ADMIN'], module: 'pos' },
      { id: 'reports', label: 'reports', route: '/manager/reports', roles: ['ADMIN', 'SUPER_ADMIN'], module: 'shift' },
      { id: 'expenses', label: 'expenses', route: '/manager/expenses', roles: ['ADMIN'], module: 'reports' }
    ]
  },
  {
    id: 'operations',
    label: 'sections.operations',
    items: [
      { id: 'orders', label: 'orders', route: '/manager/orders', roles: ['ADMIN'], module: 'reports' },
      { id: 'products', label: 'products', route: '/manager/items', roles: ['ADMIN'], module: 'products' },
      { id: 'inventory', label: 'inventory', route: '/manager/inventory', roles: ['ADMIN'], module: 'inventory' },
      { id: 'locations', label: 'locations', route: '/manager/locations', roles: ['ADMIN'], module: 'settings' },
      { id: 'integrations', label: 'integrations', route: '/manager/integrations', roles: ['ADMIN'], module: 'shift' }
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
        activeRoutes: ['/manager/settings', '/manager/profile', '/manager/users', '/manager/business'],
        roles: ['ADMIN', 'SUPER_ADMIN'],
        module: 'settings'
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

/** Is `pathname` inside this entry? Home matches only itself; the others match their subpaths too. */
export function isMenuItemActive(item: MenuItem, pathname: string): boolean {
  const routes = item.activeRoutes ?? [item.route]
  return routes.some((route) => (route === '/manager' ? pathname === '/manager' : pathname === route || pathname.startsWith(`${route}/`)))
}
