import { useState } from 'react'
import { StyleSheet, View } from 'react-native'
import { useRouter } from 'expo-router'
import { useTranslation } from 'react-i18next'
import { Settings as SettingsIcon, Building2, CalendarDays, ChevronRight, Mail, Pencil, Phone, Trash2, User, Users, type LucideIcon } from 'lucide-react-native'
import { useFormatters } from '@/shared/hooks/useFormatters'
import { theme } from '@/shared/theme/theme'
import { Badge } from '@/shared/ui/Badge'
import { Button } from '@/shared/ui/Button'
import { Card } from '@/shared/ui/Card'
import { LegalLinks } from '@/shared/ui/LegalLinks'
import { SheetModal } from '@/shared/ui/SheetModal'
import { Text } from '@/shared/ui/Text'
import { useAuthStore } from '@/features/auth/store/useAuthStore'
import { AppScreen } from '@/features/shell/components/AppScreen'
import { DeleteAccountForm } from '../components/DeleteAccountForm'
import { ProfileEditor } from '../components/ProfileEditor'
import { canDeleteOwnAccount } from '../domain/accountDeletion'
import { initialsOf } from '../domain/profile'

/** The web's Settings: who you are (role + business in the header), your profile, and the entries to Users and Business Info. */
export function SettingsPage() {
  const { t } = useTranslation('settings')
  const { t: tUser } = useTranslation('user')
  const format = useFormatters()
  const router = useRouter()
  const user = useAuthStore((s) => s.user)
  const fullName = [user?.name, user?.lastName].filter(Boolean).join(' ') || user?.email || '—'
  const roleLabel = tUser(`roles.${user?.role}`, { defaultValue: user?.role ?? '—' })
  const [editing, setEditing] = useState(false)
  const [deleting, setDeleting] = useState(false)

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
            </View>
          </View>
        </View>
      </Card>

      {/* The whole card opens the editor; the last row says so in words. */}
      <Card onPress={() => setEditing(true)} accessibilityLabel={t('profile.edit')} style={styles.profileCard}>
        <View style={styles.profileBody}>
          <View style={styles.cardHead}>
            <View style={styles.titleLine}>
              <User size={15} color={theme.color.textMuted} />
              <Text variant="heading">{t('profile.title')}</Text>
            </View>
            <Text variant="caption" tone="muted">
              {t('profile.description')}
            </Text>
          </View>
          <View>
            <Info icon={User} label={tUser('form.firstName')} value={user?.name} />
            <Info icon={User} label={tUser('form.lastName')} value={user?.lastName} />
            <Info icon={Mail} label={tUser('form.email')} value={user?.email} />
            <Info icon={Phone} label={tUser('form.phone')} value={user?.phone ? `${user.phonePrefix ?? ''} ${user.phone}`.trim() : null} />
            <Info icon={CalendarDays} label={t('memberSince')} value={user?.createdAt ? format.date(user.createdAt) : null} />
          </View>
        </View>
        <View style={styles.editRow}>
          <View style={styles.editTile}>
            <Pencil size={14} color={theme.color.primary} />
          </View>
          <Text weight="semibold" tone="primary" style={styles.flex}>
            {t('profile.edit')}
          </Text>
          <ChevronRight size={18} color={theme.color.textMuted} />
        </View>
      </Card>

      <SheetModal visible={editing} title={t('profile.editTitle')} onClose={() => setEditing(false)}>
        {editing && user ? <ProfileEditor key={user.id} user={user} /> : null}
      </SheetModal>

      <Text variant="label">{t('manage')}</Text>
      <LinkCard icon={Users} title={t('users.title')} description={t('users.description')} onPress={() => router.navigate('/manager/users' as never)} />
      <LinkCard icon={Building2} title={t('businessInfo.title')} description={t('businessInfo.description')} onPress={() => router.navigate('/manager/business' as never)} />

      {canDeleteOwnAccount(user?.role) ? <Button variant="dangerSoft" icon={Trash2} label={t('delete.open')} onPress={() => setDeleting(true)} /> : null}
      <LegalLinks />

      <SheetModal visible={deleting} title={t('delete.title')} onClose={() => setDeleting(false)}>
        {deleting ? <DeleteAccountForm /> : null}
      </SheetModal>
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
  profileCard: { padding: 0, borderRadius: theme.radius.hero, overflow: 'hidden' },
  profileBody: { padding: theme.cardPadding, gap: theme.space.lg },
  cardHead: { gap: theme.space.xs },
  titleLine: { flexDirection: 'row', alignItems: 'center', gap: theme.space.sm },
  editRow: { flexDirection: 'row', alignItems: 'center', gap: theme.space.md, paddingHorizontal: theme.cardPadding, paddingVertical: theme.space.md, borderTopWidth: theme.borderWidth, borderTopColor: theme.color.border },
  editTile: { width: 28, height: 28, borderRadius: theme.radius.field, alignItems: 'center', justifyContent: 'center', backgroundColor: theme.color.primaryTint },
  iconTile: { width: 44, height: 44, borderRadius: theme.radius.box, alignItems: 'center', justifyContent: 'center', borderWidth: theme.borderWidth, borderColor: theme.color.module.settings.from }
})
