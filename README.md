# mmPos Mobile

Expo app for mmPos with four modes on one install: **manage my business** (manager),
**handheld order taker / mobile till**, **kitchen display** and **second display**. All four are
*secondary* devices: they pair with the location's main POS over the local network (no cloud login,
no local business database). Only a future "main" mode would be offline-first.
Manager is built; the other three are on the plan.

- Plan: [docs/mobile-plan.md](docs/mobile-plan.md)
- Decisions: [docs/decisions.md](docs/decisions.md)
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
