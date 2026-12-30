# Decisions

Format: **D# Title**, then the decision, why, and its status. `TBD(owner, date)` marks an open
decision that is running on a safe default until the owner decides.

**D1 Expo SDK 58** (latest stable at scaffold, 2026-11-16). FireSure is on SDK 54. A new app
starts on the current SDK. Accepted.

**D2 Routes in `src/app/`, features in `src/features/`.** SDK 58 Expo Router reserves
`src/app` for routes. The web keeps features in `src/app/<feature>`, so mobile uses the same
feature names and inner layout (`pages/components/store`) under `src/features`, plus FireSure's
`data/` and `domain/` layers. Accepted.

**D3 TypeScript strict.** mmPosWeb is JavaScript, but the standards require strict typing at
boundaries (FE principle 2). This deviates from the web on purpose. Accepted.

**D4 State: zustand per feature plus repositories, no TanStack Query.** Offline-first data comes
from SQLite through repositories. Admin reports use a small `useRemote` hook with SQLite
snapshots. This matches FireSure. It deviates from the FE pack's "server data → TanStack Query"
default because native is outside that profile. Revisit if online-only screens grow. Accepted.

**D5 Tests: `node --test` for pure logic and guard tests** (tokens, contrast, layering, i18n
parity), as in FireSure. React Native rendering tests are not part of the default suite. Accepted.

**D6 Dark theme only.** The POS and the web ship dark. The design system's light theme is
"proposed". Revisit when mmPosWeb/design marks light as shipped. Accepted.

**D7 One app, four modes** (admin, handheld, kitchen, display), chosen at setup and changeable
by an admin. Accepted.

**D8 LAN modes hold no business data.** The main Electron POS is the only place data is
stored, exactly like the cashier station. Handheld drafts are the only local queue. Accepted.

**D9 Platforms.** Default: admin on Android and iOS; handheld and displays Android-first
(cheap devices, kiosk mode). TBD(owner: Guillermo, 2026-11-30).

**D10 Printing from the handheld.** Default: everything prints on the main POS's printers in
v1; Bluetooth printers later. TBD(owner: Guillermo, 2026-11-30).

**D11 Admin edits while offline.** Default: queue catalog and inventory edits in the outbox
with a "pending" badge. TBD(owner: Guillermo, 2026-11-30).

**D12 Order cancels from the phone.** Default: online only (GraphQL `cancelOrder`), never
queued. TBD(owner: Guillermo, 2026-11-30).

**D13 App id `cc.mmpos.mobile`** (iOS bundle id and Android package), after the product's domain, as FireSure
does (`cc.firesure.field`). Decided 2026-12-02; it replaced the provisional `com.mmpos.mobile`. Fixed after the
first upload to a store. Accepted.

**D14 Repository visibility.** `GuillermoArechiga/mmposMobile` is public on GitHub. Nothing
secret is committed (env values stay in `.env*.local`, which git ignores), but a POS client's
code being public is a product decision. TBD(owner: Guillermo, 2026-11-30).

**D15 One main POS per location, on any platform.** A location's *main* is the one device
whose local database is the location's source of truth: the Electron POS today, and the Expo
app in main mode later. Every other device (cashier station, handheld, displays) connects to
it over the LAN and keeps no business database. The backend enforces it through
`/devices/main` (`claim`, `status`, `release`, and a `transfer` that needs the admin
password), under a per-location lock:
- A second device can never become main while another active main exists. It gets
  `409 MAIN_ALREADY_ASSIGNED`, along with the current main's name and when it was last seen.
- That device must connect as a secondary, or an admin must transfer the main.
- An Expo main must claim through the same endpoints before it starts using a location.
- An Expo main never starts an unverified local database: claiming needs the server.
- Periodic checks never block a main that is only offline.

Accepted, 2026-11-16 (backend and Electron implemented).

**D16 The Expo app can be a full main POS** (offline-first, own encrypted SQLite, cloud sync,
LAN host), as well as a second cashier, handheld, kitchen display, second display or admin.
Business logic is shared with Electron through a core package rather than written twice.
Hosting the LAN works fully on Android; on iPad it only works while the app is in the
foreground. Open questions: monorepo or versioned package, iPad as main, build order.
TBD(owner: Guillermo, 2026-11-30).

**D17 Offline-first only on the main device; everything else is a LAN secondary.** (2026-11-16)
Only an Expo app configured as **main** keeps its own database, is offline-first and syncs with
the cloud. The **manager** ("manage my business"), the **handheld**, the **kitchen** and the
**second display** are secondaries: they have no business database, no cloud login and are not
offline-first; they read and write through a main device over the LAN (Electron today, an Expo
main later), with the same `/rpc` contract. The cloud-admin mode from the first plan is dropped.
- A manager pairs with a PIN generated for the **manager** role (admin-only on the main). The
  main grants that token a manager channel allowlist (reports, shifts, products, inventory) and
  nothing else; the station allowlist is unchanged.
- Consequences: the manager sees data only while it can reach the main (live, no stale cache),
  and the main's own sync with the cloud keeps it current.
- Supersedes the "Admin" row of the mode table and the cloud-sync parts of Phases 2–3 for
  non-main modes. Cloud login / SQLCipher / outbox now belong to the future main mode only.
- TBD(owner: Guillermo, 2026-12-15): require an ADMIN/MANAGER staff PIN per manager session,
  enforced by the main per request (today the pairing PIN generated by an admin is the trust).

**D18 "Manage my business" is the web admin on a phone: cloud login, server data, same menu and screens.** (2026-11-16)
Supersedes D17 for the manager mode only. An admin signs in with phone or email + password (same GraphQL `login`
as mmPosWeb), all data comes from the cloud API, and every screen is a port of the web page of the same name
(same sidebar sections, charts, filters and strings; the web's i18n namespaces are copied verbatim). The device
does not need a main device or a LAN. Tokens live in `expo-secure-store`; a refresh failure signs out, a flaky
network never does. Handheld, kitchen and second display stay LAN secondaries of a main (D17). The Electron
manager-role PIN (LAN manager) built earlier is no longer used by this mode.


**D19 The handheld is a local-only mobile POS with staff sessions on the main.** (2026-12-01)
The handheld mode sells (restaurant or retail, chosen by the main's `/health` `posType`) using only the main's
database over the LAN: no cloud login, no business data stored on the phone. It pairs with a PIN generated for the
**handheld** role (Electron `stationChannels.js` `HANDHELD_*`), by choosing the main the phone found on the Wi-Fi
and typing the PIN, or by scanning the QR code (`{t:"mmpos-pair",v:1,urls,pin}`). There is no typed-address field. Staff unlock with their own PIN through `staff:unlock`, checked on the main (location-scoped, POS
roles only, 5 failures lock the pad for 60 s); the main returns a session id sent as `x-staff-session`, stamps that
staff member and its own location on every write (the phone's `userId`/`userRole` are ignored), strips credentials
from every answer, and expires idle sessions after 15 minutes. Receipts, pre-tickets and kitchen tickets print on the
main's printers. Desktop cashier stations are unchanged. Requires LAN API version 2 (`/health` `apiVersion`).

**D20 The app is built for phones and tablets (iPad, Android tablets), with one layout system.** (2026-12-02)
`ios.supportsTablet` is on and the orientation is free. Screen sizes are classed like Material 3 window sizes
(`shared/layout/windowClass.ts`, tested): **compact** < 600 dp (phones), **medium** 600–839 (small tablets, iPad
portrait), **expanded** ≥ 840 (big tablets, iPad landscape). Pages adapt through shared pieces, not per-page
numbers: `Screen` / `AppScreen` centre their content in a readable column (form 640, page 1040 dp); `SheetModal` is
a centred dialog on tablets and a bottom sheet on phones; `ResponsiveGrid` gives tiles as many columns as fit (two
on a phone); the admin menu is a permanent sidebar when expanded and a drawer otherwise; the POS shows the menu and
the order side by side from 700 dp (restaurant and retail) instead of a bar + sheet. The screen is read with
`useWindowClass` (follows rotation and split view), never `Dimensions.get`. `tabletLayout.test.ts` keeps fixed
two-column grids and portrait-only Modals out of the code.

**D21 The kitchen display is a read-only LAN secondary with its own role.** (2026-12-02; what it can do: see D40)
The phone/tablet "Cocina" mode is the desktop's kitchen display: two columns (pending, in progress), oldest first,
green / amber after 10 min / red after 20 min, live through the main's `/ws` (`x-display-type: kitchen`) plus a 5 s
poll, screen kept awake. It needs a PIN made for the new **`kitchen`** role (Electron `ROLE_KITCHEN`, LAN API
version 3): a kitchen device can read `/display/kitchen` and receive pushes and can call no `/rpc` channel at all,
so a tablet on the kitchen wall holds no selling or manager access. The phone sends `wants: "kitchen" | "handheld"`
when pairing and the main refuses a PIN made for another kind (`PIN_WRONG_KIND`, the PIN stays valid). Only a
restaurant main has a kitchen (the desktop offers the PIN only there, the phone says so on a retail main). Marking an
order ready is not built: like the desktop's display, it only shows.

**D22 The secondary display shows the customer's screen or the POS summary, read-only, with its own role.** (2026-12-02)
The phone/tablet "Pantalla secundaria" mode is chosen once after linking (stored on the device, changeable from ⋮):
the **customer display** (the desktop's second-monitor screen: welcome, the sale as it is built, amount due / cash
received / change while paying, thank-you with the change once paid; in the till's language and the main's currency)
or the **POS summary** (the desktop's SecondaryPosDisplay: open shift, active orders, status pills, time open, total).
It needs a PIN for the new **`display`** role (LAN API version 4): no `/rpc` channel at all, so a display on the
counter holds no selling access. The customer screen is a local window of the main's cashier on the desktop, so the
main now keeps the last snapshot (`customerSnapshot.js`), serves it at `/display/customer` and pushes a refetch on
the `customer` live channel. It mirrors the main POS's own cashier window: a sale rung up on a handheld phone is not
shown (the phone is not the main's cashier window).

**D23 The kitchen has stations, and a cook takes an order with their own PIN.** (2026-12-02; the PIN: replaced by D40)
New user roles **CHEF** and **KITCHEN_HELPER** (kitchen staff: they have a PIN, they do not sell; their PIN does not
open the POS or the handheld). On a kitchen display a cook taps "Take order" and types their PIN; the main checks it,
accepts only kitchen staff and records who is preparing that order **at that station**; a helper cannot take what
someone has, a chef can take it over or release anyone's. The kitchen can be split into stations (Cocina 1, Cocina 2,
Barra…) configured on the main (Settings → Kitchens): a category is prepared at one station, unclaimed categories go to
the default one, and a display shows one station or the whole kitchen (chosen on the device, changeable from ⋮). The
stations and who-has-what are **local to the main, not synced**: how a location's kitchen works is that main's own
setting, and an assignment only matters while the order is in the kitchen. Only the new roles sync (backend enum
`UserRole` gained `CHEF` and `KITCHEN_HELPER`: deploy the migration before the clients that assign them). LAN API 5.

**D24 One "phone or tablet" PIN; the app's mode decides the role.** (2026-12-02)
The main offers two things to link: a computer or a phone/tablet. A phone-or-tablet PIN (Electron `PAIRING_MOBILE`)
gives the device the role it sends as `wants`: handheld, kitchen or display, replacing the admin picking one of them
(the rule "the phone cannot pick the role" in D19, D21 and D22). Manager and terminal can never be obtained with it;
the LAN manager PIN is no longer offered (D18). The handheld still needs a staff PIN for every session. No phone-side
protocol change: the app already sends `wants`.

**D25 A local native module gives the phone's own address on iOS.** (2026-12-02)
`expo-network` on iOS returns the last `en*` interface's IPv4. With a USB cable to a computer that is the cable's
self-assigned 169.254 address, so the app said there was no Wi-Fi and could not search for the main.
`modules/lan-address` lists every `en*` address (en0 first) and `shared/lan/lanAddress.ts` takes the first private
one, falling back to `expo-network`. Changing it needs a native build (`npm run phone`).

**D26 An order is "in preparation" only once a cook starts it.** (2026-12-02; the PIN: replaced by D40)
The POS creates every order `IN_PROGRESS` (the table is occupied), so the kitchen showed untouched orders as being
prepared. The kitchen board now derives its stage from the assignment: pending until a cook takes it with their PIN,
back to pending when they send it back. The order's own status is not changed. A screen nobody can take orders on
(the desktop kitchen display) lists them as pending until a cook takes them on a phone or tablet.

**D27 A linked phone changes mode without linking again; the PIN links by itself.** (2026-12-02)
Re-linking for every change of mode was too much. The main now changes the role of a linked phone among handheld,
kitchen and display when the app asks (`/role`), which relaxes D21/D22 ("a kitchen or display device holds no selling
access"): whoever holds a linked phone can switch it. Selling still needs a staff PIN for every session and taking a
kitchen order the cook's PIN, but the display's POS summary (shift sales) needs no PIN. Manager and terminal are never
reachable this way. If that is too open, the next step is to ask for an admin PIN to switch. The link screen has no
button: the sixth digit of the PIN links.

**D28 A main's kind of business turns modes off, and the phone follows it.** (2026-12-02)
A restaurant shows the customer an order only while charging it, so a phone kept as a second screen sat on the welcome
screen; a store has no kitchen. For a restaurant main the phone disables "Pantalla secundaria" (customer screen and
POS summary), for a retail main "Pantalla de cocina": left out of the mode list (when linked), and a mode already open
says why and offers to change. While linked the phone re-reads the main's `/health` every 10 s and on returning to the
front, so changing the type on the main reaches it (the handheld swaps between restaurant and retail POS too). The
mode list and the ⋮ menu show which main it is linked to and its kind. The rule is the app's (`isModeOffFor`); the
main and the desktop's own second monitor are unchanged.

**D29 Quick inventory on the main is its own phone mode.** (2026-12-02)
The web's phone page "inventario rápido" (scan or search, then add stock or set the count, optional cost and note),
local only, for stores and restaurants. It is a LAN role of its own (`inventory`) rather than a screen inside the
handheld: it needs no open shift, and the role can call three channels and nothing else. Every change needs the PIN of
an admin or manager (the desktop's Inventory page is admin-only; managers are included because counting stock is their
job). The count is applied by the main in one transaction against its current stock, so a sale rung up meanwhile is
kept. A product with its inventory switch off can be counted, and the screen warns that sales will not subtract from
it; the switch is not changed from the phone. The screen is the manager mode's quick inventory with another source
(`useQuickInventory`). A save whose answer is lost is not retried: the phone re-reads the count and says so.

**D30 The iPhone home screen widget fetches today's sales itself, with a key that can do nothing else.** (2026-12-02)
A square (or wide) widget like the system ones: today's net sales, number of sales, the change against yesterday at the
same hour, and a refresh button. `expo-widgets` was not enough (its widgets cannot fetch), so it is a small SwiftUI
target in `targets/widget`, added to the generated project by `@bacons/apple-targets`. It has its own Spanish and
English words and colours in Swift, because it cannot read the app's i18n or theme.
It never gets the session's tokens. The server mints a separate widget key (`createWidgetToken`, 90 days, signed
apart from access tokens) that only opens `GET /widget/today`, and rechecks on every call that the person is still an
active member of the business. The app renews it whenever the manager screens open and stores it in a keychain group
it shares with the widget (not an app group: building from the command line does not register one with Apple, and
signing fails); signing out or a forced sign-out deletes it. The key is not revoked on the server, so a copy of it
would read the day's total until it expires or the user is deactivated.
It follows the manager mode's account, location and language. iOS decides when it refreshes (asked every 15 minutes,
often later); the button and leaving the app refresh it at once. Offline it shows the last numbers of the same day,
marked as such, never an older day's. Sales reach the cloud when the main POS syncs, so it is as fresh as that sync.
Needs the backend with `createWidgetToken` deployed, iOS 17 or later, and a new native build (`npm run phone`).

**D31 First store release: iPhone and iPad, Mexico and United States, free.** (2026-12-02)
Released like FireSure: EAS builds, a push to `main` uploads to TestFlight, review and release stay manual.
Version 1.0.0. The build points at the production API. Only the system's encryption is used, so
`usesNonExemptEncryption` is false. The privacy manifest lists what the cloud mode collects; the widget has its own.
The app gained links to Privacy, Terms and Support and a "Delete my account" for the signed-in person; the only
administrator of a business is sent to support instead, so a business is never left without one. Store text, review
notes and steps: `docs/app-store.md`, `docs/launch-runbook.md`, `store.config.json`. Accepted.

**D32 The app can be a location's main POS, built in steps behind a switch.** (2026-12-23)
Carries out D16. After choosing "Main POS", an admin signs in and picks the location; the server's `/devices/main`
decides (D15), so a location never has two mains across desktop and mobile. The other device's name is shown, and the
choices are the desktop's: connect as a secondary, another location, or take over with the admin password.
- Becoming the main needs internet. After that the app opens and stays the main without it; it re-checks on opening,
  on returning to the front and every 10 minutes, and only a clear answer that another device is the main stops it.
- The claim outlives signing out. Only "Log out" under "This device" frees the location (then signs out), and it needs internet: otherwise the
  location would stay taken by a device nobody uses.
- The main's logic (orders, shifts, stock, sync) is the desktop's, not a rewrite, over the phone's SQLite, behind the
  same service the handheld screens already use.
- The server holds the app to its own minimum version (`X-App-Platform: mobile`, `MIN_SUPPORTED_MOBILE_VERSION`).
- Hidden until it can sell: `EXPO_PUBLIC_MAIN_POS=1 npm run phone` shows it. Built so far: the mode, the claim and the
  conflict screen. Next: the local database and sync, selling, printing, and hosting secondaries.

**D33 A main POS runs the desktop's own engine, copied, over an encrypted database.** (2026-12-23)
`npm run engine` copies the desktop's order, shift, stock, catalog and sync code, and its database schema, from
`../mmPosApp` into `src/engine/desktop`, unchanged except for its imports. Four things are the phone's
(`src/engine/platform`): the SQLite connection, ids and random bytes, events, and the server connection. Why: two
versions of the money and stock rules would drift apart. `npm run engine:check` (part of `npm run check`) fails if the
copy was edited and warns when the desktop has changed since.
- One database file per location, encrypted with SQLCipher; its key is in SecureStore. Release builds refuse to open an
  unencrypted one; development builds without SQLCipher use a separate `-plain` file.
- SQLCipher is only built in with `EXPO_PUBLIC_MAIN_POS=1` (`app.config.js`). **Before the store build offers the main
  POS, `usesNonExemptEncryption` and the App Store export answers must be reviewed** (D31 relied on system encryption).
- The first download takes the last 90 days of orders (reports are the cloud's), but every stock movement: a stock count
  is the sum of them. It cannot sell until that download has completed once.
- It syncs every 25 seconds, as the desktop does. No internet, an expired session or an old app stop the sending, never
  the selling. It never syncs with another business's account or a platform account.
- A subscription that ended (after its grace days) or was canceled closes selling, and the linked devices' access, as it
  closes the desktop (2026-12-28). It keeps syncing: a renewal reopens it, and the server takes unsent sales only then.
- It stops being the main only once everything was sent, or after the person confirms losing what was not.
- A Rappi order is answered on the phone main itself (2026-12-28): banner, alarm (`expo-audio`, no microphone) and a
  sheet to accept, reject or link products. Orders arrive with the normal sync, only while the app is open.
- Not copied yet: the desktop's daily sync check-up (syncDoctor) and its health report to support.

**D34 A main POS sells with the linked phone's screens, answered by its own database.** (2026-12-24)
The handheld's screens (D19) already speak the desktop's calls through `shared/lan/rpc`. While the main POS database is
open, `answerHere()` makes this device answer them (`mainPos/services/localClient.ts` → `src/engine/pos.js`) instead of
another one. The desktop's own handlers (`main/db/ipc`) and its rules for a paired phone (`stationChannels.js`) are part
of the engine copy, so who is acting and where is decided there, never by the screen.
- Same staff rules as a paired phone: a PIN, 5 wrong ones lock it for a minute, 15 minutes without use ends the session.
  The screen locks after those same 15 minutes, not after the 3 of a phone that is carried around.
- bcrypt is slow on a phone, so it runs once per person: after their first unlock the encrypted database also keeps a
  SHA-256 of their stored hash and PIN. A changed PIN starts over. It never leaves the device.
- Only the main itself closes the shift, records drawer expenses and reads the shift's totals (`MAIN_CALLS`).
- A sale the app was closed in the middle of appears under "On hold": every table-less sale in progress is listed there.
- It cannot stop being the main with a shift open, unless another device already replaced it.
- The top bar never changes shape: the cloud button's colour says whether the server is up to date.

**D35 A main POS prints on network printers with the desktop's own tickets.** (2026-12-24)
`print.service.js` is part of the engine copy, so receipts, bills, kitchen tickets and the shift report are the desktop's.
`platform/print.js` changes only how they get to the printer: `modules/printer-socket` (TCP, port 9100, iOS only).
- Text is converted to code page 850 on the way out (`platform/printerText.js`): sent as UTF-8, accents print wrong.
- Two printers at most: receipts, and kitchen in a restaurant. The desktop's product → printer assignment is not synced,
  so it does not exist here. A manager or administrator sets them up, under Settings → Printers.
- A ticket that fails never stops a sale. The desktop only logs it; here a notice under the top bar offers to print it
  again. It is never repeated by itself: a printer that lost the connection may have printed it already.
- Not here: the logo picture (the business name prints instead) and the ticket design editor.
- Bluetooth: an iPhone only reaches printers with Bluetooth LE or Apple's MFi certification. Not built yet.

**D36 A main POS on an iPhone or iPad has other phones and tablets linked to it.** (2026-12-24)
They cannot tell it from a desktop main: `localNetworkServer.js` itself is in the engine copy (`src/engine/hosting.js`), so
the LAN API (`docs/lan-api.md`), the roles, the PIN sessions and the live updates are the desktop's. Only what is under it
is ours: `modules/lan-server` accepts connections (iOS only) and `platform/http.js` + `platform/ws.js` read and write
HTTP and WebSocket over them.
- It answers only while the app is open and in front: iOS closes a background app's connections. The screen stays awake,
  it starts again on coming back, and the linked devices reconnect by themselves.
- It stops as soon as another device is the location's main, so nobody writes to a database nobody reads.
- A manager or administrator links and unlinks, under Settings → Link devices. Ten wrong PINs withdraw the one on screen.
- Computers link to it too (2026-12-29), with their own kind of PIN. iOS does not let this main send the UDP broadcast
  they listen for, so the desktop also asks every address of its /24 for `/health` (mmPosApp `lib/lanScan.js`), as the
  phones do, and a typed address works as well. Their calls run the desktop's own handlers, added in `engine/hosting.js`:
  they print on their own printer, and their invoices go out through this app's session.
- A second display shows the sale on this main's own screen (`useCustomerScreen`).
- Kitchen stations (D23) are set up under Settings → Kitchens (D39).

**D37 Every PIN is somebody's own.** (2026-12-24)
Every administrator starts with 0000 (the desktop's `sync.service.js`), so it cannot tell them apart: sales were recorded
under whichever was found first. The rules are in the desktop's `user.service.js`, which a phone main runs too, not in the
screens.
- 0000 no longer unlocks a main (desktop or phone), a linked till or a linked phone: whoever types it says who they are and
  chooses their PIN (`DefaultPinPage` here, `DefaultPinSetup` on the desktop). 0000 cannot be chosen again.
- A PIN chosen on one main replaces 0000 on the business's other mains when they sync. Any other PIN set there stays.
- Administrators set a person's PIN and RFID card in their form in Users, the desktop's (`MainUserForm`), saved like there
  by the same rule: their own, or those of someone who is not an administrator. A manager, who has no
  Users page, sets the team's PINs under "This device". Nobody removes an administrator's PIN: the next sync would give
  them 0000 again. A card is for one person; a deleted person's can be given to another.
- Logging out of a main under "This device" (sends everything, frees the location, deletes its data, signs out, as the
  desktop's logout) says so first and asks for an administrator's PIN, also to discard unsent sales. Not when this device's data never
  arrived or cannot be opened (there is no PIN to check), nor when another device already replaced it.
- An administrator who forgot theirs chooses another with their account's password, only from the lock screen (`RecoverPin`), where
  "Log out" only changes the account and keeps this device's data. The server only checks a password in
  `/devices/main/transfer`, so that is what is called, after asking that this device is still the main.
- A cook's 0000 still works: only a kitchen display asks for it, and it has nowhere to choose another.
- Phones with an older version of this app only say "Wrong PIN" to 0000 until the PIN is replaced somewhere else.

**D38 Product photos are shown and saved through one place.** (2026-12-29)
The contract is `mmPosBackend/docs/product-photos-contract.md`. `src/shared/photo/photoPlace.ts` says where photos come from:
the cloud for the manager, the linked main for the selling screens, and `photosHere()` for a device that is itself the main.
- Forms upload first (`POST /photos/:id`, raw bytes) and then write `photoId`, alone and only when it changed.
- Linked phones ask the main (LAN API 8) with their token and keep pictures in memory only (`cachePolicy: 'memory'`).
  Unlinking or signing out clears both image caches.
- "Show photos in the menu" is this device's own setting and only changes the selling screens.
- `expo-image` and `expo-file-system` are native parts: they need a new build.
- A phone that is the main runs the desktop's `photoManager.js` (D33). Ours are the files (`platform/photoStore.js` on
  `photoFiles.ts`), the connection (`platform/photoApi.js` on `photoServer.ts`) and showing them on its own screens
  (`ownPhotos.ts`). The files are in one folder per location, deleted with its database when it stops being the main;
  signing out keeps them, like unsent sales. Photos waiting to be uploaded count as unsent changes.
- Expo cannot leave a folder out of the iCloud backup, so those files are in it. They are not in the cache folder, which
  the system may empty before a picture is uploaded.
- On the main, the product forms (D39) save photos in its own files first (`useFormPhotos`); they are uploaded with internet.

**D39 A main POS has the desktop's dashboard, menu and settings.** (2026-12-29)
Whoever makes a phone or tablet the main has no computer to manage the business from, so `/main` has the desktop's pages
(`Dashboard.jsx`, `appMenus.js`, `Settings.jsx`), in its order and words, on the admin console's shell (`ShellFrame`).
- Products, inventory, reports, users, business and locations are the manager's own pages. On a main their services are
  answered by this device: `answerQueriesHere` sends the GraphQL operations listed in `src/engine/admin.js` to the engine,
  which checks the unlocked person's role. Nothing else changes in those pages (`isAnsweredHere`, `useActingUser`,
  `adminRoute`). What only the server can do (integrations, invoices) still goes to it.
- Only a main has tables, kitchens, payment methods, taxes and its own name: `ADMIN_CALLS`, read by `mainSettingsService`.
- The menu and the settings cards are exactly the desktop's: nothing of our own is added to either.
- The menu follows the role's permissions and an administrator sees everything (`domain/mainMenu.ts`). Someone who only
  sells gets two big buttons, as on the desktop.
- The menu stays open beside the page on a big tablet, except where the sale needs the width. On a phone it is a drawer.
- Different from the desktop because a phone cannot do it: updates come from the stores, the copy of the data is the
  cloud's instead of a file, the customer's screen is another linked device, and there is no floor plan designer.
- Each settings page and form has the desktop's fields and way of saving: editing saves by itself, adding has its button.
  Locations have a full-page form (`MainLocationForm`); the cloud console keeps its shorter one.
- The Shift page is the desktop's (`ShiftBody`): the engine answers its `getSummary` whether a shift is open or not. Its
  windows are one `SheetModal` whose content changes (count → expenses → count, count → print), never one over another.
  The opening cash is typed on the lock screen's keys (`OpeningCashPad`), here and where a sale needs a shift.
- Products are the desktop's too (`Products.jsx`): the form is a page (`ItemForm`, laid out by `ItemDetails` and its
  sections), saves by itself when editing, and the list view has a row per variation that opens on it. `MainItemsPage`
  gives those pages what only a main knows (`useDesktopItems`: its printers, Receta or Combo); without it they are the
  console's. A product's printer is never sent to the server, and is used when the order goes to the kitchen.
- Inventory is the desktop's (`DesktopInventoryPage`): its tabs, notice, filters, table, windows, restock panels and
  history. On a phone a table's row is a card, so its buttons are never off screen. A count is refused if stock moved while
  it was typed (`STOCK_CHANGED`). The field starts empty with the present count as a hint: "15" typed after a filled-in 19
  was saved as 1915. Quick inventory is not in this menu; linked phones keep it.
- Receiving goods (`ReceivePage`) is the same restock without costs or dates, through the desktop's `receive`.
- Selling is the desktop's too: a tile per payment method, cash with its change, a mixed payment, and the bill split evenly,
  by item or by amount (`PaymentSheet`, `SplitBill`). Linked phones share these screens. A weight typed as an amount keeps
  its exact kilos, so "20.00" charges 20.00. Lines are added in turn (`lineQueue`): a fast scanner never opens two orders.
- Kept different while selling: a scanned code of a product with variations asks which one (the desktop takes the first),
  and extras are also offered on products without variations.
- What the server saved without its SKU or barcode is told under the top bar (`takeSyncWarnings`) until it is closed.
- Nobody is ever stuck at the lock screen (`RecoverPin`): the password or, if that administrator turned it on, a face or
  fingerprint gives a new PIN (`biometricOwner`: never the phone's passcode, nor a face added later), and a forgotten password is recovered from there; and "Log out of this device"
  needs no PIN (the desktop asks for none either). `leave({ force })` is its last resort: offline or with
  another business's account, it deletes what was not sent. An open shift is only a warning, with a link to close it. The phone's lock, if there is one, is asked for first.
- "Download Excel" is the desktop's own export on a small `platform/exceljs.js`; `saveFile` hands the file to the phone.
- Only this location's stock can be changed here: the location list of the desktop's windows is left out.
- A till (desktop or phone) reports its own location only, enforced where its database is read, which also holds the
  others' sales. All locations are seen in the web and in the phone's business administration.
- There each section (dashboard, orders, reports, products, inventory) keeps a location of its own, and a favorite it opens
  with: saved on the device for each user, not synced (`sectionLocation.ts`). The widget follows the dashboard's.
- Reports are the desktop's too: its filters all in sight (`DesktopReportFilters`), the same cards, lists and tables. A
  `ReportTable` is a table where its columns fit and a list where they do not. Sales by shift are not in it, as on the
  desktop (they are in the Shift page); the cloud console keeps them, and its own period picker.
- Different on purpose: a category turned off stays listed to be turned on again (its name cannot be repeated), and there
  is no category code, because the desktop asks for it but does not save it.
- Printers are the desktop's own rows (`printer.service.js`): as many as needed, one default per type, on/off, copies, and
  the ticket designer, whose preview is the ticket the engine would print. Only network printers can be added: a phone
  does not reach USB, Bluetooth or the system's, and the font is only for the system's.
- The desktop's "Invoicing on this device" is left out: the server only obeys it for a desktop.
- Reports reach back 90 days (`HISTORY_DAYS`): what the first download brings. Older ones are on the web.
- "Resync data" clears this device only once everything was sent (`clearForResync`).

**D40 The kitchen moves an order with one tap, from pending to delivered.** (2026-12-29)
Replaces the PIN of D23 and D26, and the read-only screen of D21. Cooks have their hands busy, and the PIN was asked for
every order.
- Three columns: pending, in preparation, ready. Each step is one button, and one more sends it back. "Delivered" takes
  it off the board. Any linked kitchen screen can do it, so nobody's name is recorded.
- Progress is kept per order line, as quantities, in the main's own `kitchen_line` table (not synced). What is added
  after delivery comes back alone, with its own waiting time. The order's own status does not change.
- A tap on one product moves only that one (`itemId`), and of several, one more at a time: quick dishes go out first
  while the card stays until its last product is ready.
- What is ready can be delivered from the kitchen or from any till (`order:deliver`), one line or all of it.
- Each step says which state it started from, so two screens tapping at once do not skip one.
- A station can also claim single products, before the categories, and have its own printer. A product's own printer
  still comes first.
- The tables and each line of the order say how many are ready, being prepared, not started and delivered.
- LAN API 9. The old calls with a PIN stay for phones that have not updated; a phone with this version needs a main with
  version 9.
- The administrator can turn the tracking on the tills off (Settings › Kitchens, `kitchen_order_tracking` in the main's
  `app_config`). It starts off, any kitchen screen that asks for its board turns it on, and it cannot be turned off
  until 20 seconds after the last one closed: what the kitchen marks must reach the tills.

**D41 One printer form, the same in both apps.** (2026-12-29)
- Four sections: what it prints, connection (with a test before saving), name and place, paper. A new printer is saved
  with its button; an existing one opens from its row and saves by itself.
- Copies are printed now (1 to 5, `withCopies`): the setting was saved but never used.
- The desktop no longer offers Bluetooth as a connection: nothing was ever sent to such a printer. One paired with the
  computer is chosen under "On this computer".

**D42 "Change mode" is now a main menu, one tap away.** (2026-12-30)
- "Mode" is our word, not the user's. The list of uses is the app's home ("Menú principal"), and a house at the top of
  every screen leads to it: named where there is room, the icon alone in a bar full of buttons.
- The home says what the device already has: the account signed in and the main it is linked to, whether it answers, and
  how to leave each. Signing out keeps the link, and unlinking keeps the account.
- The uses are split by what they need: the mmPOS account, or the main device. A linked phone goes from one linked
  screen to another with no new pairing PIN (D27); selling and stock still ask for the person's PIN.
- Going home locks whoever was unlocked. An unfinished sale is on the main and is found again.
- Two exceptions: the customer's screen keeps it in the ⋮ menu, where a customer will not press it, and a device that is
  the main POS has none, because leaving it means logging out (its data is sent and deleted).

**D43 Only its own main can unlink a device.** (2026-12-30)
The router can give the main's address to another computer with mmPOS, which refuses the token like a main that unlinked
it. Linked tills and phones remember their main's `deviceId`: a refusal from any other one keeps the link and looks for
theirs. On a phone this matters more, because unlinking erases the token.
