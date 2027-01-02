// COPY of mmPosApp/src/main/lib/localNetwork/displayRoutes.js (npm run engine). Do not edit here.
import {
  assignOrder,
  getKitchenBoard,
  listStations,
  moveOrder,
  noteKitchenScreen,
  releaseOrder
} from '../../db/services/kitchen.service.js'
import { getCustomerSnapshot } from '../customerSnapshot.js'
import { readPhoto } from '../photos/photoManager.js'
import { KITCHEN_STAFF_ROLES, ROLE_KITCHEN, ROLE_TERMINAL } from '../stationAccess/roles.js'
import { Refused } from './http.js'
import { getActiveLocationId, queryPosProfile, queryPosState } from './posState.js'
import { checkStaffPin } from './staffSessions.js'

async function photo({ params }) {
  const found = await readPhoto(params[1], params[2])
  if (!found) throw new Refused(404, 'NOT_FOUND')
  return { photo: found }
}

/** The kitchen board; `?station=<id>` limits it to what that station prepares (no station: the whole kitchen). */
function kitchenBoard({ searchParams }) {
  noteKitchenScreen()
  const stationId = searchParams.get('station') || null
  const orders = getKitchenBoard({ locationId: getActiveLocationId(), stationId })
  const { language } = queryPosProfile()
  return { ok: true, orders, stationId, language, timestamp: Date.now() }
}

const orderAndStation = (body) => ({
  orderId: String(body?.orderId ?? ''),
  stationId: body?.stationId ? String(body.stationId) : null
})

/**
 * Start preparing, ready, delivered, or one step back. No PIN: whoever is at the kitchen's screen, which is a phone or
 * tablet in that mode, or a computer linked as a second screen.
 */
async function kitchenProgress({ role, readBody }) {
  if (role !== ROLE_KITCHEN && role !== ROLE_TERMINAL) throw new Refused(403, 'FORBIDDEN')
  const body = await readBody()
  return moveOrder({
    ...orderAndStation(body),
    itemId: body?.itemId ? String(body.itemId) : null,
    quantity: Number(body?.quantity) || null,
    step: body?.step,
    from: body?.from ?? null
  })
}

/** Phones of version 8 and before: a cook takes (or lets go of) an order with their own PIN, which says who. */
const withCookPin =
  (act) =>
  async ({ token, role, readBody }) => {
    if (role !== ROLE_KITCHEN) throw new Refused(403, 'FORBIDDEN')
    const body = await readBody()
    const checked = await checkStaffPin(token, body?.pin, {
      role: ROLE_KITCHEN,
      mayUnlock: (staffRole) => KITCHEN_STAFF_ROLES.includes(staffRole)
    })
    return checked.ok ? { ...act({ ...orderAndStation(body), user: checked.user }) } : checked
  }

export const displayRoutes = [
  // A product photo this main has.
  { method: 'GET', path: /^\/photos\/([^/]+)\/(thumb|full)\.webp$/, answer: photo },
  { method: 'GET', path: '/display/kitchen', answer: kitchenBoard },
  // What the customer screen shows right now (idle / cart / paying / paid), or null before the first sale.
  {
    method: 'GET',
    path: '/display/customer',
    answer: () => ({ ok: true, snapshot: getCustomerSnapshot(), timestamp: Date.now() })
  },
  { method: 'GET', path: '/display/pos-state', answer: () => ({ ok: true, ...queryPosState() }) },
  // Old terminals still ask for it.
  {
    method: 'GET',
    path: '/display/state',
    answer: () => ({ ok: true, state: { timestamp: Date.now() } })
  },
  // The stations a kitchen display can choose from (empty: one kitchen).
  {
    method: 'GET',
    path: '/kitchen/stations',
    answer: () => ({
      ok: true,
      stations: listStations().map(({ id, name, isDefault }) => ({ id, name, isDefault }))
    })
  },
  { method: 'POST', path: '/kitchen/progress', answer: kitchenProgress },
  { method: 'POST', path: '/kitchen/assign', answer: withCookPin(assignOrder) },
  { method: 'POST', path: '/kitchen/release', answer: withCookPin(releaseOrder) }
]
