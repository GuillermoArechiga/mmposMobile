import { useRef } from 'react'
import { ScrollView, StyleSheet, View, type ScrollViewInstance } from 'react-native'
import { CheckCircle2, ShoppingBag } from 'lucide-react-native'
import { useTranslation } from 'react-i18next'
import type { Lang } from '@/shared/format/format'
import { useWindowClass } from '@/shared/layout/useWindowClass'
import { theme } from '@/shared/theme/theme'
import { BrandMark } from '@/shared/ui/BrandMark'
import { Text } from '@/shared/ui/Text'
import { customerMoney, customerStateOf, languageOf, lineQuantityText, paidShowsChange, paymentRows } from '../domain/customer'
import type { CustomerSnapshot } from '../schemas'

/**
 * The customer-facing screen (the desktop's CustomerDisplay on a phone or tablet): welcome while nothing is being
 * sold, the sale as it is built, what is due / handed over / the change while paying, and a thank-you with the change
 * once paid. Big type, read from a distance, in the customer's language (the one of the till) and the main's currency.
 */
export function CustomerScreen({ snapshot, appLang }: { snapshot: CustomerSnapshot | null; appLang: Lang }) {
  const { t } = useTranslation('display')
  const lng = languageOf(snapshot) ?? appLang
  const tt = (key: string, options?: Record<string, unknown>) => t(key, { lng, ...options })
  const money = (value: number | null | undefined) => customerMoney(value, snapshot, appLang)
  const state = customerStateOf(snapshot)
  const { split } = useWindowClass()
  const scroller = useRef<ScrollViewInstance>(null)

  const header = (
    <View style={styles.header}>
      <View style={styles.mark}>
        <BrandMark size={26} color={theme.color.on.primary} />
      </View>
      <Text variant="title" numberOfLines={1} style={styles.flex}>
        {snapshot?.businessName || 'mmPOS'}
      </Text>
    </View>
  )

  if (!snapshot || state === 'idle') {
    return (
      <View style={styles.page}>
        {header}
        <View style={styles.center}>
          <ShoppingBag size={96} strokeWidth={1.25} color={theme.color.primary} />
          <Text variant="display" style={styles.centerText}>
            {tt('customer.welcome')}
          </Text>
          <Text tone="muted" style={styles.hint}>
            {tt('customer.idleHint')}
          </Text>
        </View>
      </View>
    )
  }

  if (state === 'paid') {
    return (
      <View style={styles.page}>
        {header}
        <View style={styles.center}>
          <CheckCircle2 size={110} strokeWidth={1.5} color={theme.color.success} />
          <Text variant="display" style={styles.centerText}>
            {tt('customer.thanks')}
          </Text>
          <View style={styles.paidCard}>
            <AmountRow label={tt('customer.total')} value={money(snapshot.total)} />
            {snapshot.received !== null ? <AmountRow label={tt('customer.received')} value={money(snapshot.received)} /> : null}
            {paidShowsChange(snapshot) ? <AmountRow label={tt('customer.change')} value={money(snapshot.change)} strong /> : null}
          </View>
        </View>
      </View>
    )
  }

  // cart or paying: the lines, and the totals (beside them on a tablet, below them on a phone)
  const lines = (
    <ScrollView
      ref={scroller}
      style={styles.flex}
      contentContainerStyle={styles.lines}
      showsVerticalScrollIndicator={false}
      onContentSizeChange={() => scroller.current?.scrollToEnd({ animated: true })}
    >
      {snapshot.lines.map((line) => (
        <View key={line.id} style={styles.line}>
          <View style={styles.flex}>
            <Text weight="semibold" style={styles.lineName} numberOfLines={2}>
              {line.name}
              {line.variationName ? <Text tone="muted"> · {line.variationName}</Text> : null}
            </Text>
            <Text tone="muted" style={styles.lineQty}>
              {lineQuantityText(line)}
            </Text>
          </View>
          <Text weight="bold" style={styles.lineTotal}>
            {money(line.total)}
          </Text>
        </View>
      ))}
    </ScrollView>
  )
  const rows = state === 'paying' ? paymentRows(snapshot) : []
  const totals = (
    <View style={[styles.totals, split ? styles.totalsSide : null]}>
      <AmountRow label={tt('customer.subtotal')} value={money(snapshot.subtotal)} />
      {snapshot.discount > 0 ? <AmountRow label={tt('customer.discount')} value={`− ${money(snapshot.discount)}`} /> : null}
      {snapshot.tax > 0 ? <AmountRow label={tt('customer.tax')} value={money(snapshot.tax)} /> : null}
      <View style={styles.rule} />
      <AmountRow label={tt('customer.total')} value={money(snapshot.total)} strong />
      {rows.length > 0 ? (
        <View style={styles.payBox}>
          {rows.map((row) => (
            <AmountRow key={row.key} label={tt(`customer.${row.key}`)} value={money(row.value)} strong={row.strong} />
          ))}
        </View>
      ) : null}
    </View>
  )

  return (
    <View style={styles.page}>
      {header}
      {split ? (
        <View style={styles.split}>
          {lines}
          <View style={styles.side}>{totals}</View>
        </View>
      ) : (
        <>
          {lines}
          {totals}
        </>
      )}
    </View>
  )
}

function AmountRow({ label, value, strong = false }: { label: string; value: string; strong?: boolean }) {
  return (
    <View style={styles.amountRow}>
      <Text tone={strong ? 'default' : 'secondary'} style={strong ? styles.amountStrong : styles.amount} numberOfLines={1}>
        {label}
      </Text>
      <Text weight={strong ? 'bold' : 'medium'} style={[strong ? styles.amountStrong : styles.amount, styles.tabular]} numberOfLines={1} adjustsFontSizeToFit>
        {value}
      </Text>
    </View>
  )
}

const styles = StyleSheet.create({
  page: { flex: 1, backgroundColor: theme.color.page },
  flex: { flex: 1, minWidth: 0 },
  header: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: theme.space.md,
    paddingLeft: theme.space.x3,
    // Room for the ⋮ menu that floats over this corner.
    paddingRight: theme.space.x3 + theme.touch.minTarget,
    paddingVertical: theme.space.lg,
    borderBottomWidth: theme.borderWidth,
    borderBottomColor: theme.color.border
  },
  mark: { width: 44, height: 44, borderRadius: theme.radius.box, alignItems: 'center', justifyContent: 'center', backgroundColor: theme.color.primary },
  center: { flex: 1, alignItems: 'center', justifyContent: 'center', gap: theme.space.xl, padding: theme.space.x3 },
  centerText: { textAlign: 'center' },
  hint: { fontSize: 20, lineHeight: 28, textAlign: 'center' },
  paidCard: {
    width: '100%',
    maxWidth: 520,
    gap: theme.space.md,
    padding: theme.space.x3,
    borderRadius: theme.radius.hero,
    backgroundColor: theme.color.surface,
    borderWidth: theme.borderWidth,
    borderColor: theme.color.border
  },
  split: { flex: 1, flexDirection: 'row' },
  side: { width: '36%', minWidth: 300, justifyContent: 'flex-end', backgroundColor: theme.color.surface, borderLeftWidth: theme.borderWidth, borderLeftColor: theme.color.border },
  lines: { paddingHorizontal: theme.space.x3, paddingVertical: theme.space.md },
  line: { flexDirection: 'row', alignItems: 'baseline', gap: theme.space.lg, paddingVertical: theme.space.lg, borderBottomWidth: theme.borderWidth, borderBottomColor: theme.color.border },
  lineName: { fontSize: 24, lineHeight: 30 },
  lineQty: { fontSize: 18, lineHeight: 24 },
  lineTotal: { fontSize: 24, lineHeight: 30, fontVariant: ['tabular-nums'] },
  totals: { gap: theme.space.md, padding: theme.space.x3, backgroundColor: theme.color.surface, borderTopWidth: theme.borderWidth, borderTopColor: theme.color.border },
  totalsSide: { borderTopWidth: 0 },
  rule: { height: theme.borderWidth, backgroundColor: theme.color.border },
  payBox: { gap: theme.space.md, marginTop: theme.space.md, padding: theme.space.lg, borderRadius: theme.radius.box, backgroundColor: theme.color.page },
  amountRow: { flexDirection: 'row', alignItems: 'baseline', justifyContent: 'space-between', gap: theme.space.lg },
  amount: { fontSize: 20, lineHeight: 28 },
  amountStrong: { fontSize: 34, lineHeight: 42 },
  tabular: { fontVariant: ['tabular-nums'] }
})
