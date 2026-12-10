import { StyleSheet, View } from 'react-native'
import { useTranslation } from 'react-i18next'
import { Badge } from '@/shared/ui/Badge'
import { theme } from '@/shared/theme/theme'
import { withOpacity } from '@/shared/theme/color'
import { useFormatters } from '@/shared/hooks/useFormatters'
import { ProgressBar } from '@/shared/ui/ProgressBar'
import { Text } from '@/shared/ui/Text'
import { monthLabel } from '../domain/expenseUtils'
import { categoryMeta } from './categoryMeta'

type Props = {
  expense: { name: string; category: string; amount: number; isActive: boolean; effectiveFrom?: string; notes?: string | null }
  /** Its share of the month's fixed total; left out for a row that is information only (the drawer). */
  share?: number
  subtitle?: string
}

/** One cost: coloured category icon, name, status, its share of the month and the amount. */
export function ExpenseRowContent({ expense, share, subtitle }: Props) {
  const { t, i18n } = useTranslation('expenses')
  const format = useFormatters()
  const { icon: Icon, color } = categoryMeta(expense.category)
  return (
    <View style={[styles.row, expense.isActive ? null : styles.paused]}>
      <View style={[styles.icon, { backgroundColor: withOpacity(color, 0.15) }]}>
        <Icon size={18} color={color} />
      </View>
      <View style={styles.main}>
        <View style={styles.title}>
          <Text weight="semibold" numberOfLines={1} style={styles.flex}>
            {expense.name}
          </Text>
          {!expense.isActive ? <Badge label={t('paused')} tone="neutral" /> : null}
        </View>
        <Text variant="caption" tone="muted" numberOfLines={2}>
          {subtitle ?? `${t(`category.${expense.category}`, { defaultValue: expense.category })} · ${t('since', { month: monthLabel(expense.effectiveFrom ?? '', i18n.language) })}${expense.notes ? ` · ${expense.notes}` : ''}`}
        </Text>
        {expense.isActive && share !== undefined ? (
          <View style={styles.share}>
            <ProgressBar value={share * 100} height={4} />
            <Text variant="label">{format.percent(share * 100)}</Text>
          </View>
        ) : null}
      </View>
      <Text variant="money">{format.money(expense.amount)}</Text>
    </View>
  )
}

const styles = StyleSheet.create({
  row: { flexDirection: 'row', alignItems: 'center', gap: theme.space.md, paddingVertical: theme.space.md },
  paused: { opacity: 0.55 },
  icon: { width: 40, height: 40, borderRadius: theme.radius.box, alignItems: 'center', justifyContent: 'center' },
  main: { flex: 1, gap: 2 },
  title: { flexDirection: 'row', alignItems: 'center', gap: theme.space.sm },
  flex: { flex: 1 },
  share: { flexDirection: 'row', alignItems: 'center', gap: theme.space.sm }
})
