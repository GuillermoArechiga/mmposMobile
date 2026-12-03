# mmPos Mobile

Expo app for mmPos with four modes on one install: **manage my business** (the web admin on a phone: sign
in with phone/email + password, data from the cloud, same menu and screens as mmPosWeb), and the LAN
secondaries **handheld order taker / mobile till**, **kitchen display** and **second display**, which pair
with the location's main POS. Only a future "main" mode would be offline-first.

- Plan: [docs/mobile-plan.md](docs/mobile-plan.md)
- Decisions: [docs/decisions.md](docs/decisions.md)
- Releasing to the App Store: [docs/launch-runbook.md](docs/launch-runbook.md) and [docs/app-store.md](docs/app-store.md)
- What the app asks the main device: [docs/lan-api.md](docs/lan-api.md)
- Working rules: [CLAUDE.md](CLAUDE.md)

## Develop
```sh
npm install          # also points git hooks at .githooks
npm start            # Expo dev server
npm run check        # tokens, typecheck, lint, tests (pre-commit runs this on dev)
npm run tokens       # regenerate native tokens after refreshing design/ from mmPosWeb
```
Work on `dev`. `main` only receives merges.
