import { useState } from 'react'
import { useTranslation } from 'react-i18next'
import { Alert } from '@/shared/ui/Alert'
import { Button } from '@/shared/ui/Button'
import { SheetModal } from '@/shared/ui/SheetModal'
import { Text } from '@/shared/ui/Text'
import { TextField } from '@/shared/ui/TextField'
import { mainEngine } from '../services/mainEngine'
import { useMainPosStore } from '../store/useMainPosStore'
import { NewPin } from '@/features/pos/components/NewPin'

/** The signed-in administrator forgot their PIN: their account's password, checked by the server, gives them a new one. */
export function ForgotPinSheet({ visible, account, onClose }: { visible: boolean; account: { id: string; name: string }; onClose: () => void }) {
  const { t } = useTranslation('mainPos')
  return (
    <SheetModal visible={visible} title={t('pins.forgot')} onClose={onClose}>
      {visible ? <ForgotPin account={account} onClose={onClose} /> : null}
    </SheetModal>
  )
}

function ForgotPin({ account, onClose }: { account: { id: string; name: string }; onClose: () => void }) {
  const { t } = useTranslation('mainPos')
  const { confirmPassword, busy } = useMainPosStore()
  const [password, setPassword] = useState('')
  const [problem, setProblem] = useState<string | null>(null)
  const [step, setStep] = useState<'password' | 'pin' | 'done'>('password')

  async function check() {
    const error = await confirmPassword(password)
    setProblem(error)
    setPassword('')
    if (!error) setStep('pin')
  }

  if (step === 'done') {
    return (
      <>
        <Alert kind="success" message={t('pins.saved', { name: account.name })} />
        <Button label={t('common:close')} onPress={onClose} />
      </>
    )
  }
  if (step === 'pin') {
    return (
      <NewPin
        onSave={async (pin) => {
          await mainEngine.resetForgottenPin(account.id, pin)
          setStep('done')
        }}
      />
    )
  }
  return (
    <>
      <Text tone="secondary">{t('pins.forgotBody', { name: account.name })}</Text>
      <TextField
        label={t('adminPassword')}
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
