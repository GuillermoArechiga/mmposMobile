# Launch runbook: from today to "in review"

For the first release of mmPOS on iPhone and iPad. It follows FireSure's runbook. **Owner** marks what needs a
login or a decision. Texts and answers for App Store Connect are in `docs/app-store.md`.

## 1. Put the other pieces in production first (Owner decides when)

The app needs them; without them the review will fail.

1. **Backend** (`mmPosBackend`, `dev` to `main`): the widget (`createWidgetToken`), account deletion
   (`deleteMyAccount`), kitchen roles and one-main-per-location. Back up the database and deploy outside business hours.
2. **Website** (`mmPosWeb`): the Privacy, Terms and Support pages. Open `https://mmpos.cc/privacy`,
   `/terms` and `/support` in a private window.
3. **Desktop program** (`mmPosApp`): phones can only link to a main computer with the new release. Test the update
   on a spare computer before the shops get it.
4. Check that `support@novacoders.cc` receives mail.

## 2. Expo (done 2026-12-02)

The project is [novacodersdevs/mmpos-mobile](https://expo.dev/accounts/novacodersdevs/projects/mmpos-mobile); its id is
in `app.json`. `eas init` could not write it there itself (`val.hasOwnProperty is not a function`, after the widget
plugin's warning about a missing team id), so it was added by hand.

## 3. Apple, once (Owner)

The first upload (step 4) creates the app in App Store Connect from `submit.production.ios` in `eas.json` (name
**mmPOS**, SKU `mmpos-ios`, Spanish (Mexico), bundle ID `cc.mmpos.mobile`). Afterwards, copy the numeric **Apple ID**
from **App Information** into `eas.json` as `submit.production.ios.ascAppId`: the automatic releases and
`metadata:push --non-interactive` need it.

## 4. First build and upload (Owner runs it; it asks for the Apple ID and the two-factor code)

Store builds come from `main` (merge `dev` into it first). EAS uploads the folder as it is, so keep it clean.

```bash
git switch main && git pull --ff-only
git status                                   # must be clean
npx eas-cli build --platform ios --profile production
npx eas-cli submit --platform ios --profile production --latest
git status                                   # EAS may have edited app.json or eas.json: review before keeping
git switch dev
```

Say **yes** to creating the distribution certificate and the profiles (app and widget). Say **no** to push
notifications. This repository is public: do not commit a team id or any key EAS writes.

## 5. TestFlight, on a real iPhone and a real iPad (Owner)

- [ ] Sign in with the demo account. Dashboard, reports, products, inventory, orders, users.
- [ ] The widget appears, shows today's sales, and its button refreshes it. Signing out empties it.
- [ ] Link to a main computer by QR and by PIN: mobile till, quick inventory, kitchen, second display.
- [ ] Refuse the camera and local network permissions: the app explains and does not break.
- [ ] Privacy, Terms and Support open from the first screen, the sign-in screen and Settings.
- [ ] Delete a throwaway administrator's account; try the only administrator and see the support path.
- [ ] iPad in portrait and landscape: nothing cut off or unreachable.

This is a new app id: on your own iPhone it installs beside the old test app (`com.mmpos.mobile`). Delete the old
one, then sign in and link again.

## 6. App Store page (Owner, from `docs/app-store.md`)

1. Create the demo business and its two administrators in production.
2. `npx eas-cli metadata:push --profile production` (name, texts, URLs, categories, manual release).
3. By hand: Pricing and Availability (Free; Mexico and United States), App Privacy, Age Rating, screenshots for
   iPhone 6.9-inch and iPad 13-inch, App Review information, and choose the TestFlight build.
4. **Add for Review**, **Submit**. Release stays manual: press it after approval.

## 7. Later releases

`.eas/workflows/deploy-ios.yml` builds and uploads on every push to `main`. It starts only after the GitHub
repository is linked on expo.dev (the project, **Settings, GitHub**); link it after step 4 has worked. To skip a
push, put `[eas skip]` in the commit message. Raise `version` in `app.json` for each new store version. Each build
uses one iOS build of the Expo plan.
