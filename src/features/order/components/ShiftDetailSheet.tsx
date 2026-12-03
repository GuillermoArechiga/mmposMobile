import { DashboardSkeleton } from '@/shared/ui/Skeleton'
import { StyleSheet, View } from 'react-native'
import { useTranslation } from 'react-i18next'
import { Ban, Banknote, ClipboardList, Receipt, Trophy, TrendingUp, Wallet } from 'lucide-react-native'
import { useFormatters } from '@/shared/hooks/useFormatters'
import { useLiveQuery } from '@/shared/hooks/useLiveQuery'
import { queryKey } from '@/shared/query/queryState'
import { theme } from '@/shared/theme/theme'
import { Badge } from '@/shared/ui/Badge'
import { KeyValue } from '@/shared/ui/KeyValue'
import { KpiTile } from '@/shared/ui/KpiTile'
import { ResponsiveGrid } from '@/shared/ui/ResponsiveGrid'
import { QueryBoundary } from '@/shared/ui/QueryBoundary'
import { SectionCard } from '@/shared/ui/SectionCard'
import { SheetModal } from '@/shared/ui/SheetModal'
import { Text } from '@/shared/ui/Text'
import { toneColors } from '@/shared/ui/tone'
import { CASH_RESULT_TONE, cashResult, paymentRows, type CashResult } from '../domain/shiftCash'
import { orderService } from '../services/orderService'
import type { ShiftSummary } from '../schemas'

/** One shift in detail: sales KPIs, the cash count, payments, expenses, top products and cancellations. */
export function ShiftDetailSheet({ shiftId, onClose }: { shiftId: string | null; onClose: () => void }) {
  const { t } = useTranslation('orders')
  return (
    <SheetModal visible={shiftId !== null} title={shiftId ? `${t('col.shift')} #${shiftId.slice(0, 8)}` : ''} onClose={onClose}>
      {shiftId ? <ShiftDetail shiftId={shiftId} /> : null}
    </SheetModal>
  )
}

function ShiftDetail({ shiftId }: { shiftId: string }) {
  const state = useLiveQuery<ShiftSummary>({ cacheKey: queryKey('all', 'shiftSummary', { id: shiftId }), fetcher: () => orderService.shiftSummary(shiftId) })
  return (
    <QueryBoundary state={state} skeleton={<DashboardSkeleton />} onRetry={() => void state.refetch()}>
      {(summary) => <ShiftContent summary={summary} />}
    </QueryBoundary>
  )
}

function ShiftContent({ summary }: { summary: ShiftSummary }) {
  const { t } = useTranslation('orders')
  const format = useFormatters()
  const open = summary.status === 'OPEN'
  const { cash } = summary
  const result = cashResult({ status: summary.status, closingCash: cash.countedCash, difference: cash.difference })
  const minus = (amount: number) => (amount > 0 ? `−${format.money(amount)}` : format.money(0))

  return (
    <>
      <View style={styles.badges}>
        <Badge label={t(open ? 'shift.open' : 'shift.closed')} tone={open ? 'success' : 'neutral'} />
        {result !== 'open' ? <Badge label={t(`shift.result.${result}`)} tone={CASH_RESULT_TONE[result]} /> : null}
      </View>
      <Text variant="caption" tone="muted">
        {[summary.openedBy, summary.locationName, `${format.dateTime(summary.openedAt)}${summary.closedAt ? ` → ${format.dateTime(summary.closedAt)}` : ` · ${t('shift.stillOpen')}`}`]
          .filter(Boolean)
          .join(' · ')}
      </Text>

      <ResponsiveGrid minItem={150} max={2}>
        <KpiTile icon={TrendingUp} iconColor={toneColors('success').fg} label={t('shift.salesTotal')} value={format.money(summary.sales.total)} />
        <KpiTile icon={Receipt} iconColor={theme.color.primary} label={t('shift.averageTicket')} value={format.money(summary.sales.averageTicket)} />
        <KpiTile icon={ClipboardList} iconColor={toneColors('info').fg} label={t('shift.paidOrders')} value={String(summary.paidOrderCount)} hint={t('shift.ofOrders', { count: summary.orderCount })} />
        <KpiTile icon={Banknote} iconColor={toneColors('error').fg} label={t('shift.expenses')} value={minus(cash.expenses)} hint={t('shift.expenseCount', { count: summary.expenses.length })} />
      </ResponsiveGrid>

      <CashCount summary={summary} result={result} />

      <SectionCard icon={Wallet} title={t('shift.payments')}>
        <View>
          {paymentRows(summary.payments).map((p) => (
            <KeyValue key={p.method} label={t(`method.${p.method}`, { defaultValue: p.method })} value={format.money(p.amount)} />
          ))}
          <KeyValue total label={t('shift.paymentsTotal')} value={format.money(summary.paymentsTotal)} />
        </View>
      </SectionCard>

      <SectionCard icon={Banknote} title={t('shift.expenses')}>
        {summary.expenses.length === 0 ? (
          <Text variant="caption" tone="muted">
            {t('shift.noExpenses')}
          </Text>
        ) : (
          <View>
            {summary.expenses.map((e) => (
              <View key={e.id} style={styles.expense}>
                <View style={styles.flex}>
                  <Text>{e.note || t('shift.noNote')}</Text>
                  <Text variant="caption" tone="muted">
                    {[e.userName, format.dateTime(e.createdAt)].filter(Boolean).join(' · ')}
                  </Text>
                </View>
                <Text weight="semibold">−{format.money(e.amount)}</Text>
              </View>
            ))}
            <KeyValue total label={t('shift.expensesTotal')} value={`−${format.money(cash.expenses)}`} />
          </View>
        )}
      </SectionCard>

      <SectionCard icon={Trophy} title={t('shift.topProducts')}>
        {summary.topProducts.length === 0 ? (
          <Text variant="caption" tone="muted">
            {t('shift.noSales')}
          </Text>
        ) : (
          summary.topProducts.map((p, i) => (
            <KeyValue key={`${p.name}-${i}`} label={`${i + 1}. ${format.number(p.quantity)}× ${p.name}`} value={format.money(p.total)} />
          ))
        )}
      </SectionCard>

      <SectionCard icon={Ban} title={t('shift.control')}>
        <KeyValue label={t('shift.canceledOrders', { count: summary.canceled.count })} value={format.money(summary.canceled.total)} />
        <KeyValue label={t('shift.removedProducts', { count: summary.removed.count })} value={format.money(summary.removed.total)} />
        <KeyValue label={t('shift.discounts', { count: summary.sales.discountCount })} value={minus(summary.sales.discount)} />
      </SectionCard>
    </>
  )
}

/** Opening + cash sales − expenses = expected; then what was counted and how it came out. */
function CashCount({ summary, result }: { summary: ShiftSummary; result: CashResult }) {
  const { t } = useTranslation('orders')
  const format = useFormatters()
  const { cash } = summary
  const diff = cash.difference ?? 0
  return (
    <SectionCard icon={Banknote} title={t('shift.cashCount')}>
      <View>
        <KeyValue label={t('shift.openingCash')} value={format.money(cash.openingCash)} />
        <KeyValue label={t('shift.cashSales')} value={`+${format.money(cash.cashSales)}`} />
        <KeyValue label={t('shift.expenses')} value={cash.expenses > 0 ? `−${format.money(cash.expenses)}` : format.money(0)} />
        <KeyValue total label={t('shift.expectedCash')} value={format.money(cash.expectedCash)} />
        {result === 'open' ? (
          <Text variant="caption" style={{ color: toneColors('info').fg }}>
            {t('shift.openNoCount')}
          </Text>
        ) : null}
        {result === 'notCounted' ? (
          <Text variant="caption" tone="muted">
            {t('shift.result.notCounted')}
          </Text>
        ) : null}
        {result !== 'open' && result !== 'notCounted' ? (
          <>
            <KeyValue total label={t('shift.countedCash')} value={format.money(cash.countedCash)} />
            <KeyValue
              label={t(`shift.result.${result}`)}
              value={result === 'balanced' ? format.money(0) : `${diff > 0 ? '+' : '−'}${format.money(Math.abs(diff))}`}
              valueColor={toneColors(CASH_RESULT_TONE[result]).fg}
            />
          </>
        ) : null}
      </View>
    </SectionCard>
  )
}

const styles = StyleSheet.create({
  badges: { flexDirection: 'row', gap: theme.space.sm, flexWrap: 'wrap' },
  expense: { flexDirection: 'row', alignItems: 'flex-start', gap: theme.space.md, paddingVertical: theme.space.sm },
  flex: { flex: 1 }
})
