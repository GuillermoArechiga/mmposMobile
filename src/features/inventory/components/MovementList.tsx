import { ListSkeleton } from '@/shared/ui/Skeleton'
import { useState } from 'react'
import { StyleSheet, View } from 'react-native'
import { useTranslation } from 'react-i18next'
import { useFormatters } from '@/shared/hooks/useFormatters'
import { useLiveQuery } from '@/shared/hooks/useLiveQuery'
import { queryKey } from '@/shared/query/queryState'
import { theme } from '@/shared/theme/theme'
import { Badge } from '@/shared/ui/Badge'
import { Card } from '@/shared/ui/Card'
import { Chip } from '@/shared/ui/Chip'
import { Pager } from '@/shared/ui/Pager'
import { pageWindow } from '@/shared/ui/pageWindow'
import { QueryBoundary } from '@/shared/ui/QueryBoundary'
import { Text } from '@/shared/ui/Text'
import { useLocationStore } from '@/features/location/store/useLocationStore'
import { MOVEMENTS_PAGE_SIZE, MOVEMENT_TYPES, TYPE_LABEL_KEY, TYPE_TONE, formatMovementQty, movementsPage, movementsPages, systemReasonKey } from '../domain/movements'
import { inventoryService } from '../services/inventoryService'

/** Movement history: filter by type, newest first, paged. */
export function MovementList() {
  const { t } = useTranslation('inventory')
  const format = useFormatters()
  const locationId = useLocationStore((s) => s.selectedLocationId)
  const [type, setType] = useState<string | null>(null)
  const [offset, setOffset] = useState(0)

  const state = useLiveQuery({
    cacheKey: queryKey(locationId ?? 'all', 'movements', { type, offset }),
    fetcher: () => inventoryService.movements({ locationId, type, offset, limit: MOVEMENTS_PAGE_SIZE })
  })

  return (
    <>
      <View style={styles.chips}>
        <Chip label={t('allTypes')} selected={type === null} onPress={() => { setType(null); setOffset(0) }} />
        {MOVEMENT_TYPES.map((mt) => (
          <Chip key={mt} label={t(TYPE_LABEL_KEY[mt])} selected={type === mt} onPress={() => { setType(mt); setOffset(0) }} />
        ))}
      </View>
      <QueryBoundary state={state} skeleton={<ListSkeleton rows={8} />} onRetry={() => void state.refetch()} isEmpty={(d) => d.movements.length === 0} emptyMessage={t('noMovements')}>
        {(data) => (
          <>
            <Text variant="caption" tone="muted">
              {t('totalMovements', { count: data.total })}
            </Text>
            {data.movements.map((m) => {
              const reasonKey = systemReasonKey(m.reason)
              return (
                <Card key={m.id}>
                  <View style={styles.line}>
                    <View style={styles.flex}>
                      <Text weight="semibold">
                        {m.itemName}
                        {m.variationName ? <Text tone="muted"> · {m.variationName}</Text> : null}
                      </Text>
                      <Text variant="caption" tone="muted">
                        {format.dateTime(m.createdAt)}
                        {m.createdByName ? ` · ${m.createdByName}` : ''}
                      </Text>
                    </View>
                    <View style={styles.right}>
                      <Text variant="money">{formatMovementQty(m.quantity)}</Text>
                      {m.newQuantity !== null ? (
                        <Text variant="label">
                          {t('columnStock')}: {format.number(m.newQuantity, 3)}
                        </Text>
                      ) : null}
                    </View>
                  </View>
                  <View style={styles.line}>
                    <Badge label={TYPE_LABEL_KEY[m.type] ? t(TYPE_LABEL_KEY[m.type]) : m.type} tone={TYPE_TONE[m.type] ?? 'neutral'} />
                    {m.reason ? (
                      <Text variant="caption" tone="muted" style={styles.flex}>
                        {reasonKey ? t(reasonKey) : m.reason}
                      </Text>
                    ) : null}
                  </View>
                </Card>
              )
            })}
            <Pager
              caption={`${movementsPage(offset)} / ${movementsPages(data.total)}`}
              window={pageWindow(movementsPage(offset), movementsPages(data.total))}
              current={movementsPage(offset)}
              onSelect={(page) => setOffset((page - 1) * MOVEMENTS_PAGE_SIZE)}
              disabled={state.refreshing}
            />
          </>
        )}
      </QueryBoundary>
    </>
  )
}

const styles = StyleSheet.create({
  chips: { flexDirection: 'row', flexWrap: 'wrap', gap: theme.space.sm },
  line: { flexDirection: 'row', alignItems: 'center', gap: theme.space.md, marginTop: theme.space.xs },
  flex: { flex: 1 },
  right: { alignItems: 'flex-end' }
})
