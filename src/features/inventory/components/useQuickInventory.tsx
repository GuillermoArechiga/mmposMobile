import { useEffect, useRef, useState, type ReactNode } from 'react'
import * as Crypto from 'expo-crypto'
import { StyleSheet, View } from 'react-native'
import { useTranslation } from 'react-i18next'
import { Package, PackagePlus, ScanBarcode, Search, SlidersHorizontal, X } from 'lucide-react-native'
import { serverText } from '@/i18n/serverText'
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
import { parseCost, planQuickSave, previewDelta, quickAmount, resolveScannedEntry, startingAmount, type Confirmation, type QuickMode, type QuickSaveInput } from '../domain/quickInventory'
import { entryTitle, type RestockEntry } from '../domain/restock'
import { defaultWeightUnit, formatKgAs, toKg, type WeightUnit } from '../domain/weightUnits'
import { QuantityField } from './QuantityField'

/** Where quick inventory reads and writes: the cloud (manager mode) or the main device (inventory mode). */
export type QuickInventorySource = {
  /** Keeps this source's answers apart in the memory cache. */
  scope: string
  locationId: string | null
  /** Only adding what arrived: no counts and no costs. */
  addOnly?: boolean
  /** The sellable units matching a name, barcode or SKU. */
  search: (query: string) => Promise<RestockEntry[]>
  /** This unit's count at the location; null when it is not tracked there yet. */
  currentStock: (entry: RestockEntry) => Promise<number | null>
  /** `changed` is false when there was nothing to save. */
  save: (input: QuickSaveInput) => Promise<{ changed: boolean }>
}

/**
 * The web's quick inventory (a phone page): scan or search a product, see its current stock, then add stock or set
 * the new total, with an optional new cost and note. One product at a time, then straight back to scanning. Render
 * `content`; `refresh` re-reads what is on screen.
 */
export function useQuickInventory(source: QuickInventorySource): { content: ReactNode; refresh: () => Promise<unknown> } {
  const { t } = useTranslation('inventory')
  const { t: tAll } = useTranslation()
  const format = useFormatters()
  const { scope, locationId, addOnly = false } = source

  const [query, setQuery] = useState('')
  const debounced = useDebouncedValue(query.trim(), 350)
  // `round` makes every pick a new question: a count read before the last save must never pass for the current one.
  const [picked, setPicked] = useState<{ entry: RestockEntry; round: number } | null>(null)
  const selected = picked?.entry ?? null
  const [mode, setMode] = useState<QuickMode>('add')
  const [amount, setAmount] = useState('')
  // Null until the person types or chooses: a weighed item then follows the size of its count (g below 1 kg).
  const [chosenUnit, setUnit] = useState<WeightUnit | null>(null)
  const [cost, setCost] = useState('')
  const [note, setNote] = useState('')
  const [scanning, setScanning] = useState(false)
  const [notFound, setNotFound] = useState<string | null>(null)
  const [busy, setBusy] = useState(false)
  const [failure, setFailure] = useState<AppError | null>(null)
  const [invalid, setInvalid] = useState(false)
  const [message, setMessage] = useState<{ kind: 'success' | 'info'; text: string } | null>(null)

  const confirmationRef = useRef<Confirmation | null>(null)
  const [stockSaved, setStockSaved] = useState(false)

  const stock = useLiveQuery<{ round: number; quantity: number | null }>({
    cacheKey: queryKey(scope, 'quickStock', { locationId, round: picked?.round ?? 0 }),
    fetcher: async () => {
      if (!picked) throw new Error('nothing picked')
      return { round: picked.round, quantity: await source.currentStock(picked.entry) }
    },
    enabled: picked !== null && locationId !== null
  })
  const search = useLiveQuery<RestockEntry[]>({
    cacheKey: queryKey(scope, 'quickSearch', { locationId, q: debounced }),
    fetcher: () => source.search(debounced),
    enabled: debounced !== '' && locationId !== null
  })

  // The success line goes away by itself.
  const messageTimer = useRef<ReturnType<typeof setTimeout> | null>(null)
  useEffect(() => () => void (messageTimer.current && clearTimeout(messageTimer.current)), [])
  const flash = (next: { kind: 'success' | 'info'; text: string }) => {
    setMessage(next)
    if (messageTimer.current) clearTimeout(messageTimer.current)
    messageTimer.current = setTimeout(() => setMessage(null), 3000)
  }

  const known = picked && stock.data?.round === picked.round ? stock.data : null
  const current = known?.quantity ?? null
  const stockLoading = selected !== null && known === null && !stock.error
  const weight = Boolean(selected?.soldByWeight)
  const unit: WeightUnit = chosenUnit ?? (weight ? defaultWeightUnit(current) : 'kg')
  const amountNumber = quickAmount(amount, weight, unit)
  const delta = known ? previewDelta({ mode, amount: amountNumber, current }) : null

  const clearForm = () => {
    setNotFound(null)
    setFailure(null)
    setInvalid(false)
  }
  const reset = () => {
    setPicked(null)
    setQuery('')
    confirmationRef.current = null
    setStockSaved(false)
    clearForm()
  }
  const select = (entry: RestockEntry) => {
    setPicked({ entry, round: Date.now() })
    confirmationRef.current = null
    setStockSaved(false)
    setMode('add')
    setAmount('')
    setUnit(null)
    setCost('')
    setNote('')
    setMessage(null)
    clearForm()
  }
  const changeMode = (next: QuickMode) => {
    setMode(next)
    setInvalid(false)
    setUnit(unit)
    setAmount('')
  }
  const typeAmount = (text: string) => {
    setUnit(unit)
    setAmount(text)
  }
  const changeUnit = (next: WeightUnit) => {
    if (next === unit) return
    setAmount((prev) => (prev === '' ? '' : formatKgAs(toKg(prev, unit), next)))
    setUnit(next)
  }

  // A scanned code is an exact value: find the product whose own barcode / SKU matches and jump straight to it.
  const handleScan = async (code: string) => {
    setNotFound(null)
    setFailure(null)
    setQuery(code)
    setScanning(true)
    try {
      const entries = await source.search(code)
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
    if (!selected || !known) return
    if (planQuickSave({ mode, amount: amountNumber, current }).kind === 'invalid') return setInvalid(true)
    setInvalid(false)
    setFailure(null)
    setBusy(true)
    const confirmation = (confirmationRef.current ??= { requestId: Crypto.randomUUID(), stockSaved: false })
    try {
      const reason = note.trim() || (mode === 'adjust' ? t('quickCountReason') : null)
      const { changed } = await source.save({ entry: selected, mode, amount: amountNumber, current, cost: parseCost(cost), reason, confirmation })
      const name = entryTitle(selected)
      flash(changed ? { kind: 'success', text: t(mode === 'add' ? 'quickAddSuccess' : 'quickAdjustSuccess', { name }) } : { kind: 'info', text: t('quickNoChange') })
      reset()
    } catch (err) {
      const error = toAppError(err)
      setFailure(error)
      setStockSaved(confirmation.stockSaved)
      // The answer was lost, not necessarily the save: show the count as it is before anyone tries again.
      if (error.isConnectivity) void stock.refetch()
    } finally {
      setBusy(false)
    }
  }

  const failureText = failure ? (serverText(failure.serverMessage) ?? tAll(userMessageKey(failure))) : null

  const content = (
    <>
      {message ? <Alert kind={message.kind} message={message.text} /> : null}
      {failureText && !selected ? <Alert message={failureText} /> : null}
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
            onSubmitEditing={() => void (query.trim() && handleScan(query.trim()))}
            forReader
            autoCapitalize="none"
            autoCorrect={false}
            returnKeyType="search"
          />
          {debounced && locationId !== null ? (
            <QueryBoundary state={search} skeleton={<ListSkeleton rows={3} />} onRetry={() => void search.refetch()} isEmpty={(entries) => entries.length === 0} emptyMessage={t('restockNoResults')}>
              {(entries) => (
                <Card>
                  {entries.map((entry) => (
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

          {selected.untracked ? <Alert kind="warning" message={tAll('pos:stock.untracked')} /> : null}

          <View style={styles.stock}>
            <Text variant="caption" weight="semibold" tone="muted">
              {t('quickCurrentStock')}
            </Text>
            {stockLoading ? (
              <SkeletonGroup>
                <Bone width={64} height={22} />
              </SkeletonGroup>
            ) : !known ? (
              <Button variant="ghost" size="sm" block={false} label={tAll('pos:stock.retry')} onPress={() => void stock.refetch()} />
            ) : current === null ? (
              <Text variant="caption" tone="subtle">
                {t('restockNotTracked')}
              </Text>
            ) : (
              <Text variant="money">{weight ? `${formatKgAs(current, unit)} ${unit}` : format.number(current, 3)}</Text>
            )}
          </View>
          {!known && stock.error ? <Alert message={serverText(stock.error.serverMessage) ?? tAll(userMessageKey(stock.error))} /> : null}

          {/* Once the stock is in, only the cost can still be changed and sent. */}
          <View style={stockSaved ? styles.locked : styles.group} pointerEvents={stockSaved ? 'none' : 'auto'}>
            {addOnly ? null : (
              <SegmentedControl
                options={[
                  { value: 'add', label: t('quickModeAdd'), icon: PackagePlus },
                  { value: 'adjust', label: t('quickModeAdjust'), icon: SlidersHorizontal }
                ]}
                value={mode}
                onChange={changeMode}
              />
            )}
            <QuantityField
              label={mode === 'add' ? t('quickAmountToAdd') : t('quickNewTotal')}
              value={amount}
              onChange={typeAmount}
              weight={weight}
              unit={unit}
              onUnitChange={changeUnit}
              placeholder={startingAmount(mode, current, weight, unit) || '0'}
              error={invalid ? t('restockEnterQty') : null}
              delta={delta}
              loading={stockLoading}
            />
          </View>
          {stockSaved ? <Alert kind="warning" message={t('restockStockSaved')} /> : null}
          {addOnly ? null : <TextField label={t('restockColumnCost')} value={cost} onChangeText={setCost} placeholder={t('quickAddCostPlaceholder')} keyboardType="decimal-pad" />}
          <TextField label={t('quickAddNoteLabel')} value={note} onChangeText={setNote} placeholder={t('quickAddNotePlaceholder')} />
          {failureText ? <Alert message={failureText} /> : null}
          {failure?.isConnectivity ? <Alert kind="warning" message={tAll('pos:stock.checkBeforeRetry')} /> : null}
          <Button label={t('quickSaveButton')} onPress={() => void save()} loading={busy} disabled={!known || locationId === null} />
        </Card>
      )}
      {scanner}
    </>
  )

  return { content, refresh: () => Promise.all([picked ? stock.refetch() : null, debounced ? search.refetch() : null]) }
}

const styles = StyleSheet.create({
  flex: { flex: 1 },
  divider: { flexDirection: 'row', alignItems: 'center', gap: theme.space.md },
  rule: { flex: 1, height: theme.borderWidth, backgroundColor: theme.color.border },
  panel: { gap: theme.space.lg, padding: theme.space.lg },
  group: { gap: theme.space.lg },
  locked: { gap: theme.space.lg, opacity: 0.5 },
  head: { flexDirection: 'row', alignItems: 'center', gap: theme.space.md },
  iconTile: { width: 40, height: 40, borderRadius: theme.radius.box, alignItems: 'center', justifyContent: 'center', backgroundColor: withOpacity(theme.color.hue.teal, 0.12) },
  stock: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', minHeight: 48, paddingHorizontal: theme.space.md, borderRadius: theme.radius.box, backgroundColor: theme.color.page }
})
