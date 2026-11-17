import { useEffect, useMemo, useState } from 'react'
import { StyleSheet, View } from 'react-native'
import { useTranslation } from 'react-i18next'
import { toAppError, userMessageKey, type AppError } from '@/shared/api/errors'
import { useDebouncedValue } from '@/shared/hooks/useDebouncedValue'
import { useFormatters } from '@/shared/hooks/useFormatters'
import { theme } from '@/shared/theme/theme'
import { Button } from '@/shared/ui/Button'
import { Card } from '@/shared/ui/Card'
import { DateField } from '@/shared/ui/DateField'
import { EmptyNote } from '@/shared/ui/EmptyNote'
import { Row } from '@/shared/ui/Row'
import { SectionCard } from '@/shared/ui/SectionCard'
import { Text } from '@/shared/ui/Text'
import { TextField } from '@/shared/ui/TextField'
import { toneColors } from '@/shared/ui/tone'
import { itemService } from '@/features/item/services/itemService'
import type { Item } from '@/features/item/schemas'
import { useLocationStore } from '@/features/location/store/useLocationStore'
import { costLines, resultingQty, restockEntries, sameUnit, toBatchItems, validLines, type RestockEntry, type RestockLine } from '../domain/restock'
import { formatKgAs, toKg, type WeightUnit } from '../domain/weightUnits'
import { inventoryService } from '../services/inventoryService'
import type { StockEntry } from '../schemas'
import { QuantityField } from './QuantityField'

const today = (): string => new Date().toISOString().split('T')[0]

/** "Add stock": search products, queue lines (qty, optional new cost, date), confirm them as one batch restock. */
export function RestockPage({ stock, onDone }: { stock: StockEntry[]; onDone: () => void }) {
  const { t } = useTranslation('inventory')
  const format = useFormatters()
  const locationId = useLocationStore((s) => s.selectedLocationId)
  const [query, setQuery] = useState('')
  const debounced = useDebouncedValue(query.trim(), 350)
  const [results, setResults] = useState<Item[]>([])
  const [lines, setLines] = useState<RestockLine[]>([])
  const [note, setNote] = useState('')
  const [busy, setBusy] = useState(false)
  const [message, setMessage] = useState<string | null>(null)
  const [failure, setFailure] = useState<AppError | null>(null)
  const [error, setError] = useState<string | null>(null)

  useEffect(() => {
    let active = true
    if (!debounced) {
      // eslint-disable-next-line react-hooks/set-state-in-effect
      setResults([])
      return
    }
    itemService
      .list({ search: debounced })
      .then((items) => active && setResults(items))
      .catch(() => active && setResults([]))
    return () => {
      active = false
    }
  }, [debounced])

  const entries = useMemo(() => restockEntries(results), [results])
  const pending = validLines(lines).length

  function add(entry: RestockEntry) {
    if (lines.some((l) => sameUnit(l, entry))) return
    const current = stock.find((s) => sameUnit(s, entry))?.quantity ?? null
    setLines((prev) => [...prev, { ...entry, lineId: `${entry.key}-${Date.now()}`, currentQty: current, qty: '', qtyUnit: 'kg', cost: '', date: today() }])
  }
  const patch = (lineId: string, change: Partial<RestockLine>) => setLines((prev) => prev.map((l) => (l.lineId === lineId ? { ...l, ...change } : l)))
  const changeUnit = (line: RestockLine, unit: WeightUnit) => {
    if (line.qtyUnit === unit) return
    patch(line.lineId, { qtyUnit: unit, qty: line.qty === '' ? '' : formatKgAs(toKg(line.qty, line.qtyUnit), unit) })
  }

  async function confirm() {
    setMessage(null)
    if (pending === 0) return setError(t('restockEnterQty'))
    if (!locationId) return setError(t('noLocation'))
    setError(null)
    setBusy(true)
    setFailure(null)
    try {
      const count = await inventoryService.batchRestock({ locationId, items: toBatchItems(lines), reason: note.trim() || null })
      // New costs apply after the restock succeeds (item-level and variation-level each have their own update).
      for (const l of costLines(lines)) {
        if (l.variationId) await itemService.updateVariation({ id: l.variationId, cost: Number(l.cost) })
        else await itemService.update({ id: l.itemId, cost: Number(l.cost) })
      }
      setMessage(t('restockSuccess', { count }))
      setLines([])
      setNote('')
      setQuery('')
      setResults([])
      onDone()
    } catch (err) {
      setFailure(toAppError(err))
    } finally {
      setBusy(false)
    }
  }

  return (
    <>
      <SectionCard title={t('restockFindHeading')} subtitle={t('restockSubtitle')}>
        <TextField label={t('restockSearchPlaceholder')} value={query} onChangeText={setQuery} onScan={setQuery} autoCapitalize="none" autoCorrect={false} />
        {!debounced ? (
          <Text variant="caption" tone="muted">
            {t('restockSearchHint')}
          </Text>
        ) : entries.length === 0 ? (
          <EmptyNote>{t('restockNoResults')}</EmptyNote>
        ) : (
          entries.map((entry) => {
            const current = stock.find((s) => sameUnit(s, entry))?.quantity
            return (
              <Row
                key={entry.key}
                title={entry.variationName ? `${entry.itemName} · ${entry.variationName}` : entry.itemName}
                subtitle={current === undefined ? t('restockNotTracked') : `${t('restockCurrentStock')}: ${format.number(current, 3)}`}
                onPress={() => add(entry)}
                chevron={false}
                right={<Text tone="primary">＋</Text>}
              />
            )
          })
        )}
      </SectionCard>

      <SectionCard
        title={t('restockPendingTitle')}
        action={lines.length > 0 ? <Button variant="ghost" label={t('restockClearAll')} onPress={() => setLines([])} /> : undefined}
      >
        {lines.length === 0 ? (
          <EmptyNote>{t('restockEmptyState')}</EmptyNote>
        ) : (
          lines.map((line) => {
            const after = resultingQty(line)
            return (
              <Card key={line.lineId}>
                <View style={styles.head}>
                  <View style={styles.flex}>
                    <Text weight="semibold">{line.variationName ? `${line.itemName} · ${line.variationName}` : line.itemName}</Text>
                    <Text variant="caption" tone="muted">
                      {t('restockLabelCurrent')}: {line.currentQty === null ? t('restockNotTracked') : format.number(line.currentQty, 3)}
                    </Text>
                  </View>
                  <Button variant="ghost" label="✕" onPress={() => setLines((prev) => prev.filter((l) => l.lineId !== line.lineId))} />
                </View>
                <QuantityField label={t('restockColumnAdd')} value={line.qty} onChange={(qty) => patch(line.lineId, { qty })} weight={line.soldByWeight} unit={line.qtyUnit} onUnitChange={(u) => changeUnit(line, u)} />
                {after !== null ? (
                  <Text variant="caption" style={{ color: toneColors('success').fg }}>
                    {t('restockColumnResult')}: {format.number(after, 3)}
                  </Text>
                ) : null}
                <TextField label={t('restockColumnCost')} value={line.cost} onChangeText={(cost) => patch(line.lineId, { cost })} keyboardType="decimal-pad" />
                <View style={styles.dateRow}>
                  <DateField label={t('restockColumnDate')} value={line.date} maxDay={today()} closeLabel={t('save')} onChange={(date) => patch(line.lineId, { date })} />
                </View>
              </Card>
            )
          })
        )}
        {lines.length > 0 ? (
          <>
            <TextField label={t('restockNotePlaceholder')} value={note} onChangeText={setNote} />
            {error ? (
              <Text variant="caption" tone="error">
                {error}
              </Text>
            ) : null}
            {failure ? (
              <Text variant="caption" tone="error">
                {failure.serverMessage ?? t(userMessageKey(failure))}
              </Text>
            ) : null}
            <Button label={`${busy ? t('restockProcessing') : t('restockConfirm')} (${pending})`} onPress={() => void confirm()} loading={busy} />
          </>
        ) : null}
        {message ? (
          <Text weight="semibold" style={{ color: toneColors('success').fg }}>
            {message}
          </Text>
        ) : null}
      </SectionCard>
    </>
  )
}

const styles = StyleSheet.create({
  head: { flexDirection: 'row', alignItems: 'center', gap: theme.space.md },
  flex: { flex: 1 },
  dateRow: { flexDirection: 'row' }
})
