/// <reference types="node" />
import { test } from 'node:test'
import assert from 'node:assert/strict'
import { assignableRoles, canManage, rolesFor, meFirst, emptyUserForm, formFromUser, isPin, cleanPin, toAccessInput, toCreateInput, toUpdateInput, usersFor, validateUserForm } from './userRules.ts'
import { fullName } from '../../../shared/format/fullName.ts'

test('only the platform super admin can create admins', () => {
  assert.deepEqual(assignableRoles('ADMIN'), ['MANAGER', 'CASHIER', 'WAITER', 'ACCOUNTER', 'CHEF', 'KITCHEN_HELPER'])
  assert.deepEqual(assignableRoles('SUPER_ADMIN'), ['ADMIN', 'MANAGER', 'CASHIER', 'WAITER', 'ACCOUNTER', 'CHEF', 'KITCHEN_HELPER'])
  assert.deepEqual(assignableRoles(null), ['MANAGER', 'CASHIER', 'WAITER', 'ACCOUNTER', 'CHEF', 'KITCHEN_HELPER'])
})

test('names join without stray spaces', () => {
  assert.equal(fullName({ name: 'Ana', lastName: '' }), 'Ana')
  assert.equal(fullName({ name: 'Ana', lastName: 'López' }), 'Ana López')
})

test('everyone needs a name; only administrators need an email or a phone', () => {
  const v = { ...emptyUserForm('CASHIER'), name: 'Ana' }
  assert.deepEqual(validateUserForm(v), {})
  assert.deepEqual(validateUserForm({ ...v, role: 'ADMIN' }), { email: 'errors.contactRequired' })
  assert.deepEqual(validateUserForm({ ...v, role: 'ADMIN', phone: '5512345678' }), {})
  assert.deepEqual(validateUserForm({ ...v, email: 'a@b.mx' }), {})
  assert.deepEqual(validateUserForm({ ...v, phone: '5512345678' }), {})
  assert.deepEqual(validateUserForm({ ...v, email: 'nope' }), { email: 'errors.emailInvalid' })
  assert.deepEqual(validateUserForm({ ...emptyUserForm('CASHIER'), email: 'a@b.mx' }), { name: 'errors.nameRequired' })
})

test('create input: blanks become null and a prefix only travels with a phone', () => {
  assert.deepEqual(toCreateInput({ ...emptyUserForm('WAITER'), name: ' Ana ', email: ' a@b.mx ' }), { name: 'Ana', lastName: '', email: 'a@b.mx', phone: null, phonePrefix: null, role: 'WAITER' })
  assert.equal(toCreateInput({ ...emptyUserForm('WAITER'), name: 'A', phone: '555' }).phonePrefix, '+52')
})

test('editing yourself never sends a role or phone; editing someone else does', () => {
  const v = { ...emptyUserForm('MANAGER'), name: 'Ana', email: 'a@b.mx', phone: '5551234567' }
  assert.equal('role' in toUpdateInput('u1', v, true), false)
  assert.equal('phone' in toUpdateInput('u1', v, true), false)
  assert.equal('phonePrefix' in toUpdateInput('u1', v, true), false)
  assert.equal(toUpdateInput('u1', v, false).role, 'MANAGER')
  assert.equal(toUpdateInput('u1', v, false).phone, '5551234567')
  assert.equal('businessId' in toUpdateInput('u1', v, false), false)
})

test('a super admin that is not you shows as Manager in the form', () => {
  const user = { name: 'S', lastName: '', email: null, phonePrefix: null, phone: null, role: 'SUPER_ADMIN' }
  assert.equal(formFromUser(user, false).role, 'MANAGER')
  assert.equal(formFromUser(user, true).role, 'SUPER_ADMIN')
})

test('deleted users are only in the Deleted tab', () => {
  const users = [{ id: 'a', deletedAt: null }, { id: 'b', deletedAt: '2026-11-01' }]
  assert.deepEqual(usersFor(users, 'active').map((u) => u.id), ['a'])
  assert.deepEqual(usersFor(users, 'deleted').map((u) => u.id), ['b'])
})

test('admins manage staff, but never their own account or another administrator', () => {
  assert.equal(canManage({ id: 'me', role: 'ADMIN' }, { id: 'u2', role: 'CASHIER' }), true)
  assert.equal(canManage({ id: 'me', role: 'ADMIN' }, { id: 'u2', role: 'ADMIN' }), false)
  assert.equal(canManage({ id: 'me', role: 'SUPER_ADMIN' }, { id: 'u2', role: 'ADMIN' }), true)
  assert.equal(rolesFor({ id: 'me', role: 'ADMIN' }, { id: 'me', role: 'ADMIN' }), null)
  assert.equal(rolesFor({ id: 'me', role: 'ADMIN' }, { id: 'u2', role: 'ADMIN' }), null)
  assert.equal(rolesFor({ id: 'me', role: 'ADMIN' }, { id: 'u2', role: 'WAITER' })?.length, 6)
  assert.equal(rolesFor({ id: 'me', role: 'SUPER_ADMIN' }, { id: 'u2', role: 'ADMIN' })?.length, 7)
  assert.equal(canManage({ id: 'me', role: 'ADMIN' }, { id: 'me', role: 'ADMIN' }), false)
  assert.equal(canManage({ id: 'me', role: 'MANAGER' }, { id: 'u2', role: 'CASHIER' }), false)
  assert.equal(canManage(null, { id: 'u2', role: 'CASHIER' }), false)
})

test('the signed-in user is always first; the rest keep their order', () => {
  const list = [{ id: 'a' }, { id: 'b' }, { id: 'me' }, { id: 'c' }]
  assert.deepEqual(meFirst(list, 'me').map((u) => u.id), ['me', 'a', 'b', 'c'])
  assert.deepEqual(meFirst(list, 'x').map((u) => u.id), ['a', 'b', 'me', 'c'])
  assert.deepEqual(meFirst(list, null).map((u) => u.id), ['a', 'b', 'me', 'c'])
})

test('a PIN is 4 digits, whatever is typed', () => {
  assert.equal(cleanPin('12a 345'), '1234')
  assert.equal(isPin('1234'), true)
  assert.equal(isPin('123'), false)
})

test('till access: a blank PIN is not sent, no location means all, and an administrator has none', () => {
  assert.deepEqual(toAccessInput({ locationId: 'centro', pin: '3333' }, 'CASHIER'), { locationId: 'centro', pin: '3333' })
  assert.deepEqual(toAccessInput({ locationId: '', pin: '' }, 'CASHIER'), { locationId: null })
  assert.deepEqual(toAccessInput({ locationId: 'centro', pin: '3333' }, 'ADMIN'), { pin: '3333' })
})
