import { StyleSheet, View } from 'react-native'
import { useTranslation } from 'react-i18next'
import { MapPin, Timer, User } from 'lucide-react-native'
import { useFormatters } from '@/shared/hooks/useFormatters'
import { theme } from '@/shared/theme/theme'
import { Badge } from '@/shared/ui/Badge'
import { Button } from '@/shared/ui/Button'
import { Text } from '@/shared/ui/Text'
import { CASH_RESULT_TONE, cashResult } from '../domain/shiftCash'
import type { ShiftGroup } from '../schemas'

type Props = { group: ShiftGroup; count: number; onOpenDetail: () => void }

/** The band above each shift's orders: who/where/when, how the drawer count came out, and a button to the shift detail. */
export function ShiftGroupHeader({ group, count, onOpenDetail }: Props) {
  const { t } = useTranslation('orders')
  const format = useFormatters()
  const { shiftId, shift, locationName, total } = group

  if (shiftId === null) {
    return (
      <View style={styles.noShift}>
        <Timer size={12} color={theme.color.textSecondary} />
        <Text variant="caption" weight="semibold" tone="secondary" style={styles.flex}>
          {t('noShift')}
        </Text>
        <Text variant="caption" weight="semibold">
          {format.money(total)}
        </Text>
      </View>
    )
  }

  const result = shift ? cashResult(shift) : null
  const open = shift?.status === 'OPEN'
  const meta = [
    shift?.openedBy ? { icon: User, text: shift.openedBy } : null,
    locationName ? { icon: MapPin, text: locationName } : null
  ].filter((m): m is { icon: typeof User; text: string } => m !== null)

  return (
    <View style={styles.wrap}>
      <View style={styles.titleLine}>
        <Timer size={14} color={theme.color.textSecondary} />
        <Text weight="semibold">
          {t('col.shift')} #{shiftId.slice(0, 8)}
        </Text>
        {shift ? <Badge label={t(open ? 'shift.open' : 'shift.closed')} tone={open ? 'success' : 'neutral'} /> : null}
        {result && result !== 'open' ? (
          <Badge
            label={`${t(`shift.result.${result}`)}${(result === 'short' || result === 'over') && shift?.difference != null ? ` ${format.money(Math.abs(shift.difference))}` : ''}`}
            tone={CASH_RESULT_TONE[result]}
          />
        ) : null}
      </View>
      <View style={styles.meta}>
        {meta.map(({ icon: Icon, text }) => (
          <View key={text} style={styles.metaItem}>
            <Icon size={11} color={theme.color.textMuted} />
            <Text variant="caption" tone="muted">
              {text}
            </Text>
          </View>
        ))}
      </View>
      {shift?.openedAt ? (
        <Text variant="caption" tone="muted">
          {format.dateTime(shift.openedAt)}
          {shift.closedAt ? ` → ${format.dateTime(shift.closedAt)}` : ` · ${t('shift.stillOpen')}`}
          {shift.openingCash != null ? ` · ${t('shift.openingCash')}: ${format.money(shift.openingCash)}` : ''}
        </Text>
      ) : null}
      <View style={styles.footer}>
        <View style={styles.flex}>
          <Text variant="money">{format.money(total)}</Text>
          <Text variant="caption" tone="muted">
            {t('subtitle', { count })}
          </Text>
        </View>
        <Button variant="outline" label={t('shift.viewDetail')} onPress={onOpenDetail} />
      </View>
    </View>
  )
}

const styles = StyleSheet.create({
  wrap: { gap: theme.space.sm },
  noShift: { flexDirection: 'row', alignItems: 'center', gap: theme.space.sm },
  flex: { flex: 1 },
  titleLine: { flexDirection: 'row', alignItems: 'center', flexWrap: 'wrap', gap: theme.space.sm },
  meta: { flexDirection: 'row', flexWrap: 'wrap', gap: theme.space.md },
  metaItem: { flexDirection: 'row', alignItems: 'center', gap: theme.space.xs },
  footer: { flexDirection: 'row', alignItems: 'center', gap: theme.space.md }
})
