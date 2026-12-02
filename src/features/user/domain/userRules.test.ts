/// <reference types="node" />
import { test } from 'node:test'
import assert from 'node:assert/strict'
import { assignableRoles, canManage, canRestore, meFirst, emptyUserForm, formFromUser, fullName, toCreateInput, toUpdateInput, usersFor, validateUserForm } from './userRules.ts'

test('only the platform super admin can create admins', () => {
  assert.deepEqual(assignableRoles('ADMIN'), ['MANAGER', 'CASHIER', 'WAITER', 'ACCOUNTER', 'CHEF', 'KITCHEN_HELPER'])
  assert.deepEqual(assignableRoles('SUPER_ADMIN'), ['ADMIN', 'MANAGER', 'CASHIER', 'WAITER', 'ACCOUNTER', 'CHEF', 'KITCHEN_HELPER'])
  assert.deepEqual(assignableRoles(null), ['MANAGER', 'CASHIER', 'WAITER', 'ACCOUNTER', 'CHEF', 'KITCHEN_HELPER'])
  assert.equal(canRestore('ADMIN'), true)
  assert.equal(canRestore('MANAGER'), false)
})

test('names join without stray spaces', () => {
  assert.equal(fullName({ name: 'Ana', lastName: '' }), 'Ana')
  assert.equal(fullName({ name: 'Ana', lastName: 'López' }), 'Ana López')
})

test('a user needs a name and a way to be reached (valid email or a phone)', () => {
  const v = { ...emptyUserForm('CASHIER'), name: 'Ana' }
  assert.deepEqual(validateUserForm(v), { email: 'errors.contactRequired' })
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

test('admins manage other users but never their own account', () => {
  assert.equal(canManage({ id: 'me', role: 'ADMIN' }, { id: 'u2' }), true)
  assert.equal(canManage({ id: 'me', role: 'ADMIN' }, { id: 'me' }), false)
  assert.equal(canManage({ id: 'me', role: 'MANAGER' }, { id: 'u2' }), false)
  assert.equal(canManage(null, { id: 'u2' }), false)
})

test('the signed-in user is always first; the rest keep their order', () => {
  const list = [{ id: 'a' }, { id: 'b' }, { id: 'me' }, { id: 'c' }]
  assert.deepEqual(meFirst(list, 'me').map((u) => u.id), ['me', 'a', 'b', 'c'])
  assert.deepEqual(meFirst(list, 'x').map((u) => u.id), ['a', 'b', 'me', 'c'])
  assert.deepEqual(meFirst(list, null).map((u) => u.id), ['a', 'b', 'me', 'c'])
})
