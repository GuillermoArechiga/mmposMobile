import { UserCog as UserCogIcon } from 'lucide-react-native'
import { useTranslation } from 'react-i18next'
import { Card } from '@/shared/ui/Card'
import { useAuthStore } from '@/features/auth/store/useAuthStore'
import { AppScreen } from '@/features/shell/components/AppScreen'
import { UserForm } from '@/features/user/components/UserForm'
import { formFromUser, toUpdateInput } from '@/features/user/domain/userRules'
import { userService } from '@/features/user/services/userService'

/** The web's "Edit profile": the signed-in admin edits their own details (never their own role). */
export function ProfilePage() {
  const { t } = useTranslation('settings')
  const user = useAuthStore((s) => s.user)
  const patchUser = useAuthStore((s) => s.patchUser)
  if (!user) return null
  return (
    <AppScreen icon={UserCogIcon} hue="primary" title={t('profile.editTitle')} subtitle={t('profile.editSubtitle')} withLocation={false} backTo="/manager/settings">
      <Card>
        <UserForm
          initial={formFromUser(user, true)}
          roles={null}
          submitLabel={t('profile.edit')}
          onSubmit={async (values) => {
            const updated = await userService.update(toUpdateInput(user.id, values, true))
            // Keep the signed-in user (menu, settings) current without another round-trip.
            if (updated) patchUser({ name: updated.name ?? values.name, lastName: updated.lastName ?? values.lastName, email: updated.email ?? null, phone: updated.phone ?? null, phonePrefix: updated.phonePrefix ?? null })
          }}
        />
      </Card>
    </AppScreen>
  )
}
