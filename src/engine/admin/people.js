import { db } from '../platform/database.js'
import { newId } from '../desktop/main/db/services/serviceUtils.js'
import { DEFAULT_PIN } from '../desktop/main/db/services/user/roles.js'
import { locations, users, done, pick } from './services.js'
import { clear, ownBusiness } from './places.js'

const ADMIN_ROLES = ['ADMIN', 'SUPER_ADMIN']

const PERSON_FIELDS = ['name', 'lastName', 'email', 'phone', 'phonePrefix', 'role']

export async function people() {
  const business = ownBusiness()
  const names = new Map((await locations.getAll()).map(({ id, name }) => [id, { id, name }]))
  const all = [...(await users.getAll()), ...(await users.getAll({ deleted: true }))]
  // Never what they unlock or sign in with.
  return all.map((user) => ({
    ...pick(user, ['id', ...PERSON_FIELDS, 'businessId', 'locationId', 'isActive', 'deletedAt', 'createdAt', 'updatedAt']),
    business: business && { id: business.id, name: business.name, language: business.language },
    location: names.get(user.locationId) ?? null,
    hasRfid: Boolean(user.rfidCode)
  }))
}
export const person = async (id) => (await people()).find((user) => user.id === id) ?? null

/** The server refuses these when they arrive; here they are said while the form is open. */
function assertPerson(input, { id = null, before = null, staff }) {
  if (input.role && input.role !== before?.role && ADMIN_ROLES.includes(input.role) && staff.role !== 'SUPER_ADMIN') throw new Error('notAuthorizedToEdit')
  const taken = (column, value) => value && db.get(`SELECT id FROM "user" WHERE ${column} = ? COLLATE NOCASE AND id IS NOT ?`, [value.trim(), id])
  if (taken('email', input.email)) throw new Error('Email already exists')
  if (taken('phone', input.phone)) throw new Error('Phone number already exists')
}

/** Said before anything is saved: a person is not added without the PIN or the card they were given. */
async function assertAccess({ pin, rfidCode }) {
  if (pin) {
    if (!/^\d{4}$/.test(pin)) throw new Error('PIN must be exactly 4 digits')
    if (pin === DEFAULT_PIN) throw new Error('PIN_NOT_ALLOWED')
    if (await users.getByPin(pin)) throw new Error('pinAlreadyAssigned')
  }
  if (rfidCode) await assertFreeCard(rfidCode, null)
}

/** A card opens the till for one person. One that belonged to somebody deleted can be given to another. */
async function assertFreeCard(rfidCode, userId) {
  const holder = db.get(`SELECT id, deletedAt FROM "user" WHERE rfidCode = ? AND id IS NOT ?`, [String(rfidCode ?? '').trim(), userId])
  if (!holder) return
  if (!holder.deletedAt) throw new Error('rfidAlreadyAssigned')
  await users.removeRfid(holder.id)
}

/** Whose PIN or card this administrator may change: the same people whose details they may. */
export async function editablePerson(userId, staff) {
  const user = await users.getById(userId)
  if (!user || user.deletedAt) throw new Error('User not found')
  await users.assertCanEditUser(staff.id, user)
  return user
}

export async function setCard(userId, rfidCode) {
  await assertFreeCard(rfidCode, userId)
  await users.setRfid({ userId, rfidCode })
}

export async function createUser(input, staff) {
  assertPerson(input, { staff })
  await assertAccess(input)
  const { id } = await users.createLocal({ id: newId(), ...pick(input, PERSON_FIELDS), locationId: input.locationId ?? null })
  // On their own, as the desktop does: a new person is sent without what they unlock with.
  if (input.pin) await users.setPin({ userId: id, pin: input.pin })
  if (input.rfidCode) await setCard(id, input.rfidCode)
  return { ...done, user: await person(id) }
}

export async function updateUser(input, staff) {
  const { id } = input
  if (input.deletedAt === null) {
    await users.restoreLocal({ id, actingUserId: staff.id })
    return { ...done, user: await person(id) }
  }
  const before = await users.getById(id)
  if (!before) throw new Error('User not found')
  await users.assertCanEditUser(staff.id, before)
  // Nobody changes their own role.
  const changes = pick(input, id === staff.id ? PERSON_FIELDS.filter((key) => key !== 'role') : PERSON_FIELDS)
  assertPerson(changes, { id, before, staff })
  // updateLocal keeps what it is given as null; the form means "leave it empty".
  clear('"user"', id, changes, ['email', 'phone', 'phonePrefix'])
  await users.updateLocal({ id, ...changes, ...(input.locationId === undefined ? {} : { locationId: input.locationId }) }, { actingUserId: staff.id })
  return { ...done, user: await person(id) }
}
