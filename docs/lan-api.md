# LAN API (handheld, quick inventory, kitchen, second display)

> **Manager ("manage my business") does not use the LAN** (D18): it is the web admin on a phone, with cloud login
> and the same GraphQL API as mmPosWeb. This page is only for the modes that pair with a main POS on the local
> network (D17). The handheld (mobile POS) is **local only**: no cloud login, every read and write goes to the main.

The main POS (Electron, `mmPosApp/src/main/lib/localNetworkServer.js`) is the source of truth for those modes.
Contract in code: `src/shared/lan/*`. An iPhone or iPad can be that main too, running the same server code (D36).

## Finding the main
The desktop finds the main by listening for its UDP broadcast (port 45679) and, because a phone or tablet main cannot
send one, by also probing its /24 as described below (`mmPosApp lib/lanScan.js`); an address can be typed too. A phone cannot rely on that: iOS only
delivers broadcasts to apps with an Apple-approved multicast entitlement, and Android needs a native UDP module. So
the phone asks instead (`src/shared/lan/discovery.ts`, `useDiscoverMains`): on Wi-Fi/Ethernet it probes `GET /health`
on every other address of its own /24 (port 45678, 800 ms each, 64 at a time, a few seconds in total), asking the main
it used last time first, and lists whatever answers as `role: "main_server"`. One result fills the address by itself,
several are listed to pick from; an empty first pass is repeated once (iOS may still be showing its local-network
prompt). There is no typed-address field: the QR code is the way in for a main on another subnet (only the phone's
/24 is scanned), because it carries the main's addresses and the PIN. No change on the main is needed.

## Linking
1. On the main: Settings → Link devices → generate a PIN for a **computer** or a **phone or tablet** (PIN kind
   `mobile`). A phone-or-tablet PIN gives the phone the role it sends as `wants` (handheld, inventory, kitchen or display; never
   manager or terminal), see D24. The phone finds the main by itself (above), the person enters the PIN,
   or scans the QR the main shows: `{"t":"mmpos-pair","v":1,"urls":[...],"pin":"123456"}`.
2. Phone: `GET {url}/health` → `{ok, role:"main_server", deviceName, posType:"RESTAURANT"|"RETAIL", apiVersion}`
   (the handheld needs `apiVersion >= 2`, the kitchen display `>= 3`, the secondary display `>= 4`, quick inventory `>= 7`), then
   `POST {url}/pair {pin, deviceId, deviceName, client:"mobile", wants:"handheld"|"inventory"|"kitchen"|"display"}` → `{ok, token}`; a PIN made
   for a computer (kind `terminal`) is refused with `403 {error:"PIN_FOR_COMPUTER"}`, and one made for another
   kind than `wants` with `403 {error:"PIN_WRONG_KIND"}`; both stay valid for the right device.
3. The token lives in `expo-secure-store`; the address and names in local settings. Default port `45678`.
   While linked, the phone sends `x-local-token` with `/health` (every 10 s): the main counts it as connected even on a
   screen that reads nothing else. Searching for a main sends no token.
4. **The main's IP changed:** when requests stop reaching it, the device looks for mains on its network and asks each
   `POST {url}/locate {id: sha256(token), nonce}` → `{ok, proof: sha256(token|nonce|<main's address>)}`. It moves only
   to an address whose proof matches; the token itself is never sent to find out.
5. Unlink on the phone: `POST /unpair` (best effort) + wipe. Unlink on the main: the next call returns `401`.

## Calls
`POST {url}/rpc` with headers `x-local-token` (and `x-staff-session` once a staff member unlocked) and body
`{channel, args, undefinedIndexes}`; answer `{ok:true, result}` or `{ok:false, error}`.
`401` → `UNLINKED` (from our own main only, by its `deviceId`; from another one at that address it is `NETWORK`, D43), `403` → `FORBIDDEN`, `409` → `MAIN_SUPERSEDED`, `423` → `STAFF_LOCKED` (show the PIN pad),
handler error → `VALIDATION` (carries the main's message), answer failing its zod schema → `CONTRACT`.

## Handheld staff sessions (D19)
- `staff:unlock [{pin}]` → `{ok:true, result:{session, user:{id,name,lastName,role,locationId}, idleMs}}` or
  `{ok:false, error: INVALID_PIN | PIN_LOCKED | ROLE_NOT_ALLOWED | PIN_IS_DEFAULT}`.
- After `PIN_IS_DEFAULT` (D37), without a session: `staff:defaultPinPeople` → `[{id, name, role}]`, and
  `staff:replaceDefaultPin [{userId, pin}]` → what `staff:unlock` answers, or `PIN_NOT_ALLOWED`, `pinAlreadyAssigned`,
  `INVALID_PIN` (that person does not have the default one), `PIN_LOCKED`.
- `staff:lock` ends the session. Idle sessions expire on the main after `idleMs`.
- Without a session only `station:getContext` and `device:getSelf` work. The main overwrites who is acting and the
  location on every write, and never returns credentials.
- Allowed channels: `HANDHELD_*` in `mmPosApp/src/main/lib/stationChannels.js`.

## Quick inventory (D29)
- Version 7, role `inventory`. Staff sessions work as on the handheld (`staff:unlock`, `staff:lock`, `423`), but only
  `ADMIN`, `SUPER_ADMIN` and `MANAGER` unlock it.
- `item:searchMenu [{search}]` → the main's products at its location (at most 50), with `variations`, `recipes`,
  `trackInventory` and `categoryName`.
- `inventory:getStockForItem [{itemId, variationId}]` → the stock row `{quantity, ...}`, or null when not tracked.
- `inventory:quickSave [{itemId, variationId, mode:"add"|"set", quantity, cost, reason}]` → `{changed, quantity}`.
  "add" restocks `quantity`; "set" is a count: the main works out the difference from its stock at that moment.
  `cost` (or null) is saved with its history. Movements only; combos and the wrong side of single/variation are
  refused. The main fixes the location and who did it. Nothing else is callable
  (`INVENTORY_*` in `stationChannels.js`).

## Product photos (D38)
- Version 8. `item:getAll` and `item:findByCode` carry `photoId` on products, variations and extras; an older main sends
  none and is asked for no photo.
- `GET /photos/<photoId>/thumb.webp` (or `full.webp`) with `x-local-token` → the picture, or `404` while the main does
  not have it (asked again a minute later). Kept in memory only.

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

## Changing mode without linking again (D27)
- Version 6. `POST /role` (token) `{wants:"handheld"|"inventory"|"kitchen"|"display"}` → `{ok, role}`. Only a device that has one
  of those roles can ask, and only for one of them (`403` otherwise: never manager or terminal). The token stays; a
  staff session ends, the wrong-PIN count does not reset. `404`: the main is older.

## Secondary display (D22)
- Role `display` (PIN made for it): like the kitchen role it can call **no** `/rpc` channel; it reads `/display/*` and
  the live channel only.
- `GET /display/customer` (token) → `{ok, snapshot, timestamp}` where `snapshot` is what the customer-facing screen
  shows now, or `null` before the first sale: `{state:"idle"|"cart"|"paying"|"paid", businessName, currency, locale,
  lines:[{id,name,variationName,quantity,soldByWeight,total}], subtotal, discount, tax, total, remaining, received,
  change}` (the cashier window's `customerDisplaySnapshot.js`). It reflects the main POS's own cashier window.
- `ws://{main}/ws` with `x-display-type: customer` pushes `{type:"refetch"}` whenever the snapshot changes (the phone
  also polls every 3 s). The POS summary screen reads `GET /display/pos-state` and the `pos` channel (D19).

## Kitchen stations and taking an order (D23)
- Version 5. The main may split its kitchen into **stations** (Cocina 1, Cocina 2, Barra…): each product category is
  prepared at one, and the categories nobody claimed go to the default station. No stations = one kitchen. Stations
  are local to the main (Settings → Kitchens), not synced.
- `GET /kitchen/stations` (token) → `{ok, stations:[{id,name,isDefault}]}`. A display with stations chooses one, or
  the whole kitchen, and remembers it on the device.
- `GET /display/kitchen?station=<id>` → the board of that station only: each order's lines are only the station's, and
  an order with nothing for it is left out. Without `station` it is the whole kitchen. Each order carries
  `assignedTo: {id,name,role,assignedAt} | null` (who is preparing it). A station shows its own cook, else whoever took
  the order for the whole kitchen; the whole kitchen shows that one, else any station's.
- The board's `status` is the kitchen's stage, not the order's: `PENDING` while `assignedTo` is null, `IN_PROGRESS`
  while a cook has it.
- Line modifiers use the main's actions: `NO` (taken out → "✕"), `EXTRA`, `NORMAL`.
- `POST /kitchen/assign` and `POST /kitchen/release` with `{orderId, stationId|null, pin}`: only a **kitchen** device
  may ask (`403` otherwise). The PIN identifies the cook and only **CHEF** and **KITCHEN_HELPER** users are accepted;
  the same lockout as the handheld (5 wrong PINs lock the pad for 60 s). Answer `200`
  `{ok:true, assignedTo}` or `{ok:false, error, assignedTo?}` with `INVALID_PIN`, `PIN_LOCKED`, `ROLE_NOT_ALLOWED`,
  `ORDER_NOT_IN_KITCHEN`, `ALREADY_ASSIGNED` (someone else has it; a chef can take it over) or `NOT_YOURS` (only its
  cook or a chef can release it). Both push `{type:"refetch"}` to every kitchen display.
