import { useState } from 'react'
import { useTranslation } from 'react-i18next'
import { serverText } from '@/i18n/serverText'
import { toAppError, userMessageKey, type AppError } from '@/shared/api/errors'
import { Button } from '@/shared/ui/Button'
import { SheetModal } from '@/shared/ui/SheetModal'
import { Text } from '@/shared/ui/Text'
import { TextField } from '@/shared/ui/TextField'
import { orderService } from '../services/orderService'
import type { Order } from '../schemas'

/** Cancel an order with an optional reason (final: it leaves the sales). */
export function CancelOrderSheet({ order, onClose, onCanceled }: { order: Order | null; onClose: () => void; onCanceled: () => void }) {
  const { t } = useTranslation('orders')
  return (
    <SheetModal visible={order !== null} title={t('cancelModal.title')} onClose={onClose}>
      {order ? <CancelForm key={order.id} order={order} onClose={onClose} onCanceled={onCanceled} /> : null}
    </SheetModal>
  )
}

function CancelForm({ order, onClose, onCanceled }: { order: Order; onClose: () => void; onCanceled: () => void }) {
  const { t } = useTranslation('orders')
  const [reason, setReason] = useState('')
  const [busy, setBusy] = useState(false)
  const [failure, setFailure] = useState<AppError | null>(null)

  async function confirm() {
    setBusy(true)
    setFailure(null)
    try {
      await orderService.cancel(order.id, reason.trim() || null)
      onCanceled()
    } catch (err) {
      setFailure(toAppError(err))
    } finally {
      setBusy(false)
    }
  }

  return (
    <>
      <Text tone="secondary">{t('cancelModal.subtitle')}</Text>
      <TextField label={t('cancelModal.reasonLabel')} placeholder={t('cancelModal.reasonPlaceholder')} value={reason} onChangeText={setReason} multiline />
      {failure ? (
        <Text variant="caption" tone="error">
          {serverText(failure.serverMessage) ?? t(userMessageKey(failure))}
        </Text>
      ) : null}
      <Button variant="danger" label={t('cancelModal.confirm')} onPress={() => void confirm()} loading={busy} />
      <Button variant="ghost" label={t('cancel')} onPress={onClose} disabled={busy} />
    </>
  )
}
