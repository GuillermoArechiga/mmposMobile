import { Box, Layers, MapPin, Package as PackageIcon, Plus } from 'lucide-react-native'
import { useCallback, useRef, useState } from 'react'
import { StyleSheet } from 'react-native'
import { useTranslation } from 'react-i18next'
import { useLiveQuery } from '@/shared/hooks/useLiveQuery'
import type { PageControls } from '@/shared/hooks/pageControls'
import { queryKey } from '@/shared/query/queryState'
import { theme } from '@/shared/theme/theme'
import { Card } from '@/shared/ui/Card'
import { Tabs } from '@/shared/ui/Tabs'
import { CategoryAddForm, CategoryEditForm } from '@/features/category/components/CategoryForms'
import { CategoryList } from '@/features/category/pages/CategoryList'
import type { CategoryRow } from '@/features/category/schemas'
import { categoryApi } from '@/features/category/services/categoryService'
import { AppScreen } from '@/features/shell/components/AppScreen'
import { BulkLocationAssign } from '../components/BulkLocationAssign'
import { ItemForm } from '../components/ItemForm'
import { ItemList } from '../components/ItemList'
import { DesktopItemsProvider, useDesktopItems, useItemsText, type DesktopItems } from '../hooks/useDesktopItems'
import type { Item } from '../schemas'

type Tab = 'items' | 'categories' | 'locations'

type Form = { kind: 'item'; target: Item | 'new'; variationId: string | null } | { kind: 'category'; target: CategoryRow | 'new' }

/** The Products page: products, categories and bulk location assignment; the header's button adds to the open tab. */
export function ItemsPage({ desktop }: { /** On a main POS: its pages are the desktop's, with each form as a page of its own. */ desktop?: DesktopItems }) {
  return (
    <DesktopItemsProvider value={desktop ?? null}>
      <Page />
    </DesktopItemsProvider>
  )
}

function Page() {
  const { t } = useItemsText()
  const { t: tPlain } = useTranslation('items')
  const desktop = useDesktopItems() !== null
  const [tab, setTab] = useState<Tab>('items')
  const [form, setForm] = useState<Form | null>(null)
  const [count, setCount] = useState(0)
  const controls = useRef<PageControls | null>(null)
  const onItemsChange = useCallback((n: number) => setCount(n), [])

  if (form) {
    const close = () => setForm(null)
    // What was still being saved when the form closed: the list is already back and read the old data.
    const saved = () => void controls.current?.refresh()
    const adding = form.target === 'new'
    const title = form.kind === 'item' ? t(adding ? 'addProduct' : 'editProduct') : t(adding ? 'addCategory' : 'categoryEditTitle')
    return (
      <AppScreen key={form.target === 'new' ? 'new' : form.target.id} icon={form.kind === 'item' ? PackageIcon : Layers} hue="amber" title={title} subtitle={form.target === 'new' ? null : form.target.name} backTo={close}>
        {form.kind === 'item' ? (
          <ItemPage target={form.target} variationId={form.variationId} onClose={close} onChanged={saved} onOpen={(item) => setForm({ kind: 'item', target: item, variationId: null })} />
        ) : (
          <Card style={styles.category}>{form.target === 'new' ? <CategoryAddForm onClose={close} /> : <CategoryEditForm category={form.target} onSaved={saved} onClose={close} />}</Card>
        )}
      </AppScreen>
    )
  }

  const add = tab === 'items' ? t('addProduct') : tab === 'categories' ? t('addCategory') : null

  return (
    <AppScreen
      icon={PackageIcon}
      hue="amber"
      // The desktop counts them in the list.
      title={tPlain('title')}
      subtitle={desktop ? null : t('subtitle', { count })}
      location={tab === 'items' ? 'items' : undefined}
      onRefresh={() => controls.current?.refresh()}
      actions={add ? [{ label: add, icon: Plus, primary: true, onPress: () => controls.current?.add() }] : undefined}
    >
      <Tabs
        tabs={[
          { value: 'items', label: t('title'), icon: Box },
          { value: 'categories', label: t('categories'), icon: Layers },
          { value: 'locations', label: t('bulkLocationsTitle'), icon: MapPin }
        ]}
        value={tab}
        onChange={setTab}
      />
      {tab === 'items' ? <ItemList controlsRef={controls} onItemsChange={onItemsChange} onOpen={desktop ? (target, variationId) => setForm({ kind: 'item', target, variationId }) : undefined} /> : null}
      {tab === 'categories' ? <CategoryList controlsRef={controls} onOpen={desktop ? (target) => setForm({ kind: 'category', target }) : undefined} /> : null}
      {tab === 'locations' ? <BulkLocationAssign /> : null}
    </AppScreen>
  )
}

function ItemPage({ target, variationId, onClose, onChanged, onOpen }: { target: Item | 'new'; variationId: string | null; onClose: () => void; onChanged: () => void; onOpen: (item: Item) => void }) {
  const categories = useLiveQuery<CategoryRow[]>({ cacheKey: queryKey('all', 'categoryRows'), fetcher: () => categoryApi.list() })
  return <ItemForm target={target} variationId={variationId} categories={categories.data ?? []} onClose={onClose} onSaved={onClose} onChanged={onChanged} onOpenExisting={onOpen} />
}

const styles = StyleSheet.create({ category: { gap: theme.space.lg } })
