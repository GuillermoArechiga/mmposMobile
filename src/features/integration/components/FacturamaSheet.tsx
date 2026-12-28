import { useState } from 'react'
import { StyleSheet, Switch, View } from 'react-native'
import { useTranslation } from 'react-i18next'
import { Monitor } from 'lucide-react-native'
import { serverText } from '@/i18n/serverText'
import { toAppError, userMessageKey, type AppError } from '@/shared/api/errors'
import { useLiveQuery } from '@/shared/hooks/useLiveQuery'
import { queryKey } from '@/shared/query/queryState'
import { theme } from '@/shared/theme/theme'
import { Button } from '@/shared/ui/Button'
import { EmptyNote } from '@/shared/ui/EmptyNote'
import { SelectField } from '@/shared/ui/SelectField'
import { SheetModal } from '@/shared/ui/SheetModal'
import { Text } from '@/shared/ui/Text'
import { TextField } from '@/shared/ui/TextField'
import type { Device } from '@/features/device/schemas'
import { useLocationStore } from '@/features/location/store/useLocationStore'
import { expeditionPlaceError } from '../domain/facturamaForm'
import { integrationService } from '../services/integrationService'
import type { FacturamaConnection } from '../schemas'
import { FacturamaFolios } from './FacturamaFolios'

type Shared = { connections: FacturamaConnection[]; onClose: () => void; onChanged: () => void }

/** The account of one location. Connecting needs the digital seal's files, so that part is done on the web or the computer. */
export function FacturamaSheet({ open, ...rest }: Shared & { open: boolean }) {
  const { t } = useTranslation('integrations')
  return (
    <SheetModal visible={open} title={rest.connections.length > 0 ? t('facturama.name') : t('facturama.setupTitle')} onClose={rest.onClose}>
      {open ? <FacturamaBody {...rest} /> : null}
    </SheetModal>
  )
}

function FacturamaBody({ connections, onClose, onChanged }: Shared) {
  const { t } = useTranslation('facturama')
  const locations = useLocationStore((s) => s.locations)
  const [editing, setEditing] = useState(false)
  const [selectedId, setSelectedId] = useState(connections[0]?.id ?? null)
  const connection = connections.find((c) => c.id === selectedId) ?? connections[0] ?? null
  const done = () => {
    onChanged()
    onClose()
  }

  if (!connection)
    return (
      <>
        <Text>{t('setup.intro')}</Text>
        <Text tone="muted">{t('setup.onComputer')}</Text>
        <Button variant="ghost" label={t('form.cancel')} onPress={onClose} />
      </>
    )
  if (editing) return <ExpeditionPlaceForm connection={connection} onDone={done} onCancel={() => setEditing(false)} />
  return (
    <>
      {connections.length > 1 ? (
        <SelectField label={t('form.location')} value={connection.id} options={connections.map((c) => ({ value: c.id, label: locations.find((l) => l.id === c.locationId)?.name ?? c.expeditionPlace }))} onChange={setSelectedId} />
      ) : null}
      <AccountInfo key={connection.id} connection={connection} onEdit={() => setEditing(true)} />
    </>
  )
}

function AccountInfo({ connection, onEdit }: { connection: FacturamaConnection; onEdit: () => void }) {
  const { t } = useTranslation(['integrations', 'facturama'])
  const locations = useLocationStore((s) => s.locations)
  const locationName = locations.find((l) => l.id === connection.locationId)?.name ?? '—'
  return (
    <>
      {connection.needsCertificate ? <Text tone="error">{t('facturama:setup.missing')}</Text> : null}
      <FacturamaFolios connection={connection} />
      <Info label={t('facturama:invoice.name')} value={[connection.legalName, connection.rfc].filter(Boolean).join(' · ') || '—'} />
      <Info label={t('facturama.accountInfo.location')} value={locationName} />
      <Info label={t('facturama.accountInfo.status')} value={connection.isActive ? t('status.active') : t('status.inactive')} />
      <Info label={t('facturama.accountInfo.environment')} value={connection.environment === 'PRODUCTION' ? t('facturama.accountInfo.production') : t('facturama.accountInfo.sandbox')} />
      <Info label={t('facturama.accountInfo.expeditionPlace')} value={connection.expeditionPlace} />
      <DeviceAssignment integrationId={connection.id} />
      <Button variant="outline" label={t('facturama.accountInfo.edit')} onPress={onEdit} />
    </>
  )
}

function Info({ label, value }: { label: string; value: string }) {
  return (
    <View>
      <Text variant="caption" tone="muted">
        {label}
      </Text>
      <Text weight="medium">{value}</Text>
    </View>
  )
}

/** Which paired devices stamp invoices through this account instead of resolving by their order's location. */
function DeviceAssignment({ integrationId }: { integrationId: string }) {
  const { t } = useTranslation('integrations')
  const locations = useLocationStore((s) => s.locations)
  const [saving, setSaving] = useState<string | null>(null)
  const [failure, setFailure] = useState<AppError | null>(null)
  const devices = useLiveQuery<Device[]>({ cacheKey: queryKey('all', 'devices'), fetcher: () => integrationService.devices() })
  const assigned = useLiveQuery({ cacheKey: queryKey('all', 'facturamaDevices', { integrationId }), fetcher: () => integrationService.assignedDevices(integrationId) })
  const assignedIds = new Set((assigned.data ?? []).map((d) => d.id))

  async function toggle(device: Device, on: boolean) {
    setSaving(device.id)
    setFailure(null)
    try {
      if (on) await integrationService.assignDevice(device.id, integrationId)
      else await integrationService.unassignDevice(device.id)
      await assigned.refetch()
    } catch (err) {
      setFailure(toAppError(err))
    } finally {
      setSaving(null)
    }
  }

  return (
    <View style={styles.devices}>
      <Text variant="caption" weight="medium" tone="muted">
        {t('facturama.devices.title')}
      </Text>
      {(devices.data ?? []).length === 0 ? (
        <EmptyNote>{t('facturama.devices.none')}</EmptyNote>
      ) : (
        (devices.data ?? []).map((device) => (
          <View key={device.id} style={styles.device}>
            <Monitor size={14} color={theme.color.textMuted} />
            <View style={styles.flex}>
              <Text weight="medium" numberOfLines={1}>
                {device.name || device.id}
              </Text>
              <Text variant="caption" tone="muted" numberOfLines={1}>
                {locations.find((l) => l.id === device.locationId)?.name ?? t('facturama.devices.noLocation')}
              </Text>
            </View>
            <Switch value={assignedIds.has(device.id)} disabled={saving === device.id} onValueChange={(on) => void toggle(device, on)} accessibilityLabel={device.name ?? device.id} trackColor={{ false: theme.color.neutral, true: theme.color.primary }} thumbColor={theme.color.on.primary} />
          </View>
        ))
      )}
      {failure ? (
        <Text variant="caption" tone="error">
          {serverText(failure.serverMessage) ?? t(userMessageKey(failure))}
        </Text>
      ) : null}
    </View>
  )
}

function ExpeditionPlaceForm({ connection, onDone, onCancel }: { connection: FacturamaConnection; onDone: () => void; onCancel: () => void }) {
  const { t } = useTranslation('facturama')
  const [value, setValue] = useState(connection.expeditionPlace)
  const [invalid, setInvalid] = useState<string | null>(null)
  const [failure, setFailure] = useState<AppError | null>(null)
  const [busy, setBusy] = useState(false)

  async function save() {
    const found = expeditionPlaceError(value)
    setInvalid(found)
    if (found) return
    setBusy(true)
    setFailure(null)
    try {
      await integrationService.updateFacturama({ id: connection.id, expeditionPlace: value.trim() })
      onDone()
    } catch (e) {
      setFailure(toAppError(e))
    } finally {
      setBusy(false)
    }
  }

  return (
    <>
      <TextField label={`${t('form.expeditionPlace')} *`} placeholder={t('form.expeditionPlacePlaceholder')} value={value} onChangeText={setValue} keyboardType="number-pad" error={invalid ? t(invalid) : null} />
      <Text variant="caption" tone="muted">
        {t('form.expeditionPlaceHint')}
      </Text>
      <Text variant="caption" tone="muted">
        {t('setup.onComputer')}
      </Text>
      {failure ? (
        <Text variant="caption" tone="error">
          {serverText(failure.serverMessage) ?? t(userMessageKey(failure))}
        </Text>
      ) : null}
      <Button label={t('form.saveChanges')} onPress={() => void save()} loading={busy} />
      <Button variant="ghost" label={t('form.cancel')} onPress={onCancel} disabled={busy} />
    </>
  )
}

const styles = StyleSheet.create({
  devices: { gap: theme.space.sm },
  device: { flexDirection: 'row', alignItems: 'center', gap: theme.space.md, paddingVertical: theme.space.xs },
  flex: { flex: 1 }
})
