import { Plus as PlusIcon , MapPin as MapPinIcon } from 'lucide-react-native'
import { useState } from 'react'
import { useTranslation } from 'react-i18next'
import { serverText } from '@/i18n/serverText'
import { toAppError, userMessageKey, type AppError } from '@/shared/api/errors'
import { Button } from '@/shared/ui/Button'
import { EmptyState, ErrorState } from '@/shared/ui/StateViews'
import { CardGridSkeleton } from '@/shared/ui/Skeleton'
import { SelectField } from '@/shared/ui/SelectField'
import { SheetModal } from '@/shared/ui/SheetModal'
import { Text } from '@/shared/ui/Text'
import { TextField } from '@/shared/ui/TextField'
import { TaxFields } from '@/shared/ui/TaxFields'
import { isAnsweredHere } from '@/shared/lan/rpc'
import { AppScreen } from '@/features/shell/components/AppScreen'
import { emptyLocationForm, formFromLocation, toLocationInput, validateLocationForm, type LocationFormValues } from '../domain/locationForm'
import { countryCode, countryOptions } from '../domain/countryOptions'
import { locationService } from '../services/locationService'
import { useLocationStore } from '../store/useLocationStore'
import { LocationCard } from '../components/LocationCard'
import type { Location } from '../schemas'

/** The web's Locations page: every branch as a card; add, edit, enable/disable. */
export function LocationsPage() {
  const { t } = useTranslation('location')
  const locations = useLocationStore((s) => s.locations)
  const loaded = useLocationStore((s) => s.loaded)
  const error = useLocationStore((s) => s.error)
  const fetchLocations = useLocationStore((s) => s.fetchLocations)
  const [target, setTarget] = useState<Location | 'new' | null>(null)
  const [actionError, setActionError] = useState<AppError | null>(null)

  const refresh = () => fetchLocations({ force: true })

  async function toggle(location: Location) {
    setActionError(null)
    try {
      await locationService.setActive(location.id, !location.isActive)
      await refresh()
    } catch (err) {
      setActionError(toAppError(err))
    }
  }

  return (
    <AppScreen icon={MapPinIcon} hue="rose"
      title={t('title')}
      subtitle={t('subtitle', { count: locations.length })}
      withLocation={false}
      backTo={isAnsweredHere() ? '/main/settings' : undefined}
      onRefresh={() => refresh()}
      actions={[{ label: t('addLocation'), icon: PlusIcon, onPress: () => setTarget('new'), primary: true }]}
    >
      {actionError ? (
        <Text tone="error">{serverText(actionError.serverMessage) ?? t(userMessageKey(actionError))}</Text>
      ) : null}
      {!loaded && error ? <ErrorState error={error} onRetry={() => void refresh()} /> : null}
      {!loaded && !error ? <CardGridSkeleton count={3} height={170} columns={1} /> : null}
      {loaded && locations.length === 0 ? <EmptyState message={t('list.noLocations')} /> : null}
      {locations.map((location) => (
        <LocationCard key={location.id} location={location} onEdit={() => setTarget(location)} onToggle={() => void toggle(location)} />
      ))}

      <SheetModal visible={target !== null} title={target === 'new' ? t('addLocation') : t('form.updateLocation')} onClose={() => setTarget(null)}>
        {target ? (
          <LocationForm
            key={target === 'new' ? 'new' : target.id}
            target={target}
            onDone={() => {
              setTarget(null)
              void refresh()
            }}
            onCancel={() => setTarget(null)}
          />
        ) : null}
      </SheetModal>
    </AppScreen>
  )
}

function LocationForm({ target, onDone, onCancel }: { target: Location | 'new'; onDone: () => void; onCancel: () => void }) {
  const { t, i18n } = useTranslation('location')
  const editing = target === 'new' ? null : target
  const [values, setValues] = useState<LocationFormValues>(() => (editing ? formFromLocation(editing) : emptyLocationForm()))
  const [errors, setErrors] = useState<Partial<Record<'name' | 'taxPercent', string>>>({})
  const [failure, setFailure] = useState<AppError | null>(null)
  const [busy, setBusy] = useState(false)

  async function save() {
    const found = validateLocationForm(values)
    setErrors(found)
    if (Object.keys(found).length > 0) return
    setBusy(true)
    setFailure(null)
    try {
      const input = toLocationInput(values)
      if (editing) await locationService.update({ id: editing.id, ...input })
      else await locationService.create(input)
      onDone()
    } catch (err) {
      setFailure(toAppError(err))
    } finally {
      setBusy(false)
    }
  }

  return (
    <>
      <TextField
        label={t('form.locationName')}
        placeholder={t('form.placeholderName')}
        value={values.name}
        onChangeText={(name) => setValues({ ...values, name })}
        error={errors.name ? t(errors.name) : null}
      />
      <TextField label={t('form.code')} placeholder={t('form.placeholderCode')} value={values.code} onChangeText={(code) => setValues({ ...values, code })} autoCapitalize="characters" />
      <SelectField label={t('form.country')} placeholder={t('form.noCountry')} value={countryCode(values.country) || null} options={countryOptions(i18n.language, values.country)} onChange={(country) => setValues({ ...values, country })} />
      {/* A main POS has a page of its own for its taxes. */}
      {isAnsweredHere() ? null : <TaxFields values={values} onChange={(patch) => setValues({ ...values, ...patch })} emptyLabel={t('form.taxSameAsBusiness')} />}
      {failure ? (
        <Text variant="caption" tone="error">
          {serverText(failure.serverMessage) ?? t(userMessageKey(failure))}
        </Text>
      ) : null}
      <Button label={editing ? t('form.updateLocation') : t('form.saveLocation')} onPress={() => void save()} loading={busy} />
      <Button variant="ghost" label={t('form.cancel')} onPress={onCancel} disabled={busy} />
    </>
  )
}
