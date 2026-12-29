import { useMemo, useState } from 'react'
import { Pressable, StyleSheet, View } from 'react-native'
import { FileSpreadsheet, PackageX, Printer, RefreshCw, Search, Settings2, TrendingDown, type LucideIcon } from 'lucide-react-native'
import { serverText } from '@/i18n/serverText'
import { toAppError, userMessageKey } from '@/shared/api/errors'
import { saveFile } from '@/shared/files/saveFile'
import { localDay } from '@/shared/format/day'
import { useFormatters } from '@/shared/hooks/useFormatters'
import { useProgressiveList } from '@/shared/hooks/useProgressiveList'
import { useWindowClass } from '@/shared/layout/useWindowClass'
import type { QueryState } from '@/shared/query/queryState'
import { theme } from '@/shared/theme/theme'
import { Alert } from '@/shared/ui/Alert'
import { Badge } from '@/shared/ui/Badge'
import { Button } from '@/shared/ui/Button'
import { Card } from '@/shared/ui/Card'
import { DataTable, type Column } from '@/shared/ui/DataTable'
import { IconButton } from '@/shared/ui/IconButton'
import { QueryBoundary } from '@/shared/ui/QueryBoundary'
import { SheetModal } from '@/shared/ui/SheetModal'
import { ListSkeleton } from '@/shared/ui/Skeleton'
import { EmptyState } from '@/shared/ui/StateViews'
import { Text } from '@/shared/ui/Text'
import { TextField } from '@/shared/ui/TextField'
import { toneColors, type Tone } from '@/shared/ui/tone'
import { entryTitle } from '../domain/restock'
import { filterStock, isOutOfStock, lowStockItems, stockStatus, type StatusFilter } from '../domain/stock'
import { useInventoryText } from '../hooks/useInventoryText'
import type { StockEntry } from '../schemas'
import { mainInventoryService } from '../services/mainInventoryService'
import { STATUS_LABEL, STATUS_TONE } from './StockItemSheet'
import { AdjustForm, ThresholdsForm } from './StockSheets'
import { stockText } from './stockText'

const XLSX = 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet'

type Props = { state: QueryState<StockEntry[]> & { refetch: () => Promise<void> } }
type Open = { entry: StockEntry; form: 'adjust' | 'thresholds' }

/** The desktop's StockList: what is running out, the toolbar (its ticket and spreadsheet have the rows shown) and the table. */
export function DesktopStock({ state }: Props) {
  const { t } = useInventoryText()
  const { isCompact } = useWindowClass()
  const [search, setSearch] = useState('')
  const [status, setStatus] = useState<StatusFilter>('all')
  const [open, setOpen] = useState<Open | null>(null)
  const [working, setWorking] = useState<'print' | 'sheet' | null>(null)
  const [failure, setFailure] = useState<string | null>(null)

  const stock = useMemo(() => state.data ?? [], [state.data])
  const low = useMemo(() => lowStockItems(stock), [stock])
  const rows = useMemo(() => filterStock(stock, { search, status }), [stock, search, status])
  const shown = useProgressiveList(rows, `${search}|${status}`)
  const toggle = (next: StatusFilter) => setStatus((now) => (now === next ? 'all' : next))

  async function work(kind: 'print' | 'sheet') {
    setWorking(kind)
    setFailure(null)
    try {
      const ids = rows.map((row) => row.id)
      if (kind === 'print') await mainInventoryService.printStock(ids)
      else await saveFile(`inventory-list-${localDay()}.xlsx`, await mainInventoryService.stockSheet(ids), XLSX)
    } catch (err) {
      const error = toAppError(err)
      setFailure(serverText(error.serverMessage) ?? t(userMessageKey(error)))
    } finally {
      setWorking(null)
    }
  }

  const done = () => {
    setOpen(null)
    void state.refetch()
  }

  return (
    <>
      {low.length > 0 ? <Alert kind="warning" message={t('lowStockBanner', { count: low.length, items: low.map((row) => row.itemName).join(', ') })} /> : null}

      <View style={styles.toolbar}>
        <View style={isCompact ? styles.whole : styles.search}>
          <TextField
            icon={Search}
            placeholder={t('searchPlaceholder')}
            value={search}
            onChangeText={setSearch}
            onClear={() => setSearch('')}
            clearLabel={t('quickClearSearch')}
            onScan={setSearch}
            autoCapitalize="none"
            autoCorrect={false}
            returnKeyType="search"
          />
        </View>
        <Toggle icon={TrendingDown} label={t('filterLowStock')} tone="warning" on={status === 'low'} onPress={() => toggle('low')} />
        <Toggle icon={PackageX} label={t('filterOutOfStock')} tone="error" on={status === 'out'} onPress={() => toggle('out')} />
        <Button variant="ghost" block={false} icon={RefreshCw} label={t('refresh')} onPress={() => void state.refetch()} disabled={state.refreshing} />
        <Text variant="caption" tone="muted">
          {t('trackedCount', { count: stock.length })}
        </Text>
        <View style={[styles.files, isCompact ? styles.whole : null]}>
          <Button variant="outline" block={false} icon={Printer} label={t('printTicket')} onPress={() => void work('print')} loading={working === 'print'} disabled={rows.length === 0 || working !== null} />
          <Button variant="outline" block={false} icon={FileSpreadsheet} label={t('downloadExcel')} onPress={() => void work('sheet')} loading={working === 'sheet'} disabled={rows.length === 0 || working !== null} />
        </View>
      </View>
      {failure ? <Alert message={failure} /> : null}

      <QueryBoundary state={state} skeleton={<ListSkeleton rows={8} />} onRetry={() => void state.refetch()}>
        {() =>
          rows.length === 0 ? (
            <EmptyState message={stock.length === 0 ? t('noTrackedItems') : t('noSearchResults')} />
          ) : isCompact ? (
            <View style={styles.cards}>
              {shown.map((entry) => (
                <StockCard key={entry.id} entry={entry} onOpen={(form) => setOpen({ entry, form })} />
              ))}
            </View>
          ) : (
            <StockTable rows={shown} onOpen={(entry, form) => setOpen({ entry, form })} />
          )
        }
      </QueryBoundary>

      <SheetModal visible={open !== null} title={open ? entryTitle(open.entry) : ''} onClose={() => setOpen(null)}>
        {open?.form === 'adjust' ? <AdjustForm key={open.entry.id} entry={open.entry} onClose={() => setOpen(null)} onDone={done} /> : null}
        {open?.form === 'thresholds' ? <ThresholdsForm key={open.entry.id} entry={open.entry} onClose={() => setOpen(null)} onDone={done} /> : null}
      </SheetModal>
    </>
  )
}

function StockTable({ rows, onOpen }: { rows: readonly StockEntry[]; onOpen: (entry: StockEntry, form: Open['form']) => void }) {
  const { t } = useInventoryText()
  const format = useFormatters()
  const level = (entry: StockEntry, value: number | null) => (value === null ? null : stockText(format.number, value, entry.soldByWeight))
  const columns: Column<StockEntry>[] = [
    { key: 'item', label: t('columnItem'), width: 190, cell: (entry) => <Name entry={entry} /> },
    { key: 'category', label: t('columnCategory'), width: 110, cell: (entry) => entry.categoryName },
    {
      key: 'qty',
      label: t('columnQty'),
      width: 90,
      right: true,
      cell: (entry) => (
        <Text weight="semibold" tone={isOutOfStock(entry) ? 'error' : 'default'} numberOfLines={1} style={styles.right}>
          {stockText(format.number, entry.quantity, entry.soldByWeight)}
        </Text>
      )
    },
    { key: 'min', label: t('columnMin'), width: 75, right: true, cell: (entry) => level(entry, entry.minStock) },
    { key: 'max', label: t('columnMax'), width: 75, right: true, cell: (entry) => level(entry, entry.maxStock) },
    { key: 'status', label: t('columnStatus'), width: 100, cell: (entry) => <Status entry={entry} /> },
    { key: 'updated', label: t('columnUpdated'), width: 115, cell: (entry) => (entry.updatedAt ? format.date(entry.updatedAt) : null) },
    { key: 'actions', label: '', width: 170, cell: (entry) => <Actions onOpen={(form) => onOpen(entry, form)} /> }
  ]
  return <DataTable columns={columns} rows={rows} rowKey={(entry) => entry.id} />
}

/** The table's row on a phone: the same figures and buttons, without scrolling sideways to reach them. */
function StockCard({ entry, onOpen }: { entry: StockEntry; onOpen: (form: Open['form']) => void }) {
  const { t } = useInventoryText()
  const format = useFormatters()
  const level = (value: number | null) => (value === null ? '—' : stockText(format.number, value, entry.soldByWeight))
  return (
    <Card style={styles.card}>
      <View style={styles.cardTop}>
        <View style={styles.flex}>
          <Name entry={entry} />
          <Text variant="label" numberOfLines={1}>
            {[entry.categoryName, entry.updatedAt ? format.date(entry.updatedAt) : null].filter(Boolean).join(' · ')}
          </Text>
        </View>
        <Status entry={entry} />
      </View>
      <View style={styles.cardTop}>
        <View style={styles.figures}>
          <Figure label={t('columnQty')} value={level(entry.quantity)} out={isOutOfStock(entry)} />
          <Figure label={t('columnMin')} value={level(entry.minStock)} />
          <Figure label={t('columnMax')} value={level(entry.maxStock)} />
        </View>
        <Actions onOpen={onOpen} />
      </View>
    </Card>
  )
}

function Name({ entry }: { entry: StockEntry }) {
  return (
    <Text weight="semibold" numberOfLines={2}>
      {entry.itemName}
      {entry.variationName ? <Text tone="muted">{` · ${entry.variationName}`}</Text> : null}
    </Text>
  )
}

function Status({ entry }: { entry: StockEntry }) {
  const { t } = useInventoryText()
  const status = stockStatus(entry)
  return <Badge label={t(STATUS_LABEL[status])} tone={STATUS_TONE[status]} />
}

function Actions({ onOpen }: { onOpen: (form: Open['form']) => void }) {
  const { t } = useInventoryText()
  return (
    <View style={styles.actions}>
      <IconButton icon={Settings2} label={t('editThresholdsTitle')} onPress={() => onOpen('thresholds')} />
      <Button block={false} label={t('adjustButton')} onPress={() => onOpen('adjust')} />
    </View>
  )
}

function Figure({ label, value, out = false }: { label: string; value: string; out?: boolean }) {
  return (
    <View>
      <Text variant="label">{label}</Text>
      <Text weight="semibold" tone={out ? 'error' : 'default'}>
        {value}
      </Text>
    </View>
  )
}

/** A filter that is on or off, in its own colour while it is on. */
function Toggle({ icon: Icon, label, tone, on, onPress }: { icon: LucideIcon; label: string; tone: Tone; on: boolean; onPress: () => void }) {
  const { fg, bg } = toneColors(tone)
  const color = on ? fg : theme.color.text
  return (
    <Pressable onPress={onPress} accessibilityRole="button" accessibilityState={{ selected: on }} style={[styles.toggle, on ? { borderColor: fg, backgroundColor: bg } : null]}>
      <Icon size={16} color={color} />
      <Text weight="semibold" style={{ color }}>
        {label}
      </Text>
    </Pressable>
  )
}

const styles = StyleSheet.create({
  flex: { flex: 1, minWidth: 0 },
  whole: { width: '100%' },
  toolbar: { flexDirection: 'row', flexWrap: 'wrap', alignItems: 'center', gap: theme.space.md },
  search: { width: 320 },
  files: { flexDirection: 'row', flexWrap: 'wrap', gap: theme.space.md, marginLeft: 'auto' },
  toggle: { minHeight: theme.touch.minTarget, flexDirection: 'row', alignItems: 'center', gap: theme.space.sm, paddingHorizontal: theme.space.lg, borderRadius: theme.radius.field, borderWidth: theme.borderWidth, borderColor: theme.color.border },
  cards: { gap: theme.space.md },
  card: { gap: theme.space.md },
  cardTop: { flexDirection: 'row', alignItems: 'center', gap: theme.space.md },
  figures: { flex: 1, flexDirection: 'row', flexWrap: 'wrap', gap: theme.space.lg },
  actions: { flexDirection: 'row', alignItems: 'center', justifyContent: 'flex-end', gap: theme.space.sm },
  right: { textAlign: 'right' }
})
