import { useState, type ReactNode } from 'react'
import { StyleSheet, View } from 'react-native'
import { Compass, MapPin, Phone, Store } from 'lucide-react-native'
import { useTranslation } from 'react-i18next'
import { useAutoSave } from '@/shared/hooks/useAutoSave'
import { useWindowClass } from '@/shared/layout/useWindowClass'
import { theme } from '@/shared/theme/theme'
import { Alert } from '@/shared/ui/Alert'
import { AutoSaveStatus } from '@/shared/ui/AutoSaveStatus'
import { Button } from '@/shared/ui/Button'
import { Card } from '@/shared/ui/Card'
import { ResponsiveGrid } from '@/shared/ui/ResponsiveGrid'
import { SelectField } from '@/shared/ui/SelectField'
import { SwitchRow } from '@/shared/ui/SwitchRow'
import { TextField } from '@/shared/ui/TextField'
import { countryCode, countryOptions } from '@/features/location/domain/countryOptions'
import { mainLocationInput, mainLocationValues, validateMainLocation, type MainLocationValues } from '@/features/location/domain/mainLocationForm'
import type { LocationFormProps } from '@/features/location/pages/LocationsPage'
import type { Location } from '@/features/location/schemas'
import { locationService } from '@/features/location/services/locationService'
import { FormSection } from '@/features/user/components/UserFormParts'
import { useErrorText, useWork } from '../hooks/useWork'
import { useMain } from '../hooks/useMain'

const FIELD_WIDTH = 220

/** The desktop's location form (LocationAdd, LocationEdit), for whoever administers a main. */
export function MainLocationForm({ target, onClose, onSaved }: LocationFormProps) {
  return target === 'new' ? <AddLocation onClose={onClose} onSaved={onSaved} /> : <EditLocation location={target} onClose={onClose} onSaved={onSaved} />
}

type FormProps = Omit<LocationFormProps, 'target'>
type Errors = ReturnType<typeof validateMainLocation>

/** Saved with its button, all at once. */
function AddLocation({ onClose, onSaved }: FormProps) {
  const { t } = useTranslation('location')
  const [values, setValues] = useState(() => mainLocationValues(null))
  const [errors, setErrors] = useState<Errors>({})
  const { busy, failure, run } = useWork()
  const save = async () => {
    const found = validateMainLocation(values)
    setErrors(found)
    if (Object.keys(found).length > 0 || !(await run(() => locationService.create(mainLocationInput(values))))) return
    await onSaved()
    onClose()
  }
  return (
    <Card style={styles.card}>
      <Fields values={values} errors={errors} onChange={(patch) => setValues((v) => ({ ...v, ...patch }))} />
      {failure ? <Alert message={failure} /> : null}
      <View style={styles.bar}>
        <Button variant="ghost" block={false} label={t('common:cancel')} onPress={onClose} disabled={busy} />
        <Button block={false} label={t('form.saveLocation')} onPress={() => void save()} loading={busy} />
      </View>
    </Card>
  )
}

/** Saves by itself. */
function EditLocation({ location, onClose, onSaved }: FormProps & { location: Location }) {
  const { t } = useTranslation('location')
  const errorText = useErrorText()
  const own = useMain().locationId === location.id
  const [values, setValues] = useState(() => mainLocationValues(location))
  const { saving, invalid, error } = useAutoSave({
    data: values,
    validate: (v) => Object.keys(validateMainLocation(v)).length === 0,
    onSave: async (v) => {
      await locationService.update({ id: location.id, ...mainLocationInput(v) })
      await onSaved()
    }
  })
  return (
    <Card style={styles.card}>
      <Fields values={values} errors={validateMainLocation(values)} onChange={(patch) => setValues((v) => ({ ...v, ...patch }))}>
        <SwitchRow label={t('main.active')} hint={own ? t('main.ownStaysOn') : null} value={values.isActive} disabled={own} onChange={(isActive) => setValues((v) => ({ ...v, isActive }))} />
      </Fields>
      <View style={styles.bar}>
        <View style={styles.flex}>
          <AutoSaveStatus saving={saving} invalid={invalid} error={error ? errorText(error) : null} />
        </View>
        <Button variant="ghost" block={false} label={t('common:close')} onPress={onClose} />
      </View>
    </Card>
  )
}

type FieldsProps = { values: MainLocationValues; errors: Errors; onChange: (patch: Partial<MainLocationValues>) => void; /** Under the name and the code. */ children?: ReactNode }

function Fields({ values, errors, onChange, children }: FieldsProps) {
  const { t, i18n } = useTranslation('location')
  const wide = !useWindowClass().isCompact
  type Key = Exclude<keyof MainLocationValues, 'isActive' | 'country'>
  const field = (key: Key, more: Partial<Parameters<typeof TextField>[0]> = {}) => {
    const problem = errors[key as keyof Errors]
    return <TextField label={t(`main.${key}`)} placeholder={t(`main.${key}Placeholder`)} value={values[key]} onChangeText={(text) => onChange({ [key]: text })} error={problem ? t(problem) : null} {...more} />
  }
  return (
    <>
      <FormSection wide={wide} icon={Store} title={t('main.sectionBasic')} description={t('main.basicHint')}>
        <ResponsiveGrid minItem={FIELD_WIDTH} max={2} gap={theme.space.lg}>
          {field('name', { label: `${t('main.name')} *` })}
          {field('code', { autoCapitalize: 'characters' })}
        </ResponsiveGrid>
        {children}
      </FormSection>
      <FormSection wide={wide} icon={MapPin} title={t('main.sectionAddress')} description={t('main.addressHint')}>
        {field('address')}
        <ResponsiveGrid minItem={FIELD_WIDTH} max={2} gap={theme.space.lg}>
          {field('city')}
          {field('state')}
          {field('zipCode', { keyboardType: 'numbers-and-punctuation' })}
          <SelectField label={t('form.country')} placeholder={t('form.noCountry')} value={countryCode(values.country) || null} options={countryOptions(i18n.language, values.country)} onChange={(country) => onChange({ country })} />
        </ResponsiveGrid>
      </FormSection>
      <FormSection wide={wide} icon={Phone} title={t('main.sectionContact')} description={t('main.contactHint')}>
        <ResponsiveGrid minItem={FIELD_WIDTH} max={2} gap={theme.space.lg}>
          {field('phone', { keyboardType: 'phone-pad' })}
          {field('timezone', { autoCapitalize: 'none', autoCorrect: false })}
        </ResponsiveGrid>
      </FormSection>
      <FormSection wide={wide} icon={Compass} title={t('main.sectionCoordinates')} description={t('main.coordinatesHint')}>
        <ResponsiveGrid minItem={FIELD_WIDTH} max={2} gap={theme.space.lg}>
          {field('latitude', { keyboardType: 'numbers-and-punctuation' })}
          {field('longitude', { keyboardType: 'numbers-and-punctuation' })}
        </ResponsiveGrid>
      </FormSection>
    </>
  )
}

const styles = StyleSheet.create({
  card: { gap: theme.space.xl, borderRadius: theme.radius.hero },
  bar: { flexDirection: 'row', alignItems: 'center', justifyContent: 'flex-end', gap: theme.space.md },
  flex: { flex: 1 }
})
