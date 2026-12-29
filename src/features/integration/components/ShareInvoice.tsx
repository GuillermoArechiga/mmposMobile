import { useState } from 'react'
import { Linking } from 'react-native'
import { useTranslation } from 'react-i18next'
import { ExternalLink, MessageCircle, Send } from 'lucide-react-native'
import { serverText } from '@/i18n/serverText'
import { toAppError, userMessageKey, type AppError } from '@/shared/api/errors'
import { Button } from '@/shared/ui/Button'
import { CopyField } from '@/shared/ui/CopyField'
import { Text } from '@/shared/ui/Text'
import { TextField } from '@/shared/ui/TextField'
import { toneColors } from '@/shared/ui/tone'
import { integrationService } from '../services/integrationService'
import type { Invoice } from '../schemas'

/** A finished invoice, and the ways to get it to the customer: email with the PDF and XML, or a link to download both. */
export function ShareInvoice({ invoice, email: suggested }: { invoice: Invoice; email: string }) {
  const { t } = useTranslation('facturama')
  const [email, setEmail] = useState(suggested || invoice.customer?.email || '')
  const [sentTo, setSentTo] = useState<string | null>(null)
  const [failure, setFailure] = useState<AppError | null>(null)
  const [busy, setBusy] = useState(false)
  const url = invoice.publicUrl

  async function send() {
    setBusy(true)
    setFailure(null)
    setSentTo(null)
    try {
      await integrationService.sendInvoice(invoice.id, email.trim())
      setSentTo(email.trim())
    } catch (e) {
      setFailure(toAppError(e))
    } finally {
      setBusy(false)
    }
  }

  return (
    <>
      <Text tone="secondary">{t('invoice.stamped')}</Text>
      {url ? <Button label={t('invoice.viewInvoice')} iconRight={ExternalLink} onPress={() => void Linking.openURL(url)} /> : null}
      <TextField label={t('share.email')} value={email} onChangeText={setEmail} keyboardType="email-address" autoCapitalize="none" autoCorrect={false} />
      {sentTo ? (
        <Text variant="caption" style={{ color: toneColors('success').fg }}>
          {t('share.sent', { email: sentTo })}
        </Text>
      ) : null}
      {failure ? (
        <Text variant="caption" tone="error">
          {serverText(failure.serverMessage) ?? t(userMessageKey(failure))}
        </Text>
      ) : null}
      <Button variant="outline" icon={Send} label={t('share.send')} onPress={() => void send()} loading={busy} disabled={!email.trim()} />
      {url ? (
        <>
          <Button variant="outline" icon={MessageCircle} label="WhatsApp" onPress={() => void Linking.openURL(`https://wa.me/?text=${encodeURIComponent(t('share.message', { url }))}`)} />
          <CopyField value={url} copyLabel={t('share.copy')} />
        </>
      ) : null}
    </>
  )
}
