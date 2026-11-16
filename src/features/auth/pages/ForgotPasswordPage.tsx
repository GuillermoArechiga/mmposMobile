import { useState } from 'react'
import { useTranslation } from 'react-i18next'
import { toAppError } from '@/shared/api/errors'
import { Button } from '@/shared/ui/Button'
import { Screen } from '@/shared/ui/Screen'
import { Text } from '@/shared/ui/Text'
import { TextField } from '@/shared/ui/TextField'
import { SegmentedControl } from '@/shared/ui/SegmentedControl'
import { SelectField } from '@/shared/ui/SelectField'
import { buildIdentifier, MIN_PASSWORD_LENGTH, resetErrorKey, type LoginMode } from '../domain/login'
import { PHONE_PREFIXES } from '@/shared/data/phonePrefixes'
import { authService } from '../services/authService'

type Initial = { mode: LoginMode; email: string; prefix: string; phone: string }

/** Reset a forgotten password: ask for a code (email or phone), then choose a new password. Same steps as the web. */
export function ForgotPasswordPage({ initial, onDone }: { initial: Initial; onDone: () => void }) {
  const { t } = useTranslation('auth')
  const [mode, setMode] = useState<LoginMode>(initial.mode)
  const [email, setEmail] = useState(initial.email)
  const [prefix, setPrefix] = useState(initial.prefix)
  const [phone, setPhone] = useState(initial.phone)
  const [step, setStep] = useState<'request' | 'code' | 'done'>('request')
  const [code, setCode] = useState('')
  const [password, setPassword] = useState('')
  const [confirm, setConfirm] = useState('')
  const [error, setError] = useState<string | null>(null)
  const [busy, setBusy] = useState(false)

  const identifier = buildIdentifier({ mode, email, prefix, phone })

  async function request() {
    setBusy(true)
    setError(null)
    try {
      await authService.requestPasswordReset(identifier)
      // The server answers the same for unknown identifiers, so reaching the code step reveals nothing.
      setStep('code')
    } catch (err) {
      setError(t(resetErrorKey(toAppError(err).serverMessage)))
    } finally {
      setBusy(false)
    }
  }

  async function reset() {
    if (password.length < MIN_PASSWORD_LENGTH) return setError(t('passwordTooShort'))
    if (password !== confirm) return setError(t('passwordMismatch'))
    setBusy(true)
    setError(null)
    try {
      await authService.resetPassword({ identifier, code: code.trim(), newPassword: password })
      setStep('done')
    } catch (err) {
      setError(t(resetErrorKey(toAppError(err).serverMessage)))
    } finally {
      setBusy(false)
    }
  }

  return (
    <Screen>
      <Text variant="title">{t('forgotPasswordTitle')}</Text>

      {step === 'done' ? (
        <>
          <Text tone="secondary">{t('forgotPasswordSuccess')}</Text>
          <Button label={t('backToLogin')} onPress={onDone} />
        </>
      ) : step === 'request' ? (
        <>
          <Text tone="muted">{t('forgotPasswordDesc')}</Text>
          <SegmentedControl
            options={[
              { value: 'phone', label: t('loginWithPhone') },
              { value: 'email', label: t('loginWithEmail') }
            ]}
            value={mode}
            onChange={setMode}
          />
          {mode === 'email' ? (
            <TextField label={t('emailAddress')} value={email} onChangeText={setEmail} keyboardType="email-address" autoCapitalize="none" autoCorrect={false} />
          ) : (
            <>
              <SelectField label={t('chooseCountry')} value={prefix} options={PHONE_PREFIXES.map((p) => ({ value: p.value as string, label: `${p.flag} ${p.value}` }))} onChange={setPrefix} />
              <TextField label={t('phonePlaceholder')} value={phone} onChangeText={setPhone} keyboardType="phone-pad" />
            </>
          )}
          {error ? <Text tone="error">{error}</Text> : null}
          <Button label={t('forgotPasswordSendCode')} onPress={() => void request()} loading={busy} />
          <Button variant="ghost" label={t('backToLogin')} onPress={onDone} />
        </>
      ) : (
        <>
          <Text tone="muted">{t('forgotPasswordCodeSent')}</Text>
          <Text tone="secondary">{t('forgotPasswordEnterCode')}</Text>
          <TextField label={t('forgotPasswordCode')} value={code} onChangeText={(v) => setCode(v.replace(/\D/g, '').slice(0, 6))} keyboardType="number-pad" maxLength={6} autoComplete="one-time-code" />
          <TextField label={t('newPassword')} value={password} onChangeText={setPassword} secret />
          <TextField label={t('confirmPassword')} value={confirm} onChangeText={setConfirm} secret />
          {error ? <Text tone="error">{error}</Text> : null}
          <Button label={t('forgotPasswordSubmit')} onPress={() => void reset()} loading={busy} />
          <Button variant="ghost" label={t('backToLogin')} onPress={onDone} />
        </>
      )}
    </Screen>
  )
}
