import { StyleSheet } from 'react-native'
import { useTranslation } from 'react-i18next'
import { StackedBar } from '@/shared/charts/StackedBar'
import { useFormatters } from '@/shared/hooks/useFormatters'
import { Text } from '@/shared/ui/Text'
import { groupExpenses } from '../domain/expenseUtils'
import { groupColor } from './categoryMeta'

/** The month's total and one stacked bar of how it splits by category; rows below carry the same colours. */
export function ExpenseBreakdown({ expenses, total }: { expenses: { category: string; isActive: boolean; amount: number }[]; total: number }) {
  const { t } = useTranslation('expenses')
  const format = useFormatters()
  const groups = groupExpenses(expenses)
  return (
    <>
      <Text variant="caption" tone="muted">
        {t('breakdown.title')}
      </Text>
      <Text variant="title">
        {format.moneyWhole(total)} <Text variant="caption" tone="muted" style={styles.per}>{t('breakdown.perMonth')}</Text>
      </Text>
      <StackedBar parts={groups.map((g) => ({ key: g.key, value: g.amount, color: groupColor(g.key) }))} />
      {groups.map((g) => (
        <Text key={g.key} variant="label">
          {t(`group.${g.key}`)} · {format.money(g.amount)} · {format.percent(g.share * 100)}
        </Text>
      ))}
    </>
  )
}

const styles = StyleSheet.create({ per: { fontWeight: '500' } })
