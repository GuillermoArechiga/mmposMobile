import { useCallback, useEffect, useRef, type ReactNode } from 'react'
import { StyleSheet, View } from 'react-native'
import { SafeAreaView } from 'react-native-safe-area-context'
import { Lock, WifiOff } from 'lucide-react-native'
import { useTranslation } from 'react-i18next'
import { useStaffSession } from '@/shared/lan/staffSession'
import { theme } from '@/shared/theme/theme'
import { IconButton } from '@/shared/ui/IconButton'
import { Text } from '@/shared/ui/Text'
import { DeviceOptions } from '@/features/link/components/DeviceOptions'
import { posService } from '../services/posService'

/** A phone carried around locks after this long without a touch (the main also ends idle sessions, after 15 minutes). */
const IDLE_LOCK_MS = 3 * 60 * 1000

type Props = {
  offline?: boolean | string
  /** What goes after the lock button; the linked device's ⋮ menu otherwise. */
  actions?: ReactNode
  idleMs?: number
  /** Something to attend to, under the top bar. */
  notice?: ReactNode
  children: ReactNode
}

/** Around an unlocked staff screen: who is unlocked, lock and options on top, and the idle auto-lock. */
export function StaffFrame({ offline = false, actions, idleMs = IDLE_LOCK_MS, notice, children }: Props) {
  // Idle auto-lock: any touch restarts the countdown.
  const timer = useRef<ReturnType<typeof setTimeout> | null>(null)
  const touch = useCallback(() => {
    if (timer.current) clearTimeout(timer.current)
    timer.current = setTimeout(() => posService.lock('idle'), idleMs)
  }, [idleMs])
  useEffect(() => {
    touch()
    return () => {
      if (timer.current) clearTimeout(timer.current)
    }
  }, [touch])

  return (
    <SafeAreaView style={styles.safe} edges={['top', 'left', 'right', 'bottom']}>
      <View
        style={styles.fill}
        onStartShouldSetResponderCapture={() => {
          touch()
          return false
        }}
      >
        <TopBar offline={offline} actions={actions ?? <StaffOptions />} />
        {notice}
        {children}
      </View>
    </SafeAreaView>
  )
}

function TopBar({ offline, actions }: { offline: boolean | string; actions: ReactNode }) {
  const { t } = useTranslation('pos')
  const { t: tUser } = useTranslation('user')
  const user = useStaffSession((s) => s.user)
  const name = [user?.name, user?.lastName].filter(Boolean).join(' ')
  return (
    <View>
      <View style={styles.bar}>
        <View style={styles.avatar}>
          <Text weight="bold" style={styles.avatarText}>
            {(user?.name?.[0] ?? '?').toUpperCase()}
          </Text>
        </View>
        <View style={styles.fill}>
          <Text weight="semibold" numberOfLines={1}>
            {name || '—'}
          </Text>
          <Text variant="caption" tone="muted" numberOfLines={1}>
            {tUser(`roles.${user?.role}`, { defaultValue: user?.role ?? '' })}
          </Text>
        </View>
        <IconButton icon={Lock} label={t('bar.lock')} onPress={() => posService.lock('user')} />
        {actions}
      </View>
      {offline ? (
        <View style={styles.offline}>
          <WifiOff size={14} color={theme.color.warning} />
          <Text variant="caption" style={styles.offlineText}>
            {typeof offline === 'string' ? offline : t('bar.offline')}
          </Text>
        </View>
      ) : null}
    </View>
  )
}

/** The ⋮ menu of a staff screen: leaving locks first. `extra` adds the screen's own settings. */
export function StaffOptions({ extra }: { extra?: () => ReactNode }) {
  return <DeviceOptions extra={extra} onBeforeLeave={() => posService.lock('user')} />
}

const styles = StyleSheet.create({
  safe: { flex: 1, backgroundColor: theme.color.page },
  fill: { flex: 1 },
  bar: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: theme.space.md,
    paddingHorizontal: theme.gutter,
    paddingVertical: theme.space.sm,
    borderBottomWidth: theme.borderWidth,
    borderBottomColor: theme.color.border
  },
  avatar: {
    width: 36,
    height: 36,
    borderRadius: 18,
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: theme.color.primary
  },
  avatarText: { color: theme.color.on.primary },
  offline: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: theme.space.sm,
    paddingHorizontal: theme.gutter,
    paddingVertical: theme.space.xs,
    backgroundColor: theme.color.warningTint
  },
  offlineText: { color: theme.color.warning }
})
