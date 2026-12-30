import { useState } from 'react'
import { useTranslation } from 'react-i18next'
import { ArrowRight, Mail, Smartphone } from 'lucide-react-native'
import { Alert } from '@/shared/ui/Alert'
import { Button } from '@/shared/ui/Button'
import { PhoneInput } from '@/shared/ui/PhoneInput'
import { SegmentedControl } from '@/shared/ui/SegmentedControl'
import { TextField } from '@/shared/ui/TextField'
import { TextLink } from '@/shared/ui/TextLink'
import { useLanguageStore } from '@/i18n/languageStore'
import { AuthShell } from '../components/AuthShell'
import { buildIdentifier, languageForPrefix, loginErrorKey, validateLogin, type LoginErrors, type LoginMode } from '../domain/login'
import { useAuthStore } from '../store/useAuthStore'
import { ForgotPasswordPage } from './ForgotPasswordPage'

/** Sign in exactly like the web: phone (with country code) or email, plus password. `onBack`: opened from a main POS, which it goes back to; the main menu otherwise. */
export function LoginPage({ onBack }: { onBack?: () => void }) {
  const { t, i18n } = useTranslation('auth')
  const login = useAuthStore((s) => s.login)
  const busy = useAuthStore((s) => s.busy)
  const error = useAuthStore((s) => s.error)
  const reason = useAuthStore((s) => s.reason)
  const clearError = useAuthStore((s) => s.clearError)
  const setChoice = useLanguageStore((s) => s.setChoice)

  const [mode, setMode] = useState<LoginMode>('phone')
  const [email, setEmail] = useState('')
  const [prefix, setPrefix] = useState('+52')
  const [phone, setPhone] = useState('')
  const [password, setPassword] = useState('')
  const [errors, setErrors] = useState<LoginErrors>({})
  const [forgot, setForgot] = useState(false)

  if (forgot) return <ForgotPasswordPage initial={{ mode, email, prefix, phone }} onDone={() => setForgot(false)} />

  async function submit() {
    const found = validateLogin({ mode, email, phone, password })
    setErrors(found)
    if (Object.keys(found).length > 0) return
    try {
      await login(buildIdentifier({ mode, email, prefix, phone }), password)
    } catch {
      /* the store keeps the error for the alert below */
    }
  }

  const fieldError = (key: keyof LoginErrors) => (errors[key] ? t(errors[key] as string) : null)
  const serverError = error ? (error.code === 'VALIDATION' ? t(loginErrorKey(error.serverMessage)) : t(error.isConnectivity ? 'errors:network' : 'loginFailed')) : null

  return (
    <AuthShell title={t('signIn')} subtitle={t('enterCredentials')} home={!onBack} below={onBack ? <TextLink label={`‹ ${t('common:back')}`} onPress={onBack} /> : undefined}>
      {reason === 'expired' ? <Alert kind="warning" message={t('errors:sessionExpired')} /> : null}
      <SegmentedControl
        options={[
          { value: 'phone', label: t('loginWithPhone'), icon: Smartphone },
          { value: 'email', label: t('loginWithEmail'), icon: Mail }
        ]}
        value={mode}
        onChange={(next) => {
          clearError()
          setErrors({})
          setMode(next)
        }}
      />
      {mode === 'email' ? (
        <TextField label={t('emailAddress')} icon={Mail} placeholder={t('emailPlaceholder')} value={email} onChangeText={setEmail} keyboardType="email-address" autoCapitalize="none" autoCorrect={false} autoComplete="email" textContentType="emailAddress" error={fieldError('identifier')} />
      ) : (
        <PhoneInput
          label={t('phonePlaceholder')}
          prefix={prefix}
          number={phone}
          locale={i18n.language}
          pickerTitle={t('chooseCountry')}
          onPrefixChange={(value) => {
            setPrefix(value)
            // Like the web: the country picks the language until the person chooses one.
            const lang = languageForPrefix(value)
            if (lang) void setChoice(lang)
          }}
          onNumberChange={setPhone}
          error={fieldError('identifier')}
        />
      )}
      <TextField
        label={t('password')}
        labelAside={<TextLink label={t('forgotPassword')} onPress={() => { clearError(); setForgot(true) }} />}
        placeholder="••••••••"
        value={password}
        onChangeText={setPassword}
        secret
        showLabel={t('showPassword')}
        hideLabel={t('hidePassword')}
        autoComplete="current-password"
        textContentType="password"
        returnKeyType="go"
        onSubmitEditing={() => void submit()}
        error={fieldError('password')}
      />
      {serverError ? <Alert message={serverError} /> : null}
      <Button label={busy ? t('signingIn') : t('signInButton')} iconRight={busy ? undefined : ArrowRight} onPress={() => void submit()} loading={busy} />
    </AuthShell>
  )
}
