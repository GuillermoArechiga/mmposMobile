import { useState } from 'react'
import { useTranslation } from 'react-i18next'
import { serverText } from '@/i18n/serverText'
import { toAppError, userMessageKey, type AppError } from '@/shared/api/errors'
import { Button } from '@/shared/ui/Button'
import { PhoneField } from '@/shared/ui/PhoneField'
import { SelectField } from '@/shared/ui/SelectField'
import { Text } from '@/shared/ui/Text'
import { TextField } from '@/shared/ui/TextField'
import { validateUserForm, type UserFormValues } from '../domain/userRules'
import { LockedPhoneField } from './LockedPhoneField'

type FieldProps = {
  /** null when the role cannot be chosen (your own account). */
  roles: readonly string[] | null
  /** Your own account: the phone is your sign-in, so it is shown but cannot be changed here. */
  lockPhone?: boolean
}

type Props = FieldProps & {
  initial: UserFormValues
  submitLabel: string
  onSubmit: (values: UserFormValues) => Promise<void>
  onCancel?: () => void
}

/** The one user form (add, edit someone, edit your profile): name, email, phone, role. */
export function UserForm({ initial, roles, submitLabel, onSubmit, onCancel, lockPhone }: Props) {
  const { t } = useTranslation('user')
  const [values, setValues] = useState(initial)
  const [errors, setErrors] = useState<Partial<Record<'name' | 'email', string>>>({})
  const [failure, setFailure] = useState<AppError | null>(null)
  const [busy, setBusy] = useState(false)
  const set = (patch: Partial<UserFormValues>) => setValues((v) => ({ ...v, ...patch }))

  async function submit() {
    const found = validateUserForm(values)
    setErrors(found)
    if (Object.keys(found).length > 0) return
    setBusy(true)
    setFailure(null)
    try {
      await onSubmit(values)
    } catch (err) {
      setFailure(toAppError(err))
    } finally {
      setBusy(false)
    }
  }

  return (
    <>
      <UserFields values={values} onChange={set} errors={errors} roles={roles} lockPhone={lockPhone} />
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

/** The user fields alone (name, email, phone, role), shared by the sheet form and the autosaving profile page. */
export function UserFields({ values, onChange: set, errors, roles, lockPhone }: FieldProps & { values: UserFormValues; onChange: (patch: Partial<UserFormValues>) => void; errors: Partial<Record<'name' | 'email', string>> }) {
  const { t } = useTranslation('user')
  return (
    <>
      <TextField label={t('form.firstName')} value={values.name} onChangeText={(name) => set({ name })} error={errors.name ? t(errors.name) : null} />
      <TextField label={t('form.lastName')} value={values.lastName} onChangeText={(lastName) => set({ lastName })} />
      <TextField label={t('form.email')} value={values.email} onChangeText={(email) => set({ email })} keyboardType="email-address" autoCapitalize="none" autoCorrect={false} error={errors.email ? t(errors.email) : null} />
      {lockPhone ? (
        <LockedPhoneField prefix={values.phonePrefix} phone={values.phone} />
      ) : (
        <PhoneField prefixLabel={t('form.phonePrefix')} label={t('form.phone')} prefix={values.phonePrefix} phone={values.phone} onChange={({ prefix, phone }) => set({ phonePrefix: prefix, phone })} />
      )}
      {roles ? (
        <SelectField label={t('form.role')} value={values.role} options={roles.map((r) => ({ value: r, label: t(`roles.${r}`, { defaultValue: r }) }))} onChange={(role) => set({ role })} />
      ) : (
        <Text variant="caption" tone="muted">
          {t('form.role')}: {t(`roles.${values.role}`, { defaultValue: values.role })}
        </Text>
      )}
    </>
  )
}
