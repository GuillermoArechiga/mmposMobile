// COPY of mmPosApp/src/shared/syncTables.js (npm run engine). Do not edit here.
/**
 * Single source of truth for the sync/flush table lists.
 *
 * These lists used to be hand-maintained in four places (sync.service.js,
 * sync.ipc.js, config.service.js and the renderer's syncService.js), which
 * meant a newly synced table silently worked in one process and not the other.
 * This module deliberately has NO imports so it is safe to pull into the main
 * process, the preload bundle and the renderer bundle alike.
 */

// Download order respects FK dependencies:
// parents before children so FK constraints (when re-enabled) are satisfied.
export const SYNC_TABLES = [
  'business', // no deps
  'location', // no deps
  'device', // FK -> business, location
  'user', // FK → business, location
  'category', // no deps
  'subscription', // FK → user
  'item', // FK → category
  'item_cost_history', // FK → item (download-only mirror of backend cost history)
  'inventory_item', // FK → location, item
  'inventory_movement', // FK → location, item, user
  'area', // FK → location
  'restaurant_table', // FK → location, area
  'shift', // FK → user, location
  'shift_expense', // FK → shift, user
  'order', // FK → user, location, shift, restaurant_table
  'order_audit_log' // FK → order, user, location, shift, restaurant_table
]

// Business-data tables in delete order (children before parents).
// 'user' is intentionally excluded because local pinHash must survive full resync.
export const FLUSH_TABLES = [
  'order_item_modifier',
  'order_item',
  'order_payment',
  'order_audit_log',
  'order',
  'shift_expense',
  'shift_cash_session',
  'shift',
  'item_modifier',
  'item_variation',
  'item_recipe',
  'item_cost_history',
  'item',
  'modifier',
  'category',
  'restaurant_table',
  'area',
  'subscription',
  'inventory_item',
  'inventory_movement',
  'business',
  'location',
  'photo_change'
]

// Tables only a logout wipes, on top of the business-data flush: logout wants
// everything gone, including the local user rows (and their PINs), the queued
// outbox, session tokens and the sync cursors.
export const LOGOUT_ONLY_FLUSH_TABLES = [
  'order_adjustment',
  'temp_token',
  'refresh_token',
  'two_factor_recovery_code',
  'user',
  'outbox',
  'photo_upload',
  'sync_metadata'
]

// Derived so any table added to FLUSH_TABLES is automatically wiped on logout too.
export const LOGOUT_FLUSH_TABLES = [...FLUSH_TABLES, ...LOGOUT_ONLY_FLUSH_TABLES]
