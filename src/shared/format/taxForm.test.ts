import assert from 'node:assert/strict'
import { describe, it } from 'node:test'
import { taxFormFrom, taxInput, validTaxPercent } from './taxForm.ts'

describe('tax form', () => {
  it('shows the saved rate as a percentage and sends it back', () => {
    const form = taxFormFrom({ taxRate: 0.16, pricesIncludeTax: false })
    assert.deepEqual(form, { taxPercent: '16', pricesIncludeTax: 'no' })
    assert.deepEqual(taxInput(form), { taxRate: 0.16, pricesIncludeTax: false })
  })

  it('keeps "not set" apart from zero', () => {
    assert.deepEqual(taxInput(taxFormFrom({})), { taxRate: null, pricesIncludeTax: null })
    assert.equal(taxInput({ taxPercent: '0', pricesIncludeTax: 'none' }).taxRate, 0)
  })

  it('takes a decimal comma and refuses what is not a percentage', () => {
    assert.equal(taxInput({ taxPercent: '8,5', pricesIncludeTax: 'yes' }).taxRate, 0.085)
    assert.equal(validTaxPercent('8,5'), true)
    assert.equal(validTaxPercent('101'), false)
    assert.equal(validTaxPercent('abc'), false)
  })
})
