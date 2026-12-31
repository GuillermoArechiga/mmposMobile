import { execFile } from 'node:child_process'
import { mkdirSync, writeFileSync } from 'node:fs'
import { join } from 'node:path'
import { setTimeout as sleep } from 'node:timers/promises'
import { promisify } from 'node:util'
import { APP_ID, OUT_DIR } from './env.mjs'
import { Maestro } from './maestro.mjs'
import { simctl } from './simulator.mjs'

/** iOS's own kinds of element (XCUIElement.ElementType). */
const KIND = { button: 9, keyboard: 19, keyboardKey: 20, toggle: 40, link: 42, searchField: 45, text: 48, field: 49, secureField: 50, textArea: 52 }
const FIELDS = new Set([KIND.searchField, KIND.field, KIND.secureField, KIND.textArea])
/** What iOS itself shows around the app. */
const NOISE = /^(Toolbar|Cellular|SSID|Wi-Fi|\d+% battery|(Horizontal|Vertical) scroll bar|Padding-|Typing Predictions|\d+:\d\d\W[ap]\.?\s?m)/

/** The keyboard's rounded top is drawn, and takes touches, above where it says it starts. */
const KEYBOARD_EDGE = 20
const KEYBOARD_BUTTONS = /^(shift|ir|intro|Return|Emoji|Dictate|Next keyboard|Passwords|mayúsculas)$/

const same = (wanted, text) => text != null && (wanted instanceof RegExp ? wanted.test(text) : text === String(wanted))

/**
 * One simulated iPhone, used by its screen like a person does. Maestro installs its driver and keeps it running; the
 * steps talk to that driver straight away, because Maestro waits about three seconds around each of its own.
 */
/** What moves the simulator is gone, which says nothing about the app. */
export class DriverLost extends Error {}

export class Phone {
  #maestro = new Maestro()
  #driver = 'http://127.0.0.1:22087'
  /** The last things done, for what a failed test leaves behind. */
  #done = []

  constructor(udid) {
    this.passwordWindows = 0
    this.udid = udid
  }

  async start() {
    await this.#maestro.start()
    await this.#maestro.call('inspect_screen', { device_id: this.udid })
    await this.#ask('status')
  }

  stop() {
    this.#maestro.stop()
  }

  /** A new driver in place of one that died. */
  async revive() {
    this.stop()
    // The old one outlives Maestro and would keep its port.
    await promisify(execFile)('pkill', ['-f', `[x]codebuild test-without-building .*${this.udid}.*maestro-driver`]).catch(() => {})
    await sleep(3000)
    this.#maestro = new Maestro()
    await this.start()
  }

  async #ask(path, body) {
    const options = body ? { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify(body) } : {}
    const response = await fetch(`${this.#driver}/${path}`, { ...options, signal: AbortSignal.timeout(60_000) }).catch((err) => {
      throw new DriverLost(`The simulator's driver did not answer to ${path}`, { cause: err })
    })
    const answer = await response.text()
    if (!['isScreenStatic', 'viewHierarchy'].includes(path)) this.#done = [...this.#done.slice(-59), `${new Date().toISOString().slice(11, 23)} ${path} ${JSON.stringify(body ?? {}).slice(0, 160)}`]
    if (!response.ok) throw new Error(`The phone answered ${response.status} to ${path}: ${answer.slice(0, 300)}`)
    return answer
  }

  async open() {
    await simctl('launch', '--terminate-running-process', this.udid, APP_ID)
    const end = Date.now() + 90_000
    while ((await this.elements()).length < 4) {
      if (Date.now() > end) throw new Error('The app did not start')
      await sleep(500)
    }
  }

  close() {
    return simctl('terminate', this.udid, APP_ID).catch(() => {})
  }

  /** Another app comes to the front; ours stays open behind it, where iOS pauses it. */
  sendToBackground() {
    return simctl('launch', this.udid, 'com.apple.Preferences')
  }

  /** Back to the app as it was, not started again. */
  bringBack() {
    return simctl('launch', this.udid, APP_ID)
  }

  /** Everything with a text or a use, in the order of the page: { label, value, hint, kind, enabled, selected, x, y, w, h }. */
  async elements() {
    const { axElement } = JSON.parse(await this.#ask('viewHierarchy', { appIds: [APP_ID], excludeKeyboardElements: false }))
    const found = []
    this.bottom = 0
    const walk = (node) => {
      if (node.elementType === KIND.keyboard || node.label === 'Typing Predictions' || (node.elementType === KIND.keyboardKey && node.frame.Height > 0)) {
        this.bottom = Math.min(this.bottom || Infinity, node.frame.Y - KEYBOARD_EDGE)
        return
      }
      const { X: x, Y: y, Width: w, Height: h } = node.frame
      const element = { label: node.label || '', value: node.value ? String(node.value) : '', hint: node.placeholderValue || '', id: node.identifier || '', kind: node.elementType, enabled: node.enabled, selected: node.selected, x, y, w, h }
      const last = found[found.length - 1]
      const repeated = last && last.label === element.label && last.kind === element.kind && last.x === x && last.y === y
      if ((element.label || element.value || element.hint) && w > 0 && !NOISE.test(element.label || element.value) && !repeated) found.push(element)
      for (const child of node.children ?? []) walk(child)
    }
    walk(axElement)
    this.width = axElement.children?.[0]?.frame?.Width || axElement.frame.Width || 402
    this.height = axElement.children?.[0]?.frame?.Height || axElement.frame.Height || 874
    // With the keyboard open, what it covers can't be touched.
    const keyboard = this.bottom
    this.bottom ||= this.height
    return keyboard ? found.filter((e) => e.kind !== KIND.button || !KEYBOARD_BUTTONS.test(e.label)) : found
  }

  /** Every text, one per line: to write a test, and what a failed one leaves behind. */
  async texts() {
    return (await this.elements()).map((e) => {
      const kind = Object.keys(KIND).find((name) => KIND[name] === e.kind && name !== 'text')
      const marks = [kind, e.selected && 'selected', !e.enabled && 'disabled', !this.#onScreen(e) && 'off'].filter(Boolean)
      return `${[...new Set([e.label, e.value, e.hint].filter(Boolean))].join(' | ')}${marks.length ? `  (${marks.join(', ')})` : ''}`
    })
  }

  #onScreen(element) {
    const y = element.y + element.h / 2
    const x = element.x + element.w / 2
    return y > 40 && y < this.bottom - (this.bottom < this.height ? 4 : 20) && x > 0 && x < this.width
  }

  /** Matches a whole text (or a RegExp) against what an element says. The smallest comes last in the page, so buttons win over their boxes. */
  async #match(wanted, { index = 0, field = false, button = false, toggle = false, offScreen = false } = {}) {
    const all = (await this.elements()).filter((e) => (!field || FIELDS.has(e.kind)) && (!button || e.kind === KIND.button) && (!toggle || e.kind === KIND.toggle) && (same(wanted, e.label) || same(wanted, e.value) || (FIELDS.has(e.kind) && same(wanted, e.hint))))
    const places = []
    for (const e of all.filter((e) => offScreen || this.#onScreen(e))) {
      const inside = places.findIndex((p) => e.x >= p.x - 1 && e.y >= p.y - 1 && e.x + e.w <= p.x + p.w + 1 && e.y + e.h <= p.y + p.h + 1)
      if (inside === -1) places.push(e)
    }
    return places.at(index)
  }

  async #wait(wanted, options = {}) {
    const end = Date.now() + (options.timeout ?? 25_000)
    for (;;) {
      const now = await this.#match(wanted, options)
      if (now) return now
      await this.#refuseSavedPassword()
      if (Date.now() > end) throw new Error(`"${wanted}" is not on screen. There is:\n${(await this.texts()).join('\n')}`)
      await sleep(250)
    }
  }

  /** iOS offers to keep the password in its own window, some moment after signing in. */
  async #refuseSavedPassword() {
    if (!(await this.#match('Save Password?'))) return
    this.passwordWindows += 1
    const no = await this.#match('Not Now')
    if (no) await this.tapAt(no.x + no.w / 2, no.y + no.h / 2)
  }

  /** A page that is still sliding in shows its texts in place already, but ignores taps. */
  async #still(attempts = 8) {
    for (let i = 0; i < attempts; i++) if (JSON.parse(await this.#ask('isScreenStatic')).isScreenStatic) return
  }

  async tapAt(x, y, duration) {
    await this.#ask('touch', { x, y, ...(duration ? { duration } : {}) })
  }

  async tap(wanted, options) {
    if (this.bottom < this.height && !(await this.#match(wanted, options)) && (await this.#match(wanted, { ...options, offScreen: true }))) await this.find(wanted, options)
    await this.#wait(wanted, options)
    await this.#still()
    // iOS only stops a page that is still gliding with the first touch, so it has to be in the same place twice.
    let e = await this.#wait(wanted, options)
    for (let i = 0; i < 10; i++) {
      const again = await this.#wait(wanted, options)
      if (again.x === e.x && again.y === e.y) break
      e = again
    }
    await this.tapAt(e.x + e.w / 2, e.y + e.h / 2)
  }

  async longPress(wanted, options) {
    const e = await this.#wait(wanted, options)
    await this.tapAt(e.x + e.w / 2, e.y + e.h / 2, 1)
  }

  async swipe(from, to, duration = 0.25) {
    await this.#ask('swipe', { startX: from[0], startY: from[1], endX: to[0], endY: to[1], duration, appIds: [APP_ID] })
  }

  /** Where the open sheet starts, by the cross of its title; 0 without one. */
  async #sheetTop() {
    const cross = (await this.elements()).find((e) => e.kind === KIND.button && /^(Close|Cerrar)$/.test(e.label) && e.x + e.w > this.width - 40 && e.w < 40)
    return cross?.y ?? 0
  }

  /** Moves the page until it is in the middle part, clear of the bars above and below it. */
  async find(wanted, { attempts = 14, direction = 1, ...options } = {}) {
    let way = direction
    let previous
    let unmoved = 0
    for (let i = 0; i < attempts; i++) {
      await this.#refuseSavedPassword()
      const e = await this.#match(wanted, { ...options, offScreen: true })
      const y = e ? e.y + e.h / 2 : null
      if (e && y > 120 && y < this.bottom - 130) return e
      // The page ends here. Twice, because a scroll can get lost too.
      unmoved = e && previous === e.y ? unmoved + 1 : 0
      if (unmoved === 2 && this.#onScreen(e)) return e
      // A sheet may still be sliding in: scrolling now would close it.
      if (i === 0) {
        await this.#still()
        await sleep(300)
        continue
      }
      if (e) way = y > this.bottom / 2 ? 1 : -1
      previous = e?.y
      // A swipe that starts above an open sheet closes it.
      const top = await this.#sheetTop()
      const middle = (top + this.bottom) / 2
      const step = Math.min(e ? Math.min(300, Math.max(60, Math.abs(y - middle))) : 300, this.bottom - top - 20)
      await this.swipe([this.width - 12, middle + (way * step) / 2], [this.width - 12, middle - (way * step) / 2], 0.6)
      await this.#still()
      if (!e && i === Math.floor(attempts / 2)) way = -way
    }
    throw new Error(`"${wanted}" is nowhere on the page. There is:\n${(await this.texts()).join('\n')}`)
  }

  /** Leaves a switch on or off. */
  async turn(wanted, on) {
    const isOn = async () => (await this.find(wanted, { toggle: true })).value === '1'
    for (let tries = 0; tries < 4 && (await isOn()) !== on; tries++) {
      await this.tap(wanted, { toggle: true })
      // It moves at once, but saving can hold it for a moment.
      await sleep(1000)
    }
    if ((await isOn()) !== on) throw new Error(`"${wanted}" stays ${on ? 'off' : 'on'}`)
  }

  async findAndTap(wanted, options) {
    await this.find(wanted, options)
    await this.tap(wanted, options)
  }

  see(wanted, timeout = 15_000, options = {}) {
    return this.#wait(wanted, { timeout, ...options })
  }

  async gone(wanted, timeout = 15_000) {
    const end = Date.now() + timeout
    while (await this.#match(wanted)) {
      if (Date.now() > end) throw new Error(`"${wanted}" is still on screen`)
      await sleep(250)
    }
  }

  async has(wanted, options) {
    return Boolean(await this.#match(wanted, options))
  }

  /** Taps it only if it shows up in a moment (an iOS question that does not always come). */
  async maybe(wanted, timeout = 3000) {
    const e = await this.#wait(wanted, { timeout }).catch(() => null)
    if (e) await this.tap(wanted)
    return Boolean(e)
  }

  async type(text) {
    await this.#ask('inputText', { text: String(text), appIds: [APP_ID] })
  }

  /** Writes in the field with that label, over what it had. Options are the ones of `find`. */
  async fill(wanted, text, options = {}) {
    const wantedField = { ...options, field: true }
    // The keyboard may cover the edge of the field being typed in.
    const now = async () => ((await this.#match(wanted, wantedField)) ?? (await this.#match(wanted, { ...wantedField, offScreen: true })))?.value ?? ''
    for (let tries = 0; tries < 4; tries++) {
      await this.find(wanted, wantedField)
      await this.#still()
      const e = await this.#wait(wanted, wantedField)
      await this.tapAt(e.x + e.w - 8, e.y + e.h / 2)
      await this.#keyboardOpen()
      if (e.value) await this.#ask('eraseText', { charactersToErase: e.value.length + 2, appIds: [APP_ID] })
      if (e.value && (await now())) continue
      if (!String(text)) return
      await this.type(text)
      const typed = await now()
      // Clearing a field sometimes leaves one letter behind, and a tap on a page that moves misses it.
      if (typed && (typed.length !== String(text).length + 1 || /[.,:$ ]/.test(typed))) return
    }
    throw new Error(`"${text}" could not be written in "${wanted}"`)
  }

  async #keyboardOpen() {
    for (let i = 0; i < 12; i++) {
      await this.elements()
      if (this.bottom < this.height) return
      await sleep(200)
    }
  }

  /** What a field has now. */
  async valueOf(wanted) {
    return (await this.find(wanted, { field: true })).value
  }

  async enter() {
    await this.#ask('pressKey', { key: 'return' })
  }

  async hideKeyboard() {
    await this.swipe([this.width - 12, 330], [this.width - 12, 370], 0.1)
  }

  async keys(digits) {
    await this.#wait(String(digits)[0])
    await this.#still()
    const places = new Map()
    for (const digit of new Set(String(digits))) places.set(digit, await this.#wait(digit))
    for (const digit of String(digits)) {
      const e = places.get(digit)
      await this.tapAt(e.x + e.w / 2, e.y + e.h / 2)
    }
  }

  /** What a failed test leaves behind to find out why. */
  async keepTrace(name, error) {
    const dir = join(OUT_DIR, name.replace(/[^\w-]+/g, '-').slice(0, 80))
    mkdirSync(dir, { recursive: true })
    writeFileSync(join(dir, 'error.txt'), String(error?.stack ?? error))
    writeFileSync(join(dir, 'actions.txt'), this.#done.join('\n'))
    writeFileSync(join(dir, 'screen.txt'), (await this.texts().catch((err) => [String(err)])).join('\n'))
    await simctl('io', this.udid, 'screenshot', join(dir, 'screen.png')).catch(() => {})
  }
}
