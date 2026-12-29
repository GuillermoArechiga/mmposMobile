import { useEffect, useState } from 'react'
import { StyleSheet, View } from 'react-native'
import { ArrowRight, Clock } from 'lucide-react-native'
import { useTranslation } from 'react-i18next'
import { theme } from '@/shared/theme/theme'
import { Button } from '@/shared/ui/Button'
import { Text } from '@/shared/ui/Text'
import type { ClaimedMain } from '../domain/mainClaim'
import { useMainDataStore } from '../store/useMainDataStore'

type Props = { claimed: ClaimedMain; /** What is waiting cannot be sent, so the shift may not be whole in the cloud. */ unsent: boolean; locked: boolean; onCloseShift?: () => void }

/** Before logging out: the shift is still open. It never stops the logout; the shift comes back on signing in again. */
export function OpenShiftNotice({ claimed, unsent, locked, onCloseShift }: Props) {
  const { t } = useTranslation('mainPos')
  const [open, setOpen] = useState(false)
  useEffect(() => {
    let active = true
    // Not knowing must not get in the way of logging out.
    void useMainDataStore
      .getState()
      .hasOpenShift(claimed)
      .then((shift) => active && setOpen(shift))
      .catch(() => {})
    return () => {
      active = false
    }
  }, [claimed])

  if (!open) return null
  return (
    <View style={styles.box}>
      <View style={styles.title}>
        <Clock size={18} color={theme.color.warning} />
        <Text weight="semibold" style={styles.warning}>
          {t('logout.shiftTitle')}
        </Text>
      </View>
      <Text tone="secondary">{t(unsent ? 'logout.shiftUnsent' : 'logout.shiftBody')}</Text>
      {onCloseShift ? <Button variant="outline" iconRight={ArrowRight} label={t(locked ? 'logout.shiftCloseWithPin' : 'logout.shiftClose')} onPress={onCloseShift} /> : null}
    </View>
  )
}

const styles = StyleSheet.create({
  box: { gap: theme.space.md, padding: theme.space.lg, borderRadius: theme.radius.box, borderWidth: theme.borderWidth, borderColor: theme.color.warning, backgroundColor: theme.color.warningTint },
  title: { flexDirection: 'row', alignItems: 'center', gap: theme.space.sm },
  warning: { flex: 1, color: theme.color.warning }
})
