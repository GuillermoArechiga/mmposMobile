import { useCallback, useState } from 'react'
import { StyleSheet, View } from 'react-native'
import { useTranslation } from 'react-i18next'
import { userMessageKey } from '@/shared/api/errors'
import { useFormatters } from '@/shared/hooks/useFormatters'
import { useLiveQuery } from '@/shared/hooks/useLiveQuery'
import { useLoadMore } from '@/shared/hooks/useLoadMore'
import { queryKey } from '@/shared/query/queryState'
import { Badge } from '@/shared/ui/Badge'
import { Button } from '@/shared/ui/Button'
import { Card } from '@/shared/ui/Card'
import { QueryBoundary } from '@/shared/ui/QueryBoundary'
import { Row } from '@/shared/ui/Row'
import { Text } from '@/shared/ui/Text'
import { ManagerScreen } from '@/features/manager/components/ManagerScreen'
import { useManagerScope } from '@/features/manager/hooks/useManagerScope'
import { shiftsService } from '../services/shiftsService'
import type { Shift, ShiftsPage as ShiftsPageData } from '../schemas'
import { ShiftDetailSheet } from '../components/ShiftDetailSheet'

/** "Shifts": every till shift, newest first; tap one for its cash close-out. */
export function ShiftsPage() {
  const { t } = useTranslation()
  const format = useFormatters()
  const { locationId, ready, scope } = useManagerScope()
  const [selected, setSelected] = useState<Shift | null>(null)

  const state = useLiveQuery<ShiftsPageData>({
    cacheKey: queryKey(scope, 'shifts'),
    fetcher: () => shiftsService.getHistory(locationId, 1),
    enabled: ready,
    pollMs: 60_000
  })

  const fetchPage = useCallback((page: number) => shiftsService.getHistory(locationId, page), [locationId])
  const more = useLoadMore<Shift>({ first: state.data, resetKey: scope, getId: (s) => s.id, fetchPage })

  return (
    <ManagerScreen title={t('shifts:title')} refreshing={state.refreshing} onRefresh={() => void state.refetch()}>
      <QueryBoundary
        state={state}
        onRetry={() => void state.refetch()}
        isEmpty={() => more.items.length === 0}
        emptyMessage={t('shifts:empty')}
      >
        {() => (
          <>
            <Card>
              {more.items.map((shift) => {
                const open = isOpen(shift)
                const who = `${shift.openedBy.name} ${shift.openedBy.lastName}`.trim()
                return (
                  <Row
                    key={shift.id}
                    title={format.dateTime(shift.openedAt)}
                    subtitle={[
                      who,
                      t('shifts:countAndTotal', {
                        count: shift.totals.paidOrderCount,
                        total: format.money(shift.totals.total)
                      })
                    ]
                      .filter(Boolean)
                      .join(' · ')}
                    right={
                      <View style={styles.right}>
                        <Badge label={open ? t('shifts:open') : t('shifts:closed')} tone={open ? 'success' : 'neutral'} />
                      </View>
                    }
                    onPress={() => setSelected(shift)}
                  />
                )
              })}
            </Card>
            {more.hasMore ? (
              <Button
                variant="outline"
                label={t('common:loadMore')}
                loading={more.loading}
                onPress={() => void more.loadMore()}
              />
            ) : null}
            {more.error ? (
              <Text variant="caption" tone="error">
                {t(userMessageKey(more.error))}
              </Text>
            ) : null}
          </>
        )}
      </QueryBoundary>

      <ShiftDetailSheet shift={selected} onClose={() => setSelected(null)} onChanged={() => void state.refetch()} />
    </ManagerScreen>
  )
}

export const isOpen = (shift: Shift): boolean => shift.status === 'OPEN' || !shift.closedAt

const styles = StyleSheet.create({ right: { alignItems: 'flex-end' } })
