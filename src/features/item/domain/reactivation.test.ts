import assert from 'node:assert/strict'
import { describe, it } from 'node:test'
import { activationConflicts, type ReactivationItem } from './reactivation.ts'

const product = (over: Partial<ReactivationItem> & { id: string }): ReactivationItem => ({
  name: over.id,
  isActive: true,
  deletedAt: null,
  productType: 'SINGLE',
  sku: null,
  barcode: null,
  variations: [],
  ...over
})

const old = product({ id: 'old', name: 'Pastisetas', isActive: false, barcode: '7500' })

describe('turning a product back on', () => {
  it('has nothing to report when no data is repeated', () => {
    assert.deepEqual(activationConflicts([old, product({ id: 'other', barcode: '1' })], old), [])
  })

  it('reports the code an active product now uses', () => {
    const [conflict] = activationConflicts([old, product({ id: 'new', barcode: '7500' })], old)
    assert.equal(conflict?.field, 'barcode')
    assert.equal(conflict?.otherName, 'new')
  })

  it('ignores a code that only another off product has', () => {
    assert.deepEqual(activationConflicts([old, product({ id: 'off', barcode: '7500', isActive: false })], old), [])
  })

  it('accepts a cleared code, and rejects a new one that even an off product holds', () => {
    const items = [old, product({ id: 'new', barcode: '7500' }), product({ id: 'off', barcode: '111', isActive: false })]
    assert.deepEqual(activationConflicts(items, old, { ':barcode': '' }), [])
    assert.equal(activationConflicts(items, old, { ':barcode': '111' })[0]?.otherActive, false)
  })

  it('reports a name used in another case, and accepts a free one', () => {
    const items = [old, product({ id: 'new', name: 'pastisetas' })]
    assert.equal(activationConflicts(items, old)[0]?.field, 'name')
    assert.deepEqual(activationConflicts(items, old, { ':name': 'Pastisetas viejas' }), [])
  })

  it("checks a variation product's variations, not its own hidden code", () => {
    const withVariations = product({
      id: 'old',
      isActive: false,
      productType: 'VARIATION',
      barcode: 'hidden',
      variations: [{ id: 'v1', name: '80 gr', isActive: true, barcode: '75', deletedAt: null, sku: null }]
    })
    const items = [withVariations, product({ id: 'new', barcode: '75' }), product({ id: 'x', barcode: 'hidden' })]
    const conflicts = activationConflicts(items, withVariations)
    assert.deepEqual(conflicts.map((c) => [c.key, c.variationName]), [['v1:barcode', '80 gr']])
    assert.deepEqual(activationConflicts(items, withVariations, { 'v1:barcode': '76' }), [])
  })
})
