import { useEffect, useMemo, useState } from 'react'
import { Keyboard, Pressable, ScrollView, StyleSheet, View } from 'react-native'
import { PauseCircle, Search, ShoppingCart } from 'lucide-react-native'
import { useTranslation } from 'react-i18next'
import { serverText } from '@/i18n/serverText'
import { toAppError, userMessageKey } from '@/shared/api/errors'
import { useFormatters } from '@/shared/hooks/useFormatters'
import { useLiveQuery } from '@/shared/hooks/useLiveQuery'
import { queryKey } from '@/shared/query/queryState'
import { useWindowClass } from '@/shared/layout/useWindowClass'
import { TICKET_WIDTH } from '@/shared/layout/windowClass'
import { useMenuPhotos } from '@/shared/photo/photos'
import { PhotoThumb } from '@/shared/photo/ProductPhoto'
import { theme } from '@/shared/theme/theme'
import { BarcodeScanner } from '@/shared/ui/BarcodeScanner'
import { EmptyNote } from '@/shared/ui/EmptyNote'
import { SheetModal } from '@/shared/ui/SheetModal'
import { Text } from '@/shared/ui/Text'
import { TextField } from '@/shared/ui/TextField'
import { useAddItem, type NewLine } from '../components/AddItemSheets'
import { useFlash } from '../components/Flash'
import { OrderPanel } from '../components/OrderPanel'
import { ActivityBar, ToolButton } from '../components/PosToolbar'
import { PriceCheckButton } from '../components/PriceCheck'
import { ScanReady } from '../components/ScanReady'
import { retailActivity } from '../domain/activity'
import { activeVariations, filterMenu, priceRange } from '../domain/menu'
import { heldSales, isUnfinished } from '../domain/orderRules'
import type { MenuItem, PosState } from '../schemas'
import { createLineQueue } from '../services/lineQueue'
import { openSale } from '../services/openSale'
import { posService } from '../services/posService'
import { useOrder } from '../store/useOrder'
import { usePosSession } from '../store/usePosSession'

const RESULTS_LIMIT = 30

/**
 * The retail POS (the desktop's RetailPOS): scan with the camera or search, the current sale below, held sales to
 * resume. The phone keeps its own sale, so it never adds to the desktop till's cart.
 */
export function RetailPos({ shiftId }: { shiftId: string }) {
  const { t } = useTranslation('pos')
  const format = useFormatters()
  const locationId = usePosSession((s) => s.locationId)
  const liveTick = usePosSession((s) => s.liveTick)
  const saleId = usePosSession((s) => s.saleId)
  const showSale = usePosSession((s) => s.setSaleId)
  const setSaleId = (id: string | null) => {
    showSale(id)
    openSale.remember(locationId, id)
  }
  const isMain = usePosSession((s) => s.isMain)
  // The app was closed in the middle of a sale: back to it, unless another one started meanwhile.
  useEffect(() => {
    if (!locationId) return
    void openSale
      .recall(locationId)
      .then((id) => {
        if (id && !usePosSession.getState().saleId) showSale(id)
      })
      .catch(() => {})
  }, [locationId, showSale])
  const { order, busy, error, setError, run } = useOrder(saleId, liveTick)
  const { flash, node } = useFlash()
  const { split, width } = useWindowClass()
  const [search, setSearch] = useState('')
  const [scanning, setScanning] = useState(false)
  const [heldOpen, setHeldOpen] = useState(false)
  const [checkingPrice, setCheckingPrice] = useState(false)
  // Which sale is being charged: if it closes from another device, the next one does not start as "charging".
  const [payingId, setPayingId] = useState<string | null>(null)
  // The last code scanned matched nothing: shown until the next scan or search.
  const [notFound, setNotFound] = useState(false)
  const menu = useLiveQuery<MenuItem[]>({
    cacheKey: queryKey('lan', 'menu'),
    fetcher: () => posService.menu()
  })
  const state = useLiveQuery<PosState>({
    cacheKey: queryKey('lan', 'posState', { liveTick }),
    fetcher: () => posService.state()
  })
  const held = heldSales(state.data?.orders ?? [], { unfinished: isMain }).filter((o) => o.id !== saleId && (o.itemCount > 0 || !isMain))
  const results = useMemo(
    () =>
      search.trim()
        ? filterMenu(menu.data ?? [], {
            locationId,
            categoryId: null,
            search
          }).slice(0, RESULTS_LIMIT)
        : [],
    [menu.data, locationId, search]
  )

  const photos = useMenuPhotos()
  const withPhotos = photos !== null && results.some((item) => item.photoId)

  // A sale that was paid, canceled or held elsewhere is no longer this phone's open sale.
  const current = order && ['PENDING', 'IN_PROGRESS', 'SERVED', 'BILLING'].includes(order.status) ? order : null

  const [inTurn] = useState(createLineQueue)
  const addLine = (line: NewLine) =>
    inTurn({
      orderId: current?.id ?? null,
      open: async () => {
        if (!locationId) return null
        const created = await run(() => posService.createOrder({ locationId, shiftId, tableId: null }))
        if (created) setSaleId(created.id)
        return created?.id ?? null
      },
      add: (id) => run(() => posService.addItem({ orderId: id, ...line }))
    })
  const { start, sheets } = useAddItem((line) => void addLine(line))

  async function scanned(code: string) {
    setScanning(false)
    try {
      const found = await posService.findByCode(code, locationId)
      if (found?.item) start(found.item, found.variation ?? null)
      else setNotFound(true)
    } catch (err) {
      setError(toAppError(err))
    }
  }

  /** What a scanner plugged into the device types, ended with Enter: a code is sold and leaves the box ready for the next. */
  async function submitSearch() {
    const code = search.trim()
    if (!code) return
    try {
      const found = await posService.findByCode(code, locationId)
      if (!found?.item) return setNotFound(results.length === 0)
      setSearch((now) => (now.trim() === code ? '' : now))
      start(found.item, found.variation ?? null)
    } catch (err) {
      setError(toAppError(err))
    }
  }

  const openScanner = () => {
    setNotFound(false)
    setScanning(true)
  }
  const changeSearch = (text: string) => {
    setNotFound(false)
    setSearch(text)
  }
  // A sale left without products looks like a new one; the next product goes to the same order.
  const selling = current?.items.some((line) => line.isActive) ?? false
  const activity = retailActivity({
    paying: current !== null && payingId === current.id,
    checkingPrice,
    choosingHeld: heldOpen,
    searching: search.trim() !== '',
    notFound,
    hasItems: selling
  })

  const searchRow = (
    <View style={styles.top}>
      <ActivityBar activity={activity} onScan={openScanner} />
      <TextField icon={Search} placeholder={t('retail.search')} value={search} onChangeText={changeSearch} onClear={() => changeSearch('')} autoCorrect={false} returnKeyType="search" forReader onSubmitEditing={() => void submitSearch()} />
      {/* Always the same two tools, even with nothing on hold: the bar never changes shape while selling. */}
      <View style={styles.tools}>
        <View style={styles.fill}>
          <PriceCheckButton onOpenChange={setCheckingPrice} />
        </View>
        <View style={styles.fill}>
          <ToolButton
            icon={PauseCircle}
            label={t('retail.heldTitle')}
            count={held.length}
            tone={held.length > 0 ? 'warning' : 'neutral'}
            active={heldOpen}
            disabled={held.length === 0}
            onPress={() => setHeldOpen(true)}
          />
        </View>
      </View>
    </View>
  )

  const priceOf = (item: MenuItem) => {
    if (item.soldByWeight) return `${format.money(item.price)}/kg`
    const range = priceRange(item)
    if (!range) return item.variablePrice ? t('menu.variablePrice') : format.money(item.price)
    return range.min === range.max ? format.money(range.min) : `${format.money(range.min)} – ${format.money(range.max)}`
  }

  const resultsList =
    results.length === 0 ? (
      <EmptyNote>{t('menu.empty')}</EmptyNote>
    ) : (
      results.map((item) => (
        <Pressable
          key={item.id}
          onPress={() => {
            // The keyboard would stay over the total and the charge button.
            Keyboard.dismiss()
            setSearch('')
            start(item)
          }}
          disabled={busy}
          accessibilityRole="button"
          accessibilityLabel={item.name}
          style={({ pressed }) => [styles.result, pressed ? styles.pressed : null]}
        >
          {withPhotos ? <PhotoThumb source={photos} photoId={item.photoId} /> : null}
          <View style={styles.fill}>
            <Text weight="semibold" numberOfLines={1}>
              {item.name}
            </Text>
            {activeVariations(item).length > 0 ? (
              <Text variant="caption" tone="muted">
                {t('menu.optionsCount', { count: activeVariations(item).length })}
              </Text>
            ) : null}
          </View>
          <Text weight="semibold">{priceOf(item)}</Text>
        </Pressable>
      ))
    )

  const errorLine = error ? (
    <Text variant="caption" tone="error">
      {serverText(error.serverMessage) ?? t(userMessageKey(error))}
    </Text>
  ) : null

  const salePanel = current && selling ? <OrderPanel order={current} kind="retail" busy={busy} error={error} run={run} flash={flash} onPaying={(open) => setPayingId(open ? current.id : null)} onDone={() => setSaleId(null)} /> : null

  const sheetsAndModals = (
    <>
      {sheets}
      <BarcodeScanner visible={scanning} onScan={(c) => void scanned(c)} onClose={() => setScanning(false)} />
      <SheetModal visible={heldOpen} title={`${t('retail.heldTitle')} (${held.length})`} onClose={() => setHeldOpen(false)}>
        {held.length === 0 ? (
          <EmptyNote>{t('retail.heldEmpty')}</EmptyNote>
        ) : (
          held.map((o) => (
            <Pressable
              key={o.id}
              onPress={() => {
                setSaleId(o.id)
                setHeldOpen(false)
              }}
              accessibilityRole="button"
              style={({ pressed }) => [styles.result, pressed ? styles.pressed : null]}
            >
              <View style={styles.fill}>
                <Text weight="semibold">{o.createdAt ? format.time(o.createdAt) : '—'}</Text>
                <Text variant="caption" tone="muted">
                  {t('ticket.items', { count: o.itemCount })}
                </Text>
                {isUnfinished(o) ? (
                  <Text variant="caption" style={styles.unfinished}>
                    {t('retail.unfinished')}
                  </Text>
                ) : null}
              </View>
              <Text variant="money">{format.money(o.total)}</Text>
            </Pressable>
          ))
        )}
      </SheetModal>
    </>
  )

  // A tablet (iPad, Android tablet): scan/search on the left, the sale on the right, both always in view.
  if (split) {
    const ticketWidth = Math.min(TICKET_WIDTH, Math.round(width * 0.42))
    return (
      <View style={styles.fill}>
        {node}
        <View style={styles.splitRow}>
          <View style={styles.splitSearch}>
            {searchRow}
            <ScrollView
              style={styles.fill}
              contentContainerStyle={[styles.splitBody, search.trim() ? null : styles.bodyCentered]}
              keyboardShouldPersistTaps="handled"
              showsVerticalScrollIndicator={false}
            >
              {search.trim() ? resultsList : <EmptyNote>{t('retail.searchHint')}</EmptyNote>}
            </ScrollView>
          </View>
          <View style={[styles.splitTicket, { width: ticketWidth }]}>
            <ScrollView
              style={styles.fill}
              contentContainerStyle={[styles.splitTicketBody, salePanel ? null : styles.bodyCentered]}
              keyboardShouldPersistTaps="handled"
              showsVerticalScrollIndicator={false}
            >
              {salePanel ?? (
                <>
                  <ScanReady icon={ShoppingCart} label={t('retail.empty')} />
                  {errorLine}
                </>
              )}
            </ScrollView>
          </View>
        </View>
        {sheetsAndModals}
      </View>
    )
  }

  return (
    <View style={styles.fill}>
      {node}
      {searchRow}

      <ScrollView
        style={styles.fill}
        contentContainerStyle={[styles.body, !search.trim() && !salePanel ? styles.bodyCentered : null]}
        keyboardShouldPersistTaps="handled"
        showsVerticalScrollIndicator={false}
      >
        {search.trim() ? (
          resultsList
        ) : (
          (salePanel ?? (
            <>
              <ScanReady icon={ShoppingCart} label={t('retail.empty')} />
              {errorLine}
            </>
          ))
        )}
      </ScrollView>

      {sheetsAndModals}
    </View>
  )
}

const styles = StyleSheet.create({
  fill: { flex: 1 },
  top: {
    paddingHorizontal: theme.gutter,
    paddingTop: theme.space.sm,
    gap: theme.space.sm
  },
  tools: { flexDirection: 'row', gap: theme.space.sm },
  // The empty sale: the icon sits in the middle of the free space.
  bodyCentered: { flexGrow: 1, justifyContent: 'center' },
  // Tablet: search | sale.
  splitRow: { flex: 1, flexDirection: 'row', gap: theme.space.lg, paddingBottom: theme.space.md },
  splitSearch: { flex: 1, minWidth: 0 },
  splitBody: { padding: theme.gutter, gap: theme.space.sm },
  splitTicket: { marginRight: theme.gutter, borderRadius: theme.radius.hero, borderWidth: theme.borderWidth, borderColor: theme.color.border, backgroundColor: theme.color.surface },
  splitTicketBody: { padding: theme.space.lg, gap: theme.space.sm },
  body: {
    padding: theme.gutter,
    gap: theme.space.sm,
    paddingBottom: theme.space.x5
  },
  result: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: theme.space.md,
    minHeight: 52,
    paddingHorizontal: theme.space.md,
    borderRadius: theme.radius.box,
    backgroundColor: theme.color.surface,
    borderWidth: theme.borderWidth,
    borderColor: theme.color.border
  },
  unfinished: { color: theme.color.warning },
  pressed: {
    borderColor: theme.color.primary,
    backgroundColor: theme.color.primaryTint
  }
})
