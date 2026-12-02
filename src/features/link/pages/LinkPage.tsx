import { useState } from 'react'
import { Platform, StyleSheet, View } from 'react-native'
import { useTranslation } from 'react-i18next'
import { QrCode } from 'lucide-react-native'
import { toAppError, userMessageKey, type AppError } from '@/shared/api/errors'
import { useLinkStore } from '@/shared/lan/linkStore'
import type { PairingKind } from '@/shared/lan/pairing'
import { parsePairingQr } from '@/shared/lan/pairingQr'
import { useDiscoverMains } from '@/shared/lan/useDiscoverMains'
import { BarcodeScanner } from '@/shared/ui/BarcodeScanner'
import { theme } from '@/shared/theme/theme'
import { Button } from '@/shared/ui/Button'
import { Card } from '@/shared/ui/Card'
import { Screen } from '@/shared/ui/Screen'
import { Text } from '@/shared/ui/Text'
import { TextField } from '@/shared/ui/TextField'
import { FoundMains } from '../components/FoundMains'
import { PinBoxes } from '../components/PinBoxes'
import { defaultDeviceName, MAX_DEVICE_NAME, validateLinkForm, type LinkFormErrors } from '../domain/linkForm'

/**
 * Link this phone to the location's main device. The main is found on the Wi-Fi by itself (like the desktop does):
 * choose it, type the 6-digit PIN it shows, done. Or scan its QR code, which carries the address and the PIN (also
 * the way in for a main on another network). Local only, no account sign-in.
 */
export function LinkPage({ onBack, minApiVersion = 1, wants }: { onBack?: () => void; minApiVersion?: number; wants?: PairingKind }) {
  const { t } = useTranslation()
  const reason = useLinkStore((s) => s.reason)
  const savedUrl = useLinkStore((s) => s.url)
  const savedName = useLinkStore((s) => s.deviceName)
  const pair = useLinkStore((s) => s.pair)

  const discovery = useDiscoverMains(savedUrl ? [savedUrl] : [])
  // What the person tapped wins; with nothing tapped, a single usable main found is chosen for them.
  const [picked, setPicked] = useState<string | null>(null)
  const usable = discovery.found.filter((m) => m.apiVersion >= minApiVersion)
  const selectedUrl = picked ?? (usable.length === 1 ? usable[0].url : null)

  const [pin, setPin] = useState('')
  const [deviceName, setDeviceName] = useState(savedName ?? defaultDeviceName(Platform.OS))
  const [errors, setErrors] = useState<LinkFormErrors>({})
  const [failure, setFailure] = useState<AppError | null>(null)
  const [busy, setBusy] = useState(false)
  const [scanning, setScanning] = useState(false)
  const [notPairingCode, setNotPairingCode] = useState(false)

  async function link(addresses: string[], code: string) {
    setFailure(null)
    setBusy(true)
    try {
      await pair({ addresses, pin: code, deviceName: deviceName.trim(), minApiVersion, wants })
    } catch (err) {
      setFailure(toAppError(err))
    } finally {
      setBusy(false)
    }
  }

  function submit() {
    const found = validateLinkForm({ address: selectedUrl ?? '', pin, deviceName })
    setErrors(found)
    if (Object.keys(found).length > 0 || !selectedUrl) return
    void link([selectedUrl], pin)
  }

  /** A pairing QR carries the main's addresses and the PIN: it links right away (the name keeps what is typed). */
  function onScan(text: string) {
    setScanning(false)
    const qr = parsePairingQr(text)
    setNotPairingCode(!qr)
    if (!qr) return
    setPin(qr.pin)
    setPicked(qr.urls[0])
    if (!deviceName.trim()) return setErrors({ deviceName: 'invalidDeviceName' })
    void link(qr.urls, qr.pin)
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

      <FoundMains status={discovery.status} searching={discovery.searching} found={discovery.found} selectedUrl={selectedUrl} minApiVersion={minApiVersion} onPick={setPicked} onRescan={discovery.rescan} />
      {errors.address ? (
        <Text variant="caption" tone="error">
          {fieldError('address')}
        </Text>
      ) : null}

      <View style={styles.step}>
        <Text variant="label">{t('link:pinLabel')}</Text>
        <PinBoxes value={pin} onChange={setPin} label={t('link:pinLabel')} error={fieldError('pin')} />
        <Text variant="caption" tone="muted">
          {t('link:pinHint')}
        </Text>
      </View>

      <TextField label={t('link:deviceNameLabel')} value={deviceName} onChangeText={setDeviceName} maxLength={MAX_DEVICE_NAME} error={fieldError('deviceName')} />

      {failure ? (
        <Text tone="error" accessibilityLiveRegion="polite">
          {t(userMessageKey(failure))}
        </Text>
      ) : null}

      <Button label={busy ? t('link:connecting') : t('link:connect')} onPress={submit} loading={busy} />

      <View style={styles.or}>
        <View style={styles.rule} />
        <Text variant="caption" tone="muted">
          {t('link:orScan')}
        </Text>
        <View style={styles.rule} />
      </View>
      <Button variant="outline" icon={QrCode} label={t('link:scanQr')} onPress={() => setScanning(true)} disabled={busy} />
      {notPairingCode ? (
        <Text variant="caption" tone="error">
          {t('link:notPairingQr')}
        </Text>
      ) : null}
      <BarcodeScanner visible={scanning} kind="qr" onScan={onScan} onClose={() => setScanning(false)} />
      {onBack ? <Button variant="ghost" label={t('nav:changeMode')} onPress={onBack} /> : null}
    </Screen>
  )
}

const styles = StyleSheet.create({
  header: { gap: theme.space.sm },
  step: { gap: theme.space.sm },
  or: { flexDirection: 'row', alignItems: 'center', gap: theme.space.md },
  rule: { flex: 1, height: theme.borderWidth, backgroundColor: theme.color.border }
})
