import { useState } from 'react'
import { View } from 'react-native'
import { useTranslation } from 'react-i18next'
import { useFormatters } from '@/shared/hooks/useFormatters'
import { useLiveQuery } from '@/shared/hooks/useLiveQuery'
import { paymentMethodKey } from '@/shared/format/paymentMethod'
import { queryKey } from '@/shared/query/queryState'
import { toAppError, userMessageKey, type AppError } from '@/shared/api/errors'
import { theme } from '@/shared/theme/theme'
import { Badge } from '@/shared/ui/Badge'
import { Button } from '@/shared/ui/Button'
import { confirmAction } from '@/shared/ui/confirm'
import { TextField } from '@/shared/ui/TextField'
import { QueryBoundary } from '@/shared/ui/QueryBoundary'
import { Row } from '@/shared/ui/Row'
import { SectionHeader } from '@/shared/ui/SectionHeader'
import { SheetModal } from '@/shared/ui/SheetModal'
import { Text } from '@/shared/ui/Text'
import { validateExpense } from '../domain/expenseForm'
import { cashDifference, cashState, cashTone, expectedCash } from '../domain/cash'
import { shiftsService } from '../services/shiftsService'
import type { Shift, ShiftClose } from '../schemas'

/** A shift's close-out (the same numbers as the printed ticket). */
export function ShiftDetailSheet({ shift, onClose, onChanged }: { shift: Shift | null; onClose: () => void; onChanged: () => void }) {
  const format = useFormatters()
  return (
    <SheetModal visible={shift !== null} title={shift ? format.dateTime(shift.openedAt) : ''} onClose={onClose}>
      {shift ? <ShiftDetail shift={shift} onChanged={onChanged} /> : null}
    </SheetModal>
  )
}

function ShiftDetail({ shift, onChanged }: { shift: Shift; onChanged: () => void }) {
  const state = useLiveQuery<ShiftClose>({
    cacheKey: queryKey(shift.locationId || 'all', 'shiftClose', { id: shift.id }),
    fetcher: () => shiftsService.getClose(shift.id)
  })
  return (
    <QueryBoundary state={state} onRetry={() => void state.refetch()}>
      {(close) => (
        <ShiftCloseContent
          shift={shift}
          close={close}
          onChanged={() => {
            void state.refetch()
            onChanged()
          }}
        />
      )}
    </QueryBoundary>
  )
}

function ShiftCloseContent({ shift, close, onChanged }: { shift: Shift; close: ShiftClose; onChanged: () => void }) {
  const { t } = useTranslation()
  const format = useFormatters()
  const open = shift.status === 'OPEN' || !shift.closedAt

  const session = close.cashSession
  const opening = session?.openingCash ?? 0
  const expected =
    session?.expectedCash ?? expectedCash({ opening, cashSales: close.totals.cash, expenses: close.expensesTotal })
  const counted = session?.closingCash ?? null
  const difference = session?.difference ?? cashDifference(counted, expected)
  const state = cashState(open, difference)
  const payments = (['cash', 'card', 'wallet', 'other'] as const).filter((k) => close.totals[k] > 0)
  const { sales, topProducts, canceled, removed } = close.extras

  const differenceLabel =
    state === 'balanced'
      ? t('shifts:balanced')
      : state === 'notCounted'
        ? t('shifts:notCounted')
        : `${state === 'short' ? t('shifts:short') : t('shifts:over')} ${format.money(difference)}`

  return (
    <>
      <Badge label={open ? t('shifts:open') : t('shifts:closed')} tone={open ? 'success' : 'neutral'} />

      <View>
        <Row title={t('shifts:sales')} right={<Text variant="money">{format.money(sales.net)}</Text>} />
        <Row title={t('shifts:paidOrders')} right={<Text>{format.number(close.paidOrderCount, 0)}</Text>} />
        <Row title={t('shifts:averageTicket')} right={<Text>{format.money(sales.averageTicket)}</Text>} />
        {sales.discount > 0 ? (
          <Row title={t('shifts:discounts')} right={<Text>{format.money(-sales.discount)}</Text>} />
        ) : null}
      </View>

      {payments.length > 0 ? (
        <View>
          <SectionHeader title={t('shifts:paymentsTitle')} />
          {payments.map((kind) => (
            <Row
              key={kind}
              title={t(paymentMethodKey(kind) ?? 'common:other')}
              right={<Text>{format.money(close.totals[kind])}</Text>}
            />
          ))}
        </View>
      ) : null}

      <View>
        <SectionHeader title={t('shifts:cashTitle')} />
        <Row title={t('shifts:opening')} right={<Text>{format.money(opening)}</Text>} />
        <Row title={t('shifts:cashSales')} right={<Text>{format.money(close.totals.cash)}</Text>} />
        <Row title={t('shifts:expenses')} right={<Text>{format.money(-close.expensesTotal)}</Text>} />
        <Row title={t('shifts:expected')} right={<Text variant="money">{format.money(expected)}</Text>} />
        {!open ? (
          <>
            <Row
              title={t('shifts:counted')}
              right={<Text>{counted === null ? t('shifts:notCounted') : format.money(counted)}</Text>}
            />
            <Row title={t('shifts:difference')} right={<Badge tone={cashTone(state)} label={differenceLabel} />} />
          </>
        ) : null}
      </View>

      {canceled.count > 0 || removed.count > 0 ? (
        <View>
          {canceled.count > 0 ? (
            <Row
              title={t('shifts:canceledTitle')}
              right={
                <Text>{t('shifts:countAndTotal', { count: canceled.count, total: format.money(canceled.total) })}</Text>
              }
            />
          ) : null}
          {removed.count > 0 ? (
            <Row
              title={t('shifts:removedTitle')}
              right={
                <Text>{t('shifts:countAndTotal', { count: removed.count, total: format.money(removed.total) })}</Text>
              }
            />
          ) : null}
        </View>
      ) : null}

      {topProducts.length > 0 ? (
        <View>
          <SectionHeader title={t('shifts:topProducts')} />
          {topProducts.map((p, i) => (
            <Row
              key={`${p.name}-${i}`}
              title={p.name}
              subtitle={t('today:units', { count: p.quantity })}
              right={<Text>{format.money(p.total)}</Text>}
            />
          ))}
        </View>
      ) : null}

      <View>
        <SectionHeader title={t('shifts:expensesTitle')} />
        {close.expenses.length === 0 ? (
          <Text tone="muted">{t('shifts:noExpenses')}</Text>
        ) : (
          close.expenses.map((e, i) => (
            <Row
              key={e.id || `${e.note}-${i}`}
              title={e.note || t('shifts:expenses')}
              right={<Text>{format.money(-e.amount)}</Text>}
              onPress={
                open && e.id
                  ? () =>
                      confirmAction({
                        title: t('shifts:removeExpenseTitle'),
                        body: `${e.note} · ${format.money(e.amount)}`,
                        confirmLabel: t('shifts:removeExpense'),
                        cancelLabel: t('common:cancel'),
                        onConfirm: async () => {
                          await shiftsService.removeExpense(e.id)
                          onChanged()
                        }
                      })
                  : undefined
              }
              chevron={false}
            />
          ))
        )}
      </View>
      {open ? <AddExpense shiftId={shift.id} onAdded={onChanged} /> : null}
    </>
  )
}

function AddExpense({ shiftId, onAdded }: { shiftId: string; onAdded: () => void }) {
  const { t } = useTranslation()
  const [amount, setAmount] = useState('')
  const [note, setNote] = useState('')
  const [error, setError] = useState<string | null>(null)
  const [failure, setFailure] = useState<AppError | null>(null)
  const [busy, setBusy] = useState(false)

  async function submit() {
    const result = validateExpense(amount, note)
    if (!result.ok) return setError(t(`shifts:${result.error}`))
    setError(null)
    setFailure(null)
    setBusy(true)
    try {
      await shiftsService.addExpense({ shiftId, amount: result.amount, note: result.note })
      setAmount('')
      setNote('')
      onAdded()
    } catch (err) {
      setFailure(toAppError(err))
    } finally {
      setBusy(false)
    }
  }

  return (
    <View style={{ gap: theme.space.md }}>
      <SectionHeader title={t('shifts:addExpense')} />
      <TextField label={t('shifts:expenseAmount')} value={amount} onChangeText={setAmount} keyboardType="decimal-pad" error={error} />
      <TextField label={t('shifts:expenseNote')} value={note} onChangeText={setNote} maxLength={300} />
      {failure ? (
        <Text variant="caption" tone="error">
          {failure.serverMessage ?? t(userMessageKey(failure))}
        </Text>
      ) : null}
      <Button variant="outline" label={t('shifts:addExpense')} onPress={() => void submit()} loading={busy} />
    </View>
  )
}
