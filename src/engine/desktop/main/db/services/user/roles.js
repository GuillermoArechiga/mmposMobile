// COPY of mmPosApp/src/main/db/services/user/roles.js (npm run engine). Do not edit here.
/** The PIN every administrator starts with (sync.service.js): known to anyone, and the same for all of them. */
export const DEFAULT_PIN = '0000'
// Cooks never unlock a till, and a kitchen display has nowhere to choose a new PIN.
export const KITCHEN_ONLY_ROLES = ['CHEF', 'KITCHEN_HELPER']

export const DELETE_ROLES = ['SUPER_ADMIN', 'ADMIN']

// Mirrors the backend's ROLE_HIERARCHY/canModifyTarget (user.service.js) so a
// blocked edit never reaches the outbox and gets rejected on every sync retry.
export const ROLE_HIERARCHY = {
  SUPER_ADMIN: 5,
  ADMIN: 4,
  MANAGER: 3,
  CASHIER: 2,
  WAITER: 1,
  ACCOUNTER: 1,
  CHEF: 1,
  KITCHEN_HELPER: 1
}
