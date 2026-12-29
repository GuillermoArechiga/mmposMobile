import { StyleSheet, View } from 'react-native'
import { Users } from 'lucide-react-native'
import { useTranslation } from 'react-i18next'
import { useFormatters } from '@/shared/hooks/useFormatters'
import { withOpacity } from '@/shared/theme/color'
import { theme } from '@/shared/theme/theme'
import { EmptyNote } from '@/shared/ui/EmptyNote'
import { ProgressBar } from '@/shared/ui/ProgressBar'
import { SectionCard } from '@/shared/ui/SectionCard'
import { Text } from '@/shared/ui/Text'
import { initialsOf } from '@/features/settings/domain/profile'
import { fullName, handledBy } from '../domain/shiftTeam'
import type { ShiftSummary } from '../schemas'

/** One colour per role, so the team reads at a glance. */
const ROLE_COLOR: Record<string, string> = {
  SUPER_ADMIN: theme.color.hue.violet,
  ADMIN: theme.color.hue.violet,
  MANAGER: theme.color.hue.amber,
  CASHIER: theme.color.hue.emerald,
  WAITER: theme.color.hue.sky
}

/** Who works here and what each has handled in this shift (the desktop's ShiftStaffCard). */
export function ShiftStaffCard({ staff, orders, totals }: Pick<ShiftSummary, 'staff' | 'orders' | 'totals'>) {
  const { t } = useTranslation('mainPos')
  const { money } = useFormatters()
  const { paidOrderCount: paid, orderCount: total } = totals
  return (
    <SectionCard icon={Users} title={t('shift.activeStaff')} subtitle={t('mainAdmin:history.paidOfTotal', { paid, total })}>
      {total > 0 ? (
        <View style={styles.progress}>
          <ProgressBar value={(paid / total) * 100} tone="success" />
        </View>
      ) : null}
      {staff.length === 0 ? <EmptyNote>{t('shift.noStaffActivity')}</EmptyNote> : null}
      <View style={styles.list}>
        {staff.map((member) => {
          const color = ROLE_COLOR[member.role] ?? theme.color.textMuted
          const { count, sold } = handledBy(member, orders)
          return (
            <View key={member.id} style={styles.member}>
              <View style={[styles.avatar, { backgroundColor: withOpacity(color, 0.2) }]}>
                <Text weight="bold" style={{ color }}>
                  {initialsOf(member)}
                </Text>
              </View>
              <View style={styles.words}>
                <Text weight="semibold" numberOfLines={1}>
                  {fullName(member) || t('mainAdmin:history.unknownUser')}
                </Text>
                <Text variant="label" style={[styles.role, { color, backgroundColor: withOpacity(color, 0.15) }]}>
                  {t(`user:roles.${member.role}`, { defaultValue: member.role })}
                </Text>
              </View>
              {count > 0 ? (
                <View style={styles.right}>
                  <Text weight="semibold" style={styles.number}>
                    {money(sold)}
                  </Text>
                  <Text variant="label">{t('shift.staffOrders', { count })}</Text>
                </View>
              ) : null}
            </View>
          )
        })}
      </View>
    </SectionCard>
  )
}

const styles = StyleSheet.create({
  progress: { flexDirection: 'row' },
  list: { gap: theme.space.md },
  member: { flexDirection: 'row', alignItems: 'center', gap: theme.space.md, padding: theme.space.md, borderRadius: theme.radius.card, borderWidth: theme.borderWidth, borderColor: theme.color.border, backgroundColor: theme.color.page },
  avatar: { width: 40, height: 40, borderRadius: 20, alignItems: 'center', justifyContent: 'center' },
  words: { flex: 1, minWidth: 0, gap: theme.space.xs },
  role: { alignSelf: 'flex-start', overflow: 'hidden', paddingHorizontal: theme.space.md, paddingVertical: theme.space.xs, borderRadius: theme.radius.pill },
  right: { alignItems: 'flex-end' },
  number: { fontVariant: ['tabular-nums'] }
})
