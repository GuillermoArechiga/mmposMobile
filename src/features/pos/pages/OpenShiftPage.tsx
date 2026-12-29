import { useState } from 'react'
import { StyleSheet, View } from 'react-native'
import { Lock } from 'lucide-react-native'
import { useTranslation } from 'react-i18next'
import { serverText } from '@/i18n/serverText'
import { toAppError, userMessageKey } from '@/shared/api/errors'
import { staffMay } from '@/shared/lan/staffPermissions'
import { useStaffSession } from '@/shared/lan/staffSession'
import { theme } from '@/shared/theme/theme'
import { Card } from '@/shared/ui/Card'
import { ContentColumn } from '@/shared/ui/ContentColumn'
import { Text } from '@/shared/ui/Text'
import { useWindowClass } from '@/shared/layout/useWindowClass'
import { OpeningCashPad } from '../components/OpeningCashPad'
import { posService } from '../services/posService'

const PAD_WIDTH = 900

/** No open shift at the main's location: count the drawer and open one (one shift per location, shared by every till). */
export function OpenShiftPage({ locationId, onOpened }: { locationId: string; onOpened: () => void }) {
  const { t } = useTranslation('pos')
  const staff = useStaffSession((s) => s.user)
  const { split } = useWindowClass()
  const [busy, setBusy] = useState(false)
  const [failure, setFailure] = useState<string | null>(null)

  if (!staffMay(staff, 'shift')) {
    return (
      <View style={styles.closed}>
        <View style={styles.lock}>
          <Lock size={26} color={theme.color.warning} />
        </View>
        <Text variant="heading">{t('shift.closedTitle')}</Text>
        <Text tone="muted" style={styles.centered}>
          {t('shift.cannotOpen')}
        </Text>
      </View>
    )
  }

  async function open(openingCash: number) {
    setBusy(true)
    setFailure(null)
    try {
      await posService.openShift(locationId, openingCash)
      onOpened()
    } catch (err) {
      const error = toAppError(err)
      setFailure(serverText(error.serverMessage) ?? t(userMessageKey(error)))
    } finally {
      setBusy(false)
    }
  }

  return (
    <View style={styles.wrap}>
      <ContentColumn max={split ? PAD_WIDTH : 'form'}>
        <Card large>
          <OpeningCashPad userName={[staff?.name, staff?.lastName].filter(Boolean).join(' ')} busy={busy} error={failure} onConfirm={(cash) => void open(cash)} />
        </Card>
      </ContentColumn>
    </View>
  )
}

const styles = StyleSheet.create({
  wrap: { padding: theme.gutter },
  closed: { flex: 1, alignItems: 'center', justifyContent: 'center', gap: theme.space.md, padding: theme.gutter },
  lock: { width: 52, height: 52, borderRadius: theme.radius.hero, alignItems: 'center', justifyContent: 'center', backgroundColor: theme.color.warningTint },
  centered: { maxWidth: 380, textAlign: 'center' }
})
