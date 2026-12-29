import { useState } from 'react'
import { useTranslation } from 'react-i18next'
import { Button } from '@/shared/ui/Button'
import { Text } from '@/shared/ui/Text'
import { TextField } from '@/shared/ui/TextField'
import { TextLink } from '@/shared/ui/TextLink'
import { mainEngine } from '../services/mainEngine'
import { useMainPosStore } from '../store/useMainPosStore'
import { NewPin } from '@/features/pos/components/NewPin'

/**
 * The signed-in administrator forgot their PIN: their account's password, checked by the server, gives them a new one.
 * Only on the lock screen (`RecoverPin`). `onSaved` gets the new PIN.
 */
export function ForgotPin({ account, onForgotPassword, onSaved }: { onForgotPassword: () => void; account: { id: string; name: string }; onSaved: (pin: string) => void }) {
  const { t } = useTranslation('mainPos')
  const { confirmPassword, busy } = useMainPosStore()
  const [password, setPassword] = useState('')
  const [problem, setProblem] = useState<string | null>(null)
  const [step, setStep] = useState<'password' | 'pin'>('password')

  async function check() {
    const error = await confirmPassword(password)
    setProblem(error)
    setPassword('')
    if (!error) setStep('pin')
  }

  if (step === 'pin') {
    return (
      <NewPin
        onSave={async (pin) => {
          await mainEngine.resetForgottenPin(account.id, pin)
          onSaved(pin)
        }}
      />
    )
  }
  return (
    <>
      <Text tone="secondary">{t('pins.forgotBody', { name: account.name })}</Text>
      <TextField
        label={t('adminPassword')}
        labelAside={<TextLink label={t('auth:forgotPassword')} onPress={onForgotPassword} />}
        value={password}
        onChangeText={setPassword}
        secret
        showLabel={t('auth:showPassword')}
        hideLabel={t('auth:hidePassword')}
        autoComplete="current-password"
        textContentType="password"
        error={problem ? t(`errors.${problem}`) : null}
      />
      <Button label={t('common:confirm')} loading={busy} disabled={!password} onPress={() => void check()} />
    </>
  )
}
