import { useState } from 'react'
import { AtSign, BriefcaseBusiness, KeyRound, User } from 'lucide-react-native'
import { useTranslation } from 'react-i18next'
import { serverText } from '@/i18n/serverText'
import { toAppError, userMessageKey, type AppError } from '@/shared/api/errors'
import { Button } from '@/shared/ui/Button'
import { PhoneField } from '@/shared/ui/PhoneField'
import { SelectField } from '@/shared/ui/SelectField'
import { Text } from '@/shared/ui/Text'
import { TextField } from '@/shared/ui/TextField'
import { useLocationStore } from '@/features/location/store/useLocationStore'
import { cleanPin, isAdminRole, isPin, validateUserForm, type TillAccess, type UserFormValues } from '../domain/userRules'
import { LockedPhoneField } from './LockedPhoneField'
import { FormSection, LockedRole, RolePicker, UserHero } from './UserFormParts'

type FieldProps = {
  /** null when the role cannot be chosen (your own account, or another administrator's). */
  roles: readonly string[] | null
  /** Your own account: the phone is your sign-in, so it is shown but cannot be changed here. */
  lockPhone?: boolean
}

type Props = FieldProps & {
  initial: UserFormValues
  /** The location they work at, '' for all of them. */
  locationId: string
  /** Whether they already have a PIN; undefined when adding someone. */
  hasPin?: boolean
  submitLabel: string
  onSubmit: (values: UserFormValues, access: TillAccess) => Promise<void>
  onCancel?: () => void
}

/** The one user form (add, edit someone): name, email, phone, role, location and the PIN for the till. */
export function UserForm({ initial, locationId, hasPin, roles, submitLabel, onSubmit, onCancel, lockPhone }: Props) {
  const { t } = useTranslation('user')
  const [values, setValues] = useState(initial)
  const [access, setAccess] = useState<TillAccess>({ locationId, pin: '' })
  const [errors, setErrors] = useState<Partial<Record<'name' | 'email' | 'pin', string>>>({})
  const locations = useLocationStore((s) => s.locations).filter((location) => location.isActive || location.id === locationId)
  const [failure, setFailure] = useState<AppError | null>(null)
  const [busy, setBusy] = useState(false)
  const set = (patch: Partial<UserFormValues>) => setValues((v) => ({ ...v, ...patch }))

  async function submit() {
    const found = { ...validateUserForm(values), ...(access.pin && !isPin(access.pin) ? { pin: 'access.pinDigits' } : null) }
    setErrors(found)
    if (Object.keys(found).length > 0) return
    setBusy(true)
    setFailure(null)
    try {
      await onSubmit(values, access)
    } catch (err) {
      setFailure(toAppError(err))
    } finally {
      setBusy(false)
    }
  }

  return (
    <>
      <UserFields values={values} onChange={set} errors={errors} roles={roles} lockPhone={lockPhone} />
      {roles && !isAdminRole(values.role) && locations.length > 0 ? (
        <SelectField
          label={t('form.location')}
          value={access.locationId}
          options={[{ value: '', label: t('form.noLocation') }, ...locations.map(({ id, name }) => ({ value: id, label: name }))]}
          onChange={(next) => setAccess((a) => ({ ...a, locationId: next }))}
        />
      ) : null}
      {roles || lockPhone ? (
        <FormSection icon={KeyRound} title={t('access.title')} description={t('access.pinOnlyHint')}>
          <TextField
            label={t('access.pin')}
            placeholder="••••"
            value={access.pin}
            onChangeText={(text) => setAccess((a) => ({ ...a, pin: cleanPin(text) }))}
            secret
            showLabel={t('auth:showPassword')}
            hideLabel={t('auth:hidePassword')}
            keyboardType="number-pad"
            // Not a password of whoever holds the phone: the keychain must not offer or keep it.
            textContentType="oneTimeCode"
            autoComplete="off"
            error={errors.pin ? t(errors.pin) : null}
            hint={t(hasPin === undefined ? 'access.pinHint' : hasPin ? 'access.pinKeep' : 'access.pinNone')}
          />
        </FormSection>
      ) : null}
      {failure ? (
        <Text variant="caption" tone="error">
          {serverText(failure.serverMessage) ?? t(userMessageKey(failure))}
        </Text>
      ) : null}
      <Button label={submitLabel} onPress={() => void submit()} loading={busy} />
      {onCancel ? <Button variant="ghost" label={t('form.cancel')} onPress={onCancel} disabled={busy} /> : null}
    </>
  )
}

type UserFieldsProps = FieldProps & { values: UserFormValues; onChange: (patch: Partial<UserFormValues>) => void; errors: Partial<Record<'name' | 'email', string>> }

/** Who it is, then the fields in the web's sections: personal details, contact and role. */
function UserFields({ values, onChange: set, errors, roles, lockPhone }: UserFieldsProps) {
  const { t } = useTranslation('user')
  return (
    <>
      <UserHero values={values} />
      <FormSection icon={User} title={t('form.personal')} description={t('form.personalHint')}>
        <TextField label={t('form.firstName')} value={values.name} onChangeText={(name) => set({ name })} error={errors.name ? t(errors.name) : null} />
        <TextField label={t('form.lastName')} value={values.lastName} onChangeText={(lastName) => set({ lastName })} />
      </FormSection>
      <FormSection icon={AtSign} title={t('form.contact')} description={t('form.contactHint')}>
        <TextField label={t('form.email')} value={values.email} onChangeText={(email) => set({ email })} keyboardType="email-address" autoCapitalize="none" autoCorrect={false} error={errors.email ? t(errors.email) : null} />
        {lockPhone ? (
          <LockedPhoneField prefix={values.phonePrefix} phone={values.phone} />
        ) : (
          <PhoneField prefixLabel={t('form.phonePrefix')} label={t('form.phone')} prefix={values.phonePrefix} phone={values.phone} onChange={({ prefix, phone }) => set({ phonePrefix: prefix, phone })} />
        )}
      </FormSection>
      <FormSection icon={BriefcaseBusiness} title={t('form.role')} description={t('form.roleHint')}>
        {roles ? <RolePicker roles={roles} value={values.role} onChange={(role) => set({ role })} /> : <LockedRole role={values.role} reason={t(lockPhone ? 'form.ownRole' : 'form.roleLocked')} />}
      </FormSection>
    </>
  )
}
