# LAN API (handheld, kitchen, second display)

> **Manager ("manage my business") no longer uses the LAN** (D18): it is the web admin on a phone, with cloud login
> and the same GraphQL API as mmPosWeb (`src/shared/api/gql.ts`, one `services/*.ts` + `schemas.ts` per feature).
> This page is only for the modes that pair with a main POS over the local network (D17).

The main POS (Electron, `mmPosApp/src/main/lib/localNetworkServer.js`) is the source of truth for those modes.
Contract in code: `src/shared/lan/*`.

## Linking
1. On the main: Settings → Device → generate a PIN (the role is fixed by the PIN, the phone cannot pick it).
2. Phone: `GET {url}/health` (must answer `role: "main_server"`), then `POST {url}/pair {pin, deviceId, deviceName}` → `{ok, token}`.
3. The token lives in `expo-secure-store`; the address and names in local settings. Default port `45678`.
4. Unlink on the phone: `POST /unpair` (best effort) + wipe. Unlink on the main: the next call returns `401`.

## Calls
`POST {url}/rpc` with header `x-local-token` and body `{channel, args, undefinedIndexes}`; answer `{ok:true, result}` or
`{ok:false, error}`. `401` → `UNLINKED`, `403` → `FORBIDDEN`, `409` → `MAIN_SUPERSEDED`, handler error → `VALIDATION`,
answer failing its zod schema → `CONTRACT`.

The channels each mode may call are the allowlists in `stationChannels.js` (terminal role). The manager role added
there for the earlier LAN manager is not used by the app any more.
