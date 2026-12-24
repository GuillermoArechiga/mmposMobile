import { useState } from 'react'
import { Linking, StyleSheet, Switch, View } from 'react-native'
import { useTranslation } from 'react-i18next'
import { Monitor, Plus } from 'lucide-react-native'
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
import { TextLink } from '@/shared/ui/TextLink'
import { TextField } from '@/shared/ui/TextField'
import { useAuthStore } from '@/features/auth/store/useAuthStore'
import type { Device } from '@/features/device/schemas'
import type { Location } from '@/features/location/schemas'
import { useLocationStore } from '@/features/location/store/useLocationStore'
import { canChooseEnvironment, emptyFacturamaForm, toCreateInput, toUpdateInput, validateFacturamaForm, type FacturamaFormValues } from '../domain/facturamaForm'
import { integrationService } from '../services/integrationService'
import type { FacturamaConnection, FacturamaLinks } from '../schemas'
import { FacturamaFolios } from './FacturamaFolios'

type Shared = { connections: FacturamaConnection[]; links: FacturamaLinks | null; onClose: () => void; onChanged: () => void }

/** No connection yet → the setup form; otherwise → the account of one location, with ways to edit it or connect another. */
export function FacturamaSheet({ open, ...rest }: Shared & { open: boolean }) {
  const { t } = useTranslation('integrations')
  return (
    <SheetModal visible={open} title={rest.connections.length > 0 ? t('facturama.name') : t('facturama.setupTitle')} onClose={rest.onClose}>
      {open ? <FacturamaBody {...rest} /> : null}
    </SheetModal>
  )
}

function FacturamaBody({ connections, links, onClose, onChanged }: Shared) {
  const { t } = useTranslation('facturama')
  const locations = useLocationStore((s) => s.locations)
  // Decided once at open time: re-deriving it from the live prop would swap the form for the info mid-typing.
  const [view, setView] = useState<'info' | 'edit' | 'add'>(connections.length > 0 ? 'info' : 'add')
  const [selectedId, setSelectedId] = useState(connections[0]?.id ?? null)
  const connection = connections.find((c) => c.id === selectedId) ?? connections[0] ?? null
  const freeLocations = locations.filter((l) => !connections.some((c) => c.locationId === l.id))
  const done = () => {
    onChanged()
    onClose()
  }

  if (view === 'add' || !connection) return <FacturamaForm mode="create" connection={null} locations={freeLocations} links={links} onDone={done} onCancel={connection ? () => setView('info') : onClose} />
  if (view === 'edit') return <FacturamaForm mode="edit" connection={connection} locations={locations} links={links} onDone={done} onCancel={() => setView('info')} />
  return (
    <>
      {connections.length > 1 ? (
        <SelectField label={t('form.location')} value={connection.id} options={connections.map((c) => ({ value: c.id, label: locations.find((l) => l.id === c.locationId)?.name ?? c.expeditionPlace }))} onChange={setSelectedId} />
      ) : null}
      <AccountInfo key={connection.id} connection={connection} links={links} onEdit={() => setView('edit')} />
      {freeLocations.length > 0 ? <Button variant="ghost" icon={Plus} label={t('setup.addLocation')} onPress={() => setView('add')} /> : null}
    </>
  )
}

function AccountInfo({ connection, links, onEdit }: { connection: FacturamaConnection; links: FacturamaLinks | null; onEdit: () => void }) {
  const { t } = useTranslation('integrations')
  const locations = useLocationStore((s) => s.locations)
  const locationName = locations.find((l) => l.id === connection.locationId)?.name ?? '—'
  return (
    <>
      <FacturamaFolios connection={connection} links={links} />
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

function FacturamaForm({ mode, connection, locations, links, onDone, onCancel }: { mode: 'create' | 'edit'; connection: FacturamaConnection | null; locations: Location[]; links: FacturamaLinks | null; onDone: () => void; onCancel: () => void }) {
  const { t } = useTranslation('facturama')
  const user = useAuthStore((s) => s.user)
  const allowEnv = canChooseEnvironment(user?.role)
  const [values, setValues] = useState<FacturamaFormValues>(() => ({ ...emptyFacturamaForm(), ...(connection ? { locationId: connection.locationId ?? '', environment: connection.environment === 'PRODUCTION' ? 'PRODUCTION' : 'SANDBOX', expeditionPlace: connection.expeditionPlace } : {}) }))
  const [errors, setErrors] = useState<Partial<Record<'locationId' | 'expeditionPlace' | 'credentials', string>>>({})
  const [failure, setFailure] = useState<AppError | null>(null)
  const [busy, setBusy] = useState(false)
  const set = (patch: Partial<FacturamaFormValues>) => setValues((v) => ({ ...v, ...patch }))
  const err = (key: 'locationId' | 'expeditionPlace' | 'credentials') => (errors[key] ? t(errors[key] as string) : null)

  async function save() {
    const found = validateFacturamaForm(values, mode)
    setErrors(found)
    if (Object.keys(found).length > 0) return
    setBusy(true)
    setFailure(null)
    try {
      if (mode === 'create') await integrationService.createFacturama(toCreateInput(values, user?.business?.id ?? user?.businessId ?? null, allowEnv))
      else if (connection) await integrationService.updateFacturama(toUpdateInput(connection.id, values, allowEnv))
      onDone()
    } catch (e) {
      setFailure(toAppError(e))
    } finally {
      setBusy(false)
    }
  }

  return (
    <>
      {mode === 'create' ? (
        <>
          <Text>{t('setup.intro')}</Text>
          <Text variant="caption" tone="muted">
            {t('setup.requirements')}
          </Text>
          {links ? (
            <>
              <TextLink label={t('setup.register')} onPress={() => void Linking.openURL(links.registerUrl)} />
              <TextLink label={t('account.prices')} onPress={() => void Linking.openURL(links.pricesUrl)} />
            </>
          ) : null}
          <SelectField label={`${t('form.location')} *`} placeholder={t('form.selectLocation')} value={values.locationId} options={locations.map((l) => ({ value: l.id, label: l.name }))} onChange={(locationId) => set({ locationId })} error={err('locationId')} />
          <Text variant="caption" tone="muted">
            {t('form.locationHint')}
          </Text>
        </>
      ) : (
        <Info label={t('form.location')} value={locations.find((l) => l.id === connection?.locationId)?.name ?? '—'} />
      )}
      {allowEnv ? (
        <SelectField label={`${t('form.environment')} *`} value={values.environment} options={[{ value: 'SANDBOX', label: t('form.sandbox') }, { value: 'PRODUCTION', label: t('form.production') }]} onChange={(environment) => set({ environment: environment as 'SANDBOX' | 'PRODUCTION' })} />
      ) : null}
      <TextField label={`${t('form.expeditionPlace')} *`} placeholder={t('form.expeditionPlacePlaceholder')} value={values.expeditionPlace} onChangeText={(expeditionPlace) => set({ expeditionPlace })} keyboardType="number-pad" error={err('expeditionPlace')} />
      <Text variant="caption" tone="muted">
        {t('form.expeditionPlaceHint')}
      </Text>
      <TextField label={`${t('form.facturamaUser')}${mode === 'create' ? ' *' : ''}`} value={values.user} onChangeText={(user_) => set({ user: user_ })} autoCapitalize="none" autoCorrect={false} autoComplete="off" />
      <TextField label={`${t('form.facturamaPassword')}${mode === 'create' ? ' *' : ''}`} value={values.password} onChangeText={(password) => set({ password })} secret autoComplete="off" error={err('credentials')} />
      {failure ? (
        <Text variant="caption" tone="error">
          {serverText(failure.serverMessage) ?? t(userMessageKey(failure))}
        </Text>
      ) : null}
      <Button label={t('form.save')} onPress={() => void save()} loading={busy} />
      <Button variant="ghost" label={t('form.cancel')} onPress={onCancel} disabled={busy} />
    </>
  )
}

const styles = StyleSheet.create({
  devices: { gap: theme.space.sm },
  device: { flexDirection: 'row', alignItems: 'center', gap: theme.space.md, paddingVertical: theme.space.xs },
  flex: { flex: 1 }
})
