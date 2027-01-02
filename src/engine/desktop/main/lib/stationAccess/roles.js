// COPY of mmPosApp/src/main/lib/stationAccess/roles.js (npm run engine). Do not edit here.
// ── Manager (mobile "manage my business") ────────────────────────────────────
// A manager is a paired phone/tablet whose PIN was generated for the manager
// role by an admin on this main. It reads reports, shifts, products and stock
// and may adjust stock; it cannot sell, and cashier stations cannot call any
// of the manager-only channels (reports, product list) either.
export const ROLE_TERMINAL = 'terminal'
export const ROLE_MANAGER = 'manager'
export const ROLE_HANDHELD = 'handheld'
// A phone or tablet used as a kitchen display (the mobile app's "Cocina" mode): it only reads the kitchen board
// (/display/kitchen and its live updates). It can call no /rpc channel at all.
export const ROLE_KITCHEN = 'kitchen'
// A phone or tablet used as a secondary display (the mobile app's "Pantalla" mode): the customer-facing screen (cart,
// total, change) or the POS summary. Read-only like the kitchen: it can call no /rpc channel.
export const ROLE_DISPLAY = 'display'
// A phone or tablet used for quick inventory (the mobile app's "Inventario rápido" mode): it finds a product and adds
// stock or records a count, and nothing else. Every change needs the PIN of someone who may do it.
export const ROLE_INVENTORY = 'inventory'
// A PIN-only kind, never a device's role: "a phone or tablet". The mobile app says which of these it was set up as
// and that is the role it gets. The manager role is deliberately not among them.
export const PAIRING_MOBILE = 'mobile'
export const MOBILE_PAIRING_ROLES = [ROLE_HANDHELD, ROLE_KITCHEN, ROLE_DISPLAY, ROLE_INVENTORY]
export const PAIRING_ROLES = [
  PAIRING_MOBILE,
  ROLE_TERMINAL,
  ROLE_MANAGER,
  ROLE_HANDHELD,
  ROLE_KITCHEN,
  ROLE_DISPLAY,
  ROLE_INVENTORY
]

/**
 * A linked phone or tablet may change between the phone modes without linking again (a phone-or-tablet PIN could have
 * given it any of them). It can never become a manager or a till this way, and those cannot become a phone mode.
 */
export const canSwitchRole = (from, to) =>
  MOBILE_PAIRING_ROLES.includes(from) && MOBILE_PAIRING_ROLES.includes(to)

/**
 * What a device pairing with a PIN of kind `pinKind` becomes: `{ role }`, or `{ error }` (the PIN stays valid).
 * `client` is 'mobile' for the phone app; `wants` is the mode the phone was set up as.
 */
export function resolvePairing(pinKind, { client, wants } = {}) {
  if (pinKind === PAIRING_MOBILE) {
    if (client !== 'mobile') return { error: 'PIN_FOR_PHONE' }
    return MOBILE_PAIRING_ROLES.includes(wants) ? { role: wants } : { error: 'PIN_WRONG_KIND' }
  }
  // A phone cannot be a till or display: refused so the phone can say which PIN to make. (Older phones send no
  // client.)
  if (client === 'mobile' && pinKind === ROLE_TERMINAL) return { error: 'PIN_FOR_COMPUTER' }
  // A PIN made for one kind is refused to a phone set up as another, instead of linking a device that could not do
  // its job.
  if (wants && wants !== pinKind) return { error: 'PIN_WRONG_KIND' }
  return { role: pinKind }
}

/** Who can take an order on a kitchen display (by their own PIN): the cooks. A chef can also take over or release anyone's. */
export const KITCHEN_STAFF_ROLES = ['CHEF', 'KITCHEN_HELPER']
export const CHEF_ROLE = 'CHEF'
