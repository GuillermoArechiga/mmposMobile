import { useEffect, useEffectEvent, useState } from 'react'
import { Platform, StyleSheet, View } from 'react-native'
import { useTranslation } from 'react-i18next'
import { QrCode } from 'lucide-react-native'
import { toAppError, userMessageKey, type AppError } from '@/shared/api/errors'
import { isValidPin } from '@/shared/lan/mainUrl'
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
import { AppBar } from '@/shared/ui/AppBar'
import { HomeButton } from '@/features/setup/components/HomeButton'
import { FoundMains } from '../components/FoundMains'
import { PinBoxes } from '../components/PinBoxes'
import { defaultDeviceName, MAX_DEVICE_NAME } from '../domain/linkForm'

/**
 * Link this phone to the location's main device. The main is found on the Wi-Fi by itself (like the desktop does):
 * choose it and type the 6-digit PIN it shows: the sixth digit links, there is no button. Or scan its QR code, which carries the address and the PIN (also
 * the way in for a main on another network). Local only, no account sign-in.
 */
export function LinkPage({ minApiVersion = 1, wants }: { minApiVersion?: number; wants?: PairingKind }) {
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
  const [failure, setFailure] = useState<AppError | null>(null)
  const [busy, setBusy] = useState(false)
  const [scanning, setScanning] = useState(false)
  const [notPairingCode, setNotPairingCode] = useState(false)

  async function link(addresses: string[], code: string) {
    setFailure(null)
    setBusy(true)
    try {
      await pair({ addresses, pin: code, deviceName: deviceName.trim() || defaultDeviceName(Platform.OS), minApiVersion, wants })
    } catch (err) {
      setFailure(toAppError(err))
      // Empty boxes: typing the PIN again is trying again.
      setPin('')
    } finally {
      setBusy(false)
    }
  }

  // A whole PIN and a chosen main: link. (The main can also turn up after the PIN is typed.)
  const typed = isValidPin(pin) && selectedUrl ? `${selectedUrl} ${pin}` : null
  const linkTyped = useEffectEvent(() => {
    if (selectedUrl && !busy) void link([selectedUrl], pin)
  })
  useEffect(() => {
    if (!typed) return undefined
    const start = setTimeout(() => linkTyped(), 0)
    return () => clearTimeout(start)
  }, [typed])

  function typePin(value: string) {
    if (busy) return
    if (value) setFailure(null)
    setPin(value)
  }

  /** A pairing QR carries the main's addresses and the PIN: it links right away (the name keeps what is typed). */
  function onScan(text: string) {
    setScanning(false)
    const qr = parsePairingQr(text)
    setNotPairingCode(!qr)
    if (!qr || busy) return
    setPin('')
    setPicked(qr.urls[0])
    void link(qr.urls, qr.pin)
  }

  return (
    <Screen bar={<AppBar leading={<HomeButton />} />}>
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

      <TextField label={t('link:deviceNameLabel')} value={deviceName} onChangeText={setDeviceName} maxLength={MAX_DEVICE_NAME} />

      <FoundMains status={discovery.status} searching={discovery.searching} found={discovery.found} selectedUrl={selectedUrl} minApiVersion={minApiVersion} onPick={setPicked} onRescan={discovery.rescan} />

      <View style={styles.step}>
        <Text variant="label">{t('link:pinLabel')}</Text>
        <PinBoxes value={pin} onChange={typePin} label={t('link:pinLabel')} error={failure ? t(userMessageKey(failure)) : null} />
        {busy ? (
          <Text weight="semibold" tone="secondary" accessibilityLiveRegion="polite">
            {t('link:connecting')}
          </Text>
        ) : isValidPin(pin) && !selectedUrl ? (
          <Text variant="caption" tone="error" accessibilityLiveRegion="polite">
            {t('link:chooseMain')}
          </Text>
        ) : null}
        <Text variant="caption" tone="muted">
          {t('link:pinHint')}
        </Text>
      </View>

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
    </Screen>
  )
}

const styles = StyleSheet.create({
  header: { gap: theme.space.sm },
  step: { gap: theme.space.sm },
  or: { flexDirection: 'row', alignItems: 'center', gap: theme.space.md },
  rule: { flex: 1, height: theme.borderWidth, backgroundColor: theme.color.border }
})
