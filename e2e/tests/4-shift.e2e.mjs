import assert from 'node:assert/strict'
import { addPrinter, cloud, eventually, goTo, openShift, payCash, pick, saleDone, test } from '../support/fixtures.mjs'

test('closing a shift: an open sale stops it, expenses count, it tells what is missing, and the report prints', {}, async ({ phone, shop, printer }) => {
  await addPrinter(phone, printer.port)
  await goTo(phone, 'Dashboard')
  await openShift(phone, 500)
  await pick(phone, 'Burger')
  await phone.tap('Charge $120.00')
  await payCash(phone)
  await saleDone(phone)
  await pick(phone, 'Water')
  await phone.tap('Charge $15.50')
  await phone.tap('Card')
  await saleDone(phone)
  await pick(phone, 'Cola')
  await phone.tap('Hold')
  await saleDone(phone)

  await goTo(phone, 'Shifts')
  await phone.find('$120.00')
  await phone.find('$135.50')
  await phone.find('Finish or cancel 1 pending order before closing the shift.', { direction: -1 })
  assert.equal((await phone.see('Close shift')).enabled, false)

  await goTo(phone, 'Point of Sale')
  await phone.tap('Held sales, 1')
  await phone.tap(/\$25\.00/)
  await phone.tap('Cancel order')
  await phone.fill(/^Reason for cancellation/, 'They did not come back')
  await phone.findAndTap('Confirm cancellation')
  await saleDone(phone)

  await goTo(phone, 'Shifts')
  await phone.findAndTap('Add expense')
  await phone.fill('Amount', '80')
  await phone.fill('Expense note', 'Ice')
  await phone.findAndTap('Add expense', { button: true, index: -1 })
  await phone.find(/Total expenses/)
  await phone.findAndTap('Done')

  // 500 at the start + 120 in cash − 80 spent = 540 should be in the drawer; 530 is there.
  await phone.findAndTap('Close shift', { direction: -1 })
  await phone.fill(/^1\. Cash counted/, '530')
  await phone.find('$540.00')
  await phone.find('Short')
  await phone.findAndTap('Close shift', { button: true, index: -1 })
  await phone.see('Print shift report?', 30_000)
  await phone.tap('Print report')
  await phone.see('No active shift')
  const report = await eventually(() => printer.tickets.at(-1), { message: 'the shift report did not print' })
  for (const amount of ['500.00', '80.00', '540.00', '530.00']) assert.ok(report.includes(amount), `${amount} is not in the report:\n${report}`)

  const shift = await eventually(async () => {
    const found = await cloud.shift.findFirst({ where: { businessId: shop.businessId }, include: { cashSession: true, expenses: true } })
    return found?.status === 'CLOSED' && found.cashSession?.closingCash && found
  })
  const { openingCash, closingCash, expectedCash, difference } = shift.cashSession
  assert.deepEqual([openingCash, closingCash, expectedCash, difference].map(Number), [500, 530, 540, -10])
  assert.deepEqual(shift.expenses.map((e) => [Number(e.amount), e.note]), [[80, 'Ice']])

  await phone.tap('History')
  await phone.tap(/^Closed, Ana Admin, Short \$10\.00/)
  await phone.find(/\$530\.00/)
})
