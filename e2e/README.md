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
