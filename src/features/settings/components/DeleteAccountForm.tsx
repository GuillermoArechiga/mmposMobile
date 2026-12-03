import { useState } from 'react'
import { Alert as NativeAlert, Linking, StyleSheet, View } from 'react-native'
import { Mail, Trash2 } from 'lucide-react-native'
import { useTranslation } from 'react-i18next'
import { toAppError } from '@/shared/api/errors'
import { supportMailUrl } from '@/shared/config/links'
import { theme } from '@/shared/theme/theme'
import { Alert } from '@/shared/ui/Alert'
import { Button } from '@/shared/ui/Button'
import { confirmAction } from '@/shared/ui/confirm'
import { Text } from '@/shared/ui/Text'
import { TextField } from '@/shared/ui/TextField'
import { useAuthStore } from '@/features/auth/store/useAuthStore'
import { deletionRefusal, type DeletionRefusal } from '../domain/accountDeletion'
import { accountService } from '../services/accountService'

/**
 * "Delete my account": says what goes and what stays, asks for the password and once more, then signs out. The only
 * admin of a business is sent to support, with the message already written.
 */
export function DeleteAccountForm() {
  const { t } = useTranslation('settings')
  const { t: tCommon } = useTranslation('common')
  const user = useAuthStore((s) => s.user)
  const logout = useAuthStore((s) => s.logout)
  const [password, setPassword] = useState('')
  const [busy, setBusy] = useState(false)
  const [refusal, setRefusal] = useState<DeletionRefusal | 'offline' | null>(null)

  async function remove() {
    setBusy(true)
    setRefusal(null)
    try {
      const code = await accountService.deleteMyAccount(password)
      if (code) {
        setRefusal(deletionRefusal(code))
        setBusy(false)
        return
      }
      NativeAlert.alert(t('delete.doneTitle'), t('delete.doneBody'))
      await logout()
    } catch (err) {
      setRefusal(toAppError(err).isConnectivity ? 'offline' : 'failed')
      setBusy(false)
    }
  }

  const askSupport = () => {
    const business = user?.business?.name ?? ''
    void Linking.openURL(supportMailUrl(t('delete.mailSubject', { business }), t('delete.mailBody', { business, email: user?.email ?? '—' })))
  }

  return (
    <View style={styles.form}>
      <Text tone="muted">{t('delete.removes')}</Text>
      <Text tone="muted">{t('delete.keeps')}</Text>
      <TextField
        label={t('delete.password')}
        value={password}
        onChangeText={(value) => {
          setPassword(value)
          setRefusal(null)
        }}
        secret
        showLabel={t('delete.showPassword')}
        hideLabel={t('delete.hidePassword')}
        autoComplete="current-password"
        textContentType="password"
      />
      {refusal === 'wrongPassword' ? <Alert message={t('delete.wrongPassword')} /> : null}
      {refusal === 'failed' ? <Alert message={t('delete.failed')} /> : null}
      {refusal === 'offline' ? <Alert message={t('errors:network')} /> : null}
      {refusal === 'lastAdmin' ? (
        <>
          <Alert kind="warning" message={t('delete.lastAdmin')} />
          <Button variant="outline" icon={Mail} label={t('delete.askSupport')} onPress={askSupport} />
        </>
      ) : null}
      <Button
        variant="danger"
        icon={Trash2}
        label={t('delete.button')}
        loading={busy}
        disabled={password.length === 0}
        onPress={() => confirmAction({ title: t('delete.confirmTitle'), body: t('delete.confirmBody'), confirmLabel: t('delete.button'), cancelLabel: tCommon('cancel'), onConfirm: remove })}
      />
    </View>
  )
}

const styles = StyleSheet.create({
  form: { gap: theme.space.lg }
})
