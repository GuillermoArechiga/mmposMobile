/// <reference types="node" />
import { test } from 'node:test'
import assert from 'node:assert/strict'
import { registerResettableStore, resetAllStores, resettableStoreCount } from './resettable.ts'
import { sourceFiles } from '../../test/sourceFiles.ts'

test('resetAllStores runs every registered reset; an unregistered one stops running', () => {
  let a = 0
  let b = 0
  const offA = registerResettableStore(() => void a++)
  registerResettableStore(() => void b++)
  const before = resettableStoreCount()
  resetAllStores()
  assert.deepEqual([a, b], [1, 1])
  offA()
  assert.equal(resettableStoreCount(), before - 1)
  resetAllStores()
  assert.deepEqual([a, b], [1, 2])
})

// Stores that hold the business's data must clear on sign-out. These hold only this phone's own settings,
// or (useAuthStore) are the thing that performs the sign-out and clears everything else itself.
const DEVICE_SETTING_STORES = ['useDeviceModeStore', 'useDisplayKindStore', 'useKitchenStationStore', 'useMenuPhotosStore', 'languageStore', 'linkStore', 'useAuthStore']

test('every zustand store registers for reset (unlinking must not leave a business\'s data behind)', () => {
  const offenders = sourceFiles()
    .filter((f) => /\bcreate</.test(f.text) && /from 'zustand'/.test(f.text))
    .filter((f) => !DEVICE_SETTING_STORES.some((name) => f.path.includes(name)))
    .filter((f) => !f.text.includes('registerResettableStore('))
    .map((f) => f.path)
  assert.deepEqual(offenders, [])
})
