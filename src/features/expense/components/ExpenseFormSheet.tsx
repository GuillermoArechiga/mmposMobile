import { useState } from 'react'
import { useTranslation } from 'react-i18next'
import { toAppError, userMessageKey, type AppError } from '@/shared/api/errors'
import { Button } from '@/shared/ui/Button'
import { MonthStepper } from '@/shared/ui/MonthStepper'
import { SelectField } from '@/shared/ui/SelectField'
import { SheetModal } from '@/shared/ui/SheetModal'
import { Text } from '@/shared/ui/Text'
import { TextField } from '@/shared/ui/TextField'
import { CATEGORIES, monthLabel, nameAfterCategory, shiftMonth, toExpenseInput, validateExpenseForm, type ExpenseCategory, type ExpenseFormValues } from '../domain/expenseUtils'
import { expenseService } from '../services/expenseService'
import type { Expense } from '../schemas'

export type FormTarget = { expense?: Expense; category?: ExpenseCategory }

/** Create or edit one fixed monthly expense; a change applies from the chosen month on (earlier months keep their amount). */
export function ExpenseFormSheet({ target, month, onClose, onSaved }: { target: FormTarget | null; month: string; onClose: () => void; onSaved: () => void }) {
  const { t } = useTranslation('expenses')
  return (
    <SheetModal visible={target !== null} title={target?.expense ? t('form.editTitle') : t('form.addTitle')} onClose={onClose}>
      {target ? <ExpenseForm key={target.expense?.id ?? 'new'} target={target} month={month} onClose={onClose} onSaved={onSaved} /> : null}
    </SheetModal>
  )
}

function ExpenseForm({ target, month, onClose, onSaved }: { target: FormTarget; month: string; onClose: () => void; onSaved: () => void }) {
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
  const [errors, setErrors] = useState<Partial<Record<'name' | 'amount' | 'effectiveFrom', string>>>({})
  const [failure, setFailure] = useState<AppError | null>(null)
  const [busy, setBusy] = useState(false)
  const set = (patch: Partial<ExpenseFormValues>) => setValues((v) => ({ ...v, ...patch }))

  async function save() {
    const found = validateExpenseForm(values)
    setErrors(found)
    if (Object.keys(found).length > 0) return
    setBusy(true)
    setFailure(null)
    try {
      const input = toExpenseInput(values, editing?.id)
      if (editing) await expenseService.update(input)
      else await expenseService.create(input)
      onSaved()
    } catch (err) {
      setFailure(toAppError(err))
    } finally {
      setBusy(false)
    }
  }

  const err = (key: 'name' | 'amount' | 'effectiveFrom') => (errors[key] ? t(errors[key] as string) : null)

  return (
    <>
      <SelectField
        label={t('form.category')}
        value={values.category}
        options={CATEGORIES.map((c) => ({ value: c as string, label: label(c) }))}
        onChange={(next) => set({ category: next as ExpenseCategory, name: nameAfterCategory(values.name, next as ExpenseCategory, label) })}
      />
      <TextField label={t('form.name')} placeholder={t('form.namePlaceholder')} value={values.name} onChangeText={(name) => set({ name })} maxLength={100} error={err('name')} />
      <TextField label={t('form.amount')} value={values.amount} onChangeText={(amount) => set({ amount })} keyboardType="decimal-pad" error={err('amount')} />
      <Text variant="label">{t('form.effectiveFrom')}</Text>
      <MonthStepper label={monthLabel(values.effectiveFrom, i18n.language)} onPrev={() => set({ effectiveFrom: shiftMonth(values.effectiveFrom, -1) })} onNext={() => set({ effectiveFrom: shiftMonth(values.effectiveFrom, 1) })} prevLabel={t('prevMonth')} nextLabel={t('nextMonth')} />
      <Text variant="caption" tone="muted">
        {t('form.effectiveHint')}
      </Text>
      <TextField label={t('form.notes')} value={values.notes} onChangeText={(notes) => set({ notes })} multiline />
      {failure ? (
        <Text variant="caption" tone="error">
          {failure.serverMessage ?? t(userMessageKey(failure))}
        </Text>
      ) : null}
      <Button label={t('common:save')} onPress={() => void save()} loading={busy} />
      <Button variant="ghost" label={t('common:cancel')} onPress={onClose} disabled={busy} />
    </>
  )
}
