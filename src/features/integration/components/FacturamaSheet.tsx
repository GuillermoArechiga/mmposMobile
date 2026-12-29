import { useState } from 'react'
import { Linking, StyleSheet, Switch, View } from 'react-native'
import { useTranslation } from 'react-i18next'
import { ExternalLink, Monitor, Users } from 'lucide-react-native'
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
import { useAuthStore } from '@/features/auth/store/useAuthStore'
import type { Device } from '@/features/device/schemas'
import { useLocationStore } from '@/features/location/store/useLocationStore'
import { integrationService } from '../services/integrationService'
import type { FacturamaConnection } from '../schemas'
import { FacturamaFolios } from './FacturamaFolios'
import { SavedCustomers } from './SavedCustomers'

const ACCOUNT_URL = 'https://dash.cfdi.express'

type Shared = { connections: FacturamaConnection[]; onClose: () => void; onChanged: () => void }

/** The CFDI Express account of one location, with ways to connect it, change its key or connect another location. */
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
  const [form, setForm] = useState<'add' | 'edit' | 'customers' | null>(connections.length === 0 ? 'add' : null)
  const [selectedId, setSelectedId] = useState(connections[0]?.id ?? null)
  const connection = connections.find((c) => c.id === selectedId) ?? connections[0] ?? null
  const done = () => {
    onChanged()
    onClose()
  }

  const freeLocations = locations.filter((l) => !connections.some((c) => c.locationId === l.id))

  if (form === 'add' || !connection) return <AccountForm connection={null} connections={connections} locations={freeLocations} onDone={done} onCancel={connection ? () => setForm(null) : onClose} />
  if (form === 'customers')
    return (
      <>
        <Text weight="semibold">{t('customers.title')}</Text>
        <SavedCustomers />
        <Button variant="ghost" label={t('common:back')} onPress={() => setForm(null)} />
      </>
    )
  if (form === 'edit') return <AccountForm connection={connection} connections={connections} locations={freeLocations} onDone={done} onCancel={() => setForm(null)} />
  return (
    <>
      {connections.length > 1 ? (
        <SelectField label={t('form.location')} value={connection.id} options={connections.map((c) => ({ value: c.id, label: locations.find((l) => l.id === c.locationId)?.name ?? c.expeditionPlace }))} onChange={setSelectedId} />
      ) : null}
      <AccountInfo key={connection.id} connection={connection} onEdit={() => setForm('edit')} />
      <Button variant="outline" icon={Users} label={t('customers.title')} onPress={() => setForm('customers')} />
      {freeLocations.length > 0 ? <Button variant="ghost" label={t('setup.addLocation')} onPress={() => setForm('add')} /> : null}
    </>
  )
}

function AccountInfo({ connection, onEdit }: { connection: FacturamaConnection; onEdit: () => void }) {
  const { t } = useTranslation(['integrations', 'facturama'])
  const locations = useLocationStore((s) => s.locations)
  const locationName = locations.find((l) => l.id === connection.locationId)?.name ?? '—'
  return (
    <>
      {connection.needsKey ? <Text tone="error">{t('facturama:setup.missing')}</Text> : null}
      <FacturamaFolios connection={connection} onEdit={onEdit} />
      <Info label={t('facturama:invoice.name')} value={[connection.legalName, connection.rfc].filter(Boolean).join(' · ') || '—'} />
      <Info label={t('facturama.accountInfo.location')} value={locationName} />
      <Info label={t('facturama.accountInfo.status')} value={connection.isActive ? t('status.active') : t('status.inactive')} />
      <Info label={t('facturama.accountInfo.environment')} value={connection.environment === 'PRODUCTION' ? t('facturama.accountInfo.production') : t('facturama.accountInfo.sandbox')} />
      <Info label={t('facturama.accountInfo.expeditionPlace')} value={connection.expeditionPlace} />
      <DeviceAssignment integrationId={connection.id} />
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

type FormProps = { connection: FacturamaConnection | null; connections: FacturamaConnection[]; locations: { id: string; name: string }[]; onDone: () => void; onCancel: () => void }

/** The account's key is all we need: the RFC and fiscal data come from the account. */
function AccountForm({ connection, connections, locations, onDone, onCancel }: FormProps) {
  const { t } = useTranslation(['facturama', 'auth'])
  const user = useAuthStore((s) => s.user)
  const [locationId, setLocationId] = useState(locations.length === 1 ? locations[0].id : '')
  const [apiKey, setApiKey] = useState('')
  const [rfc, setRfc] = useState('')
  const [noLocation, setNoLocation] = useState(false)
  const [failure, setFailure] = useState<AppError | null>(null)
  const [busy, setBusy] = useState(false)
  // A new location can use the account another one already connected.
  const hasKey = connection ? !connection.needsKey : connections.some((c) => !c.needsKey)

  async function save() {
    const missing = !connection && !locationId
    setNoLocation(missing)
    if (missing) return
    setBusy(true)
    setFailure(null)
    try {
      const account = { apiKey: apiKey.trim() || null, rfc: rfc.trim() || null }
      if (connection) await integrationService.updateFacturama({ id: connection.id, ...account })
      else await integrationService.createFacturama({ businessId: user?.business?.id ?? user?.businessId ?? null, locationId, ...account })
      onDone()
    } catch (e) {
      setFailure(toAppError(e))
    } finally {
      setBusy(false)
    }
  }

  return (
    <>
      {connection ? null : (
        <>
          <Text>{t('setup.intro')}</Text>
          {(['step1', 'step2', 'step3'] as const).map((step, i) => (
            <Text key={step} tone="muted">
              {`${i + 1}. ${t(`setup.${step}`)}`}
            </Text>
          ))}
          <Button variant="outline" label={t('setup.openAccount')} iconRight={ExternalLink} onPress={() => void Linking.openURL(ACCOUNT_URL)} />
          <SelectField label={t('form.location')} placeholder={t('form.selectLocation')} value={locationId} options={locations.map((l) => ({ value: l.id, label: l.name }))} onChange={setLocationId} error={noLocation ? t('errors.locationRequired') : null} />
        </>
      )}
      <TextField label={t('form.apiKey')} value={apiKey} onChangeText={setApiKey} secret showLabel={t('auth:showPassword')} hideLabel={t('auth:hidePassword')} autoCapitalize="none" autoCorrect={false} hint={hasKey ? t(connection ? 'form.keepKey' : 'form.sameAccount') : null} />
      <TextField label={t('form.rfc')} value={rfc} onChangeText={setRfc} placeholder={connection?.rfc ?? undefined} autoCapitalize="characters" autoCorrect={false} maxLength={13} hint={t('form.rfcHint')} />
      {failure ? (
        <Text variant="caption" tone="error">
          {serverText(failure.serverMessage) ?? t(userMessageKey(failure))}
        </Text>
      ) : null}
      <Button label={t(connection ? 'form.saveChanges' : 'form.save')} onPress={() => void save()} loading={busy} />
      <Button variant="ghost" label={t('form.cancel')} onPress={onCancel} disabled={busy} />
    </>
  )
}

const styles = StyleSheet.create({
  devices: { gap: theme.space.sm },
  device: { flexDirection: 'row', alignItems: 'center', gap: theme.space.md, paddingVertical: theme.space.xs },
  flex: { flex: 1 }
})
