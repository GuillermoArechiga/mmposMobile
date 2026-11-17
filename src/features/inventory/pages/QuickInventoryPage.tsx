import { useEffect, useRef, useState } from 'react'
import { StyleSheet, View } from 'react-native'
import { useTranslation } from 'react-i18next'
import { Package, PackagePlus, ScanBarcode, Search, SlidersHorizontal, X } from 'lucide-react-native'
import { toAppError, userMessageKey, type AppError } from '@/shared/api/errors'
import { useDebouncedValue } from '@/shared/hooks/useDebouncedValue'
import { useFormatters } from '@/shared/hooks/useFormatters'
import { useLiveQuery } from '@/shared/hooks/useLiveQuery'
import { queryKey } from '@/shared/query/queryState'
import { withOpacity } from '@/shared/theme/color'
import { theme } from '@/shared/theme/theme'
import { Alert } from '@/shared/ui/Alert'
import { useBarcodeScan } from '@/shared/ui/BarcodeScanButton'
import { Button } from '@/shared/ui/Button'
import { Card } from '@/shared/ui/Card'
import { QueryBoundary } from '@/shared/ui/QueryBoundary'
import { Row } from '@/shared/ui/Row'
import { SegmentedControl } from '@/shared/ui/SegmentedControl'
import { Bone, ListSkeleton, SkeletonGroup } from '@/shared/ui/Skeleton'
import { Text } from '@/shared/ui/Text'
import { TextField } from '@/shared/ui/TextField'
import { itemService } from '@/features/item/services/itemService'
import type { Item } from '@/features/item/schemas'
import { useLocationStore } from '@/features/location/store/useLocationStore'
import { AppScreen } from '@/features/shell/components/AppScreen'
import { parseCost, planQuickSave, previewDelta, quickAmount, resolveScannedEntry, startingAmount, type QuickMode } from '../domain/quickInventory'
import { entryTitle, restockEntries, sameUnit, type RestockEntry } from '../domain/restock'
import { defaultWeightUnit, formatKgAs, toKg, type WeightUnit } from '../domain/weightUnits'
import { inventoryService } from '../services/inventoryService'
import type { StockEntry } from '../schemas'
import { QuantityField } from '../components/QuantityField'

/**
 * The web's quick inventory (a phone page): scan or search a product, see its current stock, then add stock or set
 * the new total, with an optional new cost and note. One product at a time, then straight back to scanning.
 */
export function QuickInventoryPage() {
  const { t } = useTranslation('inventory')
  const format = useFormatters()
  const loaded = useLocationStore((s) => s.loaded)
  const selectedLocationId = useLocationStore((s) => s.selectedLocationId)
  const locations = useLocationStore((s) => s.locations)
  // One active location is the common case: nothing to pick. Several: the scope bar under the header chooses one.
  const active = locations.filter((l) => l.isActive)
  const locationId = selectedLocationId ?? (active.length === 1 ? active[0].id : null)

  const [query, setQuery] = useState('')
  const debounced = useDebouncedValue(query.trim(), 350)
  const [selected, setSelected] = useState<RestockEntry | null>(null)
  const [mode, setMode] = useState<QuickMode>('add')
  const [amount, setAmount] = useState('')
  const [unit, setUnit] = useState<WeightUnit>('kg')
  const [cost, setCost] = useState('')
  const [note, setNote] = useState('')
  const [scanning, setScanning] = useState(false)
  const [notFound, setNotFound] = useState<string | null>(null)
  const [busy, setBusy] = useState(false)
  const [failure, setFailure] = useState<AppError | null>(null)
  const [invalid, setInvalid] = useState(false)
  const [message, setMessage] = useState<{ kind: 'success' | 'info'; text: string } | null>(null)

  const stock = useLiveQuery<StockEntry[]>({
    cacheKey: queryKey(locationId ?? 'none', 'stock'),
    fetcher: () => inventoryService.stock(locationId),
    enabled: loaded && locationId !== null
  })
  const search = useLiveQuery<Item[]>({
    cacheKey: queryKey('all', 'quickSearch', { q: debounced }),
    fetcher: () => itemService.list({ search: debounced }),
    enabled: debounced !== ''
  })

  // The success line goes away by itself.
  const messageTimer = useRef<ReturnType<typeof setTimeout> | null>(null)
  useEffect(() => () => void (messageTimer.current && clearTimeout(messageTimer.current)), [])
  const flash = (next: { kind: 'success' | 'info'; text: string }) => {
    setMessage(next)
    if (messageTimer.current) clearTimeout(messageTimer.current)
    messageTimer.current = setTimeout(() => setMessage(null), 3000)
  }

  const weight = Boolean(selected?.soldByWeight)
  const stockRows = stock.data
  const current = selected && stockRows ? (stockRows.find((s) => sameUnit(s, selected))?.quantity ?? null) : null
  const stockLoading = selected !== null && stockRows === null
  const amountNumber = quickAmount(amount, weight, unit)
  const delta = selected ? previewDelta({ mode, amount: amountNumber, current }) : null

  const reset = () => {
    setSelected(null)
    setQuery('')
    setNotFound(null)
    setFailure(null)
    setInvalid(false)
  }
  const select = (entry: RestockEntry) => {
    const startUnit = entry.soldByWeight ? defaultWeightUnit(stockRows?.find((s) => sameUnit(s, entry))?.quantity) : 'kg'
    setSelected(entry)
    setMode('add')
    setAmount('')
    setUnit(startUnit)
    setCost('')
    setNote('')
    setNotFound(null)
    setFailure(null)
    setInvalid(false)
    setMessage(null)
  }
  const changeMode = (next: QuickMode) => {
    setMode(next)
    setInvalid(false)
    setAmount(startingAmount(next, current, weight, unit))
  }
  const changeUnit = (next: WeightUnit) => {
    if (next === unit) return
    setAmount((prev) => (prev === '' ? '' : formatKgAs(toKg(prev, unit), next)))
    setUnit(next)
  }

  // A scanned code is an exact value: find the product whose own barcode / SKU matches and jump straight to it.
  const handleScan = async (code: string) => {
    setNotFound(null)
    setQuery(code)
    setScanning(true)
    try {
      const entries = restockEntries(await itemService.list({ search: code }))
      const found = resolveScannedEntry(code, entries)
      if (found) select(found)
      else if (entries.length === 0) setNotFound(code)
      // Ambiguous (rare): the search below lists the candidates to pick from.
    } catch (err) {
      setFailure(toAppError(err))
    } finally {
      setScanning(false)
    }
  }
  const { start, scanner } = useBarcodeScan((code) => void handleScan(code))

  async function save() {
    if (!selected || !locationId) return
    const plan = planQuickSave({ mode, amount: amountNumber, current })
    if (plan.kind === 'invalid') return setInvalid(true)
    setInvalid(false)
    setFailure(null)
    setBusy(true)
    try {
      if (plan.kind === 'restock') {
        await inventoryService.batchRestock({ locationId, items: [{ itemId: selected.itemId, variationId: selected.variationId, quantity: plan.quantity, movementDate: null }], reason: note.trim() || null })
      } else if (plan.kind === 'adjust') {
        await inventoryService.adjust({ locationId, itemId: selected.itemId, variationId: selected.variationId, type: 'ADJUSTMENT', quantity: plan.quantity, reason: note.trim() || t('quickCountReason') })
      } else if (plan.kind === 'init') {
        await inventoryService.init({ locationId, itemId: selected.itemId, variationId: selected.variationId, quantity: plan.quantity, minStock: null, maxStock: null })
      }
      const newCost = parseCost(cost)
      if (newCost !== null) {
        if (selected.variationId) await itemService.updateVariation({ id: selected.variationId, cost: newCost })
        else await itemService.update({ id: selected.itemId, cost: newCost })
      }
      const name = entryTitle(selected)
      flash(plan.kind === 'none' ? { kind: 'info', text: t('quickNoChange') } : { kind: 'success', text: t(mode === 'add' ? 'quickAddSuccess' : 'quickAdjustSuccess', { name }) })
      reset()
      void stock.refetch()
    } catch (err) {
      setFailure(toAppError(err))
    } finally {
      setBusy(false)
    }
  }

  return (
    <AppScreen icon={ScanBarcode} hue="teal" title={t('quickAddTitle')} subtitle={t('quickAddSubtitle')} backTo="/manager/inventory" onRefresh={() => Promise.all([stock.refetch(), debounced ? search.refetch() : null])}>
      {message ? <Alert kind={message.kind} message={message.text} /> : null}
      {loaded && locationId === null ? <Alert kind="warning" message={t('quickAddNoLocation')} /> : null}
      {failure && !selected ? <Alert message={failure.serverMessage ?? t(userMessageKey(failure))} /> : null}
      {notFound ? <Alert kind="warning" message={t('scanNotFound', { code: notFound })} /> : null}

      {selected === null ? (
        <>
          <Button label={scanning ? t('quickScanning') : t('scanTitle')} icon={ScanBarcode} onPress={start} loading={scanning} disabled={locationId === null} />
          <View style={styles.divider}>
            <View style={styles.rule} />
            <Text variant="label">{t('quickAddOrSearch')}</Text>
            <View style={styles.rule} />
          </View>
          <TextField
            icon={Search}
            placeholder={t('quickAddSearchPlaceholder')}
            value={query}
            onChangeText={setQuery}
            onClear={() => setQuery('')}
            clearLabel={t('quickClearSearch')}
            onScan={(code) => void handleScan(code)}
            autoCapitalize="none"
            autoCorrect={false}
            returnKeyType="search"
          />
          {debounced ? (
            <QueryBoundary state={search} skeleton={<ListSkeleton rows={3} />} onRetry={() => void search.refetch()} isEmpty={(items) => restockEntries(items).length === 0} emptyMessage={t('restockNoResults')}>
              {(items) => (
                <Card>
                  {restockEntries(items).map((entry) => (
                    <Row key={entry.key} title={entryTitle(entry)} subtitle={entry.barcode ?? entry.sku} onPress={() => select(entry)} chevron />
                  ))}
                </Card>
              )}
            </QueryBoundary>
          ) : null}
        </>
      ) : (
        <Card style={styles.panel}>
          <View style={styles.head}>
            <View style={styles.iconTile}>
              <Package size={18} color={theme.color.hue.teal} />
            </View>
            <View style={styles.flex}>
              <Text weight="bold" numberOfLines={2}>
                {entryTitle(selected)}
              </Text>
              {selected.categoryName ? (
                <Text variant="caption" tone="muted" numberOfLines={1}>
                  {selected.categoryName}
                </Text>
              ) : null}
            </View>
            <Button variant="ghost" size="sm" block={false} icon={X} label={t('quickChangeProduct')} onPress={reset} disabled={busy} />
          </View>

          <View style={styles.stock}>
            <Text variant="caption" weight="semibold" tone="muted">
              {t('quickCurrentStock')}
            </Text>
            {stockLoading ? (
              <SkeletonGroup>
                <Bone width={64} height={22} />
              </SkeletonGroup>
            ) : current === null ? (
              <Text variant="caption" tone="subtle">
                {t('restockNotTracked')}
              </Text>
            ) : (
              <Text variant="money">{weight ? `${formatKgAs(current, unit)} ${unit}` : format.number(current, 3)}</Text>
            )}
          </View>

          <SegmentedControl
            options={[
              { value: 'add', label: t('quickModeAdd'), icon: PackagePlus },
              { value: 'adjust', label: t('quickModeAdjust'), icon: SlidersHorizontal }
            ]}
            value={mode}
            onChange={changeMode}
          />
          <QuantityField
            label={mode === 'add' ? t('quickAmountToAdd') : t('quickNewTotal')}
            value={amount}
            onChange={setAmount}
            weight={weight}
            unit={unit}
            onUnitChange={changeUnit}
            placeholder="0"
            error={invalid ? t('restockEnterQty') : null}
            delta={delta}
          />
          <TextField label={t('restockColumnCost')} value={cost} onChangeText={setCost} placeholder={t('quickAddCostPlaceholder')} keyboardType="decimal-pad" />
          <TextField label={t('quickAddNoteLabel')} value={note} onChangeText={setNote} placeholder={t('quickAddNotePlaceholder')} />
          {failure ? <Alert message={failure.serverMessage ?? t(userMessageKey(failure))} /> : null}
          <Button label={t('quickSaveButton')} onPress={() => void save()} loading={busy} disabled={stockLoading || locationId === null} />
        </Card>
      )}
      {scanner}
    </AppScreen>
  )
}

const styles = StyleSheet.create({
  flex: { flex: 1 },
  divider: { flexDirection: 'row', alignItems: 'center', gap: theme.space.md },
  rule: { flex: 1, height: theme.borderWidth, backgroundColor: theme.color.border },
  panel: { gap: theme.space.lg, padding: theme.space.lg },
  head: { flexDirection: 'row', alignItems: 'center', gap: theme.space.md },
  iconTile: { width: 40, height: 40, borderRadius: theme.radius.box, alignItems: 'center', justifyContent: 'center', backgroundColor: withOpacity(theme.color.hue.teal, 0.12) },
  stock: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', minHeight: 48, paddingHorizontal: theme.space.md, borderRadius: theme.radius.box, backgroundColor: theme.color.page }
})
