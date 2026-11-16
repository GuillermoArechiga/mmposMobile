import { useState } from 'react'
import { useTranslation } from 'react-i18next'
import { toAppError, userMessageKey, type AppError } from '@/shared/api/errors'
import { useLiveQuery } from '@/shared/hooks/useLiveQuery'
import { queryKey } from '@/shared/query/queryState'
import { Badge } from '@/shared/ui/Badge'
import { Button } from '@/shared/ui/Button'
import { Card } from '@/shared/ui/Card'
import { QueryBoundary } from '@/shared/ui/QueryBoundary'
import { Row } from '@/shared/ui/Row'
import { SheetModal } from '@/shared/ui/SheetModal'
import { SwitchRow } from '@/shared/ui/SwitchRow'
import { Text } from '@/shared/ui/Text'
import { TextField } from '@/shared/ui/TextField'
import { ManagerScreen } from '@/features/manager/components/ManagerScreen'
import { useBusinessStore } from '@/features/business/store/useBusinessStore'
import {
  emptyLocationForm,
  formFromLocation,
  toLocationPayload,
  validateLocationForm,
  type LocationFormValues
} from '../domain/locationForm'
import { locationsService } from '../services/locationsService'
import type { LocationDetail } from '../schemas'

/** Locations: add, edit and switch branches on or off. */
export function LocationsPage() {
  const { t } = useTranslation('settings')
  const [target, setTarget] = useState<LocationDetail | 'new' | null>(null)
  const refreshBusiness = useBusinessStore((s) => s.refresh)
  const state = useLiveQuery<LocationDetail[]>({
    cacheKey: queryKey('all', 'locations'),
    fetcher: () => locationsService.getAll()
  })

  const done = () => {
    setTarget(null)
    void state.refetch()
    void refreshBusiness()
  }

  return (
    <ManagerScreen title={t('locationsTitle')} back withLocation={false} refreshing={state.refreshing} onRefresh={() => void state.refetch()}>
      <Button label={t('newLocation')} onPress={() => setTarget('new')} />
      <QueryBoundary state={state} onRetry={() => void state.refetch()}>
        {(rows) => (
          <Card>
            {rows.map((location) => (
              <Row
                key={location.id}
                title={location.name}
                subtitle={[location.code, location.city].filter(Boolean).join(' · ')}
                right={<Badge label={location.isActive ? t('common:active') : t('common:inactive')} tone={location.isActive ? 'success' : 'neutral'} />}
                onPress={() => setTarget(location)}
              />
            ))}
          </Card>
        )}
      </QueryBoundary>
      <SheetModal visible={target !== null} title={target === 'new' ? t('newLocation') : t('editLocation')} onClose={() => setTarget(null)}>
        {target ? <LocationForm key={target === 'new' ? 'new' : target.id} target={target} all={state.data ?? []} onDone={done} onCancel={() => setTarget(null)} /> : null}
      </SheetModal>
    </ManagerScreen>
  )
}

const FIELDS: { key: keyof LocationFormValues; label: string }[] = [
  { key: 'code', label: 'locationCode' },
  { key: 'address', label: 'address' },
  { key: 'city', label: 'city' },
  { key: 'state', label: 'stateField' },
  { key: 'zipCode', label: 'zipCode' },
  { key: 'country', label: 'country' },
  { key: 'phone', label: 'phone' }
]

function LocationForm({ target, all, onDone, onCancel }: { target: LocationDetail | 'new'; all: LocationDetail[]; onDone: () => void; onCancel: () => void }) {
  const { t } = useTranslation('settings')
  const editing = target === 'new' ? null : target
  const [values, setValues] = useState<LocationFormValues>(() => (editing ? formFromLocation(editing) : emptyLocationForm()))
  const [active, setActive] = useState(editing?.isActive ?? true)
  const [errors, setErrors] = useState<Partial<Record<'name' | 'code', string>>>({})
  const [failure, setFailure] = useState<AppError | null>(null)
  const [busy, setBusy] = useState(false)

  async function save() {
    const found = validateLocationForm(values, all, editing?.id ?? null)
    setErrors(found)
    if (Object.keys(found).length > 0) return
    setBusy(true)
    setFailure(null)
    try {
      const payload = toLocationPayload(values, editing?.id)
      if (editing) {
        await locationsService.update(payload)
        if (active !== editing.isActive) await locationsService.setActive(editing.id, active)
      } else {
        await locationsService.create(payload)
      }
      onDone()
    } catch (err) {
      setFailure(toAppError(err))
    } finally {
      setBusy(false)
    }
  }

  return (
    <>
      <TextField label={t('locationName')} value={values.name} onChangeText={(v) => setValues({ ...values, name: v })} error={errors.name ? t(errors.name) : null} />
      {FIELDS.map(({ key, label }) => (
        <TextField
          key={key}
          label={t(label)}
          value={values[key]}
          onChangeText={(v) => setValues({ ...values, [key]: v })}
          error={key === 'code' && errors.code ? t(errors.code) : null}
          keyboardType={key === 'phone' ? 'phone-pad' : 'default'}
        />
      ))}
      {editing ? <SwitchRow label={t('common:active')} value={active} onChange={setActive} /> : null}
      {failure ? (
        <Text variant="caption" tone="error">
          {failure.serverMessage ?? t(userMessageKey(failure))}
        </Text>
      ) : null}
      <Button label={t('common:save')} onPress={() => void save()} loading={busy} />
      <Button variant="ghost" label={t('common:cancel')} onPress={onCancel} disabled={busy} />
    </>
  )
}
