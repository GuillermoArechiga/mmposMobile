import { useState } from 'react'
import { Pressable, StyleSheet, View } from 'react-native'
import { Ban } from 'lucide-react-native'
import { useTranslation } from 'react-i18next'
import { serverText } from '@/i18n/serverText'
import { toAppError, userMessageKey } from '@/shared/api/errors'
import { useFormatters } from '@/shared/hooks/useFormatters'
import { staffMay } from '@/shared/lan/staffPermissions'
import { useStaffSession } from '@/shared/lan/staffSession'
import { theme } from '@/shared/theme/theme'
import { EmptyNote } from '@/shared/ui/EmptyNote'
import { IconButton } from '@/shared/ui/IconButton'
import { SheetModal } from '@/shared/ui/SheetModal'
import { Text } from '@/shared/ui/Text'
import { orderNumber } from '../domain/orderRules'
import type { ActiveOrder } from '../schemas'
import { posService } from '../services/posService'
import { CancelForm } from './OrderSheets'

type Props = { visible: boolean; orders: ActiveOrder[]; onClose: () => void; onOpen: (order: ActiveOrder) => void; onChanged: () => unknown }

/** Every table on hold, whatever its area: open it, or cancel it from here (the desktop's "Pending orders"). */
export function PendingOrders({ visible, orders, onClose, onOpen, onChanged }: Props) {
  const { t } = useTranslation('pos')
  const format = useFormatters()
  const mayCancel = staffMay(
    useStaffSession((s) => s.user),
    'cancelOrder'
  )
  const [canceling, setCanceling] = useState<ActiveOrder | null>(null)
  const [busy, setBusy] = useState(false)
  const [failure, setFailure] = useState<string | null>(null)
  const back = () => {
    setCanceling(null)
    setFailure(null)
  }
  const cancel = async (order: ActiveOrder, reason: string) => {
    setBusy(true)
    setFailure(null)
    try {
      await posService.setStatus(order.id, 'CANCELED', reason)
      await onChanged()
      back()
    } catch (err) {
      const error = toAppError(err)
      setFailure(serverText(error.serverMessage) ?? t(userMessageKey(error)))
    } finally {
      setBusy(false)
    }
  }
  const close = () => {
    back()
    onClose()
  }

  return (
    <SheetModal visible={visible} title={t(canceling ? 'cancel.title' : 'tables.pending')} onClose={close} onBack={canceling ? back : undefined}>
      {canceling ? (
        <CancelForm
          order={{ number: orderNumber(canceling), tableName: canceling.tableName, itemCount: canceling.itemCount, total: canceling.total }}
          failure={failure}
          busy={busy}
          onClose={back}
          onConfirm={(reason) => void cancel(canceling, reason)}
        />
      ) : orders.length === 0 ? (
        <EmptyNote>{t('tables.noPending')}</EmptyNote>
      ) : (
        orders.map((order) => (
          <View key={order.id} style={styles.row}>
            <Pressable onPress={() => onOpen(order)} accessibilityRole="button" style={({ pressed }) => [styles.order, pressed ? styles.pressed : null]}>
              <View style={styles.fill}>
                <Text weight="semibold" numberOfLines={1}>
                  {order.tableName ?? '—'}
                </Text>
                <Text variant="caption" tone="muted">
                  {t('ticket.items', { count: order.itemCount })}
                </Text>
              </View>
              <Text variant="money">{format.money(order.total)}</Text>
            </Pressable>
            {mayCancel ? <IconButton icon={Ban} tone="error" label={`${t('actions.cancel')}, ${order.tableName ?? ''}`} onPress={() => setCanceling(order)} /> : null}
          </View>
        ))
      )}
    </SheetModal>
  )
}

const styles = StyleSheet.create({
  fill: { flex: 1, minWidth: 0 },
  row: { flexDirection: 'row', alignItems: 'center', gap: theme.space.md },
  order: {
    flex: 1,
    minHeight: 60,
    flexDirection: 'row',
    alignItems: 'center',
    gap: theme.space.md,
    paddingHorizontal: theme.space.md,
    paddingVertical: theme.space.sm,
    borderRadius: theme.radius.box,
    borderWidth: theme.borderWidth,
    borderColor: theme.color.border
  },
  pressed: { borderColor: theme.color.warning, backgroundColor: theme.color.warningTint }
})
