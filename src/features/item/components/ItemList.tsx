import { serverText } from '@/i18n/serverText'
import { ResponsiveGrid } from '@/shared/ui/ResponsiveGrid'
import { CardGridSkeleton, ListSkeleton } from '@/shared/ui/Skeleton'
import { CircleDot, LayoutGrid, List, Search, Tags } from 'lucide-react-native'
import { useEffect, useMemo, useState, type RefObject } from 'react'
import { Pressable, StyleSheet, View } from 'react-native'
import { useTranslation } from 'react-i18next'
import { toAppError, userMessageKey } from '@/shared/api/errors'
import type { PageControls } from '@/shared/hooks/pageControls'
import { useLiveQuery } from '@/shared/hooks/useLiveQuery'
import { useProgressiveList } from '@/shared/hooks/useProgressiveList'
import { queryKey } from '@/shared/query/queryState'
import { theme } from '@/shared/theme/theme'
import { ChoicePicker } from '@/shared/ui/ChoicePicker'
import { EmptyState } from '@/shared/ui/StateViews'
import { QueryBoundary } from '@/shared/ui/QueryBoundary'
import { Text } from '@/shared/ui/Text'
import { TextField } from '@/shared/ui/TextField'
import { TextLink } from '@/shared/ui/TextLink'
import { toneColors } from '@/shared/ui/tone'
import { categoryApi } from '@/features/category/services/categoryService'
import type { CategoryRow } from '@/features/category/schemas'
import { ALL_CATEGORIES, categoryCounts, filterItems, NO_CATEGORY, statusCounts, type ItemStatus } from '../domain/itemFilters'
import { itemService } from '../services/itemService'
import type { Item } from '../schemas'
import { activationConflicts } from '../domain/reactivation'
import { DeleteItemSheet } from './DeleteItemSheet'
import { ItemCard } from './ItemCard'
import { ItemFormSheet } from './ItemFormSheet'
import { ItemTable } from './ItemTable'
import { ReactivateSheet, type Reactivation } from './ReactivateSheet'

const SEARCH_DEBOUNCE_MS = 400
type View_ = 'cards' | 'list'

/**
 * The web's product list. Toolbar: search with a cards/list toggle, then Category and Status pickers (with counts).
 * Search runs on the server; category and status filter the loaded list, so every choice can show its count.
 * "Add product" is the page's header button (registered through `controlsRef`).
 */
export function ItemList({ controlsRef, onItemsChange }: { controlsRef: RefObject<PageControls | null>; onItemsChange: (count: number) => void }) {
  const { t } = useTranslation('items')
  const { t: tCommon } = useTranslation('common')
  const [search, setSearch] = useState('')
  const [debounced, setDebounced] = useState('')
  const [categoryId, setCategoryId] = useState<string>(ALL_CATEGORIES)
  const [status, setStatus] = useState<ItemStatus>('active')
  const [view, setView] = useState<View_>('cards')
  const [target, setTarget] = useState<Item | 'new' | null>(null)
  const [deleteTarget, setDeleteTarget] = useState<Item | null>(null)
  const [reactivation, setReactivation] = useState<Reactivation | null>(null)
  const [turnOnError, setTurnOnError] = useState<string | null>(null)

  useEffect(() => {
    const timer = setTimeout(() => setDebounced(search.trim()), SEARCH_DEBOUNCE_MS)
    return () => clearTimeout(timer)
  }, [search])

  const state = useLiveQuery<Item[]>({
    cacheKey: queryKey('all', 'items', { search: debounced }),
    fetcher: () => itemService.list({ search: debounced, categoryId: null })
  })
  const categories = useLiveQuery<CategoryRow[]>({ cacheKey: queryKey('all', 'categoryRows'), fetcher: () => categoryApi.list() })

  // The page's pull-to-refresh and header "Add product" reach this list through `controlsRef`.
  const { refetch } = state
  const refetchCategories = categories.refetch
  useEffect(() => {
    controlsRef.current = { refresh: () => Promise.all([refetch(), refetchCategories()]), add: () => setTarget('new') }
    return () => {
      controlsRef.current = null
    }
  }, [controlsRef, refetch, refetchCategories])
  useEffect(() => onItemsChange(state.data?.length ?? 0), [state.data, onItemsChange])

  const allCategories = categories.data ?? []
  const nameOf = (id: string | null) => allCategories.find((c) => c.id === id)?.name ?? null
  const items = useMemo(() => state.data ?? [], [state.data])
  const visible = useMemo(() => filterItems(items, { status, categoryId }), [items, status, categoryId])
  const shown = useProgressiveList(visible, `${debounced}|${status}|${categoryId}|${view}`, view === 'cards' ? 20 : 40)
  const byStatus = useMemo(() => statusCounts(items, categoryId), [items, categoryId])
  const byCategory = useMemo(() => categoryCounts(items, status), [items, status])
  const loaded = state.data !== null
  const count = (n: number | undefined) => (loaded ? (n ?? 0) : undefined)

  const categoryOptions = [
    { value: ALL_CATEGORIES, label: t('list.allProducts'), short: t('list.all'), count: count(byCategory[ALL_CATEGORIES]) },
    ...allCategories.filter((c) => c.isActive || c.id === categoryId).map((c) => ({ value: c.id, label: c.name, count: count(byCategory[c.id]) })),
    ...((byCategory[NO_CATEGORY] ?? 0) > 0 || categoryId === NO_CATEGORY ? [{ value: NO_CATEGORY, label: t('form.noCategory'), count: count(byCategory[NO_CATEGORY]) }] : [])
  ]
  const filtering = Boolean(search) || categoryId !== ALL_CATEGORIES || status !== 'active'
  const clear = () => {
    setSearch('')
    setCategoryId(ALL_CATEGORIES)
    setStatus('active')
  }

  const changed = () => {
    setTarget(null)
    setDeleteTarget(null)
    void state.refetch()
  }

  // A product whose name, SKU or barcode is now used by another one is not turned on straight away: the user decides
  // what to do first. Compared against every product, not only the ones the search shows.
  const turnOn = async (item: Item) => {
    setTurnOnError(null)
    try {
      const all = await itemService.list()
      if (activationConflicts(all, item).length) return setReactivation({ item, items: all })
      await itemService.setActive(item.id, true)
      await state.refetch()
    } catch (err) {
      const failure = toAppError(err)
      setTurnOnError(serverText(failure.serverMessage) ?? tCommon(userMessageKey(failure)))
    }
  }

  const reactivated = () => {
    setReactivation(null)
    void state.refetch()
  }

  return (
    <>
      <View style={styles.toolbar}>
        {turnOnError ? (
          <Text variant="caption" tone="error" accessibilityLiveRegion="polite">
            {turnOnError}
          </Text>
        ) : null}
        <View style={styles.row}>
          <View style={styles.flex}>
            <TextField
              icon={Search}
              placeholder={t('list.searchPlaceholder')}
              value={search}
              onChangeText={setSearch}
              onClear={() => setSearch('')}
              clearLabel={t('list.clearSearch')}
              onScan={setSearch}
              autoCapitalize="none"
              autoCorrect={false}
              returnKeyType="search"
            />
          </View>
          <Pressable
            onPress={() => setView((v) => (v === 'cards' ? 'list' : 'cards'))}
            accessibilityRole="button"
            accessibilityLabel={view === 'cards' ? t('list.viewList') : t('list.viewCards')}
            style={({ pressed }) => [styles.iconButton, pressed ? styles.pressed : null]}
          >
            {view === 'cards' ? <List size={18} color={theme.color.text} /> : <LayoutGrid size={18} color={theme.color.text} />}
          </Pressable>
        </View>
        <View style={styles.row}>
          <View style={styles.half}>
            <ChoicePicker icon={Tags} title={t('list.category')} options={categoryOptions} value={categoryId} onChange={setCategoryId} />
          </View>
          <View style={styles.half}>
            <ChoicePicker
              icon={CircleDot}
              title={t('list.status')}
              options={[
                { value: 'active', label: t('list.tabActive'), count: count(byStatus.active), dot: toneColors('success').fg },
                { value: 'off', label: t('list.tabOff'), count: count(byStatus.off), dot: theme.color.textMuted }
              ]}
              value={status}
              onChange={setStatus}
              detail={loaded ? String(status === 'off' ? byStatus.off : byStatus.active) : undefined}
            />
          </View>
        </View>
        {filtering ? (
          <View style={styles.results}>
            <Text variant="caption" tone="muted">
              {t('subtitle', { count: visible.length })}
            </Text>
            <TextLink label={tCommon('clearFilters')} onPress={clear} />
          </View>
        ) : null}
      </View>

      <QueryBoundary state={state} skeleton={view === 'cards' ? <CardGridSkeleton count={6} /> : <ListSkeleton rows={8} />} onRetry={() => void state.refetch()}>
        {() =>
          visible.length === 0 ? (
            <EmptyState message={status === 'off' ? t('list.noOffProducts') : t('list.noProducts')} />
          ) : view === 'list' ? (
            <ItemTable items={shown} categoryName={nameOf} onEdit={(id) => setTarget(items.find((i) => i.id === id) ?? null)} />
          ) : (
            <ResponsiveGrid minItem={170} max={5}>
              {shown.map((item) => (
                <ItemCard
                  key={item.id}
                  item={item}
                  categoryName={nameOf(item.categoryId)}
                  onEdit={() => setTarget(item)}
                  onDelete={() => setDeleteTarget(item)}
                  onEnable={() => void turnOn(item)}
                />
              ))}
            </ResponsiveGrid>
          )
        }
      </QueryBoundary>

      <ItemFormSheet target={target} categories={allCategories} onClose={() => setTarget(null)} onSaved={changed} onChanged={() => void state.refetch()} onOpenExisting={setTarget} />
      <DeleteItemSheet item={deleteTarget} onClose={() => setDeleteTarget(null)} onDone={changed} />
      <ReactivateSheet target={reactivation} onClose={() => setReactivation(null)} onActivated={reactivated} onRemoved={reactivated} />
    </>
  )
}

const styles = StyleSheet.create({
  toolbar: { gap: theme.space.sm },
  row: { flexDirection: 'row', alignItems: 'center', gap: theme.space.sm },
  flex: { flex: 1 },
  half: { flex: 1, minWidth: 0 },
  iconButton: { width: 46, height: 46, alignItems: 'center', justifyContent: 'center', borderRadius: theme.radius.field, borderWidth: theme.borderWidth, borderColor: theme.color.border, backgroundColor: theme.color.surface },
  pressed: { backgroundColor: theme.color.primaryTint, borderColor: theme.color.primary },
  results: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: theme.space.md, paddingTop: theme.space.xs }
})
