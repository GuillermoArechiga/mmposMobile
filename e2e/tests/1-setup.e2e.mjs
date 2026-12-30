import assert from 'node:assert/strict'
import { ADMIN_PIN, DEFAULT_PIN, cloud, eventually, goTo, signIn, test, unlock } from '../support/fixtures.mjs'

test('a new phone: a wrong password is refused, the right one makes it the main till, and it stays so after closing the app', { start: 'fresh' }, async ({ phone, shop }) => {
  await phone.tap('Main POS')
  await signIn(phone, { email: shop.admin.email, password: 'not-the-password' })
  await phone.see('Incorrect phone, email or password')
  await phone.fill('Password', 'e2e-password')
  await phone.tap('Sign In')
  await phone.see(/^Which location is this/, 30_000)
  await phone.see('Downtown')
  await phone.tap('Store')
  await phone.tap('Use as main')

  await phone.see('Enter your PIN', 60_000)
  await phone.keys('9999')
  await phone.see('Wrong PIN.')
  await phone.keys(ADMIN_PIN)
  await phone.see('No open shift')
  await eventually(() => cloud.device.findFirst({ where: { businessId: shop.businessId } }), { message: 'the server does not know this main till' })

  await phone.close()
  await phone.open()
  await unlock(phone)
  await phone.see('No open shift')

  await phone.tap('Lock terminal')
  await phone.see('Enter your PIN')
})

test('every page of the main till opens', { menu: 'full' }, async ({ phone }) => {
  const pages = [
    ['Shifts', 'No active shift'],
    ['Products', /^Cola, /],
    ['Inventory', /^Cola/],
    ['Reports', /Sales|Overview/],
    ['Dashboard', 'No open shift']
  ]
  for (const [page, proof] of pages) {
    await goTo(phone, page)
    await phone.find(proof)
    assert.equal(await phone.has(/went wrong|could not|couldn’t/i), false, page)
  }
})

test('an administrator who never chose a PIN has to choose one first', { start: 'fresh' }, async ({ phone, shop }) => {
  await cloud.user.update({ where: { id: shop.admin.id }, data: { pinHash: null } })
  await phone.tap('Main POS')
  await signIn(phone, { email: shop.admin.email })
  await phone.see(/^Which location is this/, 30_000)
  await phone.tap('Store')
  await phone.tap('Use as main')
  await phone.see('Enter your PIN', 60_000)
  await phone.keys(DEFAULT_PIN)
  await phone.see('Create your own PIN')
  await phone.keys('1357')
  await phone.see('Type it again')
  await phone.keys('1357')
  await phone.see('No open shift')
  await phone.tap('Lock terminal')
  await unlock(phone, '1357')
  await phone.see('No open shift')
})
