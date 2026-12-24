import { useMemo, useState } from 'react'
import { StyleSheet, View } from 'react-native'
import { Lock } from 'lucide-react-native'
import { useTranslation } from 'react-i18next'
import { serverText } from '@/i18n/serverText'
import { toAppError, userMessageKey, type AppError } from '@/shared/api/errors'
import { useAutoSave } from '@/shared/hooks/useAutoSave'
import { theme } from '@/shared/theme/theme'
import { AutoSaveStatus } from '@/shared/ui/AutoSaveStatus'
import { Button } from '@/shared/ui/Button'
import { MonthStepper } from '@/shared/ui/MonthStepper'
import { SelectField } from '@/shared/ui/SelectField'
import { SheetModal } from '@/shared/ui/SheetModal'
import { Text } from '@/shared/ui/Text'
import { fieldStyles, TextField } from '@/shared/ui/TextField'
import { CATEGORIES, monthLabel, nameAfterCategory, shiftMonth, toExpenseInput, validateExpenseForm, type ExpenseCategory, type ExpenseFormValues } from '../domain/expenseUtils'
import { expenseService } from '../services/expenseService'
import type { Expense } from '../schemas'

export type FormTarget = { expense?: Expense; category?: ExpenseCategory }

/**
 * Create or edit one fixed monthly expense; a change applies from the chosen month on (earlier months keep their
 * amount). Creating saves with a button; editing autosaves like every edit form (no button, a status line instead).
 */
export function ExpenseFormSheet({ target, month, onClose, onSaved, onChanged }: { target: FormTarget | null; month: string; onClose: () => void; onSaved: () => void; onChanged: () => void }) {
  const { t } = useTranslation('expenses')
  return (
    <SheetModal visible={target !== null} title={target?.expense ? t('form.editTitle') : t('form.addTitle')} onClose={onClose}>
      {target ? <ExpenseForm key={target.expense?.id ?? 'new'} target={target} month={month} onClose={onClose} onSaved={onSaved} onChanged={onChanged} /> : null}
    </SheetModal>
  )
}

type Content = Pick<ExpenseFormValues, 'category' | 'name' | 'amount' | 'notes'>

function ExpenseForm({ target, month, onClose, onSaved, onChanged }: { target: FormTarget; month: string; onClose: () => void; onSaved: () => void; onChanged: () => void }) {
  const { t, i18n } = useTranslation('expenses')
  const editing = target.expense ?? null
  const category = (editing?.category as ExpenseCategory | undefined) ?? target.category ?? 'RENT'
  const label = (c: ExpenseCategory) => t(`category.${c}`)
  const [values, setValues] = useState<ExpenseFormValues>({
    category,
    name: editing?.name ?? (category === 'CUSTOM' ? '' : label(category)),
    amount: editing ? String(editing.amount) : '',
    notes: editing?.notes ?? '',
    effectiveFrom: month
  })
  const [submitted, setSubmitted] = useState(false)
  const [failure, setFailure] = useState<AppError | null>(null)
  const [busy, setBusy] = useState(false)
  // Every update writes a dated version that cannot be taken back, so once the first change of this edit is saved the
  // month is locked: later saves land on the same month and simply supersede it (a stray version at another month
  // would keep its values from that month on).
  const [lockedMonth, setLockedMonth] = useState<string | null>(null)
  const set = (patch: Partial<ExpenseFormValues>) => setValues((v) => ({ ...v, ...patch }))

  // Autosave watches the content only: picking the month is part of the change, not a change of its own.
  const content = useMemo<Content>(() => ({ category: values.category, name: values.name, amount: values.amount, notes: values.notes }), [values.category, values.name, values.amount, values.notes])
  const { saving, invalid, error } = useAutoSave<Content>({
    data: content,
    enabled: editing !== null,
    delayMs: 1200,
    validate: (c) => Object.keys(validateExpenseForm({ ...c, effectiveFrom: values.effectiveFrom })).length === 0,
    onSave: async (c) => {
      if (!editing) return
      const effectiveFrom = lockedMonth ?? values.effectiveFrom
      await expenseService.update(toExpenseInput({ ...c, effectiveFrom }, editing.id))
      setLockedMonth(effectiveFrom)
      onChanged()
    }
  })

  const found = validateExpenseForm(values)
  // Editing shows problems as you type; creating waits for the first Save.
  const errors = editing || submitted ? found : {}
  const err = (key: 'name' | 'amount' | 'effectiveFrom') => (errors[key] ? t(errors[key] as string) : null)

  async function create() {
    setSubmitted(true)
    if (Object.keys(found).length > 0) return
    setBusy(true)
    setFailure(null)
    try {
      await expenseService.create(toExpenseInput(values))
      onSaved()
    } catch (e) {
      setFailure(toAppError(e))
    } finally {
      setBusy(false)
    }
  }

  const saveFailure = error ? toAppError(error) : null
  const month_ = lockedMonth ?? values.effectiveFrom

  return (
    <>
      {editing ? (
        <View style={styles.status}>
          <AutoSaveStatus saving={saving} invalid={invalid} error={saveFailure ? (serverText(saveFailure.serverMessage) ?? t(userMessageKey(saveFailure))) : null} />
        </View>
      ) : null}
      <SelectField
        label={t('form.category')}
        value={values.category}
        options={CATEGORIES.map((c) => ({ value: c as string, label: label(c) }))}
        onChange={(next) => set({ category: next as ExpenseCategory, name: nameAfterCategory(values.name, next as ExpenseCategory, label) })}
      />
      <TextField label={t('form.name')} placeholder={t('form.namePlaceholder')} value={values.name} onChangeText={(name) => set({ name })} maxLength={100} error={err('name')} />
      <TextField label={t('form.amount')} value={values.amount} onChangeText={(amount) => set({ amount })} keyboardType="decimal-pad" error={err('amount')} />
      <View style={styles.monthBlock}>
        <Text variant="label">{t('form.effectiveFrom')}</Text>
        {lockedMonth ? (
          <View style={styles.lockedMonth}>
            <Lock size={14} color={theme.color.textMuted} />
            <Text weight="medium" style={styles.flex}>
              {monthLabel(month_, i18n.language)}
            </Text>
          </View>
        ) : (
          <MonthStepper label={monthLabel(values.effectiveFrom, i18n.language)} onPrev={() => set({ effectiveFrom: shiftMonth(values.effectiveFrom, -1) })} onNext={() => set({ effectiveFrom: shiftMonth(values.effectiveFrom, 1) })} prevLabel={t('prevMonth')} nextLabel={t('nextMonth')} />
        )}
        <Text variant="caption" tone="muted">
          {lockedMonth ? t('form.monthLocked', { month: monthLabel(month_, i18n.language) }) : editing ? t('form.monthFirst') : t('form.effectiveHint')}
        </Text>
      </View>
      <TextField label={t('form.notes')} value={values.notes} onChangeText={(notes) => set({ notes })} multiline />
      {editing ? null : (
        <>
          {failure ? (
            <Text variant="caption" tone="error">
              {serverText(failure.serverMessage) ?? t(userMessageKey(failure))}
            </Text>
          ) : null}
          <Button label={t('common:save')} onPress={() => void create()} loading={busy} />
          <Button variant="ghost" label={t('common:cancel')} onPress={onClose} disabled={busy} />
        </>
      )}
    </>
  )
}

const styles = StyleSheet.create({
  status: { paddingHorizontal: theme.space.md, paddingVertical: theme.space.sm, borderRadius: theme.radius.box, backgroundColor: theme.color.page },
  monthBlock: { gap: theme.space.sm },
  lockedMonth: { ...fieldStyles.box, backgroundColor: theme.color.neutral },
  flex: { flex: 1 }
})
