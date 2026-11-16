import { useState } from 'react'
import { Platform, StyleSheet, View } from 'react-native'
import { useTranslation } from 'react-i18next'
import { toAppError, userMessageKey, type AppError } from '@/shared/api/errors'
import { useLinkStore } from '@/shared/lan/linkStore'
import { theme } from '@/shared/theme/theme'
import { Button } from '@/shared/ui/Button'
import { Card } from '@/shared/ui/Card'
import { Screen } from '@/shared/ui/Screen'
import { Text } from '@/shared/ui/Text'
import { TextField } from '@/shared/ui/TextField'
import { defaultDeviceName, MAX_DEVICE_NAME, sanitizePin, validateLinkForm, type LinkFormErrors } from '../domain/linkForm'

/** Link this phone to the location's main device with the PIN generated there (shown whenever the phone is not linked). */
export function LinkPage({ onBack }: { onBack?: () => void }) {
  const { t } = useTranslation()
  const reason = useLinkStore((s) => s.reason)
  const savedUrl = useLinkStore((s) => s.url)
  const savedName = useLinkStore((s) => s.deviceName)
  const pair = useLinkStore((s) => s.pair)

  const [address, setAddress] = useState(savedUrl?.replace(/^https?:\/\//, '').replace(/:45678$/, '') ?? '')
  const [pin, setPin] = useState('')
  const [deviceName, setDeviceName] = useState(savedName ?? defaultDeviceName(Platform.OS))
  const [errors, setErrors] = useState<LinkFormErrors>({})
  const [failure, setFailure] = useState<AppError | null>(null)
  const [busy, setBusy] = useState(false)

  async function submit() {
    const found = validateLinkForm({ address, pin, deviceName })
    setErrors(found)
    setFailure(null)
    if (Object.keys(found).length > 0) return
    setBusy(true)
    try {
      await pair({ address, pin, deviceName: deviceName.trim() })
    } catch (err) {
      setFailure(toAppError(err))
    } finally {
      setBusy(false)
    }
  }

  const fieldError = (key: keyof LinkFormErrors) => (errors[key] ? t(`link:${errors[key]}`) : null)

  return (
    <Screen>
      <View style={styles.header}>
        <Text variant="title">{t('link:title')}</Text>
        <Text tone="muted">{t('link:subtitle')}</Text>
      </View>

      {reason === 'revoked' ? (
        <Card>
          <Text variant="heading">{t('link:revokedTitle')}</Text>
          <Text tone="secondary">{t('link:revokedBody')}</Text>
        </Card>
      ) : null}

      <Card>
        <Text tone="secondary">{t('link:steps')}</Text>
      </Card>

      <TextField
        label={t('link:addressLabel')}
        placeholder={t('link:addressHint')}
        value={address}
        onChangeText={setAddress}
        autoCapitalize="none"
        autoCorrect={false}
        keyboardType="url"
        error={fieldError('address')}
      />
      <TextField
        label={t('link:pinLabel')}
        value={pin}
        onChangeText={(text) => setPin(sanitizePin(text))}
        keyboardType="number-pad"
        maxLength={6}
        error={fieldError('pin')}
      />
      <TextField
        label={t('link:deviceNameLabel')}
        value={deviceName}
        onChangeText={setDeviceName}
        maxLength={MAX_DEVICE_NAME}
        error={fieldError('deviceName')}
      />

      {failure ? (
        <Text tone="error" accessibilityLiveRegion="polite">
          {t(userMessageKey(failure))}
        </Text>
      ) : null}

      <Button label={busy ? t('link:connecting') : t('link:connect')} onPress={() => void submit()} loading={busy} />
      {onBack ? <Button variant="ghost" label={t('settings:changeMode')} onPress={onBack} /> : null}
    </Screen>
  )
}

const styles = StyleSheet.create({ header: { gap: theme.space.sm } })
