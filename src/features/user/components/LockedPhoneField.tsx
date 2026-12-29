import { StyleSheet, View } from 'react-native'
import { Lock, Phone } from 'lucide-react-native'
import { useTranslation } from 'react-i18next'
import { withOpacity } from '@/shared/theme/color'
import { theme } from '@/shared/theme/theme'
import { Text } from '@/shared/ui/Text'
import { fieldStyles } from '@/shared/ui/TextField'

/** Your own phone: it is your sign-in, so it reads like a field but cannot be edited (lock + reason in words). */
export function LockedPhoneField({ prefix, phone }: { prefix: string; phone: string }) {
  const { t } = useTranslation('user')
  const value = phone ? `${prefix} ${phone}`.trim() : '—'
  const reason = t(phone ? 'form.phoneLocked' : 'form.phoneNone')
  return (
    <View style={styles.wrap}>
      <View style={styles.labelRow}>
        <Text variant="caption" weight="medium" style={styles.label}>
          {t('form.phone')}
        </Text>
        {phone ? (
          <View style={styles.tag}>
            <Lock size={11} color={theme.color.textSecondary} />
            <Text variant="label" weight="semibold" tone="secondary">
              {t('form.signIn')}
            </Text>
          </View>
        ) : null}
      </View>
      <View style={[fieldStyles.box, styles.box]} accessible accessibilityLabel={`${t('form.phone')}: ${value}. ${reason}`}>
        <Phone size={16} color={theme.color.textFaint} />
        <Text style={styles.value} numberOfLines={1}>
          {value}
        </Text>
        <Lock size={14} color={theme.color.textFaint} />
      </View>
      <Text variant="caption" tone="muted">
        {reason}
      </Text>
    </View>
  )
}

const styles = StyleSheet.create({
  wrap: { gap: theme.space.sm },
  labelRow: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: theme.space.md },
  label: { color: withOpacity(theme.color.text, 0.8) },
  tag: { flexDirection: 'row', alignItems: 'center', gap: theme.space.xs, paddingHorizontal: theme.space.sm, paddingVertical: 2, borderRadius: theme.radius.pill, backgroundColor: theme.color.neutral },
  box: { backgroundColor: theme.color.neutral, borderColor: theme.color.border },
  value: { flex: 1, minWidth: 0, color: theme.color.textSecondary }
})
