import { useState } from 'react'
import { useTranslation } from 'react-i18next'
import { Button } from '@/shared/ui/Button'
import { SheetModal } from '@/shared/ui/SheetModal'
import { Text } from '@/shared/ui/Text'
import { TextField } from '@/shared/ui/TextField'
import { ErrorText } from '@/shared/ui/ErrorText'
import { useWork } from '@/shared/hooks/useWork'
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
  const { busy, failure, run } = useWork()

  async function confirm() {
    await run(async () => {
      await orderService.cancel(order.id, reason.trim() || null)
      onCanceled()
    })
  }

  return (
    <>
      <Text tone="secondary">{t('cancelModal.subtitle')}</Text>
      <TextField label={t('cancelModal.reasonLabel')} placeholder={t('cancelModal.reasonPlaceholder')} value={reason} onChangeText={setReason} multiline />
      <ErrorText error={failure} />
      <Button variant="danger" label={t('cancelModal.confirm')} onPress={() => void confirm()} loading={busy} />
      <Button variant="ghost" label={t('cancel')} onPress={onClose} disabled={busy} />
    </>
  )
}
