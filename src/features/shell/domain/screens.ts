/**
 * Every page of the admin console, as expo-router names them (file paths under src/app/manager, no extension).
 * The manager layout is a tab navigator, and tabs only render the screens they declare: a page missing here shows
 * a black screen. screens.test.ts checks this list against the route files.
 */
export const MANAGER_SCREENS = [
  'index',
  'reports',
  'expenses',
  'orders',
  'items',
  'inventory',
  'quick-inventory',
  'locations',
  'integrations',
  'integrations/mexico',
  'settings',
  'users',
  'business',
  'profile'
] as const
