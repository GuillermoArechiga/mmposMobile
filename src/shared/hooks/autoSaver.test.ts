import assert from 'node:assert/strict'
import { test } from 'node:test'
import { createAutoSaver } from './autoSaver.ts'

const tick = () => new Promise((resolve) => setTimeout(resolve, 5))

function setup() {
  const sent: string[] = []
  let finish = () => {}
  let state = { saving: false, invalid: false }
  const saver = createAutoSaver({ onState: (next) => (state = next), onError: () => {} })
  const change = (value: string, valid = true) =>
    saver.change(value, {
      valid,
      delay: 1,
      save: () => {
        sent.push(value)
        return new Promise<void>((resolve) => (finish = resolve))
      },
    })
  return { saver, sent, change, state: () => state, finish: () => finish() }
}

test('a value put back while another is on its way is sent after it, one at a time', async () => {
  const { sent, change, state, finish } = setup()
  change('120')
  change('150')
  await tick()
  change('120')
  await tick()
  assert.deepEqual(sent, ['150'])
  finish()
  await tick()
  assert.deepEqual(sent, ['150', '120'])
  finish()
  await tick()
  assert.deepEqual(state(), { saving: false, invalid: false })
})

test('a change that waits or cannot be saved is not reported as saved', () => {
  const { saver, change, state } = setup()
  change('120')
  change('150')
  assert.deepEqual(state(), { saving: true, invalid: false })
  change('', false)
  assert.deepEqual(state(), { saving: false, invalid: true })
  saver.markSaved('90')
  assert.deepEqual(state(), { saving: false, invalid: false })
})
