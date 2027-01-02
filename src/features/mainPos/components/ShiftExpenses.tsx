import { useState } from 'react'
import { Pressable, StyleSheet, View } from 'react-native'
import { Banknote, Plus, Trash2 } from 'lucide-react-native'
import { useTranslation } from 'react-i18next'
import { parseDecimal } from '@/shared/format/parseDecimal'
import { useFormatters } from '@/shared/hooks/useFormatters'
import { theme } from '@/shared/theme/theme'
import { Alert } from '@/shared/ui/Alert'
import { Button } from '@/shared/ui/Button'
import { Chip } from '@/shared/ui/Chip'
import { IconButton } from '@/shared/ui/IconButton'
import { SectionCard } from '@/shared/ui/SectionCard'
import { Text } from '@/shared/ui/Text'
import { TextField } from '@/shared/ui/TextField'
import { EXPENSE_NOTES, isExpenseAmount, MAX_EXPENSE } from '../domain/shiftClose'
import type { ShiftExpense, ShiftSummary } from '../schemas'
import { fullName } from '@/shared/format/fullName'

type Expenses = ShiftSummary['expenses']

/** What was taken out of the drawer, each with who wrote it down. */
export function ExpenseLines({ items, busy = false, canRemove, onRemove }: { items: ShiftExpense[]; busy?: boolean; canRemove?: (expense: ShiftExpense) => boolean; onRemove?: (id: string) => void }) {
  const { t } = useTranslation('mainAdmin')
  const { money } = useFormatters()
  return (
    <View>
      {items.map((expense) => {
        const author = fullName({ name: expense.userName, lastName: expense.userLastName })
        return (
          <View key={expense.id} style={styles.line}>
            <View style={styles.words}>
              <Text tone={expense.note ? 'default' : 'muted'}>{expense.note ?? t('history.expenseNoNote')}</Text>
              {author ? <Text variant="label">{author}</Text> : null}
            </View>
            <Text weight="semibold" style={styles.number}>{`−${money(expense.amount)}`}</Text>
            {onRemove && canRemove?.(expense) ? <IconButton icon={Trash2} tone="error" label={t('mainPos:shift.expenseRemove')} disabled={busy} onPress={() => onRemove(expense.id)} /> : null}
          </View>
        )
      })}
    </View>
  )
}

/** Beside the orders: what was taken out so far, and the way to add more. */
export function ExpensesCard({ expenses, onOpen }: { expenses: Expenses; onOpen: () => void }) {
  const { t } = useTranslation('mainPos')
  const { money } = useFormatters()
  const some = expenses.items.length > 0
  return (
    <SectionCard icon={Banknote} title={t('mainAdmin:history.expensesTitle')} action={some ? <Text weight="bold" style={styles.number}>{`−${money(expenses.total)}`}</Text> : null}>
      {some ? (
        <Pressable onPress={onOpen} accessibilityRole="button" accessibilityHint={t('shift.expensesManage')} style={({ pressed }) => (pressed ? styles.pressed : null)}>
          <ExpenseLines items={expenses.items} />
        </Pressable>
      ) : (
        <Text variant="caption" tone="muted">
          {t('shift.expensesEmptyCard')}
        </Text>
      )}
      <Button variant="outline" icon={Plus} label={t('shift.expenseAdd')} onPress={onOpen} />
    </SectionCard>
  )
}

type FormProps = {
  expenses: Expenses
  busy: boolean
  failure: string | null
  /** Whether it was saved: then the form is empty for the next one. */
  onAdd: (amount: number, note: string) => Promise<boolean>
  onRemove: (id: string) => void
  canRemove: (expense: ShiftExpense) => boolean
  onDone: () => void
}

/** The one place expenses are written down, several in a row; the list grows underneath (the desktop's ShiftExpensesModal). */
export function ExpensesForm({ expenses, busy, failure, onAdd, onRemove, canRemove, onDone }: FormProps) {
  const { t } = useTranslation('mainPos')
  const { money, moneySymbol } = useFormatters()
  const [text, setText] = useState('')
  const [note, setNote] = useState('')
  const [problem, setProblem] = useState<string | null>(null)
  const add = async () => {
    const amount = parseDecimal(text)
    if (!isExpenseAmount(amount)) return setProblem(t(amount !== null && amount > MAX_EXPENSE ? 'shift.expenseTooLarge' : 'shift.expenseInvalid'))
    if (!(await onAdd(amount, note.trim()))) return
    setText('')
    setNote('')
  }
  return (
    <>
      <Text variant="caption" tone="muted">
        {t('shift.expensesHint')}
      </Text>
      <TextField
        big
        prefix={moneySymbol}
        label={t('shift.expenseAmount')}
        value={text}
        onChangeText={(next) => {
          setProblem(null)
          setText(next)
        }}
        keyboardType="decimal-pad"
        placeholder="0.00"
        autoFocus
        error={problem}
      />
      <TextField label={t('shift.expenseNote')} placeholder={t('shift.expenseNotePlaceholder')} value={note} onChangeText={setNote} maxLength={300} />
      <View style={styles.chips}>
        {EXPENSE_NOTES.map((key) => {
          const label = t(`shift.expenseQuick.${key}`)
          return <Chip key={key} label={label} selected={note === label} onPress={() => setNote(label)} />
        })}
      </View>
      {failure ? <Alert message={failure} /> : null}
      <Button icon={Plus} label={t('shift.expenseAdd')} loading={busy} disabled={!text.trim()} onPress={() => void add()} />
      <View style={styles.list}>
        {expenses.items.length ? (
          <ExpenseLines items={expenses.items} busy={busy} canRemove={canRemove} onRemove={onRemove} />
        ) : (
          <Text variant="caption" tone="muted">
            {t('mainAdmin:history.expenseNone')}
          </Text>
        )}
      </View>
      <View style={styles.foot}>
        <View style={styles.words}>
          <Text variant="label">{`${t('shift.expensesCount', { count: expenses.items.length })} · ${t('mainAdmin:history.expenseTotal')}`}</Text>
          <Text variant="heading" weight="bold" style={styles.number}>{`−${money(expenses.total)}`}</Text>
        </View>
        <Button variant="outline" block={false} label={t('shift.expensesDone')} onPress={onDone} />
      </View>
    </>
  )
}

const styles = StyleSheet.create({
  line: { minHeight: theme.touch.minTarget, flexDirection: 'row', alignItems: 'center', gap: theme.space.md, paddingVertical: theme.space.sm, borderBottomWidth: theme.borderWidth, borderBottomColor: theme.color.border },
  words: { flex: 1, minWidth: 0 },
  number: { fontVariant: ['tabular-nums'] },
  pressed: { opacity: 0.7 },
  chips: { flexDirection: 'row', flexWrap: 'wrap', gap: theme.space.sm },
  list: { paddingTop: theme.space.md, borderTopWidth: theme.borderWidth, borderTopColor: theme.color.border },
  foot: { flexDirection: 'row', alignItems: 'center', gap: theme.space.md }
})
