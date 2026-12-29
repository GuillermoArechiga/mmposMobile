import { Pressable, StyleSheet, View } from 'react-native'
import { ArrowRight, Boxes, CircleCheck, Plus, Search, ShoppingCart, X, type LucideIcon } from 'lucide-react-native'
import { useFormatters } from '@/shared/hooks/useFormatters'
import { useWindowClass } from '@/shared/layout/useWindowClass'
import { withOpacity } from '@/shared/theme/color'
import { theme } from '@/shared/theme/theme'
import { Alert } from '@/shared/ui/Alert'
import { Badge } from '@/shared/ui/Badge'
import { Button } from '@/shared/ui/Button'
import { DateField, todayDay } from '@/shared/ui/DateField'
import { QueryBoundary } from '@/shared/ui/QueryBoundary'
import { ListSkeleton } from '@/shared/ui/Skeleton'
import { Text } from '@/shared/ui/Text'
import { TextField } from '@/shared/ui/TextField'
import { TextLink } from '@/shared/ui/TextLink'
import { entryTitle, resultingQty, validLines, type RestockEntry, type RestockLine } from '../domain/restock'
import { useInventoryText } from '../hooks/useInventoryText'
import { useRestock, type Restock, type StockCount } from '../hooks/useRestock'
import { inventoryService } from '../services/inventoryService'
import { mainInventoryService } from '../services/mainInventoryService'
import { stockText } from './stockText'
import { UnitToggle } from './UnitToggle'

const RESTOCK = { search: mainInventoryService.search, save: inventoryService.batchRestock }
const RECEIVE = {
  search: mainInventoryService.search,
  save: async ({ items, reason }: { items: { itemId: string; variationId: string | null; quantity: number }[]; reason: string | null }) =>
    (await mainInventoryService.receive(items.map(({ itemId, variationId, quantity }) => ({ itemId, variationId, quantity })), reason)).length
}

type Props = { stock: readonly StockCount[]; locationId: string | null; /** Goods registered at the till by a cashier: no costs, no dates. */ receiveOnly?: boolean; onDone: () => void }

/** The desktop's RestockPage: products to find on the left, the delivery on the right (one above the other on a phone). */
export function DesktopRestock({ stock, locationId, receiveOnly = false, onDone }: Props) {
  const { t } = useInventoryText()
  const { isCompact } = useWindowClass()
  const restock = useRestock({ stock, locationId, source: receiveOnly ? RECEIVE : RESTOCK, clearOnAdd: true, onDone })
  if (!locationId) return <Alert kind="warning" message={t('noLocation')} />
  return (
    <View style={isCompact ? styles.stacked : styles.beside}>
      <View style={[styles.panel, isCompact ? null : styles.finder]}>
        <Finder restock={restock} />
      </View>
      <View style={[styles.panel, isCompact ? null : styles.flex]}>
        <Delivery restock={restock} receiveOnly={receiveOnly} />
      </View>
    </View>
  )
}

function Finder({ restock }: { restock: Restock }) {
  const { t } = useInventoryText()
  const { query, setQuery, searching, search, notice, scan } = restock
  return (
    <>
      <View style={styles.head}>
        <View style={styles.flex}>
          <Text weight="semibold">{t('restockFindHeading')}</Text>
          <Text variant="caption" tone="muted">
            {t('restockSubtitle')}
          </Text>
        </View>
      </View>
      <View style={styles.section}>
        <TextField
          icon={Search}
          placeholder={t('restockSearchPlaceholder')}
          value={query}
          onChangeText={setQuery}
          onClear={() => setQuery('')}
          clearLabel={t('quickClearSearch')}
          onScan={(code) => void scan(code)}
          // A barcode reader types the code and presses Enter; the next code is read without touching the screen.
          onSubmitEditing={() => void scan(query)}
          submitBehavior="submit"
          autoCapitalize="none"
          autoCorrect={false}
          returnKeyType="search"
        />
        {notice ? <Alert kind="warning" message={notice} /> : null}
      </View>
      {searching ? (
        <View style={styles.results}>
          <QueryBoundary state={search} skeleton={<ListSkeleton rows={3} />} onRetry={() => void search.refetch()} isEmpty={(entries) => entries.length === 0} emptyMessage={t('restockNoResults')}>
            {(entries) => entries.map((entry) => <Result key={entry.key} entry={entry} restock={restock} />)}
          </QueryBoundary>
        </View>
      ) : (
        <Hint icon={Search} text={t('restockSearchHint')} />
      )}
    </>
  )
}

function Result({ entry, restock }: { entry: RestockEntry; restock: Restock }) {
  const format = useFormatters()
  const added = restock.isAdded(entry)
  const current = restock.currentOf(entry)
  const Icon = added ? CircleCheck : Plus
  return (
    <Pressable onPress={() => restock.add(entry)} accessibilityRole="button" accessibilityState={{ selected: added }} style={({ pressed }) => [styles.result, added ? styles.added : null, pressed ? styles.pressed : null]}>
      <View style={styles.plus}>
        <Icon size={15} color={theme.color.primary} />
      </View>
      <View style={styles.flex}>
        <Text variant="caption" weight="medium" tone={added ? 'primary' : 'default'} numberOfLines={2}>
          {entryTitle(entry)}
        </Text>
        {entry.categoryName ? (
          <Text variant="label" numberOfLines={1}>
            {entry.categoryName}
          </Text>
        ) : null}
      </View>
      {current !== null ? <Text variant="label">{stockText(format.number, current, entry.soldByWeight)}</Text> : null}
    </Pressable>
  )
}

function Delivery({ restock, receiveOnly }: { restock: Restock; receiveOnly: boolean }) {
  const { t } = useInventoryText()
  const { lines, pending, note, setNote, busy, locked, message, error, confirm, clear } = restock
  const closed = busy || locked
  return (
    <>
      <View style={styles.head}>
        <ShoppingCart size={16} color={theme.color.textMuted} />
        <Text weight="semibold">{t('restockPendingTitle')}</Text>
        {lines.length > 0 ? <Badge label={String(lines.length)} /> : null}
        <View style={styles.flex} />
        {lines.length > 0 && !busy ? <TextLink label={t('restockClearAll')} onPress={clear} /> : null}
      </View>
      {lines.length === 0 ? (
        <Hint icon={Boxes} text={t('restockEmptyState')} />
      ) : (
        <View style={[styles.section, closed ? styles.closed : null]} pointerEvents={closed ? 'none' : 'auto'}>
          {lines.map((line) => (
            <Line key={line.lineId} line={line} restock={restock} receiveOnly={receiveOnly} />
          ))}
        </View>
      )}
      <View style={styles.foot}>
        {error ? <Alert message={error} /> : null}
        {locked && !busy ? <Alert kind="warning" message={t('restockStockSaved')} /> : null}
        {message ? <Alert kind="success" message={message} /> : null}
        <View style={styles.confirm}>
          <View style={styles.note}>
            <TextField placeholder={t('restockNotePlaceholder')} value={note} onChangeText={setNote} editable={!closed} />
          </View>
          <Button block={false} icon={ShoppingCart} label={busy ? t('restockProcessing') : pending > 0 ? t('restockConfirmCount', { count: pending }) : t('restockConfirm')} onPress={() => void confirm()} loading={busy} disabled={pending === 0} />
        </View>
      </View>
    </>
  )
}

/** The desktop's LineCard: now → to add → after, then the new cost and the date. */
function Line({ line, restock, receiveOnly }: { line: RestockLine; restock: Restock; receiveOnly: boolean }) {
  const { t } = useInventoryText()
  const format = useFormatters()
  const after = resultingQty(line)
  const ready = validLines([line]).length > 0
  const out = line.currentQty !== null && line.currentQty <= 0
  return (
    <View style={[styles.line, ready ? styles.ready : null]}>
      <View style={styles.lineHead}>
        <View style={styles.flex}>
          <Text weight="semibold" numberOfLines={2}>
            {entryTitle(line)}
          </Text>
          <View style={styles.meta}>
            {line.categoryName ? <Text variant="label">{line.categoryName}</Text> : null}
            {line.currentQty === null ? (
              <Text variant="label" style={styles.warning}>
                {t('restockNotTracked')}
              </Text>
            ) : null}
          </View>
        </View>
        <Pressable onPress={() => restock.remove(line.lineId)} hitSlop={12} accessibilityRole="button" accessibilityLabel={t('restockRemove')}>
          <X size={18} color={theme.color.textMuted} />
        </Pressable>
      </View>
      <View style={styles.flow}>
        <Amount label={t('restockLabelCurrent')} value={line.currentQty === null ? '—' : stockText(format.number, line.currentQty, line.soldByWeight)} color={out ? theme.color.error : theme.color.textSecondary} />
        <View style={styles.arrow}>
          <ArrowRight size={16} color={theme.color.textFaint} />
        </View>
        <View style={styles.input}>
          <TextField label={t('restockColumnAdd')} value={line.qty} onChangeText={(qty) => restock.patch(line.lineId, { qty })} keyboardType="decimal-pad" placeholder="0" />
        </View>
        {line.soldByWeight ? <UnitToggle unit={line.qtyUnit} onChange={(unit) => restock.changeUnit(line, unit)} /> : null}
        {after !== null ? <Amount label={t('restockColumnResult')} value={stockText(format.number, after, line.soldByWeight)} color={theme.color.success} /> : null}
        {receiveOnly ? null : (
          <>
            <View style={styles.input}>
              <TextField label={t('restockColumnCost')} value={line.cost} onChangeText={(cost) => restock.patch(line.lineId, { cost })} keyboardType="decimal-pad" placeholder="—" />
            </View>
            <DateField label={t('restockColumnDate')} value={line.date} maxDay={todayDay()} closeLabel={t('save')} onChange={(date) => restock.patch(line.lineId, { date })} />
          </>
        )}
      </View>
    </View>
  )
}

function Amount({ label, value, color }: { label: string; value: string; color: string }) {
  return (
    <View style={styles.amount}>
      <Text variant="caption" weight="medium">
        {label}
      </Text>
      <View style={styles.value}>
        <Text variant="money" style={{ color }}>
          {value}
        </Text>
      </View>
    </View>
  )
}

function Hint({ icon: Icon, text }: { icon: LucideIcon; text: string }) {
  return (
    <View style={styles.hint}>
      <Icon size={36} strokeWidth={1.2} color={theme.color.textFaint} />
      <Text variant="caption" tone="muted" style={styles.hintText}>
        {text}
      </Text>
    </View>
  )
}

const styles = StyleSheet.create({
  flex: { flex: 1, minWidth: 0 },
  stacked: { gap: theme.space.lg },
  beside: { flexDirection: 'row', alignItems: 'stretch', gap: theme.space.lg, minHeight: 520 },
  panel: { borderRadius: theme.radius.card, borderWidth: theme.borderWidth, borderColor: theme.color.border, backgroundColor: theme.color.surface, overflow: 'hidden' },
  finder: { width: 300 },
  head: { minHeight: 56, flexDirection: 'row', alignItems: 'center', gap: theme.space.sm, paddingHorizontal: theme.space.lg, paddingVertical: theme.space.md, borderBottomWidth: theme.borderWidth, borderBottomColor: theme.color.border },
  section: { gap: theme.space.md, padding: theme.space.md },
  results: { gap: theme.space.xs, paddingHorizontal: theme.space.sm, paddingBottom: theme.space.md },
  result: { minHeight: theme.touch.minTarget, flexDirection: 'row', alignItems: 'center', gap: theme.space.md, paddingHorizontal: theme.space.md, paddingVertical: theme.space.sm, borderRadius: theme.radius.box },
  added: { backgroundColor: theme.color.primaryTint },
  pressed: { backgroundColor: theme.color.page },
  plus: { width: 28, height: 28, borderRadius: 14, alignItems: 'center', justifyContent: 'center', backgroundColor: theme.color.primaryTint },
  closed: { opacity: 0.5 },
  hint: { flexGrow: 1, alignItems: 'center', justifyContent: 'center', gap: theme.space.md, paddingVertical: theme.space.x4, paddingHorizontal: theme.space.xl },
  hintText: { textAlign: 'center', maxWidth: 240 },
  foot: { marginTop: 'auto', gap: theme.space.md, padding: theme.space.md, borderTopWidth: theme.borderWidth, borderTopColor: theme.color.border },
  confirm: { flexDirection: 'row', flexWrap: 'wrap', alignItems: 'center', justifyContent: 'flex-end', gap: theme.space.md },
  note: { flexGrow: 1, flexBasis: 200 },
  line: { gap: theme.space.md, padding: theme.space.lg, borderRadius: theme.radius.box, borderWidth: theme.borderWidth, borderColor: theme.color.border },
  ready: { borderColor: withOpacity(theme.color.success, 0.4) },
  lineHead: { flexDirection: 'row', alignItems: 'flex-start', gap: theme.space.md },
  meta: { flexDirection: 'row', gap: theme.space.sm },
  warning: { color: theme.color.warning },
  flow: { flexDirection: 'row', flexWrap: 'wrap', alignItems: 'flex-end', gap: theme.space.md },
  input: { width: 110 },
  arrow: { height: theme.touch.minTarget, justifyContent: 'center' },
  amount: { minWidth: 48, gap: theme.space.sm },
  value: { height: theme.touch.minTarget, justifyContent: 'center' }
})
