import { useState } from 'react'
import { useTranslation } from 'react-i18next'
import { ArrowLeft, KeyRound, Mail, Smartphone } from 'lucide-react-native'
import { toAppError } from '@/shared/api/errors'
import { Alert } from '@/shared/ui/Alert'
import { Button } from '@/shared/ui/Button'
import { PhoneInput } from '@/shared/ui/PhoneInput'
import { SegmentedControl } from '@/shared/ui/SegmentedControl'
import { TextField } from '@/shared/ui/TextField'
import { TextLink } from '@/shared/ui/TextLink'
import { AuthShell } from '../components/AuthShell'
import { buildIdentifier, MIN_PASSWORD_LENGTH, resetErrorKey, type LoginMode } from '../domain/login'
import { authService } from '../services/authService'

type Initial = { mode: LoginMode; email: string; prefix: string; phone: string }

/**
 * Reset a forgotten password: ask for a code (email or phone), then choose a new password. Same steps as the web.
 * `onDone(changed)`: the server closes every session of an account whose password changed. `backLabel`: when it was not opened from the sign-in page.
 */
export function ForgotPasswordPage({ initial, backLabel, onDone }: { initial: Initial; backLabel?: string; onDone: (changed: boolean) => void }) {
  const { t, i18n } = useTranslation('auth')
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

  async function run(action: () => Promise<void>, next: 'code' | 'done') {
    setBusy(true)
    setError(null)
    try {
      await action()
      setStep(next)
    } catch (err) {
      setError(t(resetErrorKey(toAppError(err).serverMessage)))
    } finally {
      setBusy(false)
    }
  }

  function reset() {
    if (password.length < MIN_PASSWORD_LENGTH) return setError(t('passwordTooShort'))
    if (password !== confirm) return setError(t('passwordMismatch'))
    void run(() => authService.resetPassword({ identifier, code: code.trim(), newPassword: password }), 'done')
  }

  const subtitle = step === 'done' ? null : step === 'request' ? t('forgotPasswordDesc') : t('forgotPasswordEnterCode')
  const back = <TextLink label={`‹ ${backLabel ?? t('backToLogin')}`} onPress={() => onDone(false)} />

  return (
    <AuthShell title={t('forgotPasswordTitle')} subtitle={subtitle} below={step === 'done' ? undefined : back}>
      {step === 'done' ? (
        <>
          <Alert kind="success" message={t('forgotPasswordSuccess')} />
          <Button label={t('backToLogin')} icon={ArrowLeft} onPress={() => onDone(true)} />
        </>
      ) : step === 'request' ? (
        <>
          <SegmentedControl
            options={[
              { value: 'phone', label: t('loginWithPhone'), icon: Smartphone },
              { value: 'email', label: t('loginWithEmail'), icon: Mail }
            ]}
            value={mode}
            onChange={setMode}
          />
          {mode === 'email' ? (
            <TextField label={t('emailAddress')} icon={Mail} placeholder={t('emailPlaceholder')} value={email} onChangeText={setEmail} keyboardType="email-address" autoCapitalize="none" autoCorrect={false} />
          ) : (
            <PhoneInput label={t('phonePlaceholder')} prefix={prefix} number={phone} locale={i18n.language} pickerTitle={t('chooseCountry')} onPrefixChange={setPrefix} onNumberChange={setPhone} />
          )}
          {error ? <Alert message={error} /> : null}
          <Button label={t('forgotPasswordSendCode')} onPress={() => void run(() => authService.requestPasswordReset(identifier), 'code')} loading={busy} />
        </>
      ) : (
        <>
          <Alert kind="info" message={t('forgotPasswordCodeSent')} />
          <TextField label={t('forgotPasswordCode')} icon={KeyRound} value={code} onChangeText={(v) => setCode(v.replace(/\D/g, '').slice(0, 6))} keyboardType="number-pad" maxLength={6} autoComplete="one-time-code" textContentType="oneTimeCode" />
          <TextField label={t('newPassword')} value={password} onChangeText={setPassword} secret showLabel={t('showPassword')} hideLabel={t('hidePassword')} textContentType="newPassword" />
          <TextField label={t('confirmPassword')} value={confirm} onChangeText={setConfirm} secret showLabel={t('showPassword')} hideLabel={t('hidePassword')} textContentType="newPassword" />
          {error ? <Alert message={error} /> : null}
          <Button label={t('forgotPasswordSubmit')} onPress={reset} loading={busy} />
        </>
      )}
    </AuthShell>
  )
}
