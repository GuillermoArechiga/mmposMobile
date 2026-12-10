# App Store submission pack (draft)

What App Store Connect asks for, following FireSure's pack. The step by step is in `docs/launch-runbook.md`. The app's
page exists and its texts and answers are filled in (2026-12-04), except App Review information, screenshots and the
build. Nothing has been submitted. A lawyer has not read the Privacy and Terms.

## Identity

| | |
|---|---|
| Name | **mmPOS: Point of Sale** in English (U.S.), the primary language ("mmPOS" alone is taken there; renamed from "mmPOS Mobile" on 2026-12-10); **mmPOS** in Spanish (Mexico) |
| Apple ID | 6842301399 (SKU `mmpos-ios`) |
| Bundle ID | `cc.mmpos.mobile`, widget `cc.mmpos.mobile.widget` |
| Version | 1.0.0 (the build number is kept by EAS) |
| Devices | iPhone and iPad |
| Countries | Mexico and United States |
| Content rights | No third-party content |
| Primary / secondary category | Business / Food & Drink |
| Age rating | 4+ (no objectionable content, no web browsing, no content shared between users) |
| Price | Free, no purchases in the app |
| Support URL | `https://mmpos.cc/support` |
| Marketing URL | `https://mmpos.cc` |
| Privacy Policy URL | `https://mmpos.cc/privacy` |
| Support email | `support@novacoders.cc` |
| Copyright | `2026 Novacoders` |
| Apple account | The same individual account as FireSure: the **seller name** on the store is the owner's legal name |

The three web pages come from `mmPosWeb/src/pages/legal/`. They must be live before submitting.

## Listing text

`store.config.json` holds it (send it with `npx eas-cli metadata:push --profile production`).

### Spanish (Mexico)

**Name:** mmPOS

**Subtitle:** Tu punto de venta en la mano

**Promotional text:** Administra tu restaurante o tienda desde el teléfono y convierte iPhones y iPads en comanderos, contadores de inventario, pantallas de cocina y pantallas para el cliente.

**Keywords:** punto de venta, pos, restaurante, tienda, inventario, cocina, comandas, ventas, mesero

**Description:**

```
mmPOS es la app para los negocios que usan el punto de venta mmPOS.

Administra tu negocio desde cualquier lugar
- Ventas de hoy, número de órdenes y cómo va el día.
- Reportes, órdenes, turnos y gastos de caja.
- Productos, inventario, sucursales y personal.
- Un widget en la pantalla de inicio con las ventas de hoy.

Trabaja junto a tu computadora principal, en el mismo Wi-Fi
- Toma órdenes en la mesa o usa el teléfono como caja móvil en una tienda.
- Escanea un código de barras para agregar existencias o corregir un conteo.
- Muestra a la cocina lo pendiente y cuánto lleva esperando.
- Enseña al cliente su cuenta y su cambio en una segunda pantalla.

mmPOS es para negocios con una cuenta mmPOS. Los modos de órdenes, inventario, cocina y segunda pantalla necesitan una computadora con mmPOS en la misma red.

En español e inglés. Sin anuncios ni rastreo.
```

### English (U.S.)

**Name:** mmPOS: Point of Sale

**Subtitle:** Your point of sale, in hand

**Promotional text:** Manage your restaurant or store from your phone, and turn iPhones and iPads into order takers, stock counters, kitchen screens and customer displays.

**Keywords:** pos, point of sale, restaurant, retail, inventory, kitchen, orders, sales, waiter

**Description:**

```
mmPOS is the companion app for businesses that run the mmPOS point of sale.

Manage your business from anywhere
- Today's sales, number of orders and how the day compares.
- Reports, orders, shifts and drawer expenses.
- Products, inventory, locations and staff.
- A home screen widget with today's sales.

Work next to your main computer, on the same Wi-Fi
- Take orders at the table, or use the phone as a mobile till in a store.
- Scan a barcode to add stock or correct a count.
- Show the kitchen what is pending and how long it has waited.
- Show customers their bill and change on a second screen.

mmPOS is for businesses with an mmPOS account. The order, inventory, kitchen and second screen modes need a computer running mmPOS on the same network.

Spanish and English. No ads and no tracking.
```

## App Privacy answers

Tracking: **No**. There are no analytics, advertising or tracking SDKs.

All of these are **linked to the user**, **not used for tracking**, purpose **App Functionality** only:

| Apple's category | What it is here |
|---|---|
| Contact info: Name | The user's, the staff's and invoice customers' names |
| Contact info: Email address | Sign-in email, staff and invoice customers |
| Contact info: Phone number | Sign-in phone and staff |
| Contact info: Physical address | Addresses of the business and its locations, invoice postal code |
| Identifiers: User ID | The account id |
| User content: Other user content | The business's products, orders, expenses and notes |
| Other data | Tax ID (RFC) and tax regime for invoices |

This matches `ios.privacyManifests` in `app.json`. The camera only scans; no photo is stored or sent. Redo the
answers whenever an SDK or a new kind of data is added.

## Permissions, as the phone asks

| Permission | Why | Text |
|---|---|---|
| Camera | Scan barcodes and the linking QR code | `locales/es.json`, `locales/en.json` |
| Local network | Talk to the main computer | same |

No location, microphone, contacts, photos or notifications.

## Export compliance

The app only uses the encryption built into iOS (HTTPS, the keychain, hashing and random numbers from
`expo-crypto`), so `ios.config.usesNonExemptEncryption` is `false` and App Store Connect does not ask on each
build. Revisit this if an encrypted database (SQLCipher) or any own encryption is added: FireSure has it and its
answer is the opposite.

## Account deletion (guideline 5.1.1(v))

The app has no sign-up; administrators create staff users. It still offers deletion: **Settings, Delete my
account** (password, then a confirmation). The server empties the person's data and ends their sessions
(`deleteMyAccount`). The **only administrator** of a business is not deleted on the spot: the app explains it and
writes the request to support, who must then close the business by hand. The support page says the same.
Risk: a reviewer may consider that second path insufficient.

## App Review information

Sign-in required: yes. Give the demo account below. Paste these notes, filling the brackets:

> mmPOS is the companion app of the mmPOS point of sale, used by restaurants and stores. There is no sign-up and
> nothing can be bought in the app: businesses get their account from us, and the app is free.
>
> **Demo account:** choose "Manage my business", then sign in with [email or phone] and password [password].
> It is a demonstration business with sample sales, products and staff.
>
> **Other modes** (mobile till, quick inventory, kitchen display, second display) only work next to a computer
> running mmPOS on the same Wi-Fi network, which is why the app asks for local network access and the camera (to
> scan the computer's QR code and product barcodes). This video shows them: [link].
>
> **Account deletion:** sign in, open the menu, Settings, then "Delete my account" at the bottom. Please use the
> second demo administrator for this: [email], password [password].

The demo business, in production, set to English (the business's language wins over the phone's, and the reviewer
reads English), needs: two administrators (so deleting one works), a location, a few products
with stock and some paid orders on recent days, and an active subscription. Never use a real customer's business.
Keep the passwords out of this repository: it is public.

## Screenshots

- **iPhone 6.9-inch** (required): the owner's iPhone 17 Pro Max gives the right size.
- **iPad 13-inch** (required, because the app supports iPad): from a 13-inch iPad or its simulator.

Suggested: dashboard, reports, products, quick inventory, kitchen display, mobile till. Use the demo business only.

## Not verified yet

- The app has not been looked at on a real iPad. Test every mode there before submitting, or turn `supportsTablet`
  off for the first release.
- The first EAS build: signing of the widget, and the icon and name as TestFlight shows them.
