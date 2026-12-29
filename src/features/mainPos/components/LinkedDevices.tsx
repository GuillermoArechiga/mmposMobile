import { useEffect, useState, useSyncExternalStore } from 'react'
import { Image, StyleSheet, View } from 'react-native'
import { Link2, Link2Off, Monitor, MonitorSmartphone, Pencil, Plus, Smartphone } from 'lucide-react-native'
import { useTranslation } from 'react-i18next'
import { serverText } from '@/i18n/serverText'
import { toAppError, userMessageKey } from '@/shared/api/errors'
import { useFormatters } from '@/shared/hooks/useFormatters'
import { theme } from '@/shared/theme/theme'
import { Alert } from '@/shared/ui/Alert'
import { Badge } from '@/shared/ui/Badge'
import { Button } from '@/shared/ui/Button'
import { confirmAction } from '@/shared/ui/confirm'
import { EmptyNote } from '@/shared/ui/EmptyNote'
import { IconButton } from '@/shared/ui/IconButton'
import { SegmentedControl } from '@/shared/ui/SegmentedControl'
import { SectionCard } from '@/shared/ui/SectionCard'
import { Text } from '@/shared/ui/Text'
import { TextField } from '@/shared/ui/TextField'
import { linkedDevicesService, type LinkingPin } from '../services/linkedDevicesService'
import { mainEngine } from '../services/mainEngine'

const { hosting } = mainEngine
/** A device links or connects without this screen being told. */
const REFRESH_MS = 2000
const QR_SIZE = 220
/** The desktop's limit too. */
const MAX_NAME = 60
type LinkedDevice = ReturnType<typeof hosting.devices>[number]

const look = () => ({
  now: Date.now(),
  devices: hosting.devices(),
  pinWaiting: hosting.isPinWaiting()
})

/** The devices that work with this main: which are connected, linking another one, and unlinking. */
export function LinkedDevices() {
  const { t } = useTranslation('mainPos')
  const [{ now, devices, pinWaiting }, setSeen] = useState(look)
  const state = useSyncExternalStore(hosting.onChange, hosting.state)
  const [linking, setLinking] = useState<LinkingPin | null>(null)
  const [kind, setKind] = useState<'computer' | 'phone'>('phone')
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
      return true
    } catch (err) {
      const error = toAppError(err)
      setFailure(serverText(error.serverMessage) ?? t(userMessageKey(error)))
      return false
    } finally {
      setBusy(false)
    }
  }
  const newPin = () => run(async () => setLinking(await linkedDevicesService.newPin(kind === 'computer')))

  if (state === 'unsupported') return <Alert kind="warning" message={t('linked.unsupported')} />
  const justLinked = linking && devices.find((device) => (device.pairedAt ?? 0) > linking.expiresAt - hosting.pinLifeMs)
  const unlink = (device: LinkedDevice) =>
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
  return (
    <>
      <SectionCard icon={Link2} title={t('linked.linkTitle')} subtitle={t('linked.linkDesc')}>
        {waiting ? (
          <LinkingView
            linking={linking}
            onCancel={() =>
              void run(async () => {
                await linkedDevicesService.cancelPin()
                setLinking(null)
              })
            }
          />
        ) : (
          <>
            {state === 'failed' ? <Alert message={t('linked.failed')} /> : null}
            {justLinked ? <Alert kind="success" message={t('linked.done', { name: justLinked.deviceName })} /> : null}
            {linking && !justLinked ? <Alert kind="info" message={t('linked.expired')} /> : null}
            <SegmentedControl
              value={kind}
              onChange={setKind}
              options={[
                { value: 'computer', label: t('linked.computer'), icon: Monitor },
                { value: 'phone', label: t('linked.phone'), icon: Smartphone }
              ]}
            />
            <Text variant="caption" tone="muted">
              {t(kind === 'computer' ? 'linked.computerHint' : 'linked.phoneHint')}
            </Text>
            <Button icon={Plus} label={t('linked.add')} loading={busy} disabled={state !== 'on'} onPress={() => void newPin()} />
            <Text variant="caption" tone="muted">
              {t('linked.keepOpen')}
            </Text>
          </>
        )}
      </SectionCard>
      <SectionCard icon={MonitorSmartphone} title={t('linked.title')} subtitle={String(devices.length)}>
        {failure ? <Alert message={failure} /> : null}
        {devices.length === 0 ? (
          <EmptyNote>{t('linked.none')}</EmptyNote>
        ) : (
          <View>
            {devices.map((device) => (
              <DeviceLine key={device.deviceId} device={device} busy={busy} onRename={(name) => run(() => linkedDevicesService.rename(device.deviceId, name))} onUnlink={() => unlink(device)} />
            ))}
          </View>
        )}
      </SectionCard>
    </>
  )
}

type DeviceLineProps = { device: LinkedDevice; busy: boolean; /** Whether it was saved. */ onRename: (name: string) => Promise<boolean>; onUnlink: () => void }

function DeviceLine({ device, busy, onRename, onUnlink }: DeviceLineProps) {
  const { t } = useTranslation('mainPos')
  const { dateTime } = useFormatters()
  const [name, setName] = useState<string | null>(null)
  const seen = device.connected ? t('linked.connected') : device.lastSeenAt ? t('linked.lastSeen', { date: dateTime(device.lastSeenAt) }) : t('linked.notSeen')
  const save = async () => {
    if (name?.trim() && (await onRename(name.trim()))) setName(null)
  }

  if (name !== null) {
    return (
      <View style={styles.line}>
        <View style={styles.words}>
          <TextField label={t('linked.nameLabel')} value={name} onChangeText={setName} maxLength={MAX_NAME} autoFocus returnKeyType="done" onSubmitEditing={() => void save()} />
          <View style={styles.actions}>
            <Button variant="ghost" block={false} label={t('common:cancel')} disabled={busy} onPress={() => setName(null)} />
            <Button block={false} label={t('common:save')} loading={busy} disabled={!name.trim()} onPress={() => void save()} />
          </View>
        </View>
      </View>
    )
  }
  return (
    <View style={styles.line}>
      <View style={[styles.dot, device.connected ? styles.dotOn : null]} />
      <View style={styles.words}>
        <View style={styles.title}>
          <Text weight="semibold" style={styles.name}>
            {device.deviceName}
          </Text>
          <Badge tone={device.connected ? 'success' : 'neutral'} label={device.role === 'terminal' ? t('linked.computer') : t(`setup:modes.${device.role}.title`, { defaultValue: device.role })} />
        </View>
        <Text variant="caption" tone="muted">
          {[device.pairedAt ? t('linked.pairedAt', { date: dateTime(device.pairedAt) }) : null, seen].filter(Boolean).join(' · ')}
        </Text>
      </View>
      <IconButton icon={Pencil} label={t('linked.rename')} disabled={busy} onPress={() => setName(device.deviceName)} />
      <IconButton icon={Link2Off} tone="error" label={t('linked.remove')} disabled={busy} onPress={onUnlink} />
    </View>
  )
}

function LinkingView({ linking, onCancel }: { linking: LinkingPin; onCancel: () => void }) {
  const { t } = useTranslation('mainPos')
  const [qr] = useState(() => (linking.qrText ? hosting.qrCode(linking.qrText) : null))
  return (
    <>
      <Text>{t(linking.computer ? 'linked.computerSteps' : 'linked.steps')}</Text>
      <View style={styles.pin} accessible accessibilityLabel={`${t('linked.pin')}: ${linking.pin.split('').join(' ')}`}>
        <Text variant="caption" tone="muted">
          {t('linked.pin')}
        </Text>
        <Text variant="display">{`${linking.pin.slice(0, 3)} ${linking.pin.slice(3)}`}</Text>
      </View>
      {linking.address ? null : <Alert kind="warning" message={t('linked.noNetwork')} />}
      {linking.computer && linking.address ? (
        <Text variant="caption" tone="muted" style={styles.address}>
          {t('linked.address', { address: linking.address })}
        </Text>
      ) : null}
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
  line: { flexDirection: 'row', alignItems: 'center', gap: theme.space.md, paddingVertical: theme.space.md, borderBottomWidth: theme.borderWidth, borderBottomColor: theme.color.border },
  dot: { width: 10, height: 10, borderRadius: 5, backgroundColor: theme.color.border },
  dotOn: { backgroundColor: theme.color.success },
  words: { flex: 1, gap: theme.space.xs },
  title: { flexDirection: 'row', flexWrap: 'wrap', alignItems: 'center', gap: theme.space.sm },
  name: { flexShrink: 1 },
  actions: { flexDirection: 'row', justifyContent: 'flex-end', gap: theme.space.md },
  pin: { alignItems: 'center', gap: theme.space.xs },
  address: { textAlign: 'center' },
  // Cameras need the light margin around the code, also in the dark theme.
  qrBox: {
    alignSelf: 'center',
    padding: theme.space.lg,
    borderRadius: theme.radius.box,
    backgroundColor: 'white'
  },
  qr: { width: QR_SIZE, height: QR_SIZE }
})
