import { PASSWORD, cloud, eventually, openSetting, test, unlock } from '../support/fixtures.mjs'

test('the administrator forgot the PIN: the account’s password gives a new one, never without it; and the language changes everywhere', {}, async ({ phone, shop }) => {
  const forgot = async () => {
    await phone.tap('Lock terminal')
    await phone.see('Enter your PIN', 30_000)
    await phone.tap('Forgot PIN? Log out')
    await phone.see('I forgot my administrator PIN')
  }
  await forgot()
  await phone.fill('Admin password', 'not-the-password')
  await phone.tap('Confirm', { button: true })
  await phone.see('Wrong password.', 20_000)
  await phone.fill('Admin password', PASSWORD)
  await phone.tap('Confirm', { button: true })
  await phone.keys('8642')
  await phone.see('Type it again')
  await phone.keys('8642')
  await phone.see('No open shift', 30_000)
  await phone.tap('Lock terminal')
  await unlock(phone, '8642')

  await openSetting(phone, 'Business Info')
  await phone.findAndTap('Language', { button: true })
  await phone.tap('Español')
  await phone.see('Nombre del negocio', 30_000)
  await eventually(async () => (await cloud.business.findUnique({ where: { id: shop.businessId } })).language === 'es')
  await phone.findAndTap('Idioma', { button: true })
  await phone.tap('English')
  await phone.see('Business Name', 30_000)
})
