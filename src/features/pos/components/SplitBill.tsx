import { useState } from 'react'
import { Pressable, StyleSheet, View } from 'react-native'
import { Coins, Users, Utensils, type LucideIcon } from 'lucide-react-native'
import { useTranslation } from 'react-i18next'
import { parseDecimal } from '@/shared/format/parseDecimal'
import { useFormatters } from '@/shared/hooks/useFormatters'
import { withOpacity } from '@/shared/theme/color'
import { theme } from '@/shared/theme/theme'
import { Badge } from '@/shared/ui/Badge'
import { Button } from '@/shared/ui/Button'
import { ProgressBar } from '@/shared/ui/ProgressBar'
import { Text } from '@/shared/ui/Text'
import { TextField } from '@/shared/ui/TextField'
import { evenShares, paidSoFar } from '../domain/orderRules'
import { guestTotals, SPLIT_WAYS, splitRows } from '../domain/splitBill'
import type { Order } from '../schemas'
import type { Method, Pay } from './PaymentSheet'

export type SplitMode = 'even' | 'byItem' | 'byAmount'

const MODES: readonly { mode: SplitMode; icon: LucideIcon; color: string }[] = [
  { mode: 'even', icon: Users, color: theme.color.primary },
  { mode: 'byItem', icon: Utensils, color: theme.color.secondary },
  { mode: 'byAmount', icon: Coins, color: theme.color.accent }
]

export function SplitChoice({ onChoose }: { onChoose: (mode: SplitMode) => void }) {
  const { t } = useTranslation('pos')
  return (
    <View style={styles.row}>
      {MODES.map(({ mode, icon: Icon, color }) => (
        <Pressable key={mode} onPress={() => onChoose(mode)} accessibilityRole="button" accessibilityLabel={t(`pay.${mode}`)} style={({ pressed }) => [styles.mode, pressed ? styles.pressed : null]}>
          <View style={[styles.modeIcon, { backgroundColor: withOpacity(color, 0.1) }]}>
            <Icon size={24} color={color} />
          </View>
          <Text variant="caption" weight="semibold" style={styles.center}>
            {t(`pay.${mode}`)}
          </Text>
        </Pressable>
      ))}
    </View>
  )
}

type Props = { mode: SplitMode | null; order: Order; due: number; methods: Method[]; busy: boolean; onPay: Pay }

/** One bill between several people (the desktop's SplitBillModal): each part is a payment of the same order. */
export function SplitBill({ mode, order, due, methods, busy, onPay }: Props) {
  const { t } = useTranslation('pos')
  const format = useFormatters()
  const [ways, setWays] = useState(2)
  // What each person who already paid gave, in the order they paid.
  const [shares, setShares] = useState<number[]>([])
  const [guests, setGuests] = useState(2)
  const [guestOf, setGuestOf] = useState<Record<string, number>>({})
  const [guestPaid, setGuestPaid] = useState<Record<number, number>>({})
  const [entries, setEntries] = useState<{ method: string; amount: number }[]>([])
  // Whose ways of paying are open.
  const [choosing, setChoosing] = useState<number | null>(null)

  if (mode === null) return null
  const paid = paidSoFar(order)

  if (mode === 'byAmount') {
    return (
      <>
        <Progress done={paid} total={order.total} text={`${format.money(paid)} / ${format.money(order.total)}`} />
        {entries.map((entry, i) => (
          <View key={i} style={[styles.person, styles.personRow]}>
            <Text weight="medium" style={styles.fill}>
              {t('pay.person', { number: i + 1 })}
            </Text>
            <Text variant="caption" tone="muted">
              {methods.find((m) => m.code === entry.method)?.label ?? entry.method}
            </Text>
            <Text weight="bold">{format.money(entry.amount)}</Text>
            <Badge tone="success" label={t('ticket.paid')} />
          </View>
        ))}
        <NextAmount
          due={due}
          methods={methods}
          busy={busy}
          onPay={async (method, amount) => {
            const saved = await onPay(method, amount)
            if (saved) setEntries((before) => [...before, { method, amount }])
            return saved
          }}
        />
      </>
    )
  }

  const even = mode === 'even'
  const rows = splitRows(order.items)
  const owedByGuest = guestTotals(rows, guestOf, guests, order.total)
  // The last one takes the cents left over; whoever paid gave what they gave.
  const next = evenShares(due, Math.max(1, ways - shares.length))
  const people = even
    ? Array.from({ length: ways }, (_, i) => ({ paid: i < shares.length, amount: shares[i] ?? next[i - shares.length] ?? 0 }))
    : owedByGuest.map((amount, i) => ({ paid: i in guestPaid, amount: guestPaid[i] ?? Math.min(amount, due) }))
  const paidCount = people.filter((person) => person.paid).length
  // Nobody who paid can be left out by choosing fewer people.
  const fewest = even ? shares.length + 1 : Math.max(0, ...Object.keys(guestPaid).map((i) => Number(i) + 1))

  const choose = (n: number) => {
    setChoosing(null)
    if (even) return setWays(n)
    setGuests(n)
    setGuestOf((before) => Object.fromEntries(Object.entries(before).filter(([, guest]) => guest in guestPaid)))
  }
  const pay = async (person: number, method: string, amount: number) => {
    if (!(await onPay(method, amount))) return
    setChoosing(null)
    if (even) setShares((before) => [...before, amount])
    else setGuestPaid((before) => ({ ...before, [person]: amount }))
  }

  return (
    <>
      <Progress done={paidCount} total={people.length} text={`${paidCount} / ${people.length}`} />
      <View style={styles.block}>
        <Text variant="caption" tone="secondary">
          {t('pay.splitWays')}
        </Text>
        <View style={styles.row}>
          {SPLIT_WAYS.map((n) => (
            <Pick key={n} label={String(n)} name={t('pay.ways', { count: n })} selected={n === people.length} disabled={busy || n < fewest} onPress={() => choose(n)} />
          ))}
        </View>
      </View>

      {even ? null : (
        <View style={styles.block}>
          <Text variant="caption" tone="secondary">
            {t('pay.whoPays')}
          </Text>
          {rows.map((row) => {
            const owner = guestOf[row.key]
            const settled = owner !== undefined && owner in guestPaid
            return (
              <View key={row.key} style={styles.item}>
                <View style={styles.personRow}>
                  <Text weight="medium" numberOfLines={2} style={styles.fill}>
                    {row.name}
                  </Text>
                  <Text variant="caption" tone="muted">
                    {row.weight === null ? format.money(row.amount) : `${row.weight.toFixed(3)} kg · ${format.money(row.amount)}`}
                  </Text>
                </View>
                <View style={styles.row}>
                  {people.map((person, i) => (
                    <Pick
                      key={i}
                      label={String(i + 1)}
                      name={`${row.name}, ${t('pay.guest', { number: i + 1 })}`}
                      selected={owner === i}
                      disabled={busy || settled || person.paid}
                      // Again on the same person leaves it with nobody.
                      onPress={() => setGuestOf(({ [row.key]: before, ...others }) => (before === i ? others : { ...others, [row.key]: i }))}
                    />
                  ))}
                </View>
              </View>
            )
          })}
        </View>
      )}

      {people.map((person, i) => (
        <View key={i} style={styles.person}>
          <View style={styles.personRow}>
            <Text weight="medium" style={styles.fill}>
              {t(even ? 'pay.person' : 'pay.guest', { number: i + 1 })}
            </Text>
            <Text weight="bold">{format.money(person.amount)}</Text>
            {person.paid ? (
              <Badge tone="success" label={t('ticket.paid')} />
            ) : (
              <Button block={false} label={t('actions.pay')} disabled={busy || person.amount <= 0} onPress={() => setChoosing(choosing === i ? null : i)} />
            )}
          </View>
          {choosing === i && !person.paid ? <MethodRow methods={methods} disabled={busy} onPick={(method) => void pay(i, method, person.amount)} /> : null}
        </View>
      ))}
    </>
  )
}

function NextAmount({ due, methods, busy, onPay }: { due: number; methods: Method[]; busy: boolean; onPay: Pay }) {
  const { t } = useTranslation('pos')
  const format = useFormatters()
  const [text, setText] = useState('')
  const typed = parseDecimal(text) ?? 0
  const amount = Math.min(Math.round(typed * 100) / 100, due)
  return (
    <View style={styles.person}>
      <TextField big prefix={format.moneySymbol} label={t('pay.amount')} value={text} onChangeText={setText} keyboardType="decimal-pad" placeholder="0.00" autoFocus editable={!busy} />
      <Button variant="outline" label={`${t('pay.fill')}: ${format.money(due)}`} disabled={busy} onPress={() => setText(due.toFixed(2))} />
      {typed > due ? (
        <Text variant="caption" tone="muted" style={styles.center}>
          {t('pay.capped', { amount: format.money(due) })}
        </Text>
      ) : null}
      <MethodRow
        methods={methods}
        disabled={busy || amount <= 0}
        onPick={(method) =>
          void onPay(method, amount).then((saved) => {
            if (saved) setText('')
          })
        }
      />
    </View>
  )
}

function MethodRow({ methods, disabled, onPick }: { methods: Method[]; disabled: boolean; onPick: (method: string) => void }) {
  return (
    <View style={styles.methods}>
      {methods.map(({ code, label }) => (
        <View key={code} style={styles.method}>
          <Button variant="outline" label={label} disabled={disabled} onPress={() => onPick(code)} />
        </View>
      ))}
    </View>
  )
}

function Progress({ done, total, text }: { done: number; total: number; text: string }) {
  const { t } = useTranslation('pos')
  return (
    <View style={styles.block}>
      <View style={styles.personRow}>
        <Text variant="caption" tone="muted" style={styles.fill}>
          {t('ticket.paid')}
        </Text>
        <Text variant="caption" weight="medium" tone="muted">
          {text}
        </Text>
      </View>
      <View style={styles.row}>
        <ProgressBar value={total > 0 ? (100 * done) / total : 0} />
      </View>
    </View>
  )
}

/** A number to tap: how many people, or which one. */
function Pick({ label, name, selected, disabled, onPress }: { label: string; name: string; selected: boolean; disabled: boolean; onPress: () => void }) {
  return (
    <Pressable
      onPress={onPress}
      disabled={disabled}
      accessibilityRole="radio"
      accessibilityLabel={name}
      accessibilityState={{ selected, disabled }}
      style={({ pressed }) => [styles.pick, selected ? styles.pickOn : null, pressed ? styles.pressed : null, disabled && !selected ? styles.disabled : null]}
    >
      <Text weight="semibold" style={selected ? styles.pickOnText : null}>
        {label}
      </Text>
    </Pressable>
  )
}

const styles = StyleSheet.create({
  fill: { flex: 1, minWidth: 0 },
  center: { textAlign: 'center' },
  row: { flexDirection: 'row', gap: theme.space.sm },
  block: { gap: theme.space.sm },
  mode: {
    flex: 1,
    alignItems: 'center',
    gap: theme.space.md,
    paddingVertical: theme.space.lg,
    paddingHorizontal: theme.space.sm,
    borderRadius: theme.radius.hero,
    borderWidth: theme.borderWidth,
    borderColor: theme.color.border,
    backgroundColor: theme.color.page
  },
  modeIcon: { width: 48, height: 48, borderRadius: 24, alignItems: 'center', justifyContent: 'center' },
  person: { gap: theme.space.md, padding: theme.space.md, borderRadius: theme.radius.box, borderWidth: theme.borderWidth, borderColor: theme.color.border },
  personRow: { flexDirection: 'row', alignItems: 'center', gap: theme.space.md },
  item: { gap: theme.space.sm, padding: theme.space.md, borderRadius: theme.radius.box, backgroundColor: theme.color.page },
  methods: { flexDirection: 'row', flexWrap: 'wrap', gap: theme.space.sm },
  method: { flexGrow: 1, flexBasis: '30%' },
  pick: { flex: 1, minHeight: theme.touch.minTarget, alignItems: 'center', justifyContent: 'center', borderRadius: theme.radius.field, borderWidth: theme.borderWidth, borderColor: withOpacity(theme.color.text, 0.2) },
  pickOn: { backgroundColor: theme.color.primary, borderColor: theme.color.primary },
  pickOnText: { color: theme.color.on.primary },
  pressed: { borderColor: theme.color.primary },
  disabled: { opacity: theme.opacity.disabled }
})
