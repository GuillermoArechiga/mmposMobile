import { useState } from 'react'
import { StyleSheet, View } from 'react-native'
import { Clock, X } from 'lucide-react-native'
import { useTranslation } from 'react-i18next'
import { useFormatters } from '@/shared/hooks/useFormatters'
import { useLiveQuery } from '@/shared/hooks/useLiveQuery'
import { FEATURES } from '@/shared/config/features'
import { queryKey } from '@/shared/query/queryState'
import { theme } from '@/shared/theme/theme'
import { Button } from '@/shared/ui/Button'
import { Card } from '@/shared/ui/Card'
import { DateField, todayDay } from '@/shared/ui/DateField'
import { Pager } from '@/shared/ui/Pager'
import { QueryBoundary } from '@/shared/ui/QueryBoundary'
import { ListSkeleton } from '@/shared/ui/Skeleton'
import { Text } from '@/shared/ui/Text'
import { useAuthStore } from '@/features/auth/store/useAuthStore'
import { InvoiceSheet } from '@/features/integration/components/InvoiceSheet'
import { invoiceConfigured } from '@/features/integration/domain/invoice'
import { integrationService } from '@/features/integration/services/integrationService'
import type { PaymentMethod } from '@/features/pos/schemas'
import { posService } from '@/features/pos/services/posService'
import { usePosSession } from '@/features/pos/store/usePosSession'
import { AppScreen } from '@/features/shell/components/AppScreen'
import { ShiftHistoryCard } from '../components/ShiftHistoryCard'
import { dayBounds } from '../domain/shiftHistory'
import { useMain } from '../hooks/useMain'
import type { ShiftHistory } from '../schemas'
import { mainShiftService } from '../services/mainShiftService'

const NO_METHODS: PaymentMethod[] = []

/** Every shift of this till (the desktop's Shift History): what each one sold, its drawer, and its orders. */
export function ShiftHistoryPage() {
  const { t } = useTranslation('mainAdmin')
  const format = useFormatters()
  const { locationId } = useMain()
  const liveTick = usePosSession((s) => s.liveTick)
  const signedIn = useAuthStore((s) => s.status === 'signedIn')
  const [day, setDay] = useState<string | null>(null)
  const [page, setPage] = useState(1)
  const [invoicing, setInvoicing] = useState<string | null>(null)
  /** Invoiced from here: marked at once, without asking the server again. */
  const [invoicedHere, setInvoicedHere] = useState<string[]>([])
  const history = useLiveQuery<ShiftHistory>({
    cacheKey: queryKey('main', 'shiftHistory', {
      day: day ?? '',
      page,
      liveTick
    }),
    fetcher: () => mainShiftService.history(page, day ? dayBounds(day) : null)
  })
  const methods = useLiveQuery<PaymentMethod[]>({
    cacheKey: queryKey('lan', 'paymentMethods'),
    fetcher: () => posService.paymentMethods()
  })
  // Without internet the sales are listed all the same, without the invoice button.
  const connections = useLiveQuery({
    cacheKey: queryKey('main', 'invoicing', {}),
    fetcher: integrationService.facturamaConnections,
    enabled: FEATURES.integrations && signedIn
  })
  const canInvoice = invoiceConfigured(connections.data ?? [], locationId)

  const showDay = (next: string | null) => {
    setDay(next)
    setPage(1)
  }
  const total = history.data?.total ?? 0
  return (
    <AppScreen icon={Clock} hue="sky" title={t('history.historyTitle')} backTo="/main/shift" onRefresh={() => history.refetch()}>
      <Card style={styles.filters}>
        <View style={styles.day}>
          <DateField label={t('history.historyDay')} value={day ?? ''} maxDay={todayDay()} onChange={showDay} closeLabel={t('common:close')} />
        </View>
        <Button variant="outline" block={false} label={t('history.historyToday')} onPress={() => showDay(todayDay())} />
        {day ? <Button variant="ghost" block={false} icon={X} label={t('history.historyAllDays')} onPress={() => showDay(null)} /> : null}
        {history.data ? (
          <Text variant="caption" tone="subtle" style={styles.count}>
            {day
              ? t('history.showingDay', {
                  count: total,
                  day: format.longDate(new Date(dayBounds(day).from))
                })
              : t('history.showingAll', { count: total })}
          </Text>
        ) : null}
      </Card>
      <QueryBoundary
        state={history}
        onRetry={() => void history.refetch()}
        isEmpty={(answer) => answer.items.length === 0}
        emptyMessage={t(day ? 'history.historyDayEmpty' : 'history.noHistory')}
        skeleton={<ListSkeleton rows={6} label={t('history.historyTitle')} />}
      >
        {(answer) => (
          <>
            {answer.items.map((shift) => (
              <ShiftHistoryCard key={shift.id} shift={shift} methods={methods.data ?? NO_METHODS} canInvoice={canInvoice} invoicedHere={invoicedHere} onInvoice={setInvoicing} />
            ))}
            <Pager
              page={page}
              pages={answer.totalPages}
              label={t('history.historyPage', {
                page,
                totalPages: answer.totalPages,
                total: answer.total
              })}
              onSelect={setPage}
            />
          </>
        )}
      </QueryBoundary>
      {canInvoice ? <InvoiceSheet orderId={invoicing} onClose={() => setInvoicing(null)} onInvoiced={() => invoicing && setInvoicedHere((ids) => [...ids, invoicing])} /> : null}
    </AppScreen>
  )
}

const styles = StyleSheet.create({
  filters: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    alignItems: 'flex-end',
    gap: theme.space.md
  },
  day: { minWidth: 160, flexGrow: 1, maxWidth: 260 },
  count: { flexGrow: 1, alignSelf: 'center', textAlign: 'right' }
})
