# Phone tests

These start the real iPhone app on a simulator and use it like a person: sign in, make it the main till, open a shift,
sell, lose the internet, close the shift. They then check what reached the server and what the printers got.

```sh
npm run test:e2e              # everything
npm run test:e2e -- retail    # only the files with that in their name
E2E_SKIP_BUILD=1 npm run test:e2e -- retail   # the app as it was built last time
```

`E2E_GREP="price check"` runs only the stories whose title has that. They run one after another, and a story takes one to three minutes. The first run also compiles the app for the
simulator, which takes several minutes; later ones only put today's code in it.

## What they need

- Xcode with an iOS simulator called "iPhone 18 Pro" (`E2E_DEVICE` for another name).
- The native project: `EXPO_PUBLIC_MAIN_POS=1 npx expo prebuild --platform ios`.
- Maestro and a Java: `brew install maestro openjdk@21`. Maestro only installs its driver on the simulator and keeps it
  open: the steps talk to that driver directly.
- `mmPosApp` and `mmPosBackend` next to this folder, installed, and Docker running with the local Postgres. The test
  server, its sample data and the pretend printers are the ones of the desktop's tests (`mmPosApp/e2e/support`).
  `E2E_DESKTOP_DIR` when it lives elsewhere.

## What they never touch

- **Your data:** every run makes a database called `mmpos_e2e` and drops it at the end.
- **Your development server:** the tests use ports 4198 and 4200. For the same reason, do not run them at the same time
  as the desktop's.
- **Your iPhone.** But on the simulator, mmPOS and the saved passwords are removed before every story.

## When one fails

Its folder in `e2e/.results` has `screen.png` and `screen.txt` (what was on screen). The server's log is in
`mmPosApp/e2e/.tmp/backend.log`.

## Writing one

`support/fixtures.mjs` has `test(name, options, story)`: a business of its own, and a phone that is already the main till
(or `start: 'fresh'`). `support/phone.mjs` has the steps, by what the screen says: `tap`, `find`, `fill`, `see`, `gone`.
`await phone.texts()` lists all there is on screen.

## What is covered

| Area              | File               | What is checked                                                                                     |
| ----------------- | ------------------ | --------------------------------------------------------------------------------------------------- |
| First use         | `1-setup`          | wrong password, main till, every page opens, choosing a PIN                                         |
| Store             | `2-retail`         | cash, card, mixed, hold, cancel, unknown code, price check                                          |
| Products sold     | `3-products`       | sizes, extras, by weight, open price, combos, stock below zero                                      |
| Shift             | `4-shift`          | an open sale stops it, expenses, difference, printed report                                         |
| Tables            | `5-restaurant`     | kitchen, a printer that fails, bill, split three ways, discount                                     |
| No internet       | `6-offline`        | sells and sends once; changes on both sides                                                         |
| Administration    | `7-admin`          | products, stock count, a new cashier, reports with extras                                           |
| Linked            | `8-linked`         | a phone in each mode next to a desktop till, and a computer next to a phone                         |
| Owner             | `9-manager`        | sign out with a shift open, every page, two locations, staff                                        |
| Settings          | `10-settings`      | every page: taxes, payments, tables, printers, roles, PINs, this device, locations                  |
| Kitchen           | `11-kitchen`       | stations with their own printer, order tracking on and off                                          |
| Kitchen screen    | `12-linked-kitchen`| wrong PIN, product by product, back a step, canceled order, unlinked                                |
| History           | `13-history`       | reports, canceled sales, stock alerts, goods received, the owner's other pages                      |
| Linked, more      | `14-linked-modes`  | a waiter's phone, staff summary, inventory edge cases, the main goes away during a sale             |
| Recovery          | `15-recovery`      | forgotten PIN, language                                                                             |

## Only on a real phone

A simulator cannot prove these. Check them by hand on a real iPhone before a release:

1. **Face ID or fingerprint** gives a new PIN, and a face that is not saved is refused.
2. **Camera:** a product barcode is read when selling, in a price check and in Quick inventory.
3. **Pairing QR:** the code of a computer's "Link devices" page links the phone without typing the PIN.
4. **Permissions:** the first time, the phone asks for the local network and the camera. If denied, the app says what to do.
5. **Changing networks:** a linked phone moves from Wi-Fi to mobile data and back, and reconnects by itself.
6. **Locked screen:** a linked phone, and a phone that is the main till, are locked for a few minutes and go on after.
7. **Real printer:** a network printer prints a ticket sent by the phone, with accents and the logo.
8. **Update:** a new version is installed over the old one, with a shift open and a sale not sent, and nothing is lost.
9. **Sound and vibration** of a delivery order.
10. **An Android phone** and a tablet: the whole first-use, sale and link flows.
