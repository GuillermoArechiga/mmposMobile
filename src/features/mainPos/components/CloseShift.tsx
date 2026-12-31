import { Pressable, StyleSheet, View } from 'react-native'
import { Banknote, Printer } from 'lucide-react-native'
import { useTranslation } from 'react-i18next'
import { parseDecimal } from '@/shared/format/parseDecimal'
import { useFormatters } from '@/shared/hooks/useFormatters'
import { theme } from '@/shared/theme/theme'
import { Alert } from '@/shared/ui/Alert'
import { Button } from '@/shared/ui/Button'
import { KeyValue } from '@/shared/ui/KeyValue'
import { Text } from '@/shared/ui/Text'
import { TextField } from '@/shared/ui/TextField'
import { cashDifference, expectedCash, type Difference } from '../domain/shiftClose'
import { useWork } from '@/shared/hooks/useWork'
import type { ShiftSummary } from '../schemas'
import { mainShiftService } from '../services/mainShiftService'

const DIFFERENCE: Record<Difference['kind'], { words: string; color: string }> = {
  exact: { words: 'mainAdmin:history.differenceExact', color: theme.color.success },
  short: { words: 'mainAdmin:history.differenceShort', color: theme.color.error },
  over: { words: 'mainAdmin:history.differenceOver', color: theme.color.warning }
}

type Props = {
  data: ShiftSummary
  /** What was typed: kept while the expenses are open. */
  counted: string
  onCounted: (text: string) => void
  busy: boolean
  failure: string | null
  /** Missing when this person may not write expenses down. */
  onExpenses?: () => void
  onConfirm: (counted: number) => void
  onCancel: () => void
}

/** Count the drawer, the expenses, and whether it adds up (the desktop's close window). */
export function CloseShiftForm({ data, counted: text, onCounted, busy, failure, onExpenses, onConfirm, onCancel }: Props) {
  const { t } = useTranslation('mainPos')
  const { money, moneySymbol } = useFormatters()
  const { expenses, totals, pendingOrders } = data
  const openingCash = data.activeShift?.cashSession?.openingCash ?? 0
  const expected = expectedCash({ openingCash, cashSales: totals.cash, expenses: expenses.total })
  const counted = parseDecimal(text)
  const valid = counted !== null && counted >= 0
  const difference = valid ? cashDifference(counted, expected) : null
  const some = expenses.items.length > 0
  return (
    <>
      <Text variant="caption" tone="muted">
        {t('shift.closeSubtitle')}
      </Text>
      {pendingOrders > 0 ? <Alert kind="warning" message={t('shift.pending', { count: pendingOrders })} /> : null}
      <TextField big prefix={moneySymbol} label={t('shift.closeStepCount')} value={text} onChangeText={onCounted} keyboardType="decimal-pad" placeholder="0.00" autoFocus />
      <View style={styles.step}>
        <Text variant="caption" weight="medium">
          {t('shift.closeStepExpenses')}
        </Text>
        <Pressable onPress={onExpenses} disabled={!onExpenses} accessibilityRole="button" style={({ pressed }) => [styles.expenses, pressed ? styles.pressed : null]}>
          <Banknote size={18} color={theme.color.warning} />
          <Text style={styles.fill}>{some ? t('shift.expensesCount', { count: expenses.items.length }) : t('shift.closeNoExpenses')}</Text>
          {some ? <Text weight="semibold" style={styles.number}>{`−${money(expenses.total)}`}</Text> : null}
          {onExpenses ? (
            <Text variant="caption" weight="semibold" tone="primary">
              {t(some ? 'shift.expensesManage' : 'shift.expenseAdd')}
            </Text>
          ) : null}
        </Pressable>
      </View>
      <View style={styles.result}>
        <KeyValue label={t('mainAdmin:history.openingCash')} value={money(openingCash)} />
        <KeyValue label={t('mainAdmin:history.cashSalesLabel')} value={`+${money(totals.cash)}`} />
        {expenses.total > 0 ? <KeyValue label={t('mainAdmin:history.expensesTitle')} value={`−${money(expenses.total)}`} /> : null}
        <KeyValue total label={t('mainAdmin:history.expectedCashLabel')} value={money(expected)} />
        {difference ? <KeyValue total label={t(DIFFERENCE[difference.kind].words)} value={difference.kind === 'exact' ? '' : money(difference.amount)} valueColor={DIFFERENCE[difference.kind].color} /> : null}
      </View>
      {failure ? <Alert message={failure} /> : null}
      <View style={styles.buttons}>
        <View style={styles.fill}>
          <Button variant="ghost" label={t('common:cancel')} disabled={busy} onPress={onCancel} />
        </View>
        <View style={styles.main}>
          <Button variant="danger" label={t('shift.closeShift')} loading={busy} disabled={!valid || pendingOrders > 0} onPress={() => valid && onConfirm(counted)} />
        </View>
      </View>
    </>
  )
}

/** After closing: the report, or not. */
export function PrintReport({ shiftId, onDone }: { shiftId: string; onDone: () => void }) {
  const { t } = useTranslation('mainPos')
  const { busy, failure, run } = useWork()
  const print = async () => {
    if (await run(() => mainShiftService.print(shiftId))) onDone()
  }
  return (
    <>
      <View style={styles.center}>
        <Printer size={44} color={theme.color.primary} />
        <Text tone="secondary">{t('shift.closed')}</Text>
      </View>
      {failure ? <Alert kind="warning" message={failure} /> : null}
      <View style={styles.buttons}>
        <View style={styles.fill}>
          <Button variant="ghost" label={t('shift.skipPrint')} disabled={busy} onPress={onDone} />
        </View>
        <View style={styles.fill}>
          <Button icon={Printer} label={t('shift.print')} loading={busy} onPress={() => void print()} />
        </View>
      </View>
    </>
  )
}

const styles = StyleSheet.create({
  fill: { flex: 1 },
  main: { flex: 2 },
  step: { gap: theme.space.sm },
  expenses: {
    minHeight: theme.touch.button,
    flexDirection: 'row',
    alignItems: 'center',
    gap: theme.space.md,
    paddingHorizontal: theme.space.lg,
    borderRadius: theme.radius.card,
    borderWidth: theme.borderWidth,
    borderColor: theme.color.border
  },
  pressed: { borderColor: theme.color.primary },
  number: { fontVariant: ['tabular-nums'] },
  result: { paddingHorizontal: theme.space.lg, paddingVertical: theme.space.md, borderRadius: theme.radius.card, backgroundColor: theme.color.page },
  buttons: { flexDirection: 'row', gap: theme.space.md },
  center: { alignItems: 'center', gap: theme.space.md }
})
