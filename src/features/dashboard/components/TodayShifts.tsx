import { StyleSheet, View } from 'react-native'
import { useTranslation } from 'react-i18next'
import { useFormatters } from '@/shared/hooks/useFormatters'
import { theme } from '@/shared/theme/theme'
import { EmptyNote } from '@/shared/ui/EmptyNote'
import { SectionCard } from '@/shared/ui/SectionCard'
import { Text } from '@/shared/ui/Text'
import { toneColors } from '@/shared/ui/tone'
import type { Report } from '@/features/report/schemas'

/** Every shift that ran today: who is on now first, then the closed ones with their cash difference. */
export function TodayShifts({ shifts }: { shifts: Report['shiftSales'] }) {
  const { t } = useTranslation('reportToday')
  const format = useFormatters()
  const sorted = [...shifts].sort((a, b) => (a.status === 'OPEN' ? -1 : 1) - (b.status === 'OPEN' ? -1 : 1))
  const open = shifts.filter((s) => s.status === 'OPEN').length

  return (
    <SectionCard title={t('shifts.title')} subtitle={t('shifts.subtitle', { open, closed: shifts.length - open })}>
      {sorted.length === 0 ? (
        <EmptyNote>{t('shifts.empty')}</EmptyNote>
      ) : (
        <View style={styles.list}>
          {sorted.map((s) => {
            const isOpen = s.status === 'OPEN'
            const mismatch = !isOpen && s.difference !== 0
            return (
              <View key={s.id} style={styles.row}>
                <View style={[styles.dot, { backgroundColor: isOpen ? toneColors('success').fg : theme.color.textFaint }]} />
                <View style={styles.who}>
                  <Text weight="semibold" numberOfLines={1}>
                    {s.userName}
                  </Text>
                  <Text variant="label" numberOfLines={2}>
                    {isOpen ? t('shifts.since', { time: format.time(s.openedAt) }) : `${format.time(s.openedAt)} → ${format.time(s.closedAt)}`}
                    {` · ${s.locationName}`}
                  </Text>
                  <Text variant="label">
                    {t('shifts.cash')} {format.money(s.cashSales)}
                  </Text>
                  {mismatch ? (
                    <Text variant="label" weight="semibold" style={{ color: toneColors(s.difference < 0 ? 'error' : 'success').fg }}>
                      {t('shifts.difference')} {s.difference > 0 ? '+' : '−'}
                      {format.money(Math.abs(s.difference))}
                    </Text>
                  ) : null}
                </View>
                <View style={styles.sales}>
                  <Text variant="money">{format.money(s.netSales)}</Text>
                  <Text variant="label">{t('shifts.orders', { count: format.number(s.paidOrders) })}</Text>
                </View>
              </View>
            )
          })}
        </View>
      )}
    </SectionCard>
  )
}

const styles = StyleSheet.create({
  list: { gap: theme.space.lg },
  row: { flexDirection: 'row', alignItems: 'flex-start', gap: theme.space.md },
  dot: { width: 10, height: 10, borderRadius: 5, marginTop: 6 },
  who: { flex: 1, gap: 2 },
  sales: { alignItems: 'flex-end' }
})
