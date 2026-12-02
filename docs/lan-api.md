# LAN API (handheld, kitchen, second display)

> **Manager ("manage my business") does not use the LAN** (D18): it is the web admin on a phone, with cloud login
> and the same GraphQL API as mmPosWeb. This page is only for the modes that pair with a main POS on the local
> network (D17). The handheld (mobile POS) is **local only**: no cloud login, every read and write goes to the main.

The main POS (Electron, `mmPosApp/src/main/lib/localNetworkServer.js`) is the source of truth for those modes.
Contract in code: `src/shared/lan/*`.

## Finding the main
The desktop finds the main by listening for its UDP broadcast (port 45679). A phone cannot rely on that: iOS only
delivers broadcasts to apps with an Apple-approved multicast entitlement, and Android needs a native UDP module. So
the phone asks instead (`src/shared/lan/discovery.ts`, `useDiscoverMains`): on Wi-Fi/Ethernet it probes `GET /health`
on every other address of its own /24 (port 45678, 800 ms each, 64 at a time, a few seconds in total), asking the main
it used last time first, and lists whatever answers as `role: "main_server"`. One result fills the address by itself,
several are listed to pick from; an empty first pass is repeated once (iOS may still be showing its local-network
prompt). There is no typed-address field: the QR code is the way in for a main on another subnet (only the phone's
/24 is scanned), because it carries the main's addresses and the PIN. No change on the main is needed.

## Linking
1. On the main: Settings → Link devices → generate a PIN; the admin picks what it grants (terminal, **handheld**,
   manager, **kitchen** on a restaurant POS). The phone cannot pick the role. The phone finds the main by itself (above), the person enters the PIN,
   or scans the QR the main shows: `{"t":"mmpos-pair","v":1,"urls":[...],"pin":"123456"}`.
2. Phone: `GET {url}/health` → `{ok, role:"main_server", deviceName, posType:"RESTAURANT"|"RETAIL", apiVersion}`
   (the handheld needs `apiVersion >= 2`, the kitchen display `>= 3`), then
   `POST {url}/pair {pin, deviceId, deviceName, client:"mobile", wants:"handheld"|"kitchen"}` → `{ok, token}`; a PIN made
   for a till or display (role `terminal`) is refused with `403 {error:"PIN_FOR_COMPUTER"}`, and one made for another
   kind than `wants` with `403 {error:"PIN_WRONG_KIND"}`; both stay valid for the right device.
3. The token lives in `expo-secure-store`; the address and names in local settings. Default port `45678`.
4. Unlink on the phone: `POST /unpair` (best effort) + wipe. Unlink on the main: the next call returns `401`.

## Calls
`POST {url}/rpc` with headers `x-local-token` (and `x-staff-session` once a staff member unlocked) and body
`{channel, args, undefinedIndexes}`; answer `{ok:true, result}` or `{ok:false, error}`.
`401` → `UNLINKED`, `403` → `FORBIDDEN`, `409` → `MAIN_SUPERSEDED`, `423` → `STAFF_LOCKED` (show the PIN pad),
handler error → `VALIDATION` (carries the main's message), answer failing its zod schema → `CONTRACT`.

## Handheld staff sessions (D19)
- `staff:unlock [{pin}]` → `{ok:true, result:{session, user:{id,name,lastName,role,locationId}, idleMs}}` or
  `{ok:false, error: INVALID_PIN | PIN_LOCKED | ROLE_NOT_ALLOWED}`.
- `staff:lock` ends the session. Idle sessions expire on the main after `idleMs`.
- Without a session only `station:getContext` and `device:getSelf` work. The main overwrites who is acting and the
  location on every write, and never returns credentials.
- Allowed channels: `HANDHELD_*` in `mmPosApp/src/main/lib/stationChannels.js`.

## Live state
- `GET /display/pos-state` (token) → `{orders:[{id,tableId,status,subtotal,tax,total,discount,tableName,itemCount,...}],
  shift}` for the main's location: the tables screen and held sales.
- `ws://{main}/ws` with headers `x-local-token` and `x-display-type: pos` pushes `{type:"refetch"}` on order or shift
  changes.

## Kitchen display (D21)
- Role `kitchen` (PIN made for it): it can call **no** `/rpc` channel; it only reads the board and the live channel.
- `GET /display/kitchen` (token) → `{ok, orders:[{id,tableId,status,notes,createdAt,updatedAt,tableName,
  items:[{id,quantity,name,variationName,modifiers:[{action,name}]}]}], timestamp}`: the location's orders in
  `PENDING` or `IN_PROGRESS`, oldest first.
- `ws://{main}/ws` with `x-display-type: kitchen` pushes `{type:"refetch"}` when the board changes. The phone also
  polls every 5 s as a fallback, like the desktop's kitchen display.
