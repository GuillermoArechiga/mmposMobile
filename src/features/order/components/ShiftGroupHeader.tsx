import { Pressable, StyleSheet, View } from 'react-native'
import { useTranslation } from 'react-i18next'
import { ChevronRight, Timer } from 'lucide-react-native'
import { useFormatters } from '@/shared/hooks/useFormatters'
import { withOpacity } from '@/shared/theme/color'
import { theme } from '@/shared/theme/theme'
import { Badge } from '@/shared/ui/Badge'
import { Text } from '@/shared/ui/Text'
import { CASH_RESULT_TONE, cashResult } from '../domain/shiftCash'
import type { ShiftGroup } from '../schemas'

type Props = { group: ShiftGroup; count: number; onOpenDetail: () => void }

/**
 * The band above each shift's orders, in three short lines: the shift and its total; who / where / when and how many
 * orders; how the drawer count came out and a link to the shift detail.
 */
export function ShiftGroupHeader({ group, count, onOpenDetail }: Props) {
  const { t } = useTranslation('orders')
  const format = useFormatters()
  const { shiftId, shift, locationName, total } = group

  if (shiftId === null) {
    return (
      <View style={styles.line}>
        <Tile />
        <Text weight="semibold" style={styles.flex}>
          {t('noShift')}
        </Text>
        <Text variant="money" style={styles.total}>
          {format.money(total)}
        </Text>
      </View>
    )
  }

  const result = shift ? cashResult(shift) : null
  const open = shift?.status === 'OPEN'
  const when = shift?.openedAt ? `${format.dateTime(shift.openedAt)}${shift.closedAt ? ` → ${format.time(shift.closedAt)}` : ''}` : null
  const meta = [shift?.openedBy, locationName, when].filter(Boolean).join(' · ')

  return (
    <View style={styles.wrap}>
      <View style={styles.line}>
        <Tile />
        <View style={styles.flex}>
          <View style={styles.titleLine}>
            <Text weight="semibold" numberOfLines={1}>
              {t('col.shift')} #{shiftId.slice(0, 8).toUpperCase()}
            </Text>
            {shift ? <Badge label={t(open ? 'shift.open' : 'shift.closed')} tone={open ? 'success' : 'neutral'} /> : null}
          </View>
          {meta ? (
            <Text variant="caption" tone="muted" numberOfLines={2}>
              {meta}
            </Text>
          ) : null}
        </View>
        <View style={styles.right}>
          <Text variant="money" style={styles.total}>
            {format.money(total)}
          </Text>
          <Text variant="label">{t('subtitle', { count })}</Text>
        </View>
      </View>

      <View style={styles.footer}>
        {result && result !== 'open' ? (
          <Badge
            label={`${t(`shift.result.${result}`)}${(result === 'short' || result === 'over') && shift?.difference != null ? ` ${format.money(Math.abs(shift.difference))}` : ''}`}
            tone={CASH_RESULT_TONE[result]}
          />
        ) : (
          <Text variant="label">{open ? t('shift.stillOpen') : ''}</Text>
        )}
        <Pressable onPress={onOpenDetail} hitSlop={10} accessibilityRole="button" style={styles.link}>
          <Text variant="caption" weight="semibold" tone="primary">
            {t('shift.viewDetail')}
          </Text>
          <ChevronRight size={14} color={theme.color.primary} />
        </Pressable>
      </View>
    </View>
  )
}

function Tile() {
  return (
    <View style={styles.tile}>
      <Timer size={16} color={theme.color.hue.violet} />
    </View>
  )
}

const styles = StyleSheet.create({
  wrap: { gap: theme.space.md },
  line: { flexDirection: 'row', alignItems: 'center', gap: theme.space.md },
  flex: { flex: 1, gap: 2 },
  titleLine: { flexDirection: 'row', alignItems: 'center', gap: theme.space.sm },
  tile: { width: 34, height: 34, borderRadius: theme.radius.box, alignItems: 'center', justifyContent: 'center', backgroundColor: withOpacity(theme.color.hue.violet, 0.12) },
  right: { alignItems: 'flex-end', gap: 2 },
  total: { fontSize: theme.fontSize.base },
  footer: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: theme.space.md, paddingLeft: 34 + theme.space.md },
  link: { flexDirection: 'row', alignItems: 'center', gap: 2 }
})
