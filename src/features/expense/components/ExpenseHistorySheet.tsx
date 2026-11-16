import { ListSkeleton } from '@/shared/ui/Skeleton'
import { StyleSheet, View } from 'react-native'
import { useTranslation } from 'react-i18next'
import { useFormatters } from '@/shared/hooks/useFormatters'
import { useLiveQuery } from '@/shared/hooks/useLiveQuery'
import { queryKey } from '@/shared/query/queryState'
import { theme } from '@/shared/theme/theme'
import { Badge } from '@/shared/ui/Badge'
import { QueryBoundary } from '@/shared/ui/QueryBoundary'
import { SheetModal } from '@/shared/ui/SheetModal'
import { Text } from '@/shared/ui/Text'
import type { Tone } from '@/shared/ui/tone'
import { monthLabel } from '../domain/expenseUtils'
import { expenseService } from '../services/expenseService'
import type { ExpenseHistoryRow } from '../schemas'

const ACTION_TONE: Record<string, Tone> = { CREATED: 'success', UPDATED: 'info', DELETED: 'error' }

/** Audit trail of every change: for one expense, or the whole business (`expense` = 'all'). */
export function ExpenseHistorySheet({ target, onClose }: { target: { id: string; name: string } | 'all' | null; onClose: () => void }) {
  const { t } = useTranslation('expenses')
  return (
    <SheetModal visible={target !== null} title={`${t('history.title')}${target && target !== 'all' ? ` — ${target.name}` : ''}`} onClose={onClose}>
      {target ? <History expenseId={target === 'all' ? undefined : target.id} showName={target === 'all'} /> : null}
    </SheetModal>
  )
}

function History({ expenseId, showName }: { expenseId?: string; showName: boolean }) {
  const { t, i18n } = useTranslation('expenses')
  const format = useFormatters()
  const state = useLiveQuery<ExpenseHistoryRow[]>({ cacheKey: queryKey('all', 'expenseHistory', { expenseId: expenseId ?? 'all' }), fetcher: () => expenseService.history(expenseId) })
  return (
    <QueryBoundary state={state} skeleton={<ListSkeleton rows={5} />} onRetry={() => void state.refetch()} isEmpty={(rows) => rows.length === 0} emptyMessage={t('history.empty')}>
      {(rows) => (
        <>
          {rows.map((r) => (
            <View key={r.id} style={styles.row}>
              <View style={styles.line}>
                <Badge label={t(`history.action.${r.action}`, { defaultValue: r.action })} tone={ACTION_TONE[r.action] ?? 'neutral'} />
                {showName ? (
                  <Text weight="medium" style={styles.flex}>
                    {r.name}
                  </Text>
                ) : (
                  <View style={styles.flex} />
                )}
                <View style={styles.amount}>
                  {r.previousAmount !== null && r.previousAmount !== r.amount && r.action === 'UPDATED' ? (
                    <Text variant="caption" tone="muted" style={styles.struck}>
                      {format.money(r.previousAmount)}
                    </Text>
                  ) : null}
                  <Text weight="semibold">{format.money(r.amount)}</Text>
                </View>
              </View>
              <Text variant="caption" tone="muted">
                {format.dateTime(r.createdAt)} · {t('history.appliesFrom')}: {monthLabel(r.effectiveFrom, i18n.language)} · {r.changedByName ?? '—'}
                {!r.isActive && r.action !== 'DELETED' ? ` ${t('history.paused')}` : ''}
              </Text>
            </View>
          ))}
        </>
      )}
    </QueryBoundary>
  )
}

const styles = StyleSheet.create({
  row: { gap: theme.space.xs, paddingBottom: theme.space.md, borderBottomWidth: theme.borderWidth, borderBottomColor: theme.color.border },
  line: { flexDirection: 'row', alignItems: 'center', gap: theme.space.sm },
  flex: { flex: 1 },
  amount: { flexDirection: 'row', alignItems: 'center', gap: theme.space.sm },
  struck: { textDecorationLine: 'line-through' }
})
