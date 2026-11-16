import { StyleSheet, View } from 'react-native'
import { useRouter } from 'expo-router'
import { useTranslation } from 'react-i18next'
import { Settings as SettingsIcon, Building2, CalendarDays, Mail, MapPin, Phone, ShieldCheck, User, Users, type LucideIcon } from 'lucide-react-native'
import { useFormatters } from '@/shared/hooks/useFormatters'
import { theme } from '@/shared/theme/theme'
import { Badge } from '@/shared/ui/Badge'
import { Button } from '@/shared/ui/Button'
import { Card } from '@/shared/ui/Card'
import { SectionCard } from '@/shared/ui/SectionCard'
import { Text } from '@/shared/ui/Text'
import { useAuthStore } from '@/features/auth/store/useAuthStore'
import { useLocationStore } from '@/features/location/store/useLocationStore'
import { AppScreen } from '@/features/shell/components/AppScreen'
import { initialsOf } from '../domain/profile'

/** The web's Settings: your profile and account, and the entries to Users and Business Info. */
export function SettingsPage() {
  const { t } = useTranslation('settings')
  const { t: tUser } = useTranslation('user')
  const format = useFormatters()
  const router = useRouter()
  const user = useAuthStore((s) => s.user)
  const locations = useLocationStore((s) => s.locations)
  const location = locations.find((l) => l.id === user?.locationId)
  const fullName = [user?.name, user?.lastName].filter(Boolean).join(' ') || user?.email || '—'
  const roleLabel = tUser(`roles.${user?.role}`, { defaultValue: user?.role ?? '—' })

  return (
    <AppScreen icon={SettingsIcon} hue="primary" title={t('title')} subtitle={t('subtitle')} withLocation={false}>
      <Card>
        <View style={styles.hero}>
          <View style={styles.avatar}>
            <Text variant="title" tone="onPrimary">
              {initialsOf(user)}
            </Text>
          </View>
          <View style={styles.flex}>
            <Text variant="heading" numberOfLines={1}>
              {fullName}
            </Text>
            <View style={styles.badges}>
              <Badge label={roleLabel} tone="primary" />
              {user?.business?.name ? <Badge label={user.business.name} tone="neutral" /> : null}
              {location ? <Badge label={location.name} tone="neutral" /> : null}
            </View>
          </View>
        </View>
      </Card>

      <SectionCard title={t('profile.title')} subtitle={t('profile.description')} icon={User} action={<Button variant="outline" label={t('profile.edit')} onPress={() => router.navigate('/manager/profile' as never)} />}>
        <Info icon={User} label={tUser('form.firstName')} value={user?.name} />
        <Info icon={User} label={tUser('form.lastName')} value={user?.lastName} />
        <Info icon={Mail} label={tUser('form.email')} value={user?.email} />
        <Info icon={Phone} label={tUser('form.phone')} value={user?.phone ? `${user.phonePrefix ?? ''} ${user.phone}`.trim() : null} />
      </SectionCard>

      <SectionCard title={t('account')} subtitle={t('profile.readOnly')} icon={ShieldCheck}>
        <Info icon={ShieldCheck} label={t('role')} value={roleLabel} />
        <Info icon={Building2} label={t('business')} value={user?.business?.name} />
        <Info icon={MapPin} label={t('location')} value={location?.name ?? t('allLocations')} />
        <Info icon={CalendarDays} label={t('memberSince')} value={user?.createdAt ? format.dateTime(user.createdAt) : null} />
      </SectionCard>

      <Text variant="label">{t('manage')}</Text>
      <LinkCard icon={Users} title={t('users.title')} description={t('users.description')} onPress={() => router.navigate('/manager/users' as never)} />
      <LinkCard icon={Building2} title={t('businessInfo.title')} description={t('businessInfo.description')} onPress={() => router.navigate('/manager/business' as never)} />
    </AppScreen>
  )
}

function Info({ icon: Icon, label, value }: { icon: LucideIcon; label: string; value: string | null | undefined }) {
  return (
    <View style={styles.info}>
      <Icon size={14} color={theme.color.textMuted} />
      <Text tone="muted" style={styles.flex}>
        {label}
      </Text>
      <Text weight="medium" numberOfLines={1} style={styles.value}>
        {value || '—'}
      </Text>
    </View>
  )
}

function LinkCard({ icon: Icon, title, description, onPress }: { icon: LucideIcon; title: string; description: string; onPress: () => void }) {
  return (
    <Card onPress={onPress} accessibilityLabel={title}>
      <View style={styles.hero}>
        <View style={styles.iconTile}>
          <Icon size={19} color={theme.color.module.settings.from} />
        </View>
        <View style={styles.flex}>
          <Text weight="semibold">{title}</Text>
          <Text variant="caption" tone="muted">
            {description}
          </Text>
        </View>
      </View>
    </Card>
  )
}

const styles = StyleSheet.create({
  flex: { flex: 1 },
  hero: { flexDirection: 'row', alignItems: 'center', gap: theme.space.lg },
  avatar: { width: 64, height: 64, borderRadius: theme.radius.box, alignItems: 'center', justifyContent: 'center', backgroundColor: theme.color.primary },
  badges: { flexDirection: 'row', flexWrap: 'wrap', gap: theme.space.sm, marginTop: theme.space.xs },
  info: { flexDirection: 'row', alignItems: 'center', gap: theme.space.sm, paddingVertical: theme.space.xs },
  value: { flexShrink: 1, textAlign: 'right' },
  iconTile: { width: 44, height: 44, borderRadius: theme.radius.box, alignItems: 'center', justifyContent: 'center', borderWidth: theme.borderWidth, borderColor: theme.color.module.settings.from }
})
