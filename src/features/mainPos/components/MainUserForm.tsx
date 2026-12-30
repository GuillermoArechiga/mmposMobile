import { useState, type ReactNode } from 'react'
import { StyleSheet, View } from 'react-native'
import { AtSign, BriefcaseBusiness, KeyRound, Trash2, TriangleAlert, User as UserIcon } from 'lucide-react-native'
import { useTranslation } from 'react-i18next'
import { toAppError } from '@/shared/api/errors'
import { useAutoSave } from '@/shared/hooks/useAutoSave'
import { useWindowClass } from '@/shared/layout/useWindowClass'
import { theme } from '@/shared/theme/theme'
import { Alert } from '@/shared/ui/Alert'
import { AutoSaveStatus } from '@/shared/ui/AutoSaveStatus'
import { Button } from '@/shared/ui/Button'
import { Card } from '@/shared/ui/Card'
import { confirmAction } from '@/shared/ui/confirm'
import { PhoneField } from '@/shared/ui/PhoneField'
import { ResponsiveGrid } from '@/shared/ui/ResponsiveGrid'
import { SelectField } from '@/shared/ui/SelectField'
import { Text } from '@/shared/ui/Text'
import { TextField } from '@/shared/ui/TextField'
import { useActingUser } from '@/features/auth/hooks/useActingUser'
import { useLocationStore } from '@/features/location/store/useLocationStore'
import { FormSection, LockedRole, RolePicker, UserHero } from '@/features/user/components/UserFormParts'
import {
  assignableRoles,
  canEditPerson,
  canManage,
  cleanPin,
  emptyUserForm,
  formFromUser,
  fullName,
  isAdminRole,
  isPin,
  toCreateInput,
  toUpdateInput,
  validateUserForm,
  type UserFormValues
} from '@/features/user/domain/userRules'
import type { UserFormProps } from '@/features/user/pages/UsersPage'
import type { User } from '@/features/user/schemas'
import { userService } from '@/features/user/services/userService'
import { PIN_ERRORS, RFID_ERRORS } from '../domain/userAccess'
import { useErrorText } from '../hooks/useWork'
import { userAccessService } from '../services/userAccessService'
import { useMainDataStore } from '../store/useMainDataStore'

type Values = UserFormValues & { locationId: string }
type Errors = Partial<Record<'name' | 'email', string>>

/** The desktop's user form (UserAdd, UserEdit), for whoever administers a main: also the location, the PIN and the card. */
export function MainUserForm({ target, onClose, onSaved }: UserFormProps) {
  return target === 'new' ? <AddUser onClose={onClose} onSaved={onSaved} /> : <EditUser user={target} onClose={onClose} onSaved={onSaved} />
}

type FormProps = Omit<UserFormProps, 'target'>

/** Saved with its button, all at once. */
function AddUser({ onClose, onSaved }: FormProps) {
  const { t } = useTranslation('user')
  const errorText = useErrorText()
  const [values, setValues] = useState<Values>({ ...emptyUserForm('CASHIER'), locationId: '' })
  const [pin, setPin] = useState('')
  const [rfid, setRfid] = useState('')
  const [errors, setErrors] = useState<Errors & { pin?: string; rfid?: string; form?: string }>({})
  const [busy, setBusy] = useState(false)

  async function submit() {
    const invalid = validateUserForm(values)
    if (Object.keys(invalid).length > 0) return setErrors(invalid)
    if (pin && !isPin(pin)) return setErrors({ pin: t('access.pinDigits') })
    setErrors({})
    setBusy(true)
    try {
      await userService.create({ ...toCreateInput(values), locationId: locationOf(values), pin: pin || null, rfidCode: rfid.trim() || null })
      await onSaved()
      onClose()
    } catch (err) {
      const reason = toAppError(err).serverMessage ?? ''
      setErrors({ [PIN_ERRORS.includes(reason) ? 'pin' : RFID_ERRORS.includes(reason) ? 'rfid' : 'form']: errorText(err) })
      setBusy(false)
    }
  }

  return (
    <Card style={styles.card}>
      <UserHero values={values} />
      <OfflineNote message={t('form.offlineAdd')} />
      <PersonFields values={values} onChange={(patch) => setValues((v) => ({ ...v, ...patch }))} errors={errors} roles={assignableRoles(null)} />
      <AccessSection>
        <PinField
          value={pin}
          onChange={(next) => {
            setErrors((e) => ({ ...e, pin: undefined }))
            setPin(next)
          }}
          error={errors.pin}
          hint={t('access.pinHint')}
        />
        <TextField
          label={t('access.rfid')}
          placeholder={t('access.rfidPlaceholder')}
          value={rfid}
          onChangeText={(next) => {
            setErrors((e) => ({ ...e, rfid: undefined }))
            setRfid(next)
          }}
          error={errors.rfid}
          autoCapitalize="none"
          autoCorrect={false}
        />
      </AccessSection>
      {errors.form ? <Alert message={errors.form} /> : null}
      <View style={styles.bar}>
        <Button variant="ghost" block={false} label={t('common:cancel')} onPress={onClose} disabled={busy} />
        <Button block={false} label={t('common:save')} onPress={() => void submit()} loading={busy} />
      </View>
    </Card>
  )
}

/** Saves by itself; the PIN and the card, each with its button. */
function EditUser({ user, onClose, onSaved }: FormProps & { user: User }) {
  const { t } = useTranslation('user')
  const errorText = useErrorText()
  const me = useActingUser()
  const editable = canEditPerson(me, user)
  const roleLocked = isAdminRole(user.role)
  const [values, setValues] = useState<Values>({ ...formFromUser(user, true), locationId: user.locationId ?? '' })
  const [failure, setFailure] = useState<string | null>(null)
  const errors = validateUserForm(values)

  const { saving, invalid, error } = useAutoSave({
    data: values,
    enabled: editable,
    validate: (v) => Object.keys(validateUserForm(v)).length === 0,
    onSave: async (v) => {
      await userService.update({ ...toUpdateInput(user.id, v, false), locationId: locationOf(v) })
      await onSaved()
    }
  })

  const remove = async () => {
    setFailure(null)
    try {
      await userService.remove(user.id)
      await onSaved()
      onClose()
    } catch (err) {
      setFailure(errorText(err))
    }
  }

  return (
    <Card style={styles.card}>
      <UserHero values={values} />
      {editable ? null : <Alert kind="warning" message={t('form.cannotEditAdmin')} />}
      <OfflineNote message={t('form.offlineEdit')} />
      <PersonFields values={values} onChange={(patch) => setValues((v) => ({ ...v, ...patch }))} errors={errors} roles={roleLocked ? null : assignableRoles(me?.role)} disabled={!editable} />
      <AccessSection>
        <PinSetter userId={user.id} disabled={!editable} />
        <CardSetter user={user} disabled={!editable} onSaved={onSaved} />
      </AccessSection>
      {canManage(me, user) ? (
        <Section icon={TriangleAlert} title={t('form.dangerZone')} description={t('form.deleteHint')}>
          {failure ? <Alert message={failure} /> : null}
          <Button
            variant="dangerSoft"
            icon={Trash2}
            label={t('form.deleteUser')}
            onPress={() =>
              confirmAction({
                title: t('list.deleteTitle', { name: fullName(user) || user.email || '—' }),
                body: t('list.deleteBody'),
                confirmLabel: t('list.delete'),
                cancelLabel: t('common:cancel'),
                onConfirm: remove
              })
            }
          />
        </Section>
      ) : null}
      <View style={[styles.bar, styles.between]}>
        <View style={styles.flex}>{editable ? <AutoSaveStatus saving={saving} invalid={invalid} error={error ? errorText(error) : null} /> : null}</View>
        <Button variant="ghost" block={false} label={t('common:close')} onPress={onClose} />
      </View>
    </Card>
  )
}

/** An administrator belongs to every location. */
const locationOf = (values: Values) => (isAdminRole(values.role) ? null : values.locationId || null)

function OfflineNote({ message }: { message: string }) {
  const offline = useMainDataStore((s) => s.problem === 'offline')
  return offline ? <Alert kind="info" message={message} /> : null
}

function Section(props: Omit<Parameters<typeof FormSection>[0], 'wide'>) {
  const { isCompact } = useWindowClass()
  return <FormSection {...props} wide={!isCompact} />
}

type PersonProps = {
  values: Values
  onChange: (patch: Partial<Values>) => void
  errors: Errors
  /** null when it cannot be changed. */
  roles: readonly string[] | null
  disabled?: boolean
}

/** Personal details, contact, role and location. */
function PersonFields({ values, onChange, errors, roles, disabled = false }: PersonProps) {
  const { t } = useTranslation('user')
  const locations = useLocationStore((s) => s.locations).filter((location) => location.isActive || location.id === values.locationId)
  return (
    <>
      <Section icon={UserIcon} title={t('form.personal')} description={t('form.personalHint')}>
        <ResponsiveGrid minItem={FIELD_WIDTH} max={2} gap={theme.space.lg}>
          <TextField label={t('form.firstName')} placeholder={t('form.firstNamePlaceholder')} value={values.name} onChangeText={(name) => onChange({ name })} error={errors.name ? t(errors.name) : null} editable={!disabled} />
          <TextField label={t('form.lastName')} placeholder={t('form.lastNamePlaceholder')} value={values.lastName} onChangeText={(lastName) => onChange({ lastName })} editable={!disabled} />
        </ResponsiveGrid>
      </Section>
      <Section icon={AtSign} title={t('form.contact')} description={t('form.contactHint')}>
        <TextField
          label={t('form.email')}
          placeholder={t('form.emailPlaceholder')}
          value={values.email}
          onChangeText={(email) => onChange({ email })}
          keyboardType="email-address"
          autoCapitalize="none"
          autoCorrect={false}
          error={errors.email ? t(errors.email) : null}
          editable={!disabled}
        />
        {disabled ? (
          <TextField label={t('form.phone')} value={`${values.phonePrefix} ${values.phone}`.trim()} editable={false} />
        ) : (
          <PhoneField prefixLabel={t('form.phonePrefix')} label={t('form.phone')} prefix={values.phonePrefix} phone={values.phone} onChange={({ prefix, phone }) => onChange({ phonePrefix: prefix, phone })} />
        )}
      </Section>
      <Section icon={BriefcaseBusiness} title={t('form.role')} description={t('form.roleHint')}>
        {roles ? <RolePicker roles={roles} value={values.role} onChange={(role) => onChange({ role })} /> : <LockedRole role={values.role} reason={t('form.roleLocked')} />}
        {!isAdminRole(values.role) && locations.length > 0 ? (
          <SelectField
            label={t('form.location')}
            value={values.locationId}
            options={[{ value: '', label: t('form.noLocation') }, ...locations.map(({ id, name }) => ({ value: id, label: name }))]}
            onChange={(locationId) => onChange({ locationId })}
          />
        ) : null}
      </Section>
    </>
  )
}

function AccessSection({ children }: { children: ReactNode }) {
  const { t } = useTranslation('user')
  return (
    <Section icon={KeyRound} title={t('access.title')} description={t('access.titleHint')}>
      <ResponsiveGrid minItem={FIELD_WIDTH} max={2} gap={theme.space.lg}>
        {children}
      </ResponsiveGrid>
    </Section>
  )
}

function PinField({ value, onChange, error, hint, disabled = false, onSubmit }: { value: string; onChange: (pin: string) => void; error?: string | null; hint?: string; disabled?: boolean; onSubmit?: () => void }) {
  const { t } = useTranslation('user')
  return (
    <TextField
      label={t('access.pin')}
      placeholder="••••"
      value={value}
      onChangeText={(text) => onChange(cleanPin(text))}
      secret
      showLabel={t('auth:showPassword')}
      hideLabel={t('auth:hidePassword')}
      keyboardType="number-pad"
      // Not a password of whoever holds the phone: the keychain must not offer or keep it.
      textContentType="oneTimeCode"
      autoComplete="off"
      error={error}
      hint={hint}
      editable={!disabled}
      onSubmitEditing={onSubmit}
    />
  )
}

/** Changes the PIN; the current one is never shown. */
function PinSetter({ userId, disabled }: { userId: string; disabled: boolean }) {
  const { t } = useTranslation('user')
  const [pin, setPin] = useState('')
  const { busy, error, done, run, reset } = useOutcome()
  const save = () => {
    if (isPin(pin)) void run(() => userAccessService.setPin(userId, pin), t('access.pinUpdated')).then((saved) => saved && setPin(''))
  }
  return (
    <View style={styles.field}>
      <PinField
        value={pin}
        onChange={(next) => {
          reset()
          setPin(next)
        }}
        disabled={disabled}
        onSubmit={save}
      />
      <Outcome error={error} done={done} hint={t('access.pinKeep')} />
      <Button variant="outline" label={t('access.setPin')} onPress={save} loading={busy} disabled={disabled || !isPin(pin)} />
    </View>
  )
}

/** The card: a reader types its code in the field and presses Enter. */
function CardSetter({ user, disabled, onSaved }: { user: User; disabled: boolean; onSaved: () => Promise<unknown> }) {
  const { t } = useTranslation('user')
  const [code, setCode] = useState('')
  const [hasCard, setHasCard] = useState(user.hasRfid === true)
  const { busy, error, done, run, reset } = useOutcome()
  const assign = async () => {
    if (!code.trim() || !(await run(() => userAccessService.setRfid(user.id, code.trim()), t('access.cardAssigned')))) return
    setCode('')
    setHasCard(true)
    await onSaved()
  }
  const remove = async () => {
    if (!(await run(() => userAccessService.removeRfid(user.id), t('access.cardRemoved')))) return
    setHasCard(false)
    await onSaved()
  }
  return (
    <View style={styles.field}>
      <TextField
        label={t('access.rfid')}
        placeholder={t('access.rfidPlaceholder')}
        value={code}
        onChangeText={(next) => {
          reset()
          setCode(next)
        }}
        autoCapitalize="none"
        autoCorrect={false}
        editable={!disabled}
        onSubmitEditing={() => void assign()}
      />
      <Outcome error={error} done={done} hint={t(hasCard ? 'access.rfidAssigned' : 'access.rfidNone')} />
      <Button variant="outline" label={t(hasCard ? 'access.replaceCard' : 'access.assignCard')} onPress={() => void assign()} loading={busy} disabled={disabled || !code.trim()} />
      {hasCard ? <Button variant="dangerSoft" label={t('access.removeCard')} onPress={() => void remove()} disabled={disabled || busy} /> : null}
    </View>
  )
}

/** One field saved on its own: working, what went wrong, or that it was saved. */
function useOutcome() {
  const errorText = useErrorText()
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const [done, setDone] = useState<string | null>(null)
  const reset = () => {
    setError(null)
    setDone(null)
  }
  const run = async (write: () => Promise<unknown>, saved: string): Promise<boolean> => {
    reset()
    setBusy(true)
    try {
      await write()
      setDone(saved)
      return true
    } catch (err) {
      setError(errorText(err))
      return false
    } finally {
      setBusy(false)
    }
  }
  return { busy, error, done, run, reset }
}

/** Under the PIN and the card: what went wrong, that it was saved, or what the field is for. */
function Outcome({ error, done, hint }: { error: string | null; done: string | null; hint: string }) {
  return (
    <Text variant="caption" tone={error ? 'error' : 'muted'} style={done && !error ? styles.done : undefined} accessibilityLiveRegion="polite">
      {error ?? done ?? hint}
    </Text>
  )
}

/** The narrowest two fields may be side by side. */
const FIELD_WIDTH = 220

const styles = StyleSheet.create({
  card: { gap: theme.space.xl },
  field: { gap: theme.space.sm },
  done: { color: theme.color.success },
  flex: { flex: 1, minWidth: 0 },
  bar: { flexDirection: 'row', alignItems: 'center', justifyContent: 'flex-end', gap: theme.space.md, paddingTop: theme.space.lg, borderTopWidth: theme.borderWidth, borderTopColor: theme.color.border },
  between: { justifyContent: 'space-between' }
})
