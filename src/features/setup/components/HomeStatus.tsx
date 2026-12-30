import { StyleSheet, View } from 'react-native'
import { LogOut } from 'lucide-react-native'
import { useTranslation } from 'react-i18next'
import { withOpacity } from '@/shared/theme/color'
import { theme } from '@/shared/theme/theme'
import { useLinkStore } from '@/shared/lan/linkStore'
import { confirmAction } from '@/shared/ui/confirm'
import { IconButton } from '@/shared/ui/IconButton'
import { Text } from '@/shared/ui/Text'
import { useAuthStore } from '@/features/auth/store/useAuthStore'
import { LinkedMain } from '@/features/link/components/LinkedMain'
import { UnlinkButton } from '@/features/link/components/UnlinkButton'

/** What this device already has: the account signed in and the main device it is linked to, each with its way out. */
export function HomeStatus() {
  const linked = useLinkStore((s) => s.status === 'linked')
  const signedIn = useAuthStore((s) => s.status === 'signedIn' || s.status === 'unreachable')
  if (!linked && !signedIn) return null
  return (
    <View style={styles.rows}>
      {signedIn ? <Account /> : null}
      {linked ? <LinkedMain right={<UnlinkButton compact />} /> : null}
    </View>
  )
}

function Account() {
  const { t } = useTranslation('setup')
  const user = useAuthStore((s) => s.user)
  const logout = useAuthStore((s) => s.logout)
  const offline = useAuthStore((s) => s.status === 'unreachable')
  const name = [user?.name, user?.lastName].filter(Boolean).join(' ') || t('account.yours')
  const ask = () =>
    confirmAction({
      title: t('account.logoutTitle'),
      body: t('account.logoutBody'),
      confirmLabel: t('nav:logout'),
      cancelLabel: t('common:cancel'),
      onConfirm: logout
    })
  return (
    <View style={styles.account}>
      <View style={styles.avatar}>
        <Text variant="caption" weight="bold" tone="primary">
          {name[0].toUpperCase()}
        </Text>
      </View>
      <View style={styles.text}>
        <Text weight="semibold" numberOfLines={1}>
          {name}
        </Text>
        <Text variant="caption" tone="muted" numberOfLines={1}>
          {offline ? t('account.offline') : t('account.signedIn', { business: user?.business?.name ?? 'mmPOS' })}
        </Text>
      </View>
      <IconButton icon={LogOut} label={t('nav:logout')} onPress={ask} />
    </View>
  )
}

const styles = StyleSheet.create({
  rows: { gap: theme.space.md },
  account: { flexDirection: 'row', alignItems: 'center', gap: theme.space.md, padding: theme.space.md, borderRadius: theme.radius.box, borderWidth: theme.borderWidth, borderColor: theme.color.border, backgroundColor: theme.color.surface },
  avatar: { width: 34, height: 34, borderRadius: theme.radius.field, alignItems: 'center', justifyContent: 'center', backgroundColor: withOpacity(theme.color.primary, 0.15) },
  text: { flex: 1, minWidth: 0 }
})
