// Port of mmPosWeb app/expense/components/expenseUtils.js (icons live in the UI layer).

export const CATEGORIES = ['RENT', 'SALARIES', 'UTILITIES', 'INTERNET_PHONE', 'TAXES', 'INSURANCE', 'MARKETING', 'MAINTENANCE', 'LOAN', 'CUSTOM'] as const
export type ExpenseCategory = (typeof CATEGORIES)[number]
export const QUICK_ADD: readonly ExpenseCategory[] = ['RENT', 'SALARIES', 'UTILITIES', 'INTERNET_PHONE', 'TAXES', 'CUSTOM']

/** The colour group of a category: maintenance and custom share "OTHER"; the drawer row has its own. */
export const groupOf = (category: string): string => (category === 'MAINTENANCE' || category === 'CUSTOM' || !isKnown(category) ? 'OTHER' : category)
const isKnown = (c: string): boolean => (CATEGORIES as readonly string[]).includes(c) || c === 'DRAWER'

/** Id of the synthetic drawer-expenses row (never a real expense id). */
export const DRAWER_ROW_ID = '__drawer__'

export function currentMonth(now: Date = new Date()): string {
  return `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, '0')}`
}

export function shiftMonth(month: string, n: number): string {
  const [y, m] = month.split('-').map(Number)
  const total = y * 12 + (m - 1) + n
  return `${Math.floor(total / 12)}-${String((total % 12) + 1).padStart(2, '0')}`
}

export function monthLabel(month: string, locale: string): string {
  const [y, m] = month.split('-').map(Number)
  return new Intl.DateTimeFormat(locale, { month: 'long', year: 'numeric' }).format(new Date(y, m - 1, 1))
}

export const isMonth = (value: string): boolean => /^\d{4}-(0[1-9]|1[0-2])$/.test(value)

type Groupable = { category: string; isActive: boolean; amount: number }
export type ExpenseGroup = { key: string; amount: number; share: number }

/** Active expenses summed per colour group, largest first, with each group's share of the total. */
export function groupExpenses(expenses: readonly Groupable[]): ExpenseGroup[] {
  const active = expenses.filter((e) => e.isActive && e.amount > 0)
  const total = active.reduce((sum, e) => sum + e.amount, 0)
  const groups = new Map<string, number>()
  for (const e of active) groups.set(groupOf(e.category), (groups.get(groupOf(e.category)) ?? 0) + e.amount)
  return [...groups.entries()]
    .sort((a, b) => b[1] - a[1])
    .map(([key, amount]) => ({ key, amount, share: total > 0 ? amount / total : 0 }))
}

export type ExpenseFormValues = { category: ExpenseCategory; name: string; amount: string; notes: string; effectiveFrom: string }

export function validateExpenseForm(values: ExpenseFormValues): Partial<Record<'name' | 'amount' | 'effectiveFrom', string>> {
  const errors: Partial<Record<'name' | 'amount' | 'effectiveFrom', string>> = {}
  if (!values.name.trim()) errors.name = 'form.nameRequired'
  const amount = Number(values.amount.replace(',', '.'))
  if (values.amount.trim() === '' || !Number.isFinite(amount) || amount < 0) errors.amount = 'form.amountInvalid'
  if (!isMonth(values.effectiveFrom)) errors.effectiveFrom = 'form.monthInvalid'
  return errors
}

export function toExpenseInput(values: ExpenseFormValues, id?: string) {
  return {
    ...(id ? { id } : {}),
    name: values.name.trim(),
    category: values.category,
    amount: Number(values.amount.replace(',', '.')),
    notes: values.notes.trim() || null,
    effectiveFrom: values.effectiveFrom
  }
}

/** Choosing a preset renames the expense only while the name is still a preset label (or empty). */
export function nameAfterCategory(currentName: string, next: ExpenseCategory, label: (c: ExpenseCategory) => string): string {
  const isPreset = !currentName.trim() || CATEGORIES.some((c) => currentName === label(c))
  return isPreset ? (next === 'CUSTOM' ? '' : label(next)) : currentName
}
