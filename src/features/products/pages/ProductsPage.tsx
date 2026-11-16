import { useState } from 'react'
import { useTranslation } from 'react-i18next'
import { ManagerScreen } from '@/features/manager/components/ManagerScreen'
import { SegmentedControl } from '@/shared/ui/SegmentedControl'
import { CatalogList } from '../components/CatalogList'
import { StockList } from '../components/StockList'
import { CategoriesList } from '@/features/category/pages/CategoriesList'

type Tab = 'products' | 'categories' | 'stock'

/** "Products": the catalog (read-only) and the location's stock (with quick adjustments). */
export function ProductsPage() {
  const { t } = useTranslation('products')
  const [tab, setTab] = useState<Tab>('products')
  const [refreshing, setRefreshing] = useState(false)
  const [refreshKey, setRefreshKey] = useState(0)

  return (
    <ManagerScreen
      title={t('title')}
      refreshing={refreshing}
      onRefresh={() => {
        setRefreshing(true)
        setRefreshKey((k) => k + 1)
        setTimeout(() => setRefreshing(false), 600)
      }}
    >
      <SegmentedControl
        options={[
          { value: 'products', label: t('tabProducts') },
          { value: 'categories', label: t('tabCategories') },
          { value: 'stock', label: t('tabStock') }
        ]}
        value={tab}
        onChange={setTab}
      />
      {tab === 'products' ? <CatalogList refreshKey={refreshKey} /> : null}
      {tab === 'categories' ? <CategoriesList /> : null}
      {tab === 'stock' ? <StockList refreshKey={refreshKey} /> : null}
    </ManagerScreen>
  )
}
