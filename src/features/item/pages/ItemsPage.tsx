import { useCallback, useState } from 'react'
import { useTranslation } from 'react-i18next'
import { SegmentedControl } from '@/shared/ui/SegmentedControl'
import { CategoryList } from '@/features/category/pages/CategoryList'
import { AppScreen } from '@/features/shell/components/AppScreen'
import { BulkLocationAssign } from '../components/BulkLocationAssign'
import { ItemList } from '../components/ItemList'

type Tab = 'items' | 'categories' | 'locations'

/** The web's Products page: the product list and the categories. */
export function ItemsPage() {
  const { t } = useTranslation('items')
  const [tab, setTab] = useState<Tab>('items')
  const [count, setCount] = useState(0)
  const [refreshKey, setRefreshKey] = useState(0)
  const [refreshing, setRefreshing] = useState(false)
  const onItemsChange = useCallback((n: number) => setCount(n), [])

  return (
    <AppScreen
      title={t('title')}
      subtitle={t('subtitle', { count })}
      withLocation={false}
      refreshing={refreshing}
      onRefresh={() => {
        setRefreshing(true)
        setRefreshKey((k) => k + 1)
        setTimeout(() => setRefreshing(false), 600)
      }}
    >
      <SegmentedControl
        options={[
          { value: 'items', label: t('title') },
          { value: 'categories', label: t('categories') },
          { value: 'locations', label: t('bulkLocationsTitle') }
        ]}
        value={tab}
        onChange={setTab}
      />
      {tab === 'items' ? <ItemList refreshKey={refreshKey} onItemsChange={onItemsChange} /> : null}
      {tab === 'categories' ? <CategoryList /> : null}
      {tab === 'locations' ? <BulkLocationAssign /> : null}
    </AppScreen>
  )
}
