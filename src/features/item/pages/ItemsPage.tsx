import { Box, Layers, MapPin, Package as PackageIcon } from 'lucide-react-native'
import { useCallback, useRef, useState } from 'react'
import { useTranslation } from 'react-i18next'
import { Tabs } from '@/shared/ui/Tabs'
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
  const refreshItems = useRef<(() => Promise<unknown>) | null>(null)
  const onItemsChange = useCallback((n: number) => setCount(n), [])

  return (
    <AppScreen icon={PackageIcon} hue="amber"
      title={t('title')}
      subtitle={t('subtitle', { count })}
      withLocation={false}
      onRefresh={() => refreshItems.current?.()}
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
      {tab === 'items' ? <ItemList refreshRef={refreshItems} onItemsChange={onItemsChange} /> : null}
      {tab === 'categories' ? <CategoryList /> : null}
      {tab === 'locations' ? <BulkLocationAssign /> : null}
    </AppScreen>
  )
}
