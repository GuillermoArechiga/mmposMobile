import { useEffect, useMemo, useState, type ReactNode } from 'react'
import { Pressable, RefreshControl, ScrollView, StyleSheet, View } from 'react-native'
import { ArrowLeft, ChevronUp, ClipboardList, LayoutGrid, ShoppingBag } from 'lucide-react-native'
import { useTranslation } from 'react-i18next'
import { serverText } from '@/i18n/serverText'
import { toAppError, userMessageKey } from '@/shared/api/errors'
import { usePullRefresh } from '@/shared/hooks/usePullRefresh'
import { useFormatters } from '@/shared/hooks/useFormatters'
import { useLiveQuery } from '@/shared/hooks/useLiveQuery'
import { useNow } from '@/shared/hooks/useNow'
import { staffMay } from '@/shared/lan/staffPermissions'
import { useStaffSession } from '@/shared/lan/staffSession'
import { queryKey } from '@/shared/query/queryState'
import { useWindowClass } from '@/shared/layout/useWindowClass'
import { TICKET_WIDTH } from '@/shared/layout/windowClass'
import { theme } from '@/shared/theme/theme'
import { BarcodeScanner } from '@/shared/ui/BarcodeScanner'
import { Button } from '@/shared/ui/Button'
import { ContentColumn } from '@/shared/ui/ContentColumn'
import { EmptyNote } from '@/shared/ui/EmptyNote'
import { IconButton } from '@/shared/ui/IconButton'
import { SheetModal } from '@/shared/ui/SheetModal'
import { ResponsiveGrid } from '@/shared/ui/ResponsiveGrid'
import { CardGridSkeleton } from '@/shared/ui/Skeleton'
import { Text } from '@/shared/ui/Text'
import { useAddItem, type NewLine } from '../components/AddItemSheets'
import { MenuBrowser } from '../components/MenuBrowser'
import { PriceCheckButton } from '../components/PriceCheck'
import { ScanReady } from '../components/ScanReady'
import { useFlash, type Flash } from '../components/Flash'
import { OrderPanel } from '../components/OrderPanel'
import { PendingOrders } from '../components/PendingOrders'
import { ToolButton } from '../components/PosToolbar'
import { AreaChips, StatusLine, StatusTiles, TableCard } from '../components/TableCards'
import { areItemsLocked, heldTables, tableStatus, type TableStatus } from '../domain/orderRules'
import { areasOf, buildFloor, busyByArea, countByStatus, elapsedLabel, filterFloor, pickArea } from '../domain/tables'
import type { Area, Category, MenuItem, Order, PosState, Table } from '../schemas'
import { createLineQueue } from '../services/lineQueue'
import { posService } from '../services/posService'
import { useOrder } from '../store/useOrder'
import { usePosSession } from '../store/usePosSession'

/** Told how to leave the open table, or null on the floor. */
export type OnBackChange = (back: (() => void) | null) => void

/**
 * The restaurant POS (the desktop's RestaurantPOS): the floor first, then one table's order. A page with a top bar goes
 * back from the table there (`onBackChange`); without one, the order has its own button.
 */
export function RestaurantPos({ shiftId, onBackChange, onTables }: { shiftId: string; onBackChange?: OnBackChange; /** Adding, ordering and naming tables, for who may. */ onTables?: () => void }) {
  const [table, setTable] = useState<{
    table: Table
    orderId: string | null
  } | null>(null)
  const { flash, node } = useFlash()
  const open = table !== null
  useEffect(() => {
    if (!open || !onBackChange) return undefined
    onBackChange(() => setTable(null))
    return () => onBackChange(null)
  }, [open, onBackChange])
  return (
    <View style={styles.fill}>
      {node}
      {table ? (
        <TableOrder table={table.table} initialOrderId={table.orderId} shiftId={shiftId} onBack={() => setTable(null)} ownBack={!onBackChange} flash={flash} flashNode={node} />
      ) : (
        <TablesView onTables={onTables} onOpen={(t, orderId) => setTable({ table: t, orderId })} />
      )}
    </View>
  )
}

/**
 * The floor: how many tables are free, taken, on hold or waiting to pay (tap one to filter), the areas, and every
 * table as a card with its status, time open and total. Pull down to refresh; it also updates itself when another
 * device changes an order.
 */
function TablesView({ onOpen, onTables }: { onTables?: () => void; onOpen: (table: Table, orderId: string | null) => void }) {
  const { t } = useTranslation('pos')
  const locationId = usePosSession((s) => s.locationId) ?? ''
  const liveTick = usePosSession((s) => s.liveTick)
  const now = useNow()
  const tables = useLiveQuery<Table[]>({
    cacheKey: queryKey('lan', 'tables', { locationId }),
    fetcher: () => posService.tables(locationId),
    enabled: Boolean(locationId)
  })
  const state = useLiveQuery<PosState>({
    cacheKey: queryKey('lan', 'posState', { liveTick }),
    fetcher: () => posService.state()
  })
  const areaList = useLiveQuery<Area[]>({
    cacheKey: queryKey('lan', 'areas', { locationId }),
    fetcher: () => posService.areas(locationId),
    enabled: Boolean(locationId)
  })
  const [chosenArea, setChosenArea] = useState<string | null>(null)
  const [status, setStatus] = useState<TableStatus | null>(null)
  const [pendingOpen, setPendingOpen] = useState(false)

  const floor = useMemo(() => buildFloor(tables.data ?? [], state.data?.orders ?? []), [tables.data, state.data])
  const busy = useMemo(() => busyByArea(floor), [floor])
  const pending = useMemo(() => heldTables(state.data?.orders ?? []).filter((order) => floor.some(({ table }) => table.id === order.tableId)), [state.data, floor])
  // In the order arranged on the main POS (area:getAll comes sorted by position); tables without an area last.
  const areas = useMemo(() => {
    const rank = new Map((areaList.data ?? []).map((a, i) => [a.name, i]))
    const at = (name: string) => (name === '' ? Infinity : (rank.get(name) ?? rank.size))
    return areasOf(floor).sort((a, b) => at(a) - at(b) || a.localeCompare(b))
  }, [floor, areaList.data])
  // One area at a time (no "all" view): the chosen one, else the first.
  const area = pickArea(areas, chosenArea)
  // The counters describe the area being looked at, like the desktop's.
  const inArea = useMemo(() => filterFloor(floor, { area, status: null }), [floor, area])
  const counts = countByStatus(inArea)
  const shown = useMemo(() => filterFloor(floor, { area, status }), [floor, area, status])
  const pull = usePullRefresh(() => Promise.all([tables.refetch(), state.refetch(), areaList.refetch()]))

  if (!tables.data) return <View style={styles.pad}>{tables.error ? <Text tone="error">{t(userMessageKey(toAppError(tables.error)))}</Text> : <CardGridSkeleton count={8} height={128} />}</View>

  return (
    <ScrollView
      style={styles.fill}
      contentContainerStyle={styles.pad}
      showsVerticalScrollIndicator={false}
      refreshControl={<RefreshControl refreshing={pull.refreshing} onRefresh={pull.onRefresh} tintColor={theme.color.primary} />}
    >
      <ContentColumn max="pos" style={styles.column}>
        <View style={styles.titleRow}>
          <Text variant="title">{t('tables.title')}</Text>
          <Text variant="caption" tone="muted">
            {t('tables.summary', { free: counts.FREE, total: inArea.length })}
          </Text>
        </View>
        {/* Always the same tools, even with nothing pending: they never change place. */}
        <View style={styles.tools}>
          <PriceCheckButton />
          <ToolButton icon={ClipboardList} label={t('tables.pending')} count={pending.length} tone={pending.length > 0 ? 'warning' : 'neutral'} active={pendingOpen} onPress={() => setPendingOpen(true)} />
          {onTables ? <ToolButton icon={LayoutGrid} label={t('tables.manage')} onPress={onTables} /> : null}
        </View>
        <StatusTiles counts={counts} selected={status} onSelect={setStatus} />
        <AreaChips areas={areas} busy={busy} selected={area} onSelect={setChosenArea} noAreaLabel={t('tables.noArea')} />
        {floor.length === 0 ? (
          <EmptyNote>{t('tables.empty')}</EmptyNote>
        ) : shown.length === 0 ? (
          <View style={styles.none}>
            <EmptyNote>{t('tables.none')}</EmptyNote>
            <Button variant="outline" size="sm" block={false} label={t('tables.showAll')} onPress={() => setStatus(null)} />
          </View>
        ) : (
          <ResponsiveGrid minItem={160} max={6}>
            {shown.map((entry) => (
              <TableCard key={entry.table.id} entry={entry} now={now} onPress={() => onOpen(entry.table, entry.order?.id ?? null)} />
            ))}
          </ResponsiveGrid>
        )}
      </ContentColumn>
      <PendingOrders
        visible={pendingOpen}
        orders={pending}
        onClose={() => setPendingOpen(false)}
        onChanged={() => state.refetch()}
        onOpen={(order) => {
          const table = floor.find((entry) => entry.table.id === order.tableId)?.table
          setPendingOpen(false)
          if (table) onOpen(table, order.id)
        }}
      />
    </ScrollView>
  )
}

/** Units of each product on the order (a weighed line counts once), to badge the menu cards. */
function unitsByItem(order: Order | null): Record<string, number> {
  const units: Record<string, number> = {}
  for (const line of order?.items ?? []) {
    if (!line.isActive || !line.itemId) continue
    units[line.itemId] = (units[line.itemId] ?? 0) + (line.soldByWeight ? 1 : line.quantity)
  }
  return units
}

function TableOrder({ table, initialOrderId, shiftId, onBack, ownBack, flash, flashNode }: { table: Table; initialOrderId: string | null; shiftId: string; onBack: () => void; ownBack: boolean; flash: Flash; /** The confirmation on screen, to show it over the order's sheet too. */ flashNode: ReactNode }) {
  const { t } = useTranslation('pos')
  const format = useFormatters()
  const now = useNow()
  const locationId = usePosSession((s) => s.locationId)
  const liveTick = usePosSession((s) => s.liveTick)
  const staff = useStaffSession((s) => s.user)
  const [orderId, setOrderId] = useState<string | null>(initialOrderId)
  const { order, busy, error, setError, run, closedElsewhere } = useOrder(orderId, liveTick)
  const [ticketOpen, setTicketOpen] = useState(false)
  const [scanning, setScanning] = useState(false)
  const menu = useLiveQuery<MenuItem[]>({
    cacheKey: queryKey('lan', 'menu'),
    fetcher: () => posService.menu()
  })
  const categories = useLiveQuery<Category[]>({
    cacheKey: queryKey('lan', 'categories'),
    fetcher: () => posService.categories()
  })

  // Paid or canceled on another device: there is nothing left to do with it here.
  useEffect(() => {
    if (!closedElsewhere) return
    flash(t('ticket.noLongerOpen'))
    onBack()
  }, [closedElsewhere, flash, onBack, t])

  /** The first item opens the table's order on the main (as on the desktop: no empty orders). */
  const [inTurn] = useState(createLineQueue)
  const addLine = (line: NewLine) =>
    inTurn({
      orderId,
      open: async () => {
        if (!locationId) return null
        const created = await run(() => posService.createOrder({ locationId, shiftId, tableId: table.id }))
        if (created) setOrderId(created.id)
        return created?.id ?? null
      },
      add: (id) => run(() => posService.addItem({ orderId: id, ...line }))
    })
  const { start, sheets } = useAddItem((line) => void addLine(line))
  const addCode = async (code: string) => {
    const found = await posService.findByCode(code, locationId)
    if (found?.item) start(found.item, found.variation ?? null)
    return Boolean(found?.item)
  }

  /** Not stopped while a line is being saved: the next one waits its turn. */
  const typedCode = async (code: string) => !locked && (await addCode(code).catch(() => false))

  async function scanned(code: string) {
    setScanning(false)
    try {
      if (!(await addCode(code))) flash(t('retail.notFound'))
    } catch (err) {
      setError(toAppError(err))
    }
  }

  const units = useMemo(() => unitsByItem(order), [order])
  const count = Object.values(units).reduce((n, q) => n + q, 0)
  const hasLines = Boolean(order) && count > 0
  const locked = Boolean(order) && areItemsLocked(order?.status ?? '', staffMay(staff, 'editBilled'))
  const { split, width } = useWindowClass()

  const orderPanel = (afterDone: () => void) =>
    order ? (
      <OrderPanel
        order={order}
        kind="restaurant"
        tableName={table.name}
        busy={busy}
        error={error}
        run={run}
        flash={flash}
        onDone={() => {
          afterDone()
          onBack()
        }}
      />
    ) : null

  // A tablet (iPad, Android tablet): the menu and the order side by side, the order always in view. No bar and no sheet.
  if (split) {
    const ticketWidth = Math.min(TICKET_WIDTH, Math.round(width * 0.42))
    return (
      <View style={styles.fill}>
        <View style={styles.header}>
          {ownBack ? <IconButton icon={ArrowLeft} label={t('actions.tables')} onPress={onBack} /> : null}
          <View style={styles.headerText}>
            <Text variant="heading" numberOfLines={1}>
              {table.name}
            </Text>
            <StatusLine status={tableStatus(order)} elapsed={elapsedLabel(order?.createdAt, now)} kitchen={order?.kitchen} />
          </View>
          <PriceCheckButton />
        </View>
        <View style={styles.splitRow}>
          <View style={styles.splitMenu}>
            <MenuBrowser
              items={menu.data ?? []}
              categories={categories.data ?? []}
              locationId={locationId}
              inCart={units}
              onPick={(item) => start(item)}
              onScan={() => setScanning(true)}
              onCode={typedCode}
              disabled={busy || locked}
            />
          </View>
          <View style={[styles.splitTicket, { width: ticketWidth }]}>
            <ScrollView showsVerticalScrollIndicator={false} contentContainerStyle={styles.splitTicketBody} keyboardShouldPersistTaps="handled">
              {order && hasLines ? (
                orderPanel(() => undefined)
              ) : (
                <View style={styles.splitEmpty}>
                  <ScanReady icon={ShoppingBag} label={t('ticket.emptyShort')} />
                  {error ? (
                    <Text variant="caption" tone="error" style={styles.errorLine}>
                      {serverText(error.serverMessage) ?? t(userMessageKey(error))}
                    </Text>
                  ) : null}
                </View>
              )}
            </ScrollView>
          </View>
        </View>
        {sheets}
        <BarcodeScanner visible={scanning} onScan={(c) => void scanned(c)} onClose={() => setScanning(false)} />
      </View>
    )
  }

  return (
    <View style={styles.fill}>
      <View style={styles.header}>
        {ownBack ? <IconButton icon={ArrowLeft} label={t('actions.tables')} onPress={onBack} /> : null}
        <View style={styles.headerText}>
          <Text variant="heading" numberOfLines={1}>
            {table.name}
          </Text>
          <StatusLine status={tableStatus(order)} elapsed={elapsedLabel(order?.createdAt, now)} kitchen={order?.kitchen} />
        </View>
        {hasLines && order ? <Text variant="money">{format.money(order.total)}</Text> : null}
        <PriceCheckButton />
      </View>

      <View style={styles.body}>
        <MenuBrowser
          items={menu.data ?? []}
          categories={categories.data ?? []}
          locationId={locationId}
          inCart={units}
          onPick={(item) => start(item)}
          onScan={() => setScanning(true)}
              onCode={typedCode}
          disabled={busy || locked}
        />
      </View>

      {error && !ticketOpen ? (
        <Text variant="caption" tone="error" style={styles.errorLine}>
          {serverText(error.serverMessage) ?? t(userMessageKey(error))}
        </Text>
      ) : null}

      {/* The order, always in reach: a button once there is something on it, a quiet hint before that. */}
      <Pressable
        onPress={() => setTicketOpen(true)}
        disabled={!hasLines}
        accessibilityRole="button"
        accessibilityLabel={hasLines ? `${t('ticket.viewOrder')}, ${t('ticket.items', { count })}, ${format.money(order?.total ?? 0)}` : t('ticket.emptyShort')}
        style={({ pressed }) => [styles.bar, hasLines ? styles.barOn : styles.barOff, pressed && hasLines ? styles.pressed : null]}
      >
        <View style={styles.cartIcon}>
          <ShoppingBag size={22} color={hasLines ? theme.color.on.primary : theme.color.textMuted} />
          {hasLines ? (
            <View style={styles.cartBadge}>
              <Text variant="caption" weight="bold" style={styles.cartBadgeText}>
                {count}
              </Text>
            </View>
          ) : null}
        </View>
        <Text weight="semibold" style={[styles.barLabel, !hasLines ? styles.barLabelOff : null]} numberOfLines={1}>
          {hasLines ? t('ticket.viewOrder') : t('ticket.emptyShort')}
        </Text>
        {hasLines && order ? (
          <>
            <Text weight="bold" style={styles.barTotal}>
              {format.money(order.total)}
            </Text>
            <ChevronUp size={18} color={theme.color.on.primary} />
          </>
        ) : null}
      </Pressable>

      {sheets}
      <BarcodeScanner visible={scanning} onScan={(c) => void scanned(c)} onClose={() => setScanning(false)} />
      <SheetModal visible={ticketOpen && Boolean(order)} title={table.name} onClose={() => setTicketOpen(false)} overlay={flashNode}>
        {orderPanel(() => setTicketOpen(false))}
      </SheetModal>
    </View>
  )
}

const styles = StyleSheet.create({
  fill: { flex: 1 },
  pad: {
    padding: theme.gutter,
    gap: theme.space.lg,
    paddingBottom: theme.space.x5
  },
  titleRow: {
    flexDirection: 'row',
    alignItems: 'baseline',
    justifyContent: 'space-between',
    gap: theme.space.md
  },
  column: { gap: theme.space.lg },
  tools: { flexDirection: 'row', flexWrap: 'wrap', gap: theme.space.sm },
  none: { gap: theme.space.md, alignItems: 'center' },
  pressed: { opacity: 0.85 },
  header: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: theme.space.md,
    paddingHorizontal: theme.gutter,
    paddingVertical: theme.space.sm
  },
  headerText: { flex: 1, minWidth: 0, gap: 2 },
  body: { flex: 1, paddingHorizontal: theme.gutter },
  // Tablet: menu | order.
  splitRow: { flex: 1, flexDirection: 'row', gap: theme.space.lg, paddingHorizontal: theme.gutter, paddingBottom: theme.space.md },
  splitMenu: { flex: 1, minWidth: 0 },
  splitTicket: { borderRadius: theme.radius.hero, borderWidth: theme.borderWidth, borderColor: theme.color.border, backgroundColor: theme.color.surface },
  splitTicketBody: { flexGrow: 1, padding: theme.space.lg },
  splitEmpty: { flex: 1, justifyContent: 'center' },
  errorLine: { paddingHorizontal: theme.gutter, paddingBottom: theme.space.xs },
  bar: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: theme.space.md,
    marginHorizontal: theme.gutter,
    marginTop: theme.space.sm,
    marginBottom: theme.space.md,
    paddingHorizontal: theme.space.lg,
    minHeight: 58,
    borderRadius: theme.radius.box
  },
  barOn: { backgroundColor: theme.color.primary },
  barOff: {
    borderWidth: theme.borderWidth,
    borderStyle: 'dashed',
    borderColor: theme.color.border
  },
  barLabel: { flex: 1, color: theme.color.on.primary },
  barLabelOff: { color: theme.color.textMuted, fontWeight: '500' },
  barTotal: { color: theme.color.on.primary },
  cartIcon: {
    width: 30,
    height: 30,
    alignItems: 'center',
    justifyContent: 'center'
  },
  cartBadge: {
    position: 'absolute',
    top: -8,
    right: -10,
    minWidth: 20,
    height: 20,
    paddingHorizontal: 5,
    borderRadius: 10,
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: theme.color.on.primary
  },
  cartBadgeText: { color: theme.color.primary }
})
