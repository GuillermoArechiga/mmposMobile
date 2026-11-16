import { useState } from 'react'
import { StyleSheet, View } from 'react-native'
import { useTranslation } from 'react-i18next'
import { theme } from '@/shared/theme/theme'
import { BrandMark } from '@/shared/ui/BrandMark'
import { Button } from '@/shared/ui/Button'
import { LanguageSelector } from '@/shared/ui/LanguageSelector'
import { Screen } from '@/shared/ui/Screen'
import { SegmentedControl } from '@/shared/ui/SegmentedControl'
import { SelectField } from '@/shared/ui/SelectField'
import { Text } from '@/shared/ui/Text'
import { TextField } from '@/shared/ui/TextField'
import { LANGUAGES } from '@/i18n/language'
import { useLanguageStore } from '@/i18n/languageStore'
import { buildIdentifier, languageForPrefix, loginErrorKey, validateLogin, type LoginErrors, type LoginMode } from '../domain/login'
import { PHONE_PREFIXES } from '@/shared/data/phonePrefixes'
import { useAuthStore } from '../store/useAuthStore'
import { ForgotPasswordPage } from './ForgotPasswordPage'

/** Sign in exactly like the web: phone or email, plus password. */
export function LoginPage({ onBack }: { onBack?: () => void }) {
  const { t } = useTranslation('auth')
  const login = useAuthStore((s) => s.login)
  const busy = useAuthStore((s) => s.busy)
  const error = useAuthStore((s) => s.error)
  const reason = useAuthStore((s) => s.reason)
  const clearError = useAuthStore((s) => s.clearError)
  const language = useLanguageStore((s) => s.language)
  const setChoice = useLanguageStore((s) => s.setChoice)

  const [mode, setMode] = useState<LoginMode>('phone')
  const [email, setEmail] = useState('')
  const [prefix, setPrefix] = useState('+52')
  const [phone, setPhone] = useState('')
  const [password, setPassword] = useState('')
  const [errors, setErrors] = useState<LoginErrors>({})
  const [forgot, setForgot] = useState(false)

  if (forgot) {
    return <ForgotPasswordPage initial={{ mode, email, prefix, phone }} onDone={() => setForgot(false)} />
  }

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

  return (
    <Screen>
      <View style={styles.header}>
        <View style={styles.logo}>
          <BrandMark size={28} color={theme.color.on.primary} />
        </View>
        <Text variant="title">{t('signIn')}</Text>
        <Text tone="muted">{t('enterCredentials')}</Text>
      </View>

      <LanguageSelector languages={LANGUAGES} value={language} onChange={(code) => void setChoice(code)} />

      {reason === 'expired' ? (
        <Text variant="caption" tone="error" accessibilityLiveRegion="polite">
          {t('errors:sessionExpired')}
        </Text>
      ) : null}

      <SegmentedControl
        options={[
          { value: 'phone', label: t('loginWithPhone') },
          { value: 'email', label: t('loginWithEmail') }
        ]}
        value={mode}
        onChange={(next) => {
          clearError()
          setMode(next)
        }}
      />

      {mode === 'email' ? (
        <TextField
          label={t('emailAddress')}
          placeholder={t('emailPlaceholder')}
          value={email}
          onChangeText={setEmail}
          keyboardType="email-address"
          autoCapitalize="none"
          autoCorrect={false}
          autoComplete="email"
          error={fieldError('identifier')}
        />
      ) : (
        <>
          <SelectField
            label={t('chooseCountry')}
            value={prefix}
            options={PHONE_PREFIXES.map((p) => ({ value: p.value as string, label: `${p.flag} ${p.value}` }))}
            onChange={(value) => {
              setPrefix(value)
              const lang = languageForPrefix(value)
              if (lang) void setChoice(lang)
            }}
          />
          <TextField
            label={t('phonePlaceholder')}
            value={phone}
            onChangeText={setPhone}
            keyboardType="phone-pad"
            autoComplete="tel"
            error={fieldError('identifier')}
          />
        </>
      )}

      <TextField
        label={t('password')}
        value={password}
        onChangeText={setPassword}
        secret
        autoComplete="current-password"
        error={fieldError('password')}
      />
      <Button
        variant="ghost"
        label={t('forgotPassword')}
        onPress={() => {
          clearError()
          setForgot(true)
        }}
      />

      {error ? (
        <Text tone="error" accessibilityLiveRegion="polite">
          {error.code === 'VALIDATION' ? t(loginErrorKey(error.serverMessage)) : t(error.isConnectivity ? 'errors:network' : 'loginFailed')}
        </Text>
      ) : null}

      <Button label={busy ? t('signingIn') : t('signInButton')} onPress={() => void submit()} loading={busy} />
      {onBack ? <Button variant="ghost" label={t('settings:changeMode')} onPress={onBack} /> : null}
    </Screen>
  )
}

const styles = StyleSheet.create({
  header: { gap: theme.space.sm },
  logo: {
    width: theme.touch.button,
    height: theme.touch.button,
    borderRadius: theme.radius.box,
    backgroundColor: theme.color.primary,
    alignItems: 'center',
    justifyContent: 'center',
    marginBottom: theme.space.sm
  }
})
