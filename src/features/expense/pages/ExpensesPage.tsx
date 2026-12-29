import { serverText } from '@/i18n/serverText'
import { DashboardSkeleton } from '@/shared/ui/Skeleton'
import { History as HistoryIcon, Plus as PlusIcon, RotateCcw as RotateCcwIcon, Wallet as WalletIcon, Wallet } from 'lucide-react-native'
import { useState } from 'react'
import { Pressable, StyleSheet, View } from 'react-native'
import { useTranslation } from 'react-i18next'
import { toAppError, userMessageKey, type AppError } from '@/shared/api/errors'
import { useLiveQuery } from '@/shared/hooks/useLiveQuery'
import { queryKey } from '@/shared/query/queryState'
import { theme } from '@/shared/theme/theme'
import { Button } from '@/shared/ui/Button'
import { Card } from '@/shared/ui/Card'
import { confirmAction } from '@/shared/ui/confirm'
import { MonthStepper } from '@/shared/ui/MonthStepper'
import { QueryBoundary } from '@/shared/ui/QueryBoundary'
import { SectionCard } from '@/shared/ui/SectionCard'
import { SheetModal } from '@/shared/ui/SheetModal'
import { Text } from '@/shared/ui/Text'
import { AppScreen } from '@/features/shell/components/AppScreen'
import { BreakEvenPanel } from '../components/BreakEvenPanel'
import { categoryMeta } from '../components/categoryMeta'
import { ExpenseBreakdown } from '../components/ExpenseBreakdown'
import { ExpenseFormSheet, type FormTarget } from '../components/ExpenseFormSheet'
import { ExpenseHistorySheet } from '../components/ExpenseHistorySheet'
import { ExpenseRowContent } from '../components/ExpenseRow'
import { ProductMixPanel } from '../components/ProductMixPanel'
import { currentMonth, DRAWER_ROW_ID, monthLabel, QUICK_ADD, shiftMonth, type ExpenseCategory } from '../domain/expenseUtils'
import { expenseService, type MonthData } from '../services/expenseService'
import type { Expense } from '../schemas'

/** The web's Expenses page: fixed monthly costs, the break-even verdict, the product mix behind the margin. */
export function ExpensesPage() {
  const { t, i18n } = useTranslation('expenses')
  const [month, setMonth] = useState(currentMonth())
  const [form, setForm] = useState<FormTarget | null>(null)
  const [history, setHistory] = useState<{ id: string; name: string } | 'all' | null>(null)
  const [menu, setMenu] = useState<Expense | null>(null)
  const [actionError, setActionError] = useState<AppError | null>(null)

  const state = useLiveQuery<MonthData>({ cacheKey: queryKey('all', 'expenses', { month }), fetcher: () => expenseService.month(month) })
  const isThisMonth = month === currentMonth()

  async function run(action: () => Promise<void>) {
    setActionError(null)
    try {
      await action()
      await state.refetch()
    } catch (err) {
      setActionError(toAppError(err))
    }
  }

  // Asked over the open menu, closed only once confirmed: iOS takes the question away with a sheet that is closing.
  const askDelete = (expense: Expense) =>
    confirmAction({
      title: t('delete.title'),
      body: t('delete.body', { name: expense.name, month: monthLabel(month, i18n.language) }),
      confirmLabel: t('common:delete'),
      cancelLabel: t('common:cancel'),
      onConfirm: () => {
        setMenu(null)
        return run(() => expenseService.remove(expense.id, month))
      }
    })

  return (
    <AppScreen icon={WalletIcon} hue="pink"
      title={t('title')}
      subtitle={t('subtitle')}
      withLocation={false}
      onRefresh={() => state.refetch()}
      actions={[
        { label: t('history.button'), icon: HistoryIcon, onPress: () => setHistory('all') },
        { label: t('add'), icon: PlusIcon, onPress: () => setForm({}), primary: true }
      ]}
    >
      <MonthStepper
        label={monthLabel(month, i18n.language)}
        onPrev={() => setMonth(shiftMonth(month, -1))}
        onNext={() => setMonth(shiftMonth(month, 1))}
        prevLabel={t('prevMonth')}
        nextLabel={t('nextMonth')}
        disabled={state.refreshing}
      />
      {!isThisMonth ? <Button variant="ghost" size="sm" icon={RotateCcwIcon} label={t('thisMonth')} onPress={() => setMonth(currentMonth())} /> : null}
      {actionError ? (
        <Text tone="error">{serverText(actionError.serverMessage) ?? t(userMessageKey(actionError))}</Text>
      ) : null}

      <QueryBoundary state={state} skeleton={<DashboardSkeleton />} onRetry={() => void state.refetch()}>
        {(data) => {
          if (data.expenses.length === 0) return <EmptyExpenses onPick={(category) => setForm({ category })} />
          // The month's cash paid out of the drawer, for information only: it mostly pays for products whose cost is
          // already in the margin, so it stays out of the fixed total, the shares and the monthly goal.
          const be = data.breakEven
          const drawer = be && (be.drawerExpensesTotal > 0 || be.drawerExpenseCount > 0) ? { name: t('drawer.title'), category: 'DRAWER', isActive: true, amount: be.drawerExpensesTotal } : null
          return (
            <>
              <BreakEvenPanel data={data.breakEven} />
              <SectionCard>
                <ExpenseBreakdown expenses={data.expenses} total={data.total} />
                <View style={styles.listHead}>
                  <Text variant="caption" weight="semibold" tone="muted" style={styles.flex}>
                    {t('list.title')}
                  </Text>
                  <Text variant="caption" tone="muted">
                    {t('list.count', { count: data.expenses.length })}
                  </Text>
                </View>
                {data.expenses.map((e) => (
                  <Pressable key={e.id} accessibilityRole="button" onPress={() => setMenu(e)}>
                    <ExpenseRowContent expense={e} share={data.total > 0 ? e.amount / data.total : 0} />
                  </Pressable>
                ))}
              </SectionCard>
              {drawer ? (
                <SectionCard key={DRAWER_ROW_ID}>
                  <ExpenseRowContent expense={drawer} subtitle={`${t('drawer.hint', { count: be?.drawerExpenseCount ?? 0 })} · ${t('drawer.readOnly')}`} />
                  <Text variant="caption" tone="muted">
                    {t('drawer.notInGoal')}
                  </Text>
                </SectionCard>
              ) : null}
              <ProductMixPanel data={data.breakEven} />
            </>
          )
        }}
      </QueryBoundary>

      <SheetModal visible={menu !== null} title={menu?.name ?? ''} onClose={() => setMenu(null)}>
        {menu ? (
          <>
            <Button label={t('common:edit')} onPress={() => { setForm({ expense: menu }); setMenu(null) }} />
            <Button
              variant="outline"
              label={menu.isActive ? t('pause') : t('resume')}
              onPress={() => {
                const target = menu
                setMenu(null)
                void run(() => expenseService.update({ id: target.id, isActive: !target.isActive, effectiveFrom: month }))
              }}
            />
            <Button variant="outline" label={t('history.button')} onPress={() => { setHistory({ id: menu.id, name: menu.name }); setMenu(null) }} />
            <Button variant="danger" label={t('common:delete')} onPress={() => askDelete(menu)} />
          </>
        ) : null}
      </SheetModal>

      <ExpenseFormSheet
        target={form}
        month={month}
        onClose={() => setForm(null)}
        onSaved={() => {
          setForm(null)
          void state.refetch()
        }}
        onChanged={() => void state.refetch()}
      />
      <ExpenseHistorySheet target={history} onClose={() => setHistory(null)} />
    </AppScreen>
  )
}

/** First-run state: explain the point of the page and make the first expense one tap away. */
function EmptyExpenses({ onPick }: { onPick: (category: ExpenseCategory) => void }) {
  const { t } = useTranslation('expenses')
  return (
    <Card>
      <View style={styles.empty}>
        <Wallet size={26} color={theme.color.category.TAXES} />
        <Text variant="title" style={styles.center}>
          {t('empty.title')}
        </Text>
        <Text tone="secondary" style={styles.center}>
          {t('empty.body')}
        </Text>
        <View style={styles.quick}>
          {QUICK_ADD.map((c) => {
            const { icon: Icon, color } = categoryMeta(c)
            return (
              <Pressable key={c} accessibilityRole="button" onPress={() => onPick(c)} style={styles.quickItem}>
                <Icon size={14} color={color} />
                <Text variant="caption" weight="medium">
                  {t(`category.${c}`)}
                </Text>
              </Pressable>
            )
          })}
        </View>
      </View>
    </Card>
  )
}

const styles = StyleSheet.create({
  flex: { flex: 1 },
  listHead: { flexDirection: 'row', alignItems: 'center', paddingTop: theme.space.md, borderTopWidth: theme.borderWidth, borderTopColor: theme.color.border },
  empty: { alignItems: 'center', gap: theme.space.md, paddingVertical: theme.space.lg },
  center: { textAlign: 'center' },
  quick: { flexDirection: 'row', flexWrap: 'wrap', justifyContent: 'center', gap: theme.space.sm },
  quickItem: { minHeight: theme.touch.minTarget - 8, flexDirection: 'row', alignItems: 'center', gap: theme.space.sm, paddingHorizontal: theme.space.lg, borderRadius: theme.radius.pill, borderWidth: theme.borderWidth, borderColor: theme.color.neutral }
})
