/// <reference types="node" />
import { test } from 'node:test'
import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { join } from 'node:path'
import { SRC_DIR } from '../../test/sourceFiles.ts'
import { serializeWidgetConfig, WIDGET_GROUP, WIDGET_KEY, WIDGET_SERVICE } from './widgetConfig.ts'

const root = join(SRC_DIR, '..')
const read = (path: string) => readFileSync(join(root, path), 'utf8')
const swift = read('targets/widget/SalesConfig.swift')
const swiftConstant = (name: string) => swift.match(new RegExp(`static let ${name} = "([^"]+)"`))?.[1]

test('the widget reads the keychain item the app writes', () => {
  assert.equal(swiftConstant('keychainKey'), WIDGET_KEY)
  assert.equal(swiftConstant('keychainService'), WIDGET_SERVICE)
})

test('app and widget are both allowed into the shared keychain group, and the app keeps its own first', () => {
  const { ios } = JSON.parse(read('app.json')).expo
  const shared = `$(AppIdentifierPrefix)${WIDGET_GROUP}`
  // The first group is where new items go by default: the session tokens must stay in the app's own.
  assert.deepEqual(ios.entitlements['keychain-access-groups'], [`$(AppIdentifierPrefix)${ios.bundleIdentifier}`, shared])
  assert.equal(ios.infoPlist.MMPosKeychainGroup, shared)
  assert.ok(read('targets/widget/MMPosWidget.entitlements').includes(`<string>${shared}</string>`))
  assert.match(read('modules/widget-bridge/ios/WidgetBridgeModule.swift'), /"MMPosKeychainGroup"/)
})

test('the widget knows every field the app writes', () => {
  const written = JSON.parse(serializeWidgetConfig({ apiUrl: 'https://x', token: 't', owner: 'u:b', locationId: null, lang: 'es' }))
  for (const field of Object.keys(written)) assert.match(swift, new RegExp(`let ${field}: String`), field)
})
