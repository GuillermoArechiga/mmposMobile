import { useCallback, useEffect, useRef, useState } from 'react'
import { StyleSheet, View } from 'react-native'
import * as Crypto from 'expo-crypto'
import { useTranslation } from 'react-i18next'
import { serverText } from '@/i18n/serverText'
import { toAppError, userMessageKey, type AppError } from '@/shared/api/errors'
import { SelectField } from '@/shared/ui/SelectField'
import { theme } from '@/shared/theme/theme'
import { Text } from '@/shared/ui/Text'
import { TextField } from '@/shared/ui/TextField'
import { isAnsweredHere } from '@/shared/lan/rpc'
import { useEffectiveLocationId, useLocationStore } from '@/features/location/store/useLocationStore'
import { FormActions } from '@/features/item/components/form/FormActions'
import { itemService } from '@/features/item/services/itemService'
import { parseCost, planQuickSave, quickAmount } from '../domain/quickInventory'
import { countDelta, parseCount, parseThreshold } from '../domain/stock'
import { defaultWeightUnit, formatKgAs, toKg, type WeightUnit } from '../domain/weightUnits'
import { useInventoryText } from '../hooks/useInventoryText'
import { inventoryService } from '../services/inventoryService'
import type { StockEntry } from '../schemas'
import { QuantityField } from './QuantityField'

const show = (kg: number | null | undefined, weight: boolean, unit: WeightUnit) => (kg === null || kg === undefined ? '' : weight ? formatKgAs(kg, unit) : String(Number(kg)))

/**
 * Loads this item's row at the chosen location (it may not exist there yet) so the delta is computed against the REAL
 * current quantity, never against a stale number from the list.
 */
function useStockAt(entry: StockEntry, locationId: string | null) {
  const [record, setRecord] = useState<StockEntry | null>(entry)
  const [loading, setLoading] = useState(false)
  const read = useCallback(() => inventoryService.stockForItem({ locationId, itemId: entry.itemId, variationId: entry.variationId }), [entry.itemId, entry.variationId, locationId])
  useEffect(() => {
    let active = true
    // eslint-disable-next-line react-hooks/set-state-in-effect
    setLoading(true)
    read()
      .then((rec) => active && setRecord(rec))
      .catch(() => active && setRecord(null))
      .finally(() => active && setLoading(false))
    return () => {
      active = false
    }
  }, [read])
  /** Reads it again; answers what there is now. */
  const reload = async () => {
    const now = await read().catch(() => null)
    if (now) setRecord(now)
    return now
  }
  return { record, loading, reload }
}

/** Sold or received by someone else while it was being counted (engine/admin.js). */
const stockMoved = (error: AppError) => error.serverMessage === 'STOCK_CHANGED'

function LocationSelect({ value, onChange }: { value: string | null; onChange: (id: string) => void }) {
  const { t } = useTranslation('inventory')
  const locations = useLocationStore((s) => s.locations)
  // A main POS only has, and only changes, the stock of its own location.
  if (isAnsweredHere()) return null
  return <SelectField label={t('locationLabel')} value={value ?? ''} options={locations.filter((l) => l.isActive).map((l) => ({ value: l.id, label: l.name }))} onChange={onChange} />
}

/** Correct stock by typing the real count: the change is computed and saved as an ADJUSTMENT with a mandatory reason. */
export function AdjustForm({ entry, onClose, onDone }: { entry: StockEntry; onClose: () => void; onDone: () => void }) {
  const { t } = useInventoryText()
  const globalLocation = useEffectiveLocationId('inventory')
  const weight = entry.soldByWeight
  const [locationId, setLocationId] = useState<string | null>(entry.locationId ?? globalLocation)
  const { record, loading, reload } = useStockAt(entry, locationId)
  const [unit, setUnit] = useState<WeightUnit>(weight ? defaultWeightUnit(entry.quantity) : 'kg')
  // Empty, with today's quantity as the hint: typed over a filled-in 19, "15" became 1915.
  const [typed, setTyped] = useState('')
  const [reason, setReason] = useState('')
  const [error, setError] = useState<string | null>(null)
  const [failure, setFailure] = useState<AppError | null>(null)
  const [busy, setBusy] = useState(false)

  // Another location is another count.
  const [seenFor, setSeenFor] = useState<StockEntry | null>(record)
  if (record !== seenFor && !loading) {
    setSeenFor(record)
    setTyped('')
  }

  const counted = parseCount(typed, weight, unit)
  const delta = countDelta(counted, record?.quantity ?? 0)

  function changeUnit(next: WeightUnit) {
    if (next === unit) return
    setTyped((prev) => (prev === '' ? '' : formatKgAs(toKg(prev, unit), next)))
    setUnit(next)
  }

  async function save() {
    if (delta === null || delta === 0 || !locationId) return
    if (!reason.trim()) return setError(t('reasonRequiredError'))
    setError(null)
    setBusy(true)
    setFailure(null)
    try {
      await inventoryService.adjust({ locationId, itemId: entry.itemId, variationId: entry.variationId, type: 'ADJUSTMENT', quantity: delta, reason: reason.trim(), expectedVersion: record?.version ?? undefined })
      onDone()
    } catch (err) {
      const failed = toAppError(err)
      const now = stockMoved(failed) ? await reload() : null
      if (now) setError(t('stockChangedConflict', { qty: weight ? `${formatKgAs(now.quantity, unit)} ${unit}` : now.quantity }))
      else setFailure(failed)
    } finally {
      setBusy(false)
    }
  }

  return (
    <>
      <LocationSelect value={locationId} onChange={setLocationId} />
      <QuantityField label={t('exactQtyLabel')} value={typed} onChange={setTyped} weight={weight} unit={unit} onUnitChange={changeUnit} placeholder={show(record?.quantity ?? 0, weight, unit)} delta={delta} loading={loading} />
      <TextField label={`${t('reasonLabel')} ${t('reasonRequired')}`} value={reason} onChangeText={setReason} placeholder={t('exactQtyPlaceholderReason')} error={error} />
      {failure ? (
        <Text variant="caption" tone="error">
          {serverText(failure.serverMessage) ?? t(userMessageKey(failure))}
        </Text>
      ) : null}
      <FormActions label={t('save')} onConfirm={() => void save()} onCancel={onClose} loading={busy} disabled={loading || delta === null || delta === 0} />
    </>
  )
}

/** Fix the starting stock and the min / max alert thresholds; a new location just initializes a row. */
export function ThresholdsForm({ entry, onClose, onDone }: { entry: StockEntry; onClose: () => void; onDone: () => void }) {
  const { t } = useTranslation('inventory')
  const globalLocation = useEffectiveLocationId('inventory')
  const weight = entry.soldByWeight
  const [locationId, setLocationId] = useState<string | null>(entry.locationId ?? globalLocation)
  const { record, loading, reload } = useStockAt(entry, locationId)
  const [unit, setUnit] = useState<WeightUnit>(weight ? defaultWeightUnit(entry.quantity) : 'kg')
  const [qty, setQty] = useState(show(entry.quantity, weight, unit))
  const [min, setMin] = useState(show(entry.minStock, weight, unit))
  const [max, setMax] = useState(show(entry.maxStock, weight, unit))
  const [failure, setFailure] = useState<AppError | null>(null)
  const [busy, setBusy] = useState(false)

  const [seenFor, setSeenFor] = useState<StockEntry | null>(record)
  if (record !== seenFor && !loading) {
    setSeenFor(record)
    setQty(show(record?.quantity ?? 0, weight, unit))
    setMin(show(record?.minStock, weight, unit))
    setMax(show(record?.maxStock, weight, unit))
  }

  const counted = parseCount(qty, weight, unit)
  const exists = Boolean(record?.id)
  const delta = exists ? countDelta(counted, record?.quantity ?? 0) : null

  function changeUnit(next: WeightUnit) {
    if (next === unit) return
    const convert = (text: string) => (text === '' ? '' : formatKgAs(toKg(text, unit), next))
    setQty(convert)
    setMin(convert)
    setMax(convert)
    setUnit(next)
  }

  async function save() {
    if (!Number.isFinite(counted) || !locationId) return
    setBusy(true)
    setFailure(null)
    try {
      const minStock = parseThreshold(min, weight, unit)
      const maxStock = parseThreshold(max, weight, unit)
      if (!record?.id) {
        await inventoryService.init({ locationId, itemId: entry.itemId, variationId: entry.variationId, quantity: counted, minStock, maxStock })
      } else {
        if (delta) await inventoryService.adjust({ locationId, itemId: entry.itemId, variationId: entry.variationId, type: 'ADJUSTMENT', quantity: delta, reason: t('stockCorrectionReason'), expectedVersion: record.version ?? undefined })
        await inventoryService.updateThresholds({ inventoryItemId: record.id, minStock, maxStock })
      }
      onDone()
    } catch (err) {
      const failed = toAppError(err)
      setFailure(failed)
      if (stockMoved(failed)) await reload()
    } finally {
      setBusy(false)
    }
  }

  return (
    <>
      <LocationSelect value={locationId} onChange={setLocationId} />
      <QuantityField label={t('startingQtyLabel')} value={qty} onChange={setQty} weight={weight} unit={unit} onUnitChange={changeUnit} delta={delta} loading={loading} />
      <TextField label={t('minStockLabel')} value={min} onChangeText={setMin} keyboardType="decimal-pad" placeholder={t('minStockPlaceholder')} editable={!loading} />
      <Text variant="caption" tone="muted">
        {t('minStockHint')}
      </Text>
      <TextField label={t('maxStockLabel')} value={max} onChangeText={setMax} keyboardType="decimal-pad" placeholder={t('maxStockPlaceholder')} editable={!loading} />
      {failure ? (
        <Text variant="caption" tone="error">
          {serverText(failure.serverMessage) ?? t(userMessageKey(failure))}
        </Text>
      ) : null}
      <FormActions label={t('save')} onConfirm={() => void save()} onCancel={onClose} loading={busy} disabled={loading || !Number.isFinite(counted)} />
    </>
  )
}

/** Goods arrived for this product: the amount (g / kg for weighed items), an optional new cost and a note; one restock. */
export function AddStockForm({ entry, onClose, onDone }: { entry: StockEntry; onClose: () => void; onDone: () => void }) {
  const { t } = useTranslation('inventory')
  const globalLocation = useEffectiveLocationId('inventory')
  const weight = entry.soldByWeight
  const [locationId, setLocationId] = useState<string | null>(entry.locationId ?? globalLocation)
  const { record, loading } = useStockAt(entry, locationId)
  const [unit, setUnit] = useState<WeightUnit>(weight ? defaultWeightUnit(entry.quantity) : 'kg')
  const [typed, setTyped] = useState('')
  const [cost, setCost] = useState('')
  const [note, setNote] = useState('')
  const [invalid, setInvalid] = useState(false)
  const [failure, setFailure] = useState<AppError | null>(null)
  const [busy, setBusy] = useState(false)
  // Pressing save again after an error never adds the stock twice; once it is in, only the cost is left.
  const requestIdRef = useRef<string | null>(null)
  const [stockSaved, setStockSaved] = useState(false)

  const amount = quickAmount(typed, weight, unit)
  const plan = planQuickSave({ mode: 'add', amount, current: record?.quantity ?? null })

  function changeUnit(next: WeightUnit) {
    if (next === unit) return
    setTyped((prev) => (prev === '' ? '' : formatKgAs(toKg(prev, unit), next)))
    setUnit(next)
  }

  async function save() {
    if (!locationId) return
    if (!stockSaved && plan.kind !== 'restock') return setInvalid(true)
    setInvalid(false)
    setBusy(true)
    setFailure(null)
    try {
      if (!stockSaved && plan.kind === 'restock') {
        requestIdRef.current ??= Crypto.randomUUID()
        await inventoryService.batchRestock({ locationId, items: [{ itemId: entry.itemId, variationId: entry.variationId, quantity: plan.quantity, movementDate: null }], reason: note.trim() || null, requestId: requestIdRef.current })
        setStockSaved(true)
      }
      const newCost = parseCost(cost)
      if (newCost !== null) {
        if (entry.variationId) await itemService.updateVariation({ id: entry.variationId, cost: newCost })
        else await itemService.update({ id: entry.itemId, cost: newCost })
      }
      onDone()
    } catch (err) {
      setFailure(toAppError(err))
    } finally {
      setBusy(false)
    }
  }

  return (
    <>
      <View pointerEvents={stockSaved ? 'none' : 'auto'} style={stockSaved ? styles.locked : styles.group}>
        <LocationSelect value={locationId} onChange={setLocationId} />
        <QuantityField
          label={t('quickAmountToAdd')}
          value={typed}
          onChange={setTyped}
          weight={weight}
          unit={unit}
          onUnitChange={changeUnit}
          placeholder="0"
          error={invalid ? t('restockEnterQty') : null}
          delta={plan.kind === 'restock' ? plan.quantity : null}
          loading={loading}
        />
      </View>
      {stockSaved ? (
        <Text variant="caption" tone="muted">
          {t('restockStockSaved')}
        </Text>
      ) : null}
      <TextField label={t('restockColumnCost')} value={cost} onChangeText={setCost} keyboardType="decimal-pad" placeholder={t('quickAddCostPlaceholder')} />
      <TextField label={t('quickAddNoteLabel')} value={note} onChangeText={setNote} placeholder={t('quickAddNotePlaceholder')} />
      {failure ? (
        <Text variant="caption" tone="error">
          {serverText(failure.serverMessage) ?? t(userMessageKey(failure))}
        </Text>
      ) : null}
      <FormActions label={t('save')} onConfirm={() => void save()} onCancel={onClose} loading={busy} disabled={loading} />
    </>
  )
}

const styles = StyleSheet.create({
  group: { gap: theme.space.md },
  locked: { gap: theme.space.md, opacity: 0.5 }
})
