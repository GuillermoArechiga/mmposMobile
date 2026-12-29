import { useState } from 'react'
import { StyleSheet, View } from 'react-native'
import { Wallet } from 'lucide-react-native'
import { useTranslation } from 'react-i18next'
import { serverText } from '@/i18n/serverText'
import { toAppError, userMessageKey, type AppError } from '@/shared/api/errors'
import { parseDecimal } from '@/shared/format/parseDecimal'
import { staffMay } from '@/shared/lan/staffPermissions'
import { useStaffSession } from '@/shared/lan/staffSession'
import { useFormatters } from '@/shared/hooks/useFormatters'
import { theme } from '@/shared/theme/theme'
import { Button } from '@/shared/ui/Button'
import { Card } from '@/shared/ui/Card'
import { Chip } from '@/shared/ui/Chip'
import { ContentColumn } from '@/shared/ui/ContentColumn'
import { Text } from '@/shared/ui/Text'
import { TextField } from '@/shared/ui/TextField'
import { OPENING_CASH_SHORTCUTS } from '../domain/orderRules'
import { posService } from '../services/posService'

/** No open shift at the main's location: count the drawer and open one (one shift per location, shared by every till). */
export function OpenShiftPage({ locationId, onOpened, inPage }: { locationId: string; onOpened: () => void; /** The page already has its margins. */ inPage?: boolean }) {
  const { t } = useTranslation('pos')
  const format = useFormatters()
  const mayOpen = staffMay(
    useStaffSession((s) => s.user),
    'shift'
  )
  const wrap = inPage ? null : styles.wrap
  const [amount, setAmount] = useState('')
  const [busy, setBusy] = useState(false)
  const [failure, setFailure] = useState<AppError | null>(null)
  const [invalid, setInvalid] = useState(false)

  if (!mayOpen) {
    return (
      <View style={wrap}>
        <ContentColumn max="form">
          <Card>
            <View style={styles.body}>
              <Text variant="heading">{t('shift.closedTitle')}</Text>
              <Text tone="secondary">{t('shift.cannotOpen')}</Text>
            </View>
          </Card>
        </ContentColumn>
      </View>
    )
  }

  async function open() {
    const cash = amount.trim() ? parseDecimal(amount) : 0
    setInvalid(cash === null)
    if (cash === null) return
    setBusy(true)
    setFailure(null)
    try {
      await posService.openShift(locationId, cash)
      onOpened()
    } catch (err) {
      setFailure(toAppError(err))
    } finally {
      setBusy(false)
    }
  }

  return (
    <View style={wrap}>
      <ContentColumn max="form">
        <Card>
          <View style={styles.body}>
            <View style={styles.head}>
              <Wallet size={20} color={theme.color.primary} />
              <Text variant="heading">{t('shift.openTitle')}</Text>
            </View>
            <Text tone="secondary">{t('shift.openBody')}</Text>
            <TextField label={t('shift.openingCash')} value={amount} onChangeText={setAmount} keyboardType="decimal-pad" placeholder="0.00" error={invalid ? t('shift.invalid') : null} />
            <View style={styles.chips}>
              {OPENING_CASH_SHORTCUTS.map((v) => (
                <Chip key={v} label={format.moneyWhole(v)} selected={parseDecimal(amount) === v} onPress={() => setAmount(String(v))} />
              ))}
            </View>
            {failure ? (
              <Text variant="caption" tone="error">
                {serverText(failure.serverMessage) ?? t(userMessageKey(failure))}
              </Text>
            ) : null}
            <Button label={t('shift.open')} onPress={() => void open()} loading={busy} />
          </View>
        </Card>
      </ContentColumn>
    </View>
  )
}

const styles = StyleSheet.create({
  wrap: { padding: theme.gutter },
  body: { gap: theme.space.lg },
  head: { flexDirection: 'row', alignItems: 'center', gap: theme.space.sm },
  chips: { flexDirection: 'row', flexWrap: 'wrap', gap: theme.space.sm }
})
