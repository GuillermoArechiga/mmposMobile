import { useState } from 'react'
import { StyleSheet, View } from 'react-native'
import { useTranslation } from 'react-i18next'
import { toAppError, userMessageKey } from '@/shared/api/errors'
import { theme } from '@/shared/theme/theme'
import { SheetModal } from '@/shared/ui/SheetModal'
import { Text } from '@/shared/ui/Text'
import { PinPad } from '@/features/pos/components/PinPad'
import { assignErrorKey } from '../domain/kitchen'
import type { KitchenOrder } from '../schemas'
import { kitchenService } from '../services/kitchenService'

export type TakeMode = 'assign' | 'release'

/**
 * A cook takes an order (or lets go of it) with their own PIN. The display does not know who is tapping: the main
 * checks the PIN, accepts only kitchen staff, and answers who has the order now. A refusal is explained and the pad
 * stays open to try again; on success the sheet closes and the board refreshes.
 */
export function TakeOrderSheet({ order, mode, stationId, onClose, onDone }: { order: KitchenOrder | null; mode: TakeMode; stationId: string | null; onClose: () => void; onDone: (moved: boolean) => void }) {
  const { t } = useTranslation('kitchen')
  const [busy, setBusy] = useState(false)
  const [message, setMessage] = useState<string | null>(null)
  const title = order?.tableName ?? t('order')

  async function submit(pin: string) {
    if (!order) return
    setBusy(true)
    setMessage(null)
    try {
      const act = mode === 'assign' ? kitchenService.assign : kitchenService.release
      const answer = await act({ orderId: order.id, stationId, pin })
      if (answer.ok) {
        onDone(true)
        return
      }
      setMessage(t(assignErrorKey(answer.error), { name: answer.assignedTo?.name ?? '—' }))
      // The order left the kitchen while the sheet was open: nothing to try again, show the board as it is.
      if (answer.error === 'ORDER_NOT_IN_KITCHEN') onDone(false)
    } catch (err) {
      setMessage(t(userMessageKey(toAppError(err))))
    } finally {
      setBusy(false)
    }
  }

  return (
    <SheetModal visible={order !== null} title={t(mode === 'assign' ? 'assign.takeTitle' : 'assign.releaseTitle', { order: title })} onClose={onClose}>
      <View style={styles.body}>
        <Text tone="secondary" style={styles.center}>
          {t('assign.enterPin')}
        </Text>
        <PinPad busy={busy} message={message} onSubmit={submit} onClearMessage={() => setMessage(null)} />
      </View>
    </SheetModal>
  )
}

const styles = StyleSheet.create({
  body: { gap: theme.space.lg },
  center: { textAlign: 'center' }
})
