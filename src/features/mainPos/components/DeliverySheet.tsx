import { useEffect, useState } from 'react'
import { StyleSheet, View } from 'react-native'
import { Check, Link2, X } from 'lucide-react-native'
import { useTranslation } from 'react-i18next'
import { serverText } from '@/i18n/serverText'
import { toAppError, userMessageKey } from '@/shared/api/errors'
import { useFormatters } from '@/shared/hooks/useFormatters'
import { theme } from '@/shared/theme/theme'
import { Button } from '@/shared/ui/Button'
import { Card } from '@/shared/ui/Card'
import { SheetModal } from '@/shared/ui/SheetModal'
import { Text } from '@/shared/ui/Text'
import { TextField } from '@/shared/ui/TextField'
import { posService } from '@/features/pos/services/posService'
import type { MenuItem } from '@/features/pos/schemas'
import { isWaitingForAnswer } from '../domain/deliveryAlarm'
import type { DeliveryOrders } from '../hooks/useDeliveryOrders'
import type { DeliveryOrder, UnlinkedItem } from '../schemas'
import { deliveryService } from '../services/deliveryService'

const REASONS = ['CANNOT_PREPARE', 'CLOSED'] as const
const RESULTS = 8

/** Every open delivery order: answer it, and say which product each unknown one is (the desktop's modal). */
export function DeliverySheet({ visible, onClose, onOpenPos, delivery }: { visible: boolean; onClose: () => void; /** For who may sell. */ onOpenPos?: () => void; delivery: DeliveryOrders }) {
  const { t } = useTranslation('deliveryPlatform')
  const [unlinked, setUnlinked] = useState<UnlinkedItem[]>([])
  const [round, setRound] = useState(0)

  useEffect(() => {
    if (!visible) return
    // Offline the orders are still readable; only linking is unavailable.
    void deliveryService.unlinked().then(setUnlinked).catch(() => {})
  }, [visible, round, delivery.orders.length])

  return (
    <SheetModal visible={visible} title={t('orders.title')} onClose={onClose}>
      {delivery.orders.length === 0 ? <Text tone="muted">{t('orders.none')}</Text> : null}
      {delivery.orders.map((order) => (
        <OrderCard
          key={order.id}
          order={order}
          unlinked={unlinked}
          onChanged={async () => {
            await delivery.refresh()
            setRound((n) => n + 1)
          }}
        />
      ))}
      {delivery.orders.length ? (
        <>
          <Text variant="caption" tone="muted">
            {t('orders.nextStep')}
          </Text>
          {onOpenPos ? <Button label={t('orders.openPos')} onPress={onOpenPos} /> : null}
        </>
      ) : null}
      <Text variant="caption" tone="muted">
        {t('orders.keepOpen')}
      </Text>
    </SheetModal>
  )
}

function OrderCard({ order, unlinked, onChanged }: { order: DeliveryOrder; unlinked: UnlinkedItem[]; onChanged: () => Promise<void> }) {
  const { t } = useTranslation('deliveryPlatform')
  const format = useFormatters()
  const [linking, setLinking] = useState<string | null>(null)
  const [rejecting, setRejecting] = useState(false)
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const waiting = isWaitingForAnswer(order)

  const run = async (action: () => Promise<void>) => {
    setBusy(true)
    setError(null)
    try {
      await action()
      await onChanged()
      setLinking(null)
      setRejecting(false)
    } catch (err) {
      const failure = toAppError(err)
      setError(serverText(failure.serverMessage) ?? failure.serverMessage ?? t(userMessageKey(failure)))
    } finally {
      setBusy(false)
    }
  }

  return (
    <Card>
      <View style={styles.row}>
        <View style={styles.grow}>
          <Text weight="semibold">
            {order.deliveryPlatform} #{order.externalOrderId}
          </Text>
          <Text variant="caption" tone={waiting ? 'primary' : 'muted'}>
            {t(waiting ? 'orders.waiting' : 'orders.accepted')}
          </Text>
        </View>
        <Text variant="heading">{format.money(order.total)}</Text>
      </View>

      {order.items
        .filter((item) => item.isActive)
        .map((item) => {
          const pending = unlinked.find((entry) => entry.itemId === item.itemId)
          return (
            <View key={item.id} style={styles.item}>
              <Text>
                {format.number(item.quantity)} × {item.name}
                {item.variationName ? ` · ${item.variationName}` : ''}
              </Text>
              {item.notes ? (
                <Text variant="caption" tone="secondary">
                  {item.notes}
                </Text>
              ) : null}
              {pending ? (
                <Button variant="outline" size="sm" icon={Link2} label={t('orders.notLinked')} onPress={() => setLinking(linking === pending.id ? null : pending.id)} />
              ) : null}
              {pending && linking === pending.id ? (
                <ProductSearch disabled={busy} onPick={(itemId, variationId) => void run(() => deliveryService.link({ id: pending.id, itemId, variationId }))} />
              ) : null}
            </View>
          )
        })}

      {error ? <Text tone="error">{error}</Text> : null}

      {waiting && !rejecting ? (
        <View style={styles.row}>
          <View style={styles.grow}>
            <Button variant="dangerSoft" icon={X} label={t('orders.reject')} disabled={busy} onPress={() => setRejecting(true)} />
          </View>
          <View style={styles.grow}>
            <Button icon={Check} label={t('orders.accept')} loading={busy} onPress={() => void run(() => deliveryService.accept(order.id))} />
          </View>
        </View>
      ) : null}
      {waiting && rejecting ? (
        <View style={styles.item}>
          <Text weight="semibold">{t('orders.rejectWhy')}</Text>
          {REASONS.map((reason) => (
            <Button key={reason} variant="outline" label={t(`orders.rejectReason.${reason}`)} disabled={busy} onPress={() => void run(() => deliveryService.reject(order.id, reason))} />
          ))}
          <Button variant="ghost" label={t('orders.back')} disabled={busy} onPress={() => setRejecting(false)} />
        </View>
      ) : null}
    </Card>
  )
}

/** Which product, or size of a product, an unknown line is. */
function ProductSearch({ disabled, onPick }: { disabled: boolean; onPick: (itemId: string, variationId: string | null) => void }) {
  const { t } = useTranslation('deliveryPlatform')
  const [items, setItems] = useState<MenuItem[] | null>(null)
  const [search, setSearch] = useState('')

  useEffect(() => {
    void posService.menu().then(setItems).catch(() => setItems([]))
  }, [])

  const term = search.trim().toLowerCase()
  const found = (items ?? [])
    .flatMap((item) => {
      const sizes = item.variations.filter((v) => v.isActive)
      return sizes.length
        ? sizes.map((v) => ({ key: v.id, itemId: item.id, variationId: v.id as string | null, label: `${item.name} · ${v.name}` }))
        : [{ key: item.id, itemId: item.id, variationId: null as string | null, label: item.name }]
    })
    .filter((option) => option.label.toLowerCase().includes(term))
    .slice(0, RESULTS)

  return (
    <View style={styles.item}>
      <Text variant="caption" tone="muted">
        {t('orders.linkHint')}
      </Text>
      <TextField label={t('orders.searchProduct')} value={search} onChangeText={setSearch} />
      {items && found.length === 0 ? <Text tone="muted">{t('orders.noProducts')}</Text> : null}
      {found.map((option) => (
        <Button key={option.key} variant="ghost" label={option.label} disabled={disabled} onPress={() => onPick(option.itemId, option.variationId)} />
      ))}
    </View>
  )
}

const styles = StyleSheet.create({
  row: { flexDirection: 'row', alignItems: 'center', gap: theme.space.md },
  grow: { flex: 1, minWidth: 0 },
  item: { gap: theme.space.sm, paddingVertical: theme.space.xs }
})
