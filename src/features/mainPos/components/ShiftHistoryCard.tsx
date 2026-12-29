import { useState, type ReactNode } from 'react'
import { Pressable, StyleSheet, View } from 'react-native'
import { Banknote, ChevronDown, ChevronRight, CreditCard, FileCheck, Layers, Users, type LucideIcon } from 'lucide-react-native'
import { useTranslation } from 'react-i18next'
import { buildPaymentTiles } from '@/engine/paymentTiles'
import { useFormatters } from '@/shared/hooks/useFormatters'
import { useLiveQuery } from '@/shared/hooks/useLiveQuery'
import { useWindowClass } from '@/shared/layout/useWindowClass'
import { queryKey } from '@/shared/query/queryState'
import { theme } from '@/shared/theme/theme'
import { Badge } from '@/shared/ui/Badge'
import { Button } from '@/shared/ui/Button'
import { KeyValue } from '@/shared/ui/KeyValue'
import { ResponsiveGrid } from '@/shared/ui/ResponsiveGrid'
import { Text } from '@/shared/ui/Text'
import { isInvoiceable } from '@/features/integration/domain/invoice'
import { integrationService } from '@/features/integration/services/integrationService'
import { OrderStatusBadge } from '@/features/order/components/OrderStatusBadge'
import type { PaymentMethod } from '@/features/pos/schemas'
import { OrderAuditTrail } from '@/features/report/components/OrderAuditTrail'
import { cashCountOf, countResult, type CashCount } from '../domain/shiftHistory'
import type { PastShift, ShiftOrder } from '../schemas'

const RESULT = {
  exact: {
    words: 'history.differenceExact',
    tone: 'success',
    color: theme.color.success
  },
  short: {
    words: 'history.differenceShort',
    tone: 'error',
    color: theme.color.error
  },
  over: {
    words: 'history.differenceOver',
    tone: 'warning',
    color: theme.color.warning
  }
} as const
const TILE: Record<string, { icon: LucideIcon; color: string }> = {
  CASH: { icon: Banknote, color: theme.color.success },
  CARD: { icon: CreditCard, color: theme.color.info },
  OTHERS: { icon: Layers, color: theme.color.secondary }
}

type Props = {
  shift: PastShift
  methods: PaymentMethod[]
  canInvoice: boolean
  invoicedHere: string[]
  onInvoice: (orderId: string) => void
}

/** One shift: a summary that is always visible, and its cash count, expenses and orders behind a tap. */
export function ShiftHistoryCard({ shift, methods, canInvoice, invoicedHere, onInvoice }: Props) {
  const { t } = useTranslation('mainAdmin')
  const { money, dateTime } = useFormatters()
  const { isCompact } = useWindowClass()
  const [expanded, setExpanded] = useState(false)
  const open = shift.status === 'OPEN'
  const count = cashCountOf(shift)
  const who = fullName(shift.openedBy?.name, shift.openedBy?.lastName) ?? t('history.unknownUser')
  const tiles = buildPaymentTiles(shift.totals, methods, {
    labelOf: (code) => t(`pos:pay.methods.${code}`, { defaultValue: code }),
    othersLabel: t('history.otherPayments')
  })
  return (
    <View style={styles.card}>
      <Pressable onPress={() => setExpanded(!expanded)} accessibilityRole="button" accessibilityState={{ expanded }} style={({ pressed }) => [styles.head, pressed ? styles.pressed : null]}>
        <Chevron expanded={expanded} />
        <View style={[styles.summary, isCompact ? null : styles.summaryWide]}>
          <View style={styles.fill}>
            <View style={styles.badges}>
              <Badge tone={open ? 'success' : 'neutral'} label={t(open ? 'history.openStatus' : 'history.closedStatus')} />
              <Text weight="semibold">{who}</Text>
              {count.difference === null ? null : <ResultBadge difference={count.difference} />}
            </View>
            <Text variant="caption" tone="subtle">
              {[shift.openedAt, shift.closedAt]
                .filter(Boolean)
                .map((at) => dateTime(at))
                .join(' → ')}
            </Text>
          </View>
          <View style={isCompact ? null : styles.right}>
            <Text variant="title">{money(shift.totals.total)}</Text>
            <Text variant="caption" tone="subtle">
              {t('history.paidOfTotal', {
                paid: shift.totals.paidOrderCount,
                total: shift.totals.orderCount
              })}
            </Text>
          </View>
        </View>
      </Pressable>
      <View style={styles.block}>
        <ResponsiveGrid minItem={140} max={5}>
          {tiles.map((tile) => (
            <Tile key={tile.code} {...(TILE[tile.code] ?? TILE.OTHERS)} label={tile.includes ? `${tile.label} (${tile.includes.join(', ')})` : tile.label} value={money(tile.amount)} />
          ))}
          <Tile icon={Banknote} color={theme.color.error} label={t('history.expensesTitle')} value={count.expenses > 0 ? `−${money(count.expenses)}` : money(0)} />
          <Tile icon={Users} color={theme.color.textMuted} label={t('history.orders')} value={String(shift.totals.orderCount)} />
        </ResponsiveGrid>
      </View>
      {expanded ? (
        <View style={[styles.block, styles.details]}>
          <ResponsiveGrid minItem={300} max={2} gap={theme.space.lg}>
            <CashCountBox count={count} open={open} />
            <ExpensesBox expenses={shift.expenses} />
          </ResponsiveGrid>
          {shift.orders.length ? <Orders orders={shift.orders} canInvoice={canInvoice} invoicedHere={invoicedHere} onInvoice={onInvoice} /> : null}
        </View>
      ) : null}
    </View>
  )
}

const fullName = (...names: (string | null | undefined)[]): string | null => names.filter(Boolean).join(' ') || null

function Chevron({ expanded }: { expanded: boolean }) {
  const Icon = expanded ? ChevronDown : ChevronRight
  return <Icon size={18} color={theme.color.textFaint} />
}

function ResultBadge({ difference }: { difference: number }) {
  const { t } = useTranslation('mainAdmin')
  const { money } = useFormatters()
  const result = countResult(difference)
  const { words, tone } = RESULT[result]
  return <Badge tone={tone} label={result === 'exact' ? t(words) : `${t(words)} ${money(Math.abs(difference))}`} />
}

function Tile({ icon: Icon, color, label, value }: { icon: LucideIcon; color: string; label: string; value: string }) {
  return (
    <View style={styles.tile} accessible accessibilityLabel={`${label}: ${value}`}>
      <Icon size={18} color={color} />
      <View style={styles.fill}>
        <Text variant="label" numberOfLines={2}>
          {label}
        </Text>
        <Text weight="semibold" style={styles.amount}>
          {value}
        </Text>
      </View>
    </View>
  )
}

function Box({ title, children }: { title: string; children: ReactNode }) {
  return (
    <View style={styles.box}>
      <Text weight="semibold">{title}</Text>
      {children}
    </View>
  )
}

function CashCountBox({ count, open }: { count: CashCount; open: boolean }) {
  const { t } = useTranslation('mainAdmin')
  const { money } = useFormatters()
  const result = count.difference === null ? null : countResult(count.difference)
  return (
    <Box title={t('history.historyCashCount')}>
      <View>
        <KeyValue label={t('history.openingCash')} value={money(count.opening)} />
        <KeyValue label={t('history.cashSalesLabel')} value={`+${money(count.cashSales)}`} />
        {count.expenses > 0 ? <KeyValue label={t('history.expensesTitle')} value={`−${money(count.expenses)}`} /> : null}
        <KeyValue total label={t('history.expectedCashLabel')} value={money(count.expected)} />
        {open ? null : <KeyValue label={t('history.closingCashLabel')} value={money(count.counted ?? 0)} />}
        {result ? <KeyValue total label={t(RESULT[result].words)} value={money(result === 'exact' ? 0 : Math.abs(count.difference ?? 0))} valueColor={RESULT[result].color} /> : null}
      </View>
      {open ? (
        <Text variant="caption" tone="subtle">
          {t('history.historyStillOpen')}
        </Text>
      ) : null}
    </Box>
  )
}

function ExpensesBox({ expenses }: { expenses: PastShift['expenses'] }) {
  const { t } = useTranslation('mainAdmin')
  const { money } = useFormatters()
  return (
    <Box title={t('history.expensesTitle')}>
      {expenses.items.length === 0 ? (
        <Text variant="caption" tone="subtle">
          {t('history.expenseNone')}
        </Text>
      ) : (
        <View>
          {expenses.items.map((item) => (
            <KeyValue key={item.id} label={[item.note || t('history.expenseNoNote'), item.userName].filter(Boolean).join(' · ')} value={`−${money(item.amount)}`} />
          ))}
          <KeyValue total label={t('history.expenseTotal')} value={`−${money(expenses.total)}`} />
        </View>
      )}
    </Box>
  )
}

/** Which sales already have an invoice is asked only when the shift is opened. */
function Orders({ orders, canInvoice, invoicedHere, onInvoice }: { orders: ShiftOrder[]; canInvoice: boolean; invoicedHere: string[]; onInvoice: (orderId: string) => void }) {
  const { t } = useTranslation('mainAdmin')
  const ids = orders.map((order) => order.id)
  const invoiced = useLiveQuery<string[]>({
    cacheKey: queryKey('main', 'invoiced', { ids: ids.join(',') }),
    fetcher: () => integrationService.invoicedOrderIds(ids),
    enabled: canInvoice
  })
  return (
    <View style={styles.orders}>
      <Text weight="semibold">{t('history.showOrders', { count: orders.length })}</Text>
      {orders.map((order) => (
        <OrderRow key={order.id} order={order} canInvoice={canInvoice} invoiced={invoicedHere.includes(order.id) || Boolean(invoiced.data?.includes(order.id))} onInvoice={() => onInvoice(order.id)} />
      ))}
    </View>
  )
}

function OrderRow({ order, canInvoice, invoiced, onInvoice }: { order: ShiftOrder; canInvoice: boolean; invoiced: boolean; onInvoice: () => void }) {
  const { t } = useTranslation('mainAdmin')
  const { money, number, time } = useFormatters()
  const [expanded, setExpanded] = useState(false)
  const label = [order.tableName, `#${order.displayNumber ?? ''}`].filter(Boolean).join(' · ')
  return (
    <View style={styles.order}>
      <Pressable onPress={() => setExpanded(!expanded)} accessibilityRole="button" accessibilityState={{ expanded }} style={({ pressed }) => [styles.orderHead, pressed ? styles.pressed : null]}>
        <Chevron expanded={expanded} />
        <View style={styles.fill}>
          <Text weight="medium">{label}</Text>
          <Text variant="label">{`${fullName(order.userName, order.userLastName) ?? t('history.unknownUser')} · ${time(order.paidAt ?? order.updatedAt ?? order.createdAt)}`}</Text>
          <View style={styles.badges}>
            <OrderStatusBadge status={order.status} />
            {invoiced ? <Badge tone="info" label={t('facturama:invoice.invoiced')} /> : null}
          </View>
        </View>
        <Text weight="semibold" style={styles.amount}>
          {money(order.total)}
        </Text>
      </Pressable>
      {expanded ? (
        <View style={styles.orderBody}>
          {order.items.map((item) => (
            <View key={item.id} style={styles.item}>
              <View style={styles.fill}>
                <Text variant="caption" weight="medium">{`${number(item.quantity)}x ${[item.itemName, item.variationName].filter(Boolean).join(' · ')}`}</Text>
                {item.modifiers ? <Text variant="label">{item.modifiers}</Text> : null}
              </View>
              <Text variant="caption" style={styles.amount}>
                {money(item.total)}
              </Text>
            </View>
          ))}
          <KeyValue total label={order.paymentMethods?.map((code) => t(`pos:pay.methods.${code}`, { defaultValue: code })).join(' + ') || '-'} value={money(order.total)} />
          {canInvoice && isInvoiceable(order.status) ? (
            <Button variant="outline" size="sm" block={false} icon={FileCheck} label={t(invoiced ? 'facturama:invoice.view' : 'facturama:invoice.button')} onPress={onInvoice} />
          ) : null}
          <OrderAuditTrail auditLogs={order.auditLogs} />
        </View>
      ) : null}
    </View>
  )
}

const styles = StyleSheet.create({
  fill: { flex: 1, minWidth: 0, gap: theme.space.xs },
  card: {
    overflow: 'hidden',
    borderRadius: theme.radius.hero,
    borderWidth: theme.borderWidth,
    borderColor: theme.color.border,
    backgroundColor: theme.color.surface
  },
  head: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: theme.space.md,
    padding: theme.space.lg
  },
  pressed: { opacity: 0.7 },
  // On a phone the total goes under the names; beside them on a tablet.
  summary: { flex: 1, gap: theme.space.sm },
  summaryWide: { flexDirection: 'row', alignItems: 'center' },
  right: { alignItems: 'flex-end' },
  badges: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    alignItems: 'center',
    gap: theme.space.sm
  },
  block: { paddingHorizontal: theme.space.lg, paddingBottom: theme.space.lg },
  details: {
    gap: theme.space.lg,
    paddingTop: theme.space.lg,
    borderTopWidth: theme.borderWidth,
    borderTopColor: theme.color.border
  },
  tile: {
    flexGrow: 1,
    flexDirection: 'row',
    alignItems: 'center',
    gap: theme.space.md,
    padding: theme.space.md,
    borderRadius: theme.radius.card,
    backgroundColor: theme.color.page
  },
  amount: { fontVariant: ['tabular-nums'] },
  box: {
    flexGrow: 1,
    gap: theme.space.sm,
    padding: theme.space.lg,
    borderRadius: theme.radius.card,
    borderWidth: theme.borderWidth,
    borderColor: theme.color.border
  },
  orders: { gap: theme.space.sm },
  order: {
    overflow: 'hidden',
    borderRadius: theme.radius.card,
    borderWidth: theme.borderWidth,
    borderColor: theme.color.border
  },
  orderHead: {
    minHeight: theme.touch.button,
    flexDirection: 'row',
    alignItems: 'center',
    gap: theme.space.md,
    padding: theme.space.md
  },
  orderBody: {
    gap: theme.space.md,
    padding: theme.space.md,
    borderTopWidth: theme.borderWidth,
    borderTopColor: theme.color.border
  },
  item: { flexDirection: 'row', gap: theme.space.md }
})
