import { useState, type ReactNode } from 'react'
import { StyleSheet, View } from 'react-native'
import { Mail, User, type LucideIcon } from 'lucide-react-native'
import { useTranslation } from 'react-i18next'
import { serverText } from '@/i18n/serverText'
import { toAppError, userMessageKey } from '@/shared/api/errors'
import { useAutoSave } from '@/shared/hooks/useAutoSave'
import { theme } from '@/shared/theme/theme'
import { AutoSaveStatus } from '@/shared/ui/AutoSaveStatus'
import { Text } from '@/shared/ui/Text'
import { TextField } from '@/shared/ui/TextField'
import type { AuthUser } from '@/features/auth/schemas'
import { useAuthStore } from '@/features/auth/store/useAuthStore'
import { LockedPhoneField } from '@/features/user/components/LockedPhoneField'
import { formFromUser, toUpdateInput, validateUserForm, type UserFormValues } from '@/features/user/domain/userRules'
import { userService } from '@/features/user/services/userService'

/**
 * The body of the "Edit profile" sheet: the signed-in admin edits their own name and email. It autosaves like every
 * edit page on the web (no save button); the role and the sign-in phone are never changed here. Closing the sheet
 * mid-edit still saves the last change (useAutoSave flushes on unmount).
 */
export function ProfileEditor({ user }: { user: AuthUser }) {
  const { t } = useTranslation('settings')
  const { t: tUser } = useTranslation('user')
  const patchUser = useAuthStore((s) => s.patchUser)
  const [values, setValues] = useState<UserFormValues>(() => formFromUser(user, true))
  const set = (patch: Partial<UserFormValues>) => setValues((v) => ({ ...v, ...patch }))
  const errors = validateUserForm(values)
  const { saving, invalid, error } = useAutoSave({
    data: values,
    validate: (v) => Object.keys(validateUserForm(v)).length === 0,
    onSave: async (v) => {
      const updated = await userService.update(toUpdateInput(user.id, v, true))
      // Keep the signed-in user (Settings, menu) current without another round-trip.
      patchUser({ name: updated?.name ?? v.name.trim(), lastName: updated?.lastName ?? v.lastName.trim(), email: updated ? (updated.email ?? null) : v.email.trim() || null })
    }
  })
  const failure = error ? toAppError(error) : null

  return (
    <>
      <View style={styles.status}>
        <AutoSaveStatus saving={saving} invalid={invalid} error={failure ? (serverText(failure.serverMessage) ?? tUser(userMessageKey(failure))) : null} />
      </View>

      <Group icon={User} title={t('profile.personal')} hint={t('profile.personalHint')}>
        <TextField label={tUser('form.firstName')} value={values.name} onChangeText={(name) => set({ name })} autoCapitalize="words" textContentType="givenName" error={errors.name ? tUser(errors.name) : null} />
        <TextField label={tUser('form.lastName')} value={values.lastName} onChangeText={(lastName) => set({ lastName })} autoCapitalize="words" textContentType="familyName" />
      </Group>

      <View style={styles.divider} />

      <Group icon={Mail} title={t('profile.contact')} hint={t('profile.contactHint')}>
        <TextField label={tUser('form.email')} icon={Mail} value={values.email} onChangeText={(email) => set({ email })} keyboardType="email-address" autoCapitalize="none" autoCorrect={false} textContentType="emailAddress" error={errors.email ? tUser(errors.email) : null} />
        <LockedPhoneField prefix={values.phonePrefix} phone={values.phone} />
      </Group>
    </>
  )
}

function Group({ icon: Icon, title, hint, children }: { icon: LucideIcon; title: string; hint: string; children: ReactNode }) {
  return (
    <View style={styles.group}>
      <View style={styles.groupHead}>
        <View style={styles.groupTitle}>
          <Icon size={15} color={theme.color.textMuted} />
          <Text weight="semibold">{title}</Text>
        </View>
        <Text variant="caption" tone="muted">
          {hint}
        </Text>
      </View>
      {children}
    </View>
  )
}

const styles = StyleSheet.create({
  status: { paddingHorizontal: theme.space.md, paddingVertical: theme.space.sm, borderRadius: theme.radius.box, backgroundColor: theme.color.page },
  group: { gap: theme.space.lg },
  groupHead: { gap: theme.space.xs },
  groupTitle: { flexDirection: 'row', alignItems: 'center', gap: theme.space.sm },
  divider: { height: theme.borderWidth, backgroundColor: theme.color.border }
})
