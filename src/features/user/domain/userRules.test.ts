/// <reference types="node" />
import { test } from 'node:test'
import assert from 'node:assert/strict'
import { assignableRoles, canRestore, emptyUserForm, formFromUser, fullName, toCreateInput, toUpdateInput, usersFor, validateUserForm } from './userRules.ts'

test('only the platform super admin can create admins', () => {
  assert.deepEqual(assignableRoles('ADMIN'), ['MANAGER', 'CASHIER', 'WAITER', 'ACCOUNTER'])
  assert.deepEqual(assignableRoles('SUPER_ADMIN'), ['ADMIN', 'MANAGER', 'CASHIER', 'WAITER', 'ACCOUNTER'])
  assert.deepEqual(assignableRoles(null), ['MANAGER', 'CASHIER', 'WAITER', 'ACCOUNTER'])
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

test('editing yourself never sends a role; editing someone else does', () => {
  const v = { ...emptyUserForm('MANAGER'), name: 'Ana', email: 'a@b.mx' }
  assert.equal('role' in toUpdateInput('u1', v, true), false)
  assert.equal(toUpdateInput('u1', v, false).role, 'MANAGER')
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
