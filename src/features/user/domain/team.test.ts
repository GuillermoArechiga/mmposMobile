/// <reference types="node" />
import { test } from 'node:test'
import assert from 'node:assert/strict'
import { ASSIGNABLE_ROLES, fullName, isAssignableRole, isValidStaffPin, memberPermissions, roleTone, sanitizeStaffPin } from './team.ts'
import { resources } from '../../../i18n/resources.ts'

test('only PIN-only staff roles can be assigned: admins hold the only login credentials', () => {
  assert.equal(isAssignableRole('SUPER_ADMIN'), false)
  assert.equal(isAssignableRole('ADMIN'), false)
  assert.equal(isAssignableRole('MANAGER'), true)
  assert.deepEqual([...ASSIGNABLE_ROLES].sort(), ['ACCOUNTER', 'CASHIER', 'MANAGER', 'WAITER'])
})

test('every role (including SUPER_ADMIN) has a label in both languages', () => {
  for (const lang of ['es', 'en'] as const) {
    for (const role of [...ASSIGNABLE_ROLES, 'SUPER_ADMIN']) {
      assert.ok((resources[lang].team.role as Record<string, string>)[role], `${lang} ${role}`)
    }
  }
})

test('you cannot edit yourself or any admin from the phone; staff (Manager included) are fully manageable', () => {
  assert.deepEqual(memberPermissions({ id: 'me', role: 'ADMIN' }, 'me'), { isSelf: true, canEdit: false, canChangePin: false, canRemove: false })
  assert.equal(memberPermissions({ id: 's', role: 'SUPER_ADMIN' }, 'me').canEdit, false)
  assert.deepEqual(memberPermissions({ id: 'a', role: 'ADMIN' }, 'me'), { isSelf: false, canEdit: false, canChangePin: false, canRemove: false })
  assert.equal(memberPermissions({ id: 'm', role: 'MANAGER' }, 'me').canChangePin, true)
  assert.deepEqual(memberPermissions({ id: 'c', role: 'CASHIER' }, 'me'), { isSelf: false, canEdit: true, canChangePin: true, canRemove: true })
})

test('PINs are exactly four digits and typing keeps digits only', () => {
  assert.equal(isValidStaffPin('0123'), true)
  for (const bad of ['123', '12345', '12a4', '']) assert.equal(isValidStaffPin(bad), false, bad)
  assert.equal(sanitizeStaffPin('1a2-3 4 5'), '1234')
})

test('names and tones', () => {
  assert.equal(fullName({ name: 'Ana', lastName: '' }), 'Ana')
  assert.equal(fullName({ name: 'Ana', lastName: 'López' }), 'Ana López')
  assert.equal(roleTone('ADMIN'), 'info')
  assert.equal(roleTone('CASHIER'), 'neutral')
})
