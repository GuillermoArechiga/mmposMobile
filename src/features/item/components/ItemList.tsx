import { CardGridSkeleton, ListSkeleton } from '@/shared/ui/Skeleton'
import { LayoutGrid, List } from 'lucide-react-native'
import { useEffect, useMemo, useState, type RefObject } from 'react'
import { StyleSheet, View } from 'react-native'
import { useTranslation } from 'react-i18next'
import { useLiveQuery } from '@/shared/hooks/useLiveQuery'
import { queryKey } from '@/shared/query/queryState'
import { theme } from '@/shared/theme/theme'
import { Button } from '@/shared/ui/Button'
import { EmptyState } from '@/shared/ui/StateViews'
import { QueryBoundary } from '@/shared/ui/QueryBoundary'
import { SegmentedControl } from '@/shared/ui/SegmentedControl'
import { Tabs } from '@/shared/ui/Tabs'
import { SelectField } from '@/shared/ui/SelectField'
import { TextField } from '@/shared/ui/TextField'
import { categoryApi } from '@/features/category/services/categoryService'
import type { CategoryRow } from '@/features/category/schemas'
import { itemService } from '../services/itemService'
import type { Item } from '../schemas'
import { DeleteItemSheet } from './DeleteItemSheet'
import { ItemCard } from './ItemCard'
import { ItemFormSheet } from './ItemFormSheet'
import { ItemTable } from './ItemTable'

const SEARCH_DEBOUNCE_MS = 400
type Status = 'active' | 'off'
type View_ = 'cards' | 'list'

/** The web's product list: Active / Off tabs with counts, search, category filter, cards or list view. */
export function ItemList({ refreshRef, onItemsChange }: { refreshRef: RefObject<(() => Promise<unknown>) | null>; onItemsChange: (count: number) => void }) {
  const { t } = useTranslation('items')
  const [search, setSearch] = useState('')
  const [debounced, setDebounced] = useState('')
  const [categoryId, setCategoryId] = useState<string | null>(null)
  const [status, setStatus] = useState<Status>('active')
  const [view, setView] = useState<View_>('cards')
  const [target, setTarget] = useState<Item | 'new' | null>(null)
  const [deleteTarget, setDeleteTarget] = useState<Item | null>(null)

  useEffect(() => {
    const timer = setTimeout(() => setDebounced(search.trim()), SEARCH_DEBOUNCE_MS)
    return () => clearTimeout(timer)
  }, [search])

  const state = useLiveQuery<Item[]>({
    cacheKey: queryKey('all', 'items', { search: debounced, categoryId }),
    fetcher: () => itemService.list({ search: debounced, categoryId })
  })
  const categories = useLiveQuery<CategoryRow[]>({ cacheKey: queryKey('all', 'categoryRows'), fetcher: () => categoryApi.list() })

  // The page's pull-to-refresh reloads this list and its categories, and waits for both.
  const { refetch } = state
  const refetchCategories = categories.refetch
  useEffect(() => {
    refreshRef.current = () => Promise.all([refetch(), refetchCategories()])
    return () => {
      refreshRef.current = null
    }
  }, [refreshRef, refetch, refetchCategories])
  useEffect(() => onItemsChange(state.data?.length ?? 0), [state.data, onItemsChange])

  const allCategories = categories.data ?? []
  const nameOf = (id: string | null) => allCategories.find((c) => c.id === id)?.name ?? null
  const items = useMemo(() => state.data ?? [], [state.data])
  const counts = useMemo(() => ({ active: items.filter((i) => i.isActive).length, off: items.filter((i) => !i.isActive).length }), [items])
  const visible = useMemo(() => items.filter((i) => (status === 'off' ? !i.isActive : i.isActive)), [items, status])

  const changed = () => {
    setTarget(null)
    setDeleteTarget(null)
    void state.refetch()
  }

  return (
    <>
      <Button label={t('addProduct')} onPress={() => setTarget('new')} />
      <Tabs
        tabs={[
          { value: 'active', label: t('list.tabActive'), count: counts.active },
          { value: 'off', label: t('list.tabOff'), count: counts.off }
        ]}
        value={status}
        onChange={setStatus}
      />
      <TextField label={t('list.searchPlaceholder')} value={search} onChangeText={setSearch} autoCapitalize="none" autoCorrect={false} />
      <View style={styles.filters}>
        {allCategories.some((c) => c.isActive) ? (
          <View style={styles.flex}>
            <SelectField
              label={t('list.category')}
              value={categoryId ?? ''}
              placeholder={t('list.all')}
              options={[{ value: '', label: t('list.allProducts') }, ...allCategories.filter((c) => c.isActive).map((c) => ({ value: c.id, label: c.name }))]}
              onChange={(id) => setCategoryId(id || null)}
            />
          </View>
        ) : null}
      </View>
      <SegmentedControl
        options={[
          { value: 'cards', label: t('list.viewCards'), icon: LayoutGrid },
          { value: 'list', label: t('list.viewList'), icon: List }
        ]}
        value={view}
        onChange={setView}
      />

      <QueryBoundary state={state} skeleton={view === 'cards' ? <CardGridSkeleton count={6} /> : <ListSkeleton rows={8} />} onRetry={() => void state.refetch()}>
        {() =>
          visible.length === 0 ? (
            <EmptyState message={status === 'off' ? t('list.noOffProducts') : t('list.noProducts')} />
          ) : view === 'list' ? (
            <ItemTable items={visible} categoryName={nameOf} onEdit={(id) => setTarget(items.find((i) => i.id === id) ?? null)} />
          ) : (
            <View style={styles.grid}>
              {visible.map((item) => (
                <ItemCard
                  key={item.id}
                  item={item}
                  categoryName={nameOf(item.categoryId)}
                  onEdit={() => setTarget(item)}
                  onDelete={() => setDeleteTarget(item)}
                  onEnable={() => void itemService.setActive(item.id, true).then(() => state.refetch())}
                />
              ))}
            </View>
          )
        }
      </QueryBoundary>

      <ItemFormSheet target={target} categories={allCategories} onClose={() => setTarget(null)} onSaved={changed} />
      <DeleteItemSheet item={deleteTarget} onClose={() => setDeleteTarget(null)} onDone={changed} />
    </>
  )
}

const styles = StyleSheet.create({
  filters: { flexDirection: 'row', gap: theme.space.md },
  flex: { flex: 1 },
  grid: { flexDirection: 'row', flexWrap: 'wrap', gap: theme.space.md }
})
