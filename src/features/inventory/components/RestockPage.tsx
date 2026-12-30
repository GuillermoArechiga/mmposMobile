import { useState } from 'react'
import { Pressable, StyleSheet, View } from 'react-native'
import { useTranslation } from 'react-i18next'
import { ArrowRight, Check, ChevronDown, Plus, Search, Trash2, Truck } from 'lucide-react-native'
import { useFormatters } from '@/shared/hooks/useFormatters'
import { withOpacity } from '@/shared/theme/color'
import { theme } from '@/shared/theme/theme'
import { Alert } from '@/shared/ui/Alert'
import { Button } from '@/shared/ui/Button'
import { Card } from '@/shared/ui/Card'
import { DateField, todayDay } from '@/shared/ui/DateField'
import { EmptyNote } from '@/shared/ui/EmptyNote'
import { QueryBoundary } from '@/shared/ui/QueryBoundary'
import { ListSkeleton } from '@/shared/ui/Skeleton'
import { Text } from '@/shared/ui/Text'
import { TextField } from '@/shared/ui/TextField'
import { TextLink } from '@/shared/ui/TextLink'
import { toneColors } from '@/shared/ui/tone'
import { itemService } from '@/features/item/services/itemService'
import { useEffectiveLocationId } from '@/features/location/store/useLocationStore'
import { entryTitle, resultingQty, restockEntries } from '../domain/restock'
import { useRestock, type RestockSource } from '../hooks/useRestock'
import { inventoryService } from '../services/inventoryService'
import type { StockEntry } from '../schemas'
import { QuantityField } from './QuantityField'
import { stockText } from './stockText'

const CLOUD: RestockSource = {
  search: async (text) => restockEntries(await itemService.list({ search: text })),
  save: (input) => inventoryService.batchRestock(input)
}

/**
 * "Restock": find products (typing or scanning — a scan adds the product straight away), give each an amount, and
 * confirm them as one delivery. Cost and date are optional, so they stay folded until asked for.
 */
export function RestockPage({ stock, onDone }: { stock: StockEntry[]; onDone: () => void }) {
  const { t } = useTranslation('inventory')
  const format = useFormatters()
  const locationId = useEffectiveLocationId('inventory')
  const [extras, setExtras] = useState<ReadonlySet<string>>(new Set())
  const restock = useRestock({
    stock,
    locationId,
    source: CLOUD,
    onDone: () => {
      setExtras(new Set())
      onDone()
    }
  })
  const { query, setQuery, search, lines, pending, note, setNote, busy, locked, message, notice, error, currentOf, isAdded, add, remove, patch, changeUnit, scan, confirm, clear } = restock
  const toggleExtras = (lineId: string) =>
    setExtras((prev) => {
      const next = new Set(prev)
      if (next.has(lineId)) next.delete(lineId)
      else next.add(lineId)
      return next
    })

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
        onSubmitEditing={() => void scan(query)}
        forReader
        autoCapitalize="none"
        autoCorrect={false}
        returnKeyType="search"
      />

      {restock.searching ? (
        <QueryBoundary state={search} skeleton={<ListSkeleton rows={3} />} onRetry={() => void search.refetch()} isEmpty={(entries) => entries.length === 0} emptyMessage={t('restockNoResults')}>
          {(entries) => (
            <Card style={styles.flush}>
              {entries.map((entry, index) => {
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
        {lines.length > 0 ? <TextLink label={t('restockClearAll')} onPress={clear} /> : null}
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
                    <DateField label={t('restockColumnDate')} value={line.date} maxDay={todayDay()} closeLabel={t('save')} onChange={(date) => patch(line.lineId, { date })} />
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
          <Button icon={Check} label={busy ? t('restockProcessing') : t('restockConfirmCount', { count: pending })} onPress={() => void confirm()} loading={busy} disabled={!locationId} />
        </>
      ) : error ? (
        <Alert message={error} />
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
