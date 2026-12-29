import { useRef, useState } from 'react'
import * as Crypto from 'expo-crypto'
import { serverText } from '@/i18n/serverText'
import { toAppError, userMessageKey } from '@/shared/api/errors'
import { useDebouncedValue } from '@/shared/hooks/useDebouncedValue'
import { useLiveQuery } from '@/shared/hooks/useLiveQuery'
import { queryKey } from '@/shared/query/queryState'
import { todayDay } from '@/shared/ui/DateField'
import { itemService } from '@/features/item/services/itemService'
import { resolveScannedEntry } from '../domain/quickInventory'
import { costLines, sameUnit, toBatchItems, validLines, type RestockEntry, type RestockLine } from '../domain/restock'
import { formatKgAs, toKg, typedNumber, type WeightUnit } from '../domain/weightUnits'
import type { StockEntry } from '../schemas'
import { useInventoryText } from './useInventoryText'

export type StockCount = Pick<StockEntry, 'itemId' | 'variationId' | 'quantity'>

export type RestockSource = {
  search: (text: string) => Promise<RestockEntry[]>
  /** Adds every line or none; answers how many. The same `requestId` never adds them twice. */
  save: (input: { locationId: string; items: ReturnType<typeof toBatchItems>; reason: string | null; requestId: string }) => Promise<number>
}

type Options = { stock: readonly StockCount[]; locationId: string | null; source: RestockSource; /** An added product leaves the search ready for the next one, as on the desktop. */ clearOnAdd?: boolean; onDone: () => void }

/** A delivery being typed in: find products, give each an amount (and a new cost), confirm them together. */
export function useRestock({ stock, locationId, source, clearOnAdd = false, onDone }: Options) {
  const { t } = useInventoryText()
  const [query, setQuery] = useState('')
  const debounced = useDebouncedValue(query.trim(), 350)
  const [lines, setLines] = useState<RestockLine[]>([])
  const [note, setNote] = useState('')
  const [busy, setBusy] = useState(false)
  const [message, setMessage] = useState<string | null>(null)
  const [notice, setNotice] = useState<string | null>(null)
  const [error, setError] = useState<string | null>(null)
  // Kept until the confirmation is finished, so pressing again never adds the stock twice.
  const requestIdRef = useRef<string | null>(null)
  // Set once the stock is in: from then on only the costs are left to send.
  const [savedCount, setSavedCount] = useState<number | null>(null)
  const locked = savedCount !== null

  const fail = (err: unknown) => {
    const failure = toAppError(err)
    setError(serverText(failure.serverMessage) ?? t(userMessageKey(failure)))
  }

  function clear() {
    requestIdRef.current = null
    setSavedCount(null)
    setLines([])
    setError(null)
  }

  const search = useLiveQuery<RestockEntry[]>({
    cacheKey: queryKey('all', 'restockEntries', { q: debounced }),
    fetcher: () => source.search(debounced),
    enabled: debounced !== ''
  })

  const currentOf = (entry: RestockEntry) => stock.find((s) => sameUnit(s, entry))?.quantity ?? null
  const isAdded = (entry: RestockEntry) => lines.some((l) => sameUnit(l, entry))

  function add(entry: RestockEntry) {
    if (locked) return
    setMessage(null)
    setNotice(null)
    if (clearOnAdd) setQuery('')
    if (isAdded(entry)) return
    setLines((prev) => [...prev, { ...entry, lineId: `${entry.key}-${Date.now()}`, currentQty: currentOf(entry), qty: '', qtyUnit: 'kg', cost: '', date: todayDay() }])
  }
  const remove = (lineId: string) => setLines((prev) => prev.filter((l) => l.lineId !== lineId))
  const patch = (lineId: string, change: Partial<RestockLine>) => setLines((prev) => prev.map((l) => (l.lineId === lineId ? { ...l, ...change } : l)))
  const changeUnit = (line: RestockLine, unit: WeightUnit) => {
    if (line.qtyUnit === unit) return
    patch(line.lineId, { qtyUnit: unit, qty: line.qty === '' ? '' : formatKgAs(toKg(line.qty, line.qtyUnit), unit) })
  }

  // A scanned code is exact: add that product to the delivery at once; only an ambiguous code lists candidates.
  async function scan(text: string) {
    const code = text.trim()
    if (!code) return
    setNotice(null)
    try {
      const entries = await source.search(code)
      const found = resolveScannedEntry(code, entries)
      if (found) {
        add(found)
        setQuery('')
      } else if (entries.length === 0) setNotice(t('scanNotFound', { code }))
      else setQuery(code)
    } catch (err) {
      fail(err)
    }
  }

  async function confirm() {
    setMessage(null)
    if (validLines(lines).length === 0) return setError(t('restockEnterQty'))
    if (!locationId) return setError(t('noLocation'))
    setError(null)
    setBusy(true)
    try {
      let count = savedCount
      if (count === null) {
        requestIdRef.current ??= Crypto.randomUUID()
        count = await source.save({ locationId, items: toBatchItems(lines), reason: note.trim() || null, requestId: requestIdRef.current })
        setSavedCount(count)
      }
      // New costs apply after the restock succeeds (item-level and variation-level each have their own update).
      for (const l of costLines(lines)) {
        if (l.variationId) await itemService.updateVariation({ id: l.variationId, cost: typedNumber(l.cost) })
        else await itemService.update({ id: l.itemId, cost: typedNumber(l.cost) })
      }
      setMessage(t('restockSuccess', { count }))
      clear()
      setNote('')
      setQuery('')
      onDone()
    } catch (err) {
      fail(err)
    } finally {
      setBusy(false)
    }
  }

  return { query, setQuery, searching: query.trim() !== '' && debounced !== '', search, lines, pending: validLines(lines).length, note, setNote, busy, locked, message, notice, error, currentOf, isAdded, add, remove, patch, changeUnit, scan, confirm, clear }
}
export type Restock = ReturnType<typeof useRestock>
