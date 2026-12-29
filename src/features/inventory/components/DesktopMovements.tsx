import { useState } from 'react'
import { StyleSheet, View } from 'react-native'
import { ListFilter, RefreshCw } from 'lucide-react-native'
import { useFormatters } from '@/shared/hooks/useFormatters'
import { useLiveQuery } from '@/shared/hooks/useLiveQuery'
import { useWindowClass } from '@/shared/layout/useWindowClass'
import { queryKey } from '@/shared/query/queryState'
import { theme } from '@/shared/theme/theme'
import { Badge } from '@/shared/ui/Badge'
import { Button } from '@/shared/ui/Button'
import { Card } from '@/shared/ui/Card'
import { ChoicePicker } from '@/shared/ui/ChoicePicker'
import { DataTable, type Column } from '@/shared/ui/DataTable'
import { Pager } from '@/shared/ui/Pager'
import { QueryBoundary } from '@/shared/ui/QueryBoundary'
import { ListSkeleton } from '@/shared/ui/Skeleton'
import { Text } from '@/shared/ui/Text'
import { TYPE_LABEL_KEY, TYPE_TONE, formatMovementQty, movementsPage, movementsPages, systemReasonKey } from '../domain/movements'
import { useInventoryText } from '../hooks/useInventoryText'
import type { Movement } from '../schemas'
import { inventoryService } from '../services/inventoryService'

const PAGE_SIZE = 50
const TYPES = ['ALL', 'SALE', 'RESTOCK', 'ADJUSTMENT', 'WASTE', 'TRANSFER'] as const
type TypeFilter = (typeof TYPES)[number]

/** The desktop's MovementList: the type, then every movement with the stock it left, why and by whom. */
export function DesktopMovements() {
  const { t } = useInventoryText()
  const { isCompact } = useWindowClass()
  const [type, setType] = useState<TypeFilter>('ALL')
  const [offset, setOffset] = useState(0)
  const typeParam = type === 'ALL' ? null : type
  const state = useLiveQuery({
    cacheKey: queryKey('main', 'movements', { type: typeParam, offset }),
    fetcher: () => inventoryService.movements({ locationId: null, type: typeParam, offset, limit: PAGE_SIZE })
  })
  const total = state.data?.total ?? 0
  const [page, pages] = [movementsPage(offset, PAGE_SIZE), movementsPages(total, PAGE_SIZE)]

  return (
    <>
      <View style={styles.toolbar}>
        <View style={isCompact ? styles.whole : styles.type}>
          <ChoicePicker<TypeFilter>
            icon={ListFilter}
            title={t('movementType')}
            options={TYPES.map((value) => ({ value, label: value === 'ALL' ? t('allTypes') : t(TYPE_LABEL_KEY[value]) }))}
            value={type}
            onChange={(next) => {
              setType(next)
              setOffset(0)
            }}
          />
        </View>
        <Button variant="ghost" block={false} icon={RefreshCw} label={t('refresh')} onPress={() => void state.refetch()} disabled={state.refreshing} />
        <Text variant="caption" tone="muted">
          {t('totalMovements', { count: total })}
        </Text>
      </View>
      <QueryBoundary state={state} skeleton={<ListSkeleton rows={8} />} onRetry={() => void state.refetch()} isEmpty={(data) => data.movements.length === 0} emptyMessage={t('noMovements')}>
        {(data) => (
          <>
            {isCompact ? (
              <View style={styles.cards}>
                {data.movements.map((movement) => (
                  <MovementCard key={movement.id} movement={movement} />
                ))}
              </View>
            ) : (
              <MovementTable rows={data.movements} />
            )}
            <Pager page={page} pages={pages} label={t('pageOf', { current: page, total: pages })} onSelect={(next) => setOffset((next - 1) * PAGE_SIZE)} disabled={state.refreshing} />
          </>
        )}
      </QueryBoundary>
    </>
  )
}

function useMovementText() {
  const { t } = useInventoryText()
  const format = useFormatters()
  return {
    when: (m: Movement) => (m.createdAt ? format.dateTime(m.createdAt) : null),
    after: (m: Movement) => (m.newQuantity === null ? null : format.number(m.newQuantity, 3)),
    reason: (m: Movement) => {
      const key = systemReasonKey(m.reason)
      return key ? t(key) : m.reason
    }
  }
}

function MovementTable({ rows }: { rows: readonly Movement[] }) {
  const { t } = useInventoryText()
  const text = useMovementText()
  const columns: Column<Movement>[] = [
    { key: 'date', label: t('columnDate'), width: 150, cell: text.when },
    { key: 'item', label: t('columnItem'), width: 180, cell: (m) => <Name movement={m} /> },
    { key: 'type', label: t('columnType'), width: 160, cell: (m) => <Type movement={m} /> },
    { key: 'qty', label: t('columnQty'), width: 90, right: true, cell: (m) => <Amount movement={m} /> },
    { key: 'stock', label: t('columnStock'), width: 80, right: true, cell: text.after },
    { key: 'reason', label: t('columnReason'), width: 180, cell: text.reason },
    { key: 'by', label: t('columnBy'), width: 110, cell: (m) => m.createdByName }
  ]
  return <DataTable columns={columns} rows={rows} rowKey={(m) => m.id} />
}

/** The table's row on a phone. */
function MovementCard({ movement: m }: { movement: Movement }) {
  const { t } = useInventoryText()
  const text = useMovementText()
  const [after, reason] = [text.after(m), text.reason(m)]
  return (
    <Card style={styles.card}>
      <View style={styles.line}>
        <View style={styles.flex}>
          <Name movement={m} />
        </View>
        <Amount movement={m} />
      </View>
      <View style={styles.line}>
        <Type movement={m} />
        <View style={styles.flex} />
        {after ? <Text variant="label">{`${t('columnStock')}: ${after}`}</Text> : null}
      </View>
      {reason ? (
        <Text variant="caption" tone="secondary">
          {reason}
        </Text>
      ) : null}
      <Text variant="label">{[text.when(m), m.createdByName].filter(Boolean).join(' · ')}</Text>
    </Card>
  )
}

function Name({ movement: m }: { movement: Movement }) {
  return (
    <Text weight="semibold" numberOfLines={2}>
      {m.itemName}
      {m.variationName ? <Text tone="muted">{` · ${m.variationName}`}</Text> : null}
    </Text>
  )
}

function Type({ movement: m }: { movement: Movement }) {
  const { t } = useInventoryText()
  return <Badge label={TYPE_LABEL_KEY[m.type] ? t(TYPE_LABEL_KEY[m.type]) : m.type} tone={TYPE_TONE[m.type] ?? 'neutral'} />
}

function Amount({ movement: m }: { movement: Movement }) {
  return (
    <Text weight="semibold" numberOfLines={1} style={[styles.right, { color: m.quantity < 0 ? theme.color.error : theme.color.success }]}>
      {formatMovementQty(m.quantity)}
    </Text>
  )
}

const styles = StyleSheet.create({
  flex: { flex: 1, minWidth: 0 },
  whole: { width: '100%' },
  type: { width: 280 },
  toolbar: { flexDirection: 'row', flexWrap: 'wrap', alignItems: 'center', gap: theme.space.md },
  cards: { gap: theme.space.md },
  card: { gap: theme.space.sm },
  line: { flexDirection: 'row', alignItems: 'center', gap: theme.space.md },
  right: { textAlign: 'right' }
})
