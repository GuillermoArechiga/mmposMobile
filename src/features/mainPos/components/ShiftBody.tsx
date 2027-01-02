import { useState } from 'react'
import { StyleSheet, View } from 'react-native'
import { useRouter } from 'expo-router'
import { CircleDollarSign, CircleStop, Clock, History, Play, type LucideIcon } from 'lucide-react-native'
import { useTranslation } from 'react-i18next'
import { buildPaymentTiles } from '@/engine/paymentTiles'
import { useFormatters } from '@/shared/hooks/useFormatters'
import { useLiveQuery } from '@/shared/hooks/useLiveQuery'
import { staffMay } from '@/shared/lan/staffPermissions'
import { useStaffSession } from '@/shared/lan/staffSession'
import { useWindowClass } from '@/shared/layout/useWindowClass'
import { queryKey } from '@/shared/query/queryState'
import { theme } from '@/shared/theme/theme'
import { Alert } from '@/shared/ui/Alert'
import { Button } from '@/shared/ui/Button'
import { Card } from '@/shared/ui/Card'
import { ResponsiveGrid } from '@/shared/ui/ResponsiveGrid'
import { SheetModal } from '@/shared/ui/SheetModal'
import { Text } from '@/shared/ui/Text'
import { OpeningCashPad } from '@/features/pos/components/OpeningCashPad'
import { CancelSheet } from '@/features/pos/components/OrderSheets'
import type { PaymentMethod } from '@/features/pos/schemas'
import { posService } from '@/features/pos/services/posService'
import { canRemoveExpense } from '../domain/shiftClose'
import { useMain } from '../hooks/useMain'
import { useWork } from '@/shared/hooks/useWork'
import type { ShiftOrder, ShiftSummary } from '../schemas'
import { mainShiftService } from '../services/mainShiftService'
import { CloseShiftForm, PrintReport } from './CloseShift'
import { paymentTileStyle } from '@/shared/theme/paymentTileStyle'
import { ExpensesCard, ExpensesForm } from './ShiftExpenses'
import { ShiftOrders } from './ShiftOrders'
import { ShiftStaffCard } from './ShiftStaffCard'
import { fullName } from '@/shared/format/fullName'

/** One window at a time: its content changes instead of opening another on top, which iOS does badly. */
type Window = { view: 'open' } | { view: 'close' } | { view: 'expenses'; closing: boolean } | { view: 'print'; shiftId: string }
const TITLES = { open: 'pos:shift.openTitle', close: 'shift.closeShift', expenses: 'mainAdmin:history.expensesTitle', print: 'shift.printTitle' } as const

/** The width the orders need to have the team beside them. */
const SIDE_BY_SIDE_MIN = 960
const NO_METHODS: PaymentMethod[] = []

/** The Shift page of the desktop (Shift.jsx): the shift, what it took by way of paying, its orders, expenses and team. */
export function ShiftBody({ data, onChanged }: { data: ShiftSummary; /** Reads the shift again. */ onChanged: () => Promise<unknown> }) {
  const { t } = useTranslation('mainPos')
  const { money } = useFormatters()
  const { locationId, posType } = useMain()
  const staff = useStaffSession((s) => s.user)
  const [width, setWidth] = useState(0)
  const [window, setWindow] = useState<Window | null>(null)
  const [counted, setCounted] = useState('')
  const [canceling, setCanceling] = useState<ShiftOrder | null>(null)
  const { busy, failure, run, clear } = useWork()
  const methods = useLiveQuery<PaymentMethod[]>({ cacheKey: queryKey('lan', 'paymentMethods'), fetcher: () => posService.paymentMethods() })

  const { activeShift, expenses, totals, orders } = data
  const mayExpense = staffMay(staff, 'expenses')
  const show = (next: Window | null) => {
    clear()
    setWindow(next)
  }
  /** `next`: the window that follows, shown before the page changes under it. */
  const write = async (action: () => Promise<unknown>, next = window) => {
    if (!(await run(action))) return false
    setWindow(next)
    await onChanged()
    return true
  }

  const open = (openingCash: number) => write(() => posService.openShift(locationId, openingCash), null)
  const close = (cash: number) => activeShift && write(() => mainShiftService.close(activeShift.id, cash), { view: 'print', shiftId: activeShift.id })
  const cancel = async (reason: string) => {
    if (canceling && (await write(() => posService.setStatus(canceling.id, 'CANCELED', reason)))) setCanceling(null)
  }
  // The expenses go back to the count they were opened from.
  const back = () => show(window?.view === 'expenses' && window.closing ? { view: 'close' } : null)

  const tiles = buildPaymentTiles(totals, methods.data ?? NO_METHODS, {
    labelOf: (code) => t(`pos:pay.methods.${code}`, { defaultValue: code }),
    othersLabel: t('mainAdmin:history.otherPayments')
  })
  const beside = width >= SIDE_BY_SIDE_MIN
  return (
    <View style={styles.page} onLayout={(event) => setWidth(event.nativeEvent.layout.width)}>
      <ShiftHeader
        data={data}
        onOpen={() => show({ view: 'open' })}
        onClose={() => {
          setCounted('')
          show({ view: 'close' })
        }}
      />
      <ResponsiveGrid minItem={150} max={4} gap={theme.space.lg}>
        {tiles.map((tile) => (
          <TotalCard key={tile.code} {...paymentTileStyle(tile.code)} title={tile.label} value={money(tile.amount)} hint={tile.includes?.join(' · ')} />
        ))}
        <TotalCard icon={CircleDollarSign} color={theme.color.secondary} title={t('shift.columns.total')} value={money(totals.total)} />
      </ResponsiveGrid>
      <View style={[styles.page, beside ? styles.beside : null]}>
        <View style={beside ? styles.orders : null}>
          <ShiftOrders orders={orders} withTables={posType === 'RESTAURANT'} onCancel={staffMay(staff, 'cancelOrder') ? setCanceling : undefined} />
        </View>
        <View style={[styles.page, beside ? styles.team : null]}>
          {activeShift && mayExpense ? <ExpensesCard expenses={expenses} onOpen={() => show({ view: 'expenses', closing: false })} /> : null}
          <ShiftStaffCard staff={data.staff} orders={orders} totals={totals} />
        </View>
      </View>

      <SheetModal visible={window !== null} wide={window?.view === 'open'} title={window ? t(TITLES[window.view]) : ''} onClose={() => (busy ? undefined : back())}>
        {window?.view === 'open' ? <OpeningCashPad userName={fullName(staff)} busy={busy} error={failure} onConfirm={(cash) => void open(cash)} onCancel={back} /> : null}
        {window?.view === 'close' ? (
          <CloseShiftForm
            data={data}
            counted={counted}
            onCounted={setCounted}
            busy={busy}
            failure={failure}
            onExpenses={mayExpense ? () => show({ view: 'expenses', closing: true }) : undefined}
            onConfirm={(cash) => void close(cash)}
            onCancel={back}
          />
        ) : null}
        {window?.view === 'expenses' && activeShift ? (
          <ExpensesForm
            expenses={expenses}
            busy={busy}
            failure={failure}
            onAdd={(amount, note) => write(() => mainShiftService.addExpense(activeShift.id, amount, note))}
            onRemove={(id) => void write(() => mainShiftService.removeExpense(id))}
            canRemove={(expense) => canRemoveExpense(expense, staff)}
            onDone={back}
          />
        ) : null}
        {window?.view === 'print' ? <PrintReport shiftId={window.shiftId} onDone={back} /> : null}
      </SheetModal>
      {canceling ? (
        <CancelSheet
          visible
          order={{ number: String(canceling.displayNumber ?? ''), tableName: canceling.tableName, itemCount: canceling.items.length, total: canceling.total }}
          failure={failure}
          busy={busy}
          onClose={() => {
            clear()
            setCanceling(null)
          }}
          onConfirm={(reason) => void cancel(reason)}
        />
      ) : null}
    </View>
  )
}

/** Whose shift it is, and opening or closing it. */
function ShiftHeader({ data, onOpen, onClose }: { data: ShiftSummary; onOpen: () => void; onClose: () => void }) {
  const { t } = useTranslation('mainPos')
  const { time } = useFormatters()
  const router = useRouter()
  const { isCompact } = useWindowClass()
  const mayRun = staffMay(
    useStaffSession((s) => s.user),
    'shift'
  )
  const { activeShift, openedBy, pendingOrders } = data
  const buttons = (
    <>
      <View style={isCompact ? styles.button : null}>
        <Button variant="outline" block={isCompact} icon={History} label={t('mainAdmin:history.history')} onPress={() => router.navigate('/main/shift-history')} />
      </View>
      {mayRun ? (
        <View style={isCompact ? styles.button : null}>
          {activeShift ? (
            <Button variant="danger" block={isCompact} icon={CircleStop} label={t('shift.closeShift')} disabled={pendingOrders > 0} onPress={onClose} />
          ) : (
            <Button block={isCompact} icon={Play} label={t('pos:shift.openTitle')} onPress={onOpen} />
          )}
        </View>
      ) : null}
    </>
  )
  return (
    <Card large style={styles.header}>
      <View style={isCompact ? styles.headStack : styles.headRow}>
        <View style={isCompact ? null : styles.fill}>
          <View style={styles.title}>
            <Clock size={22} color={theme.color.text} />
            <Text variant="title" style={styles.fill}>
              {[t('mainAdmin:menu.shifts'), data.location?.name].filter(Boolean).join(' - ')}
            </Text>
          </View>
          <Text style={{ color: activeShift ? theme.color.success : theme.color.warning }}>
            {activeShift ? t('shift.openedBy', { name: fullName(openedBy) || t('mainAdmin:history.unknownUser'), time: time(activeShift.openedAt) }) : t('shift.none')}
          </Text>
        </View>
        <View style={styles.buttons}>{buttons}</View>
      </View>
      {mayRun && activeShift && pendingOrders > 0 ? <Alert kind="info" message={t('shift.pending', { count: pendingOrders })} /> : null}
    </Card>
  )
}

function TotalCard({ icon: Icon, color, title, value, hint }: { icon: LucideIcon; color: string; title: string; value: string; hint?: string }) {
  return (
    <Card large style={styles.total}>
      <View style={styles.title}>
        <Icon size={22} color={color} />
        <Text tone="secondary" numberOfLines={1} style={styles.fill}>
          {title}
        </Text>
      </View>
      <Text variant="title" numberOfLines={1} adjustsFontSizeToFit style={styles.number}>
        {value}
      </Text>
      {hint ? (
        <Text variant="label" numberOfLines={1}>
          {hint}
        </Text>
      ) : null}
    </Card>
  )
}

const styles = StyleSheet.create({
  fill: { flex: 1, minWidth: 0 },
  page: { gap: theme.space.xl },
  beside: { flexDirection: 'row', alignItems: 'flex-start' },
  orders: { flex: 3, minWidth: 0 },
  team: { flex: 1, minWidth: 0 },
  header: { gap: theme.space.lg },
  headRow: { flexDirection: 'row', alignItems: 'center', gap: theme.space.lg },
  headStack: { gap: theme.space.lg },
  title: { flexDirection: 'row', alignItems: 'center', gap: theme.space.md },
  buttons: { flexDirection: 'row', gap: theme.space.md },
  button: { flex: 1 },
  total: { flexGrow: 1, gap: theme.space.sm },
  number: { fontVariant: ['tabular-nums'] }
})
