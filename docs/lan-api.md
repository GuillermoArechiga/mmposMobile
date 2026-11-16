# LAN API: what the mobile app asks the main device

The main POS (Electron app, `mmPosApp/src/main/lib/localNetworkServer.js`) is the source of truth.
The phone never talks to the cloud. Contract in code: `src/shared/lan/*`, per-feature
`schemas.ts`, fixtures in `src/features/contracts.test.ts`.

## Linking
1. On the main: Settings → Device → generate a PIN, choosing **Manager** (role is fixed by the PIN,
   the phone cannot pick it). The PIN is single-use and short-lived.
2. Phone: `GET {url}/health` (must answer `role: "main_server"`; shows the main's name), then
   `POST {url}/pair {pin, deviceId, deviceName}` → `{ok, token}`.
3. `token` is stored in `expo-secure-store` (`WHEN_UNLOCKED_THIS_DEVICE_ONLY`), the address and names
   in local settings. Default port `45678`.
4. Unlink on the phone: `POST /unpair` (best effort) + wipe. Unlink on the main: the next call returns
   `401`, the phone shows "this device was unlinked".

## Calls
`POST {url}/rpc` with header `x-local-token` and body `{channel, args, undefinedIndexes}`
(`undefined` arguments travel as `null` + their index, like the POS's own station client).
Answer `{ok:true, result}` or `{ok:false, error}`.

| Status | Meaning | App error |
|---|---|---|
| 401 | token unknown (unlinked on the main) | `UNLINKED` (+ back to the link screen) |
| 403 | role may not call this channel | `FORBIDDEN` |
| 409 | this main was replaced for the location | `MAIN_SUPERSEDED` |
| `ok:false` | the handler threw | `VALIDATION` (carries the main's message) |
| timeout / no connection | | `TIMEOUT` / `NETWORK` |
| answer fails its zod schema | app and main versions differ | `CONTRACT` |

## Manager channels (allowlist: `MANAGER_READ_CHANNELS` / `MANAGER_WRITE_CHANNELS` in `stationChannels.js`)
The manager role is the web admin's reach over the LAN. Every answer is stripped of credential fields
(`passwordHash`, `pinHash`, `rfidCode`, `twoFactorSecret`, tokens). Every write runs as **the user signed in on
the main**: the phone cannot name the actor, and writes are logged on the main (`[manager] <device> → <channel>`).

| Area | Reads | Writes |
|---|---|---|
| Business | `station:getContext`, `business:getById`, `paymentMethod:getAll` | `business:update` (name, address, language, currency), `paymentMethod:update` |
| Locations | `location:getAll` | `location:createLocal`, `location:updateLocal`, `location:toggle` |
| Overview / Reports | `report:getSummary`, `report:getOrders`, `report:getProducts` | none |
| Orders | `order:getById`, `order:getAuditLogs` | none (no selling, no payments) |
| Shifts / cash | `shift:getHistory`, `shift:getActive`, `print:getShiftClosePayload`, `shiftExpense:list` | `shiftExpense:add`, `shiftExpense:remove` (open shifts only) |
| Products | `item:getPage`, `item:getById`, `item:listModifiers`, `item:getCostHistory` | `item:create`, `item:update`, `item:delete` (sync fields stripped) |
| Categories | `category:getAll` | `category:create`, `category:update`, `category:toggle`, `category:delete` |
| Stock | `inventory:getStock`, `inventory:listMovements`, `inventory:getLowStock` | `inventory:adjust`, `inventory:initStock`, `inventory:updateThresholds` |
| Floor | `table:getAll`, `table:getAreas`, `area:getAll` | none yet |
| Team | `user:getAll`, `user:getById` | `user:updateLocal` (profile, role, location, on/off), `user:setPin`, `user:clearPin`, `user:softDelete` |

Team rules (enforced on the main, not just hidden in the app): only admins hold login credentials (email +
password); every other role, Manager included, is PIN-only staff. A phone can therefore never grant ADMIN or
SUPER_ADMIN, never edit, delete or change the PIN of an admin account, never edit the account signed in on the
main, and never create accounts or change passwords.

`preset` is one of `today`, `yesterday`, `7d`, `thisMonth`, `lastMonth`, `year`. Stock adjustments are movements:
restock is positive `RESTOCK`, waste negative `WASTE`, "correct to count" an `ADJUSTMENT` of the difference. The
main enforces the sign rules; stock may go below zero (never clamped).

## Web admin features the main cannot serve (cloud only)
Business expenses and break-even (web `expense`), integrations (Facturama / Mexico, delivery platforms),
subscription and billing, profile / password change, super-admin screens. They live only in the cloud API, so a
LAN-only phone cannot reach them until the main proxies them or the phone also signs in to the cloud.

## Not built yet (D17 TBD)
A per-session staff PIN checked by the main for each manager session. Today the pairing PIN grants the
manager role to the whole phone; revoke it from Settings → Linked terminals on the main.
