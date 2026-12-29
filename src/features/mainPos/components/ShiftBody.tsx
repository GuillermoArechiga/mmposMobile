import { useState } from 'react'
import { StyleSheet, View } from 'react-native'
import { Printer, Trash2 } from 'lucide-react-native'
import { useTranslation } from 'react-i18next'
import { serverText } from '@/i18n/serverText'
import { toAppError, userMessageKey, type AppError } from '@/shared/api/errors'
import { parseDecimal } from '@/shared/format/parseDecimal'
import { useFormatters } from '@/shared/hooks/useFormatters'
import { useLiveQuery } from '@/shared/hooks/useLiveQuery'
import { staffMay } from '@/shared/lan/staffPermissions'
import { useStaffSession } from '@/shared/lan/staffSession'
import { queryKey } from '@/shared/query/queryState'
import { theme } from '@/shared/theme/theme'
import { Alert } from '@/shared/ui/Alert'
import { Button } from '@/shared/ui/Button'
import { Chip } from '@/shared/ui/Chip'
import { ContentColumn } from '@/shared/ui/ContentColumn'
import { confirmAction } from '@/shared/ui/confirm'
import { IconButton } from '@/shared/ui/IconButton'
import { KeyValue } from '@/shared/ui/KeyValue'
import { Row } from '@/shared/ui/Row'
import { ResponsiveGrid } from '@/shared/ui/ResponsiveGrid'
import { SectionCard } from '@/shared/ui/SectionCard'
import { LinesSkeleton } from '@/shared/ui/Skeleton'
import { Text } from '@/shared/ui/Text'
import { TextField } from '@/shared/ui/TextField'
import { OpenShiftPage } from '@/features/pos/pages/OpenShiftPage'
import { usePosSession } from '@/features/pos/store/usePosSession'
import { canRemoveExpense, cashDifference, EXPENSE_NOTES, expectedCash, isExpenseAmount, type Difference } from '../domain/shiftClose'
import type { ClosedShift, ShiftSummary } from '../schemas'
import { mainShiftService } from '../services/mainShiftService'

type ShiftView = 'summary' | 'expense' | 'close'
const DIFFERENCE_COLOR: Record<Difference['kind'], string> = {
  exact: theme.color.primary,
  short: theme.color.error,
  over: theme.color.warning
}

/**
 * The open shift (the desktop's Shift page): what it has sold, the cash taken from the drawer, and counting the drawer
 * to close it. Without one, opening it.
 */
export function ShiftBody({ locationId }: { locationId: string }) {
  const { t } = useTranslation('mainPos')
  const liveTick = usePosSession((s) => s.liveTick)
  const [view, setView] = useState<ShiftView>('summary')
  const [closed, setClosed] = useState<ClosedShift | null>(null)
  const [busy, setBusy] = useState(false)
  const [failure, setFailure] = useState<AppError | null>(null)
  const summary = useLiveQuery<ShiftSummary | null>({
    cacheKey: queryKey('main', 'shiftSummary', { liveTick }),
    fetcher: async () => (await mainShiftService.summary()) ?? null
  })

  const go = (next: ShiftView) => {
    setFailure(null)
    setView(next)
  }
  async function run<T>(write: () => Promise<T>, done: (answer: T) => void) {
    setBusy(true)
    setFailure(null)
    try {
      done(await write())
      await summary.refetch()
    } catch (err) {
      setFailure(toAppError(err))
    } finally {
      setBusy(false)
    }
  }

  const backToStart = () => {
    setClosed(null)
    setView('summary')
  }
  if (closed) return <ClosedView closed={closed} onDone={backToStart} />
  const error = failure ?? summary.error
  const problem = error ? <Alert message={serverText(error.serverMessage) ?? t(userMessageKey(error))} /> : null
  const data = summary.data
  if (!data) return problem ?? (summary.status === 'loading' ? <LinesSkeleton label={t('shift.title')} /> : <OpenShiftPage inPage locationId={locationId} onOpened={() => void summary.refetch()} />)

  return (
    <>
      {view === 'summary' ? (
        <SummaryView
          data={data}
          busy={busy}
          onRemove={(id) =>
            void run(
              () => mainShiftService.removeExpense(id),
              () => undefined
            )
          }
          onExpense={() => go('expense')}
          onClosing={() => go('close')}
        />
      ) : null}
      {view === 'expense' ? (
        <ExpenseView
          busy={busy}
          onSave={(amount, note) =>
            void run(
              () => mainShiftService.addExpense(data.shift.id, amount, note),
              () => setView('summary')
            )
          }
          onBack={() => go('summary')}
        />
      ) : null}
      {view === 'close' ? <CloseView data={data} busy={busy} onConfirm={(counted) => void run(() => mainShiftService.close(data.shift.id, counted), setClosed)} onBack={() => go('summary')} /> : null}
      {problem}
    </>
  )
}

const drawerOf = (data: ShiftSummary) => ({
  openingCash: data.shift.cashSession?.openingCash ?? 0,
  cashSales: data.totals.cash,
  expenses: data.expenses.total
})

/** Starting cash + cash sales − expenses = what should be in the drawer. */
function DrawerLines({ data }: { data: ShiftSummary }) {
  const { t } = useTranslation('mainPos')
  const { money } = useFormatters()
  const drawer = drawerOf(data)
  return (
    <View>
      <KeyValue label={t('pos:shift.openingCash')} value={money(drawer.openingCash)} />
      <KeyValue label={t('shift.cashSales')} value={`+ ${money(drawer.cashSales)}`} />
      {drawer.expenses > 0 ? <KeyValue label={t('shift.expenses')} value={`− ${money(drawer.expenses)}`} /> : null}
      <KeyValue total label={t('shift.expected')} value={money(expectedCash(drawer))} />
    </View>
  )
}

function SummaryView({ data, busy, onRemove, onExpense, onClosing }: { data: ShiftSummary; busy: boolean; onRemove: (id: string) => void; onExpense: () => void; onClosing: () => void }) {
  const { t } = useTranslation('mainPos')
  const { money, dateTime } = useFormatters()
  const staff = useStaffSession((s) => s.user)
  const mayExpense = staffMay(staff, 'expenses')
  const mayClose = staffMay(staff, 'shift')
  const { shift, openedBy, totals, expenses, pendingOrders } = data
  return (
    <>
      <Text variant="caption" tone="muted">
        {t('shift.openedBy', {
          name: openedBy ?? '—',
          time: shift.openedAt ? dateTime(shift.openedAt) : '—'
        })}
      </Text>
      <ResponsiveGrid minItem={300} max={2} gap={theme.space.lg}>
        <SectionCard title={t('shift.sales')}>
          <View>
            {Object.entries(totals.byMethod).map(([code, amount]) => (
              <KeyValue key={code} label={t(`pos:pay.methods.${code}`, { defaultValue: code })} value={money(amount)} />
            ))}
            <KeyValue total label={t('shift.salesTotal', { count: totals.paidOrderCount })} value={money(totals.total)} />
          </View>
        </SectionCard>
        <SectionCard title={t('shift.drawer')}>
          <DrawerLines data={data} />
        </SectionCard>
      </ResponsiveGrid>
      <SectionCard title={t('shift.expenses')}>
        {expenses.items.length === 0 ? (
          <Text variant="caption" tone="muted">
            {t('shift.noExpenses')}
          </Text>
        ) : (
          expenses.items.map((expense) => (
            <Row
              key={expense.id}
              title={expense.note ?? t('shift.noNote')}
              subtitle={expense.userName}
              right={
                <View style={styles.amount}>
                  <Text variant="money">{money(expense.amount)}</Text>
                  {mayExpense && canRemoveExpense(expense, staff) ? (
                    <IconButton
                      icon={Trash2}
                      tone="error"
                      label={t('shift.removeExpense')}
                      disabled={busy}
                      onPress={() =>
                        confirmAction({
                          title: t('shift.removeExpenseTitle'),
                          body: `${expense.note ?? t('shift.noNote')} · ${money(expense.amount)}`,
                          confirmLabel: t('shift.removeExpense'),
                          cancelLabel: t('common:cancel'),
                          onConfirm: () => onRemove(expense.id)
                        })
                      }
                    />
                  ) : null}
                </View>
              }
            />
          ))
        )}
        {mayExpense ? <Button variant="outline" label={t('shift.addExpense')} onPress={onExpense} disabled={busy} /> : null}
      </SectionCard>
      {mayClose && pendingOrders > 0 ? <Alert kind="warning" message={t('shift.pending', { count: pendingOrders })} /> : null}
      {mayClose ? <Button label={t('shift.close')} onPress={onClosing} disabled={busy || pendingOrders > 0} /> : null}
    </>
  )
}

function ExpenseView({ busy, onSave, onBack }: { busy: boolean; onSave: (amount: number, note: string) => void; onBack: () => void }) {
  const { t } = useTranslation('mainPos')
  const [amountText, setAmountText] = useState('')
  const [note, setNote] = useState('')
  const [submitted, setSubmitted] = useState(false)
  const amount = parseDecimal(amountText)
  return (
    <ContentColumn max="form">
      <SectionCard title={t('shift.addExpense')}>
        <Text tone="secondary">{t('shift.expenseHint')}</Text>
        <TextField
          label={t('shift.amount')}
          value={amountText}
          onChangeText={setAmountText}
          keyboardType="decimal-pad"
          placeholder="0.00"
          error={submitted && !isExpenseAmount(amount) ? t('pos:shift.invalid') : null}
        />
        <TextField label={t('shift.note')} value={note} onChangeText={setNote} />
        <View style={styles.chips}>
          {EXPENSE_NOTES.map((key) => (
            <Chip key={key} label={t(`shift.notes.${key}`)} selected={note === t(`shift.notes.${key}`)} onPress={() => setNote(t(`shift.notes.${key}`))} />
          ))}
        </View>
        <Button
          label={t('shift.addExpense')}
          loading={busy}
          onPress={() => {
            setSubmitted(true)
            if (isExpenseAmount(amount)) onSave(amount, note.trim())
          }}
        />
        <Button variant="ghost" label={t('common:cancel')} onPress={onBack} disabled={busy} />
      </SectionCard>
    </ContentColumn>
  )
}

function DifferenceLine({ difference }: { difference: Difference }) {
  const { t } = useTranslation('mainPos')
  const { money } = useFormatters()
  return <KeyValue total label={t(`shift.${difference.kind}`)} value={money(difference.amount)} valueColor={DIFFERENCE_COLOR[difference.kind]} />
}

function CloseView({ data, busy, onConfirm, onBack }: { data: ShiftSummary; busy: boolean; onConfirm: (counted: number) => void; onBack: () => void }) {
  const { t } = useTranslation('mainPos')
  const [text, setText] = useState('')
  const [submitted, setSubmitted] = useState(false)
  const counted = parseDecimal(text)
  const valid = counted !== null && counted >= 0
  return (
    <ContentColumn max="form">
      <SectionCard title={t('shift.close')}>
        <TextField
          label={t('shift.counted')}
          hint={t('shift.countedHint')}
          value={text}
          onChangeText={setText}
          keyboardType="decimal-pad"
          placeholder="0.00"
          autoFocus
          error={submitted && !valid ? t('pos:shift.invalid') : null}
        />
        <View>
          <DrawerLines data={data} />
          {valid ? <DifferenceLine difference={cashDifference(counted, expectedCash(drawerOf(data)))} /> : null}
        </View>
        <Button
          label={t('shift.close')}
          loading={busy}
          onPress={() => {
            setSubmitted(true)
            if (valid) onConfirm(counted)
          }}
        />
        <Button variant="ghost" label={t('common:cancel')} onPress={onBack} disabled={busy} />
      </SectionCard>
    </ContentColumn>
  )
}

function ClosedView({ closed, onDone }: { closed: ClosedShift; onDone: () => void }) {
  const { t } = useTranslation('mainPos')
  const { money } = useFormatters()
  const expected = closed.cashSession.expectedCash ?? 0
  const counted = closed.cashSession.closingCash ?? 0
  const [printing, setPrinting] = useState(false)
  const [failure, setFailure] = useState<AppError | null>(null)
  const print = async () => {
    setPrinting(true)
    setFailure(null)
    try {
      await mainShiftService.print(closed.id)
    } catch (err) {
      setFailure(toAppError(err))
    } finally {
      setPrinting(false)
    }
  }
  return (
    <ContentColumn max="form">
      <SectionCard>
        <Alert kind="success" message={t('shift.closed')} />
        <View>
          <KeyValue label={t('shift.expected')} value={money(expected)} />
          <KeyValue label={t('shift.counted')} value={money(counted)} />
          <DifferenceLine difference={cashDifference(counted, expected)} />
        </View>
        {failure ? <Alert message={serverText(failure.serverMessage) ?? t(userMessageKey(failure))} /> : null}
        <Button variant="outline" icon={Printer} label={t('shift.print')} loading={printing} onPress={() => void print()} />
        <Button label={t('shift.done')} onPress={onDone} />
      </SectionCard>
    </ContentColumn>
  )
}

const styles = StyleSheet.create({
  amount: { flexDirection: 'row', alignItems: 'center', gap: theme.space.md },
  chips: { flexDirection: 'row', flexWrap: 'wrap', gap: theme.space.sm }
})
