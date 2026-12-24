import { useRef, useState } from 'react'
import { Pressable, StyleSheet, View } from 'react-native'
import * as Crypto from 'expo-crypto'
import { useTranslation } from 'react-i18next'
import { ArrowRight, Check, ChevronDown, Plus, Search, Trash2, Truck } from 'lucide-react-native'
import { serverText } from '@/i18n/serverText'
import { toAppError, userMessageKey, type AppError } from '@/shared/api/errors'
import { useDebouncedValue } from '@/shared/hooks/useDebouncedValue'
import { useFormatters } from '@/shared/hooks/useFormatters'
import { useLiveQuery } from '@/shared/hooks/useLiveQuery'
import { queryKey } from '@/shared/query/queryState'
import { withOpacity } from '@/shared/theme/color'
import { theme } from '@/shared/theme/theme'
import { Alert } from '@/shared/ui/Alert'
import { Button } from '@/shared/ui/Button'
import { Card } from '@/shared/ui/Card'
import { DateField } from '@/shared/ui/DateField'
import { EmptyNote } from '@/shared/ui/EmptyNote'
import { QueryBoundary } from '@/shared/ui/QueryBoundary'
import { ListSkeleton } from '@/shared/ui/Skeleton'
import { Text } from '@/shared/ui/Text'
import { TextField } from '@/shared/ui/TextField'
import { TextLink } from '@/shared/ui/TextLink'
import { toneColors } from '@/shared/ui/tone'
import { itemService } from '@/features/item/services/itemService'
import type { Item } from '@/features/item/schemas'
import { useEffectiveLocationId } from '@/features/location/store/useLocationStore'
import { resolveScannedEntry } from '../domain/quickInventory'
import { costLines, entryTitle, resultingQty, restockEntries, sameUnit, toBatchItems, validLines, type RestockEntry, type RestockLine } from '../domain/restock'
import { formatKgAs, toKg, type WeightUnit } from '../domain/weightUnits'
import { inventoryService } from '../services/inventoryService'
import type { StockEntry } from '../schemas'
import { QuantityField } from './QuantityField'
import { stockText } from './stockText'

const today = (): string => new Date().toISOString().split('T')[0]

/**
 * "Restock": find products (typing or scanning — a scan adds the product straight away), give each an amount, and
 * confirm them as one delivery. Cost and date are optional, so they stay folded until asked for.
 */
export function RestockPage({ stock, onDone }: { stock: StockEntry[]; onDone: () => void }) {
  const { t } = useTranslation('inventory')
  const format = useFormatters()
  const locationId = useEffectiveLocationId()
  const [query, setQuery] = useState('')
  const debounced = useDebouncedValue(query.trim(), 350)
  const [lines, setLines] = useState<RestockLine[]>([])
  const [extras, setExtras] = useState<ReadonlySet<string>>(new Set())
  const [note, setNote] = useState('')
  const [busy, setBusy] = useState(false)
  const [message, setMessage] = useState<string | null>(null)
  const [notice, setNotice] = useState<string | null>(null)
  const [failure, setFailure] = useState<AppError | null>(null)
  const [error, setError] = useState<string | null>(null)
  // Kept until the confirmation is finished, so pressing again never adds the stock twice.
  const requestIdRef = useRef<string | null>(null)
  // Set once the stock is in: from then on only the costs are left to send.
  const [savedCount, setSavedCount] = useState<number | null>(null)
  const locked = savedCount !== null

  function finishConfirmation() {
    requestIdRef.current = null
    setSavedCount(null)
    setLines([])
    setError(null)
    setFailure(null)
  }

  const search = useLiveQuery<Item[]>({
    cacheKey: queryKey('all', 'restockSearch', { q: debounced }),
    fetcher: () => itemService.list({ search: debounced }),
    enabled: debounced !== ''
  })

  const currentOf = (entry: RestockEntry) => stock.find((s) => sameUnit(s, entry))?.quantity ?? null
  const isAdded = (entry: RestockEntry) => lines.some((l) => sameUnit(l, entry))
  const pending = validLines(lines).length

  function add(entry: RestockEntry) {
    if (locked) return
    setMessage(null)
    setNotice(null)
    if (isAdded(entry)) return
    setLines((prev) => [...prev, { ...entry, lineId: `${entry.key}-${Date.now()}`, currentQty: currentOf(entry), qty: '', qtyUnit: 'kg', cost: '', date: today() }])
  }
  const remove = (lineId: string) => setLines((prev) => prev.filter((l) => l.lineId !== lineId))
  const patch = (lineId: string, change: Partial<RestockLine>) => setLines((prev) => prev.map((l) => (l.lineId === lineId ? { ...l, ...change } : l)))
  const changeUnit = (line: RestockLine, unit: WeightUnit) => {
    if (line.qtyUnit === unit) return
    patch(line.lineId, { qtyUnit: unit, qty: line.qty === '' ? '' : formatKgAs(toKg(line.qty, line.qtyUnit), unit) })
  }
  const toggleExtras = (lineId: string) =>
    setExtras((prev) => {
      const next = new Set(prev)
      if (next.has(lineId)) next.delete(lineId)
      else next.add(lineId)
      return next
    })

  // A scanned code is exact: add that product to the delivery at once; only an ambiguous code lists candidates.
  async function scan(code: string) {
    setNotice(null)
    try {
      const entries = restockEntries(await itemService.list({ search: code }))
      const found = resolveScannedEntry(code, entries)
      if (found) {
        add(found)
        setQuery('')
      } else if (entries.length === 0) setNotice(t('scanNotFound', { code }))
      else setQuery(code)
    } catch (err) {
      setFailure(toAppError(err))
    }
  }

  async function confirm() {
    setMessage(null)
    if (pending === 0) return setError(t('restockEnterQty'))
    if (!locationId) return setError(t('noLocation'))
    setError(null)
    setBusy(true)
    setFailure(null)
    try {
      let count = savedCount
      if (count === null) {
        requestIdRef.current ??= Crypto.randomUUID()
        count = await inventoryService.batchRestock({ locationId, items: toBatchItems(lines), reason: note.trim() || null, requestId: requestIdRef.current })
        setSavedCount(count)
      }
      // New costs apply after the restock succeeds (item-level and variation-level each have their own update).
      for (const l of costLines(lines)) {
        if (l.variationId) await itemService.updateVariation({ id: l.variationId, cost: Number(l.cost) })
        else await itemService.update({ id: l.itemId, cost: Number(l.cost) })
      }
      setMessage(t('restockSuccess', { count }))
      finishConfirmation()
      setExtras(new Set())
      setNote('')
      setQuery('')
      onDone()
    } catch (err) {
      setFailure(toAppError(err))
    } finally {
      setBusy(false)
    }
  }

  return (
    <>
      {message ? <Alert kind="success" message={message} /> : null}
      {!locationId ? <Alert kind="warning" message={t('noLocation')} /> : null}
      {notice ? <Alert kind="warning" message={notice} /> : null}

      <TextField
        icon={Search}
        placeholder={t('restockSearchPlaceholder')}
        value={query}
        onChangeText={setQuery}
        onClear={() => setQuery('')}
        clearLabel={t('quickClearSearch')}
        onScan={(code) => void scan(code)}
        autoCapitalize="none"
        autoCorrect={false}
        returnKeyType="search"
      />

      {debounced ? (
        <QueryBoundary state={search} skeleton={<ListSkeleton rows={3} />} onRetry={() => void search.refetch()} isEmpty={(items) => restockEntries(items).length === 0} emptyMessage={t('restockNoResults')}>
          {(items) => (
            <Card style={styles.flush}>
              {restockEntries(items).map((entry, index) => {
                const added = isAdded(entry)
                const current = currentOf(entry)
                return (
                  <Pressable
                    key={entry.key}
                    onPress={() => add(entry)}
                    disabled={added}
                    accessibilityRole="button"
                    accessibilityState={{ disabled: added }}
                    style={({ pressed }) => [styles.result, index === 0 ? null : styles.divider, pressed ? styles.pressed : null]}
                  >
                    <View style={styles.flex}>
                      <Text weight="medium" numberOfLines={1}>
                        {entryTitle(entry)}
                      </Text>
                      <Text variant="caption" tone="muted">
                        {current === null ? t('restockNotTracked') : `${t('restockCurrentStock')}: ${stockText(format.number, current, entry.soldByWeight)}`}
                      </Text>
                    </View>
                    {added ? (
                      <View style={styles.added}>
                        <Check size={14} color={theme.color.primary} />
                        <Text variant="caption" weight="semibold" tone="primary">
                          {t('restockAdded')}
                        </Text>
                      </View>
                    ) : (
                      <View style={styles.plus}>
                        <Plus size={18} color={theme.color.primary} />
                      </View>
                    )}
                  </Pressable>
                )
              })}
            </Card>
          )}
        </QueryBoundary>
      ) : null}

      <View style={styles.sectionHead}>
        <Truck size={16} color={theme.color.textSecondary} />
        <Text weight="semibold" style={styles.flex}>
          {t('restockPendingTitle')}
          {lines.length > 0 ? <Text tone="muted">{`  ${lines.length}`}</Text> : null}
        </Text>
        {lines.length > 0 ? <TextLink label={t('restockClearAll')} onPress={finishConfirmation} /> : null}
      </View>

      <View style={locked ? styles.locked : styles.lines} pointerEvents={locked ? 'none' : 'auto'}>
        {lines.length === 0 ? (
          <EmptyNote>{t('restockEmptyHint')}</EmptyNote>
        ) : (
          lines.map((line) => {
            const after = resultingQty(line)
            const open = extras.has(line.lineId)
            return (
              <Card key={line.lineId} style={styles.line}>
                <View style={styles.lineHead}>
                  <View style={styles.flex}>
                    <Text weight="semibold" numberOfLines={2}>
                      {entryTitle(line)}
                    </Text>
                    <View style={styles.flow}>
                      <Text variant="caption" tone="muted">
                        {line.currentQty === null ? t('restockNotTracked') : stockText(format.number, line.currentQty, line.soldByWeight)}
                      </Text>
                      {after !== null ? (
                        <>
                          <ArrowRight size={12} color={toneColors('success').fg} />
                          <Text variant="caption" weight="semibold" style={{ color: toneColors('success').fg }}>
                            {stockText(format.number, after, line.soldByWeight)}
                          </Text>
                        </>
                      ) : null}
                    </View>
                  </View>
                  <Pressable onPress={() => remove(line.lineId)} hitSlop={10} accessibilityRole="button" accessibilityLabel={t('restockRemove')} style={styles.remove}>
                    <Trash2 size={16} color={theme.color.error} />
                  </Pressable>
                </View>
                <QuantityField label={t('quickAmountToAdd')} value={line.qty} onChange={(qty) => patch(line.lineId, { qty })} weight={line.soldByWeight} unit={line.qtyUnit} onUnitChange={(u) => changeUnit(line, u)} placeholder="0" />
                <Pressable onPress={() => toggleExtras(line.lineId)} accessibilityRole="button" accessibilityState={{ expanded: open }} hitSlop={6} style={styles.more}>
                  <Text variant="caption" weight="semibold" tone="primary">
                    {t('restockMoreOptions')}
                  </Text>
                  <ChevronDown size={14} color={theme.color.primary} style={open ? styles.flip : undefined} />
                </Pressable>
                {open ? (
                  <View style={styles.extras}>
                    <View style={styles.flex}>
                      <TextField label={t('restockColumnCost')} value={line.cost} onChangeText={(cost) => patch(line.lineId, { cost })} keyboardType="decimal-pad" placeholder="—" />
                    </View>
                    <DateField label={t('restockColumnDate')} value={line.date} maxDay={today()} closeLabel={t('save')} onChange={(date) => patch(line.lineId, { date })} />
                  </View>
                ) : null}
              </Card>
            )
          })
        )}
      </View>
      {locked ? <Alert kind="warning" message={t('restockStockSaved')} /> : null}

      {lines.length > 0 ? (
        <>
          <TextField label={t('restockNotePlaceholder')} value={note} onChangeText={setNote} placeholder={t('quickAddNotePlaceholder')} />
          {error ? <Alert message={error} /> : null}
          {failure ? <Alert message={serverText(failure.serverMessage) ?? t(userMessageKey(failure))} /> : null}
          <Button icon={Check} label={busy ? t('restockProcessing') : t('restockConfirmCount', { count: pending })} onPress={() => void confirm()} loading={busy} disabled={!locationId} />
        </>
      ) : failure ? (
        <Alert message={serverText(failure.serverMessage) ?? t(userMessageKey(failure))} />
      ) : null}
    </>
  )
}

const styles = StyleSheet.create({
  flex: { flex: 1 },
  flush: { padding: 0, overflow: 'hidden' },
  result: { minHeight: 56, flexDirection: 'row', alignItems: 'center', gap: theme.space.md, paddingHorizontal: theme.space.lg, paddingVertical: theme.space.md },
  divider: { borderTopWidth: theme.borderWidth, borderTopColor: theme.color.border },
  pressed: { backgroundColor: theme.color.page },
  plus: { width: 32, height: 32, borderRadius: 16, alignItems: 'center', justifyContent: 'center', backgroundColor: theme.color.primaryTint },
  added: { flexDirection: 'row', alignItems: 'center', gap: 4 },
  sectionHead: { flexDirection: 'row', alignItems: 'center', gap: theme.space.sm, paddingTop: theme.space.sm },
  lines: { gap: theme.space.md },
  locked: { gap: theme.space.md, opacity: 0.5 },
  line: { gap: theme.space.md },
  lineHead: { flexDirection: 'row', alignItems: 'flex-start', gap: theme.space.md },
  flow: { flexDirection: 'row', alignItems: 'center', gap: theme.space.xs, marginTop: 2 },
  remove: { width: 32, height: 32, borderRadius: theme.radius.selector, alignItems: 'center', justifyContent: 'center', backgroundColor: withOpacity(theme.color.error, 0.1) },
  more: { flexDirection: 'row', alignItems: 'center', gap: 4, alignSelf: 'flex-start' },
  flip: { transform: [{ rotate: '180deg' }] },
  extras: { flexDirection: 'row', alignItems: 'flex-end', gap: theme.space.md }
})
