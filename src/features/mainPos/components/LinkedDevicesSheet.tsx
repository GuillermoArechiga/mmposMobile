import { useEffect, useState, useSyncExternalStore } from 'react'
import { Image, StyleSheet, View } from 'react-native'
import { Link2Off, Plus } from 'lucide-react-native'
import { useTranslation } from 'react-i18next'
import { serverText } from '@/i18n/serverText'
import { toAppError, userMessageKey } from '@/shared/api/errors'
import { theme } from '@/shared/theme/theme'
import { Alert } from '@/shared/ui/Alert'
import { Badge } from '@/shared/ui/Badge'
import { Button } from '@/shared/ui/Button'
import { confirmAction } from '@/shared/ui/confirm'
import { EmptyNote } from '@/shared/ui/EmptyNote'
import { IconButton } from '@/shared/ui/IconButton'
import { Row } from '@/shared/ui/Row'
import { SheetModal } from '@/shared/ui/SheetModal'
import { Text } from '@/shared/ui/Text'
import { linkedDevicesService, type LinkingPin } from '../services/linkedDevicesService'
import { mainEngine } from '../services/mainEngine'

const { hosting } = mainEngine
/** A device links or connects without this screen being told. */
const REFRESH_MS = 2000
const QR_SIZE = 220

const look = () => ({ now: Date.now(), devices: hosting.devices(), pinWaiting: hosting.isPinWaiting() })

/** The phones and tablets that work with this main: which are connected, linking another one, and unlinking. */
export function LinkedDevicesSheet({ visible, onClose }: { visible: boolean; onClose: () => void }) {
  const { t } = useTranslation('mainPos')
  return (
    <SheetModal visible={visible} title={t('linked.title')} onClose={onClose}>
      {visible ? <LinkedDevices /> : null}
    </SheetModal>
  )
}

function LinkedDevices() {
  const { t } = useTranslation('mainPos')
  const [{ now, devices, pinWaiting }, setSeen] = useState(look)
  const state = useSyncExternalStore(hosting.onChange, hosting.state)
  const [linking, setLinking] = useState<LinkingPin | null>(null)
  const [busy, setBusy] = useState(false)
  const [failure, setFailure] = useState<string | null>(null)
  // Used by the other device, expired, or withdrawn after too many wrong ones.
  const waiting = linking !== null && now < linking.expiresAt && pinWaiting

  useEffect(() => {
    const timer = setInterval(() => setSeen(look()), REFRESH_MS)
    return () => clearInterval(timer)
  }, [])
  // A PIN nobody is looking at must not link anything.
  useEffect(() => () => void linkedDevicesService.cancelPin().catch(() => {}), [])

  async function run(action: () => Promise<unknown>) {
    setBusy(true)
    setFailure(null)
    try {
      await action()
      setSeen(look())
    } catch (err) {
      const error = toAppError(err)
      setFailure(serverText(error.serverMessage) ?? t(userMessageKey(error)))
    } finally {
      setBusy(false)
    }
  }
  const newPin = () => run(async () => setLinking(await linkedDevicesService.newPin()))

  if (state === 'unsupported') return <Alert kind="warning" message={t('linked.unsupported')} />
  if (waiting) {
    return (
      <LinkingView
        linking={linking}
        onCancel={() =>
          void run(async () => {
            await linkedDevicesService.cancelPin()
            setLinking(null)
          })
        }
      />
    )
  }
  const justLinked = linking && devices.find((device) => (device.pairedAt ?? 0) > linking.expiresAt - hosting.pinLifeMs)
  return (
    <>
      <Text tone="secondary">{t('linked.body')}</Text>
      {state === 'failed' ? <Alert message={t('linked.failed')} /> : null}
      {justLinked ? <Alert kind="success" message={t('linked.done', { name: justLinked.deviceName })} /> : null}
      {linking && !justLinked ? <Alert kind="info" message={t('linked.expired')} /> : null}
      {failure ? <Alert message={failure} /> : null}
      {devices.length === 0 ? (
        <EmptyNote>{t('linked.none')}</EmptyNote>
      ) : (
        <View>
          {devices.map((device) => (
            <Row
              key={device.deviceId}
              title={device.deviceName}
              subtitle={t(`setup:modes.${device.role}.title`, { defaultValue: '' })}
              right={
                <View style={styles.right}>
                  <Badge tone={device.connected ? 'success' : 'neutral'} label={t(device.connected ? 'linked.connected' : 'linked.away')} />
                  <IconButton
                    icon={Link2Off}
                    tone="error"
                    label={t('linked.remove')}
                    disabled={busy}
                    onPress={() =>
                      confirmAction({
                        title: t('linked.removeTitle', { name: device.deviceName }),
                        body: t('linked.removeBody'),
                        confirmLabel: t('linked.remove'),
                        cancelLabel: t('common:cancel'),
                        onConfirm: () =>
                          void run(async () => {
                            await linkedDevicesService.remove(device.deviceId)
                            // Otherwise the PIN this device used would be reported as expired.
                            setLinking(null)
                          })
                      })
                    }
                  />
                </View>
              }
            />
          ))}
        </View>
      )}
      <Button icon={Plus} label={t('linked.add')} loading={busy} disabled={state !== 'on'} onPress={() => void newPin()} />
      <Text variant="caption" tone="muted">
        {t('linked.keepOpen')}
      </Text>
      <Text variant="caption" tone="muted">
        {t('linked.noComputers')}
      </Text>
    </>
  )
}

function LinkingView({ linking, onCancel }: { linking: LinkingPin; onCancel: () => void }) {
  const { t } = useTranslation('mainPos')
  const [qr] = useState(() => (linking.qrText ? hosting.qrCode(linking.qrText) : null))
  return (
    <>
      <Text>{t('linked.steps')}</Text>
      <View style={styles.pin} accessible accessibilityLabel={`${t('linked.pin')}: ${linking.pin.split('').join(' ')}`}>
        <Text variant="caption" tone="muted">
          {t('linked.pin')}
        </Text>
        <Text variant="display">{`${linking.pin.slice(0, 3)} ${linking.pin.slice(3)}`}</Text>
      </View>
      {linking.qrText ? null : <Alert kind="warning" message={t('linked.noNetwork')} />}
      {qr ? (
        <View style={styles.qrBox}>
          <Image source={{ uri: `data:image/png;base64,${qr}` }} style={styles.qr} accessibilityLabel={t('linked.qr')} />
        </View>
      ) : null}
      <Button variant="outline" label={t('common:cancel')} onPress={onCancel} />
    </>
  )
}

const styles = StyleSheet.create({
  right: { flexDirection: 'row', alignItems: 'center', gap: theme.space.md },
  pin: { alignItems: 'center', gap: theme.space.xs },
  // Cameras need the light margin around the code, also in the dark theme.
  qrBox: { alignSelf: 'center', padding: theme.space.lg, borderRadius: theme.radius.box, backgroundColor: 'white' },
  qr: { width: QR_SIZE, height: QR_SIZE }
})
