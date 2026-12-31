import type { ReactNode } from 'react'
import { StyleSheet, View } from 'react-native'
import { SafeAreaView } from 'react-native-safe-area-context'
import { Lock } from 'lucide-react-native'
import { useTranslation } from 'react-i18next'
import { useStaffSession } from '@/shared/lan/staffSession'
import { theme } from '@/shared/theme/theme'
import { AppBar } from '@/shared/ui/AppBar'
import { BarButton } from '@/shared/ui/BarButton'
import { DeviceOptions } from '@/features/link/components/DeviceOptions'
import { HomeButton } from '@/features/setup/components/HomeButton'
import { useIdleLock } from '../hooks/useIdleLock'
import { posService } from '../services/posService'

/** A phone carried around locks after this long without a touch (the main also ends idle sessions, after 15 minutes). */
const IDLE_LOCK_MS = 3 * 60 * 1000

type Props = {
  offline?: boolean
  /** What goes after the lock button; the linked device's ⋮ menu otherwise. */
  actions?: ReactNode
  children: ReactNode
}

/** Around an unlocked staff screen: the main menu, who is unlocked, lock and options on top, and the idle auto-lock. */
export function StaffFrame({ offline = false, actions, children }: Props) {
  const touches = useIdleLock(IDLE_LOCK_MS)
  return (
    <SafeAreaView style={styles.safe} edges={['left', 'right', 'bottom']}>
      <View style={styles.fill} {...touches}>
        <TopBar offline={offline} actions={actions ?? <DeviceOptions />} />
        {children}
      </View>
    </SafeAreaView>
  )
}

function TopBar({ offline, actions }: { offline: boolean; actions: ReactNode }) {
  const { t } = useTranslation('pos')
  const { t: tUser } = useTranslation('user')
  const user = useStaffSession((s) => s.user)
  const name = [user?.name, user?.lastName].filter(Boolean).join(' ')
  return (
    <AppBar
      leading={<HomeButton />}
      title={name || '—'}
      subtitle={tUser(`roles.${user?.role}`, { defaultValue: user?.role ?? '' })}
      actions={
        <>
          <BarButton icon={Lock} label={t('bar.lock')} onPress={() => posService.lock('user')} />
          {actions}
        </>
      }
      offline={offline ? t('bar.offline') : null}
    />
  )
}

const styles = StyleSheet.create({
  safe: { flex: 1, backgroundColor: theme.color.page },
  fill: { flex: 1 }
})
