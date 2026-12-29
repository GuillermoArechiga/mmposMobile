/// <reference types="node" />
import { test } from 'node:test'
import assert from 'node:assert/strict'
import { resetAllStores } from '../../../shared/store/resettable.ts'
import { usePosSession } from './usePosSession.ts'

test('a main keeps its sale when the cloud session ends, and loses it when it stops being the main', () => {
  usePosSession.setState({ isMain: true, saleId: 'sale-1' })
  resetAllStores({ sessionEnded: true })
  assert.equal(usePosSession.getState().saleId, 'sale-1')
  resetAllStores()
  assert.deepEqual([usePosSession.getState().isMain, usePosSession.getState().saleId], [false, null])

  usePosSession.setState({ isMain: false, saleId: 'sale-2' })
  resetAllStores({ sessionEnded: true })
  assert.equal(usePosSession.getState().saleId, null)
})
