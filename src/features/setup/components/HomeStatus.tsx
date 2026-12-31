import { StyleSheet, View } from 'react-native'
import { LogOut, Unlink } from 'lucide-react-native'
import { useTranslation } from 'react-i18next'
import { theme } from '@/shared/theme/theme'
import { useLinkStore } from '@/shared/lan/linkStore'
import { confirmAction } from '@/shared/ui/confirm'
import { IconButton } from '@/shared/ui/IconButton'
import { ICON_TILE } from '@/shared/ui/IconTile'
import { StatusCard } from '@/shared/ui/StatusCard'
import { Avatar } from '@/shared/ui/Avatar'
import { useAuthStore } from '@/features/auth/store/useAuthStore'
import { LinkedMain } from '@/features/link/components/LinkedMain'
import { useAskUnlink } from '@/features/link/hooks/useAskUnlink'

/** What this device already has: the account signed in and the main device it is linked to, each with its way out. */
export function HomeStatus() {
  const linked = useLinkStore((s) => s.status === 'linked')
  const signedIn = useAuthStore((s) => s.status === 'signedIn' || s.status === 'unreachable')
  if (!linked && !signedIn) return null
  return (
    <View style={styles.rows}>
      {signedIn ? <Account /> : null}
      {linked ? <Linked /> : null}
    </View>
  )
}

function Linked() {
  const { t } = useTranslation('pos')
  const askUnlink = useAskUnlink()
  return <LinkedMain right={<IconButton icon={Unlink} label={t('gate.unlink')} onPress={askUnlink} />} />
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
    <StatusCard
      left={
        <Avatar initials={name[0].toUpperCase()} size={ICON_TILE} />
      }
      title={name}
      status={offline ? t('account.offline') : t('account.signedIn', { business: user?.business?.name ?? 'mmPOS' })}
      tone={offline ? 'warning' : 'success'}
      right={<IconButton icon={LogOut} label={t('nav:logout')} onPress={ask} />}
    />
  )
}

const styles = StyleSheet.create({
  rows: { gap: theme.space.md }
})
