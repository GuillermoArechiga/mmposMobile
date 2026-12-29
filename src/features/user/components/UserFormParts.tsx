import type { ReactNode } from 'react'
import { Calculator, ChefHat, CookingPot, HandPlatter, Lock, ShieldCheck, User, UserCog, Wallet, type LucideIcon } from 'lucide-react-native'
import { Pressable, StyleSheet, View } from 'react-native'
import { useTranslation } from 'react-i18next'
import { initialsOf } from '@/features/settings/domain/profile'
import { withOpacity } from '@/shared/theme/color'
import { theme } from '@/shared/theme/theme'
import { Badge } from '@/shared/ui/Badge'
import { Text } from '@/shared/ui/Text'
import { fullName, type UserFormValues } from '../domain/userRules'

const ROLE_ICONS: Record<string, LucideIcon> = {
  ADMIN: ShieldCheck,
  MANAGER: UserCog,
  CASHIER: Wallet,
  WAITER: HandPlatter,
  ACCOUNTER: Calculator,
  CHEF: ChefHat,
  KITCHEN_HELPER: CookingPot
}

/** Who is being added or edited, as they will show in the list. */
export function UserHero({ values }: { values: UserFormValues }) {
  const { t } = useTranslation('user')
  const name = fullName({ name: values.name.trim(), lastName: values.lastName.trim() })
  return (
    <View style={styles.hero}>
      <View style={styles.avatar}>
        {name ? (
          <Text variant="heading" tone="primary">
            {initialsOf({ name: values.name.trim(), lastName: values.lastName.trim(), email: null })}
          </Text>
        ) : (
          <User size={24} color={theme.color.primary} />
        )}
      </View>
      <View style={styles.heroText}>
        <Text variant="heading" tone={name ? undefined : 'muted'} numberOfLines={1}>
          {name || values.email || t('form.newUser')}
        </Text>
        <Badge label={t(`roles.${values.role}`, { defaultValue: values.role })} tone="neutral" />
      </View>
    </View>
  )
}

/** One block of the form: what it is about, then its fields; `wide` puts them side by side, as on the desktop. */
export function FormSection({ icon: Icon, title, description, wide = false, children }: { icon: LucideIcon; title: string; description: string; wide?: boolean; children: ReactNode }) {
  return (
    <View style={[styles.section, wide ? styles.sectionWide : null]}>
      <View style={[styles.sectionHead, wide ? styles.sectionHeadWide : null]}>
        <View style={styles.sectionIcon}>
          <Icon size={16} color={theme.color.textMuted} />
        </View>
        <View style={styles.flex}>
          <Text weight="semibold">{title}</Text>
          <Text variant="caption" tone="muted">
            {description}
          </Text>
        </View>
      </View>
      {wide ? <View style={styles.fields}>{children}</View> : children}
    </View>
  )
}

/** Every role with what it lets the person do. */
export function RolePicker({ roles, value, onChange }: { roles: readonly string[]; value: string; onChange: (role: string) => void }) {
  const { t } = useTranslation('user')
  return (
    <View accessibilityRole="radiogroup" accessibilityLabel={t('form.role')} style={styles.roles}>
      {roles.map((role) => {
        const Icon = ROLE_ICONS[role] ?? User
        const chosen = role === value
        return (
          <Pressable key={role} onPress={() => onChange(role)} accessibilityRole="radio" accessibilityState={{ checked: chosen }} style={({ pressed }) => [styles.role, chosen ? styles.roleChosen : null, pressed && !chosen ? styles.pressed : null]}>
            <Icon size={20} color={chosen ? theme.color.primary : theme.color.textMuted} />
            <View style={styles.flex}>
              <Text weight="semibold">{t(`roles.${role}`, { defaultValue: role })}</Text>
              <Text variant="caption" tone="muted">
                {t(`roleHints.${role}`)}
              </Text>
            </View>
            <View style={[styles.radio, chosen ? styles.radioChosen : null]}>{chosen ? <View style={styles.radioDot} /> : null}</View>
          </Pressable>
        )
      })}
    </View>
  )
}

/** A role that cannot be changed here, and why. */
export function LockedRole({ role, reason }: { role: string; reason: string }) {
  const { t } = useTranslation('user')
  return (
    <View style={[styles.role, styles.pressed]} accessible>
      <Lock size={18} color={theme.color.textMuted} />
      <View style={styles.flex}>
        <Text weight="semibold">{t(`roles.${role}`, { defaultValue: role })}</Text>
        <Text variant="caption" tone="muted">
          {reason}
        </Text>
      </View>
    </View>
  )
}

const styles = StyleSheet.create({
  flex: { flex: 1, minWidth: 0 },
  hero: { flexDirection: 'row', alignItems: 'center', gap: theme.space.lg, padding: theme.space.lg, borderRadius: theme.radius.card, backgroundColor: theme.color.primaryTint },
  avatar: { width: 56, height: 56, borderRadius: 28, alignItems: 'center', justifyContent: 'center', borderWidth: 2, borderColor: withOpacity(theme.color.primary, 0.4), backgroundColor: withOpacity(theme.color.primary, 0.15) },
  heroText: { flex: 1, minWidth: 0, gap: theme.space.xs, alignItems: 'flex-start' },
  section: { gap: theme.space.md, paddingTop: theme.space.lg, borderTopWidth: theme.borderWidth, borderTopColor: theme.color.border },
  sectionHead: { flexDirection: 'row', alignItems: 'flex-start', gap: theme.space.md },
  sectionWide: { flexDirection: 'row', gap: theme.space.x3 },
  sectionHeadWide: { width: 240 },
  fields: { flex: 1, minWidth: 0, gap: theme.space.lg },
  sectionIcon: { width: 32, height: 32, borderRadius: theme.radius.box, alignItems: 'center', justifyContent: 'center', backgroundColor: theme.color.page },
  roles: { gap: theme.space.sm },
  role: { minHeight: theme.touch.minTarget, flexDirection: 'row', alignItems: 'center', gap: theme.space.md, padding: theme.space.md, borderRadius: theme.radius.card, borderWidth: theme.borderWidth, borderColor: theme.color.border },
  roleChosen: { borderColor: theme.color.primary, backgroundColor: theme.color.primaryTint },
  pressed: { backgroundColor: theme.color.page },
  radio: { width: 20, height: 20, borderRadius: 10, borderWidth: 1.5, borderColor: theme.color.textFaint, alignItems: 'center', justifyContent: 'center' },
  radioChosen: { borderColor: theme.color.primary },
  radioDot: { width: 10, height: 10, borderRadius: 5, backgroundColor: theme.color.primary }
})
