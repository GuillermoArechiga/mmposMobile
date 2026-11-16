import { Box, Layers, MapPin, Package as PackageIcon, Plus } from 'lucide-react-native'
import { useCallback, useRef, useState } from 'react'
import { useTranslation } from 'react-i18next'
import type { PageControls } from '@/shared/hooks/pageControls'
import { Tabs } from '@/shared/ui/Tabs'
import { CategoryList } from '@/features/category/pages/CategoryList'
import { AppScreen } from '@/features/shell/components/AppScreen'
import { BulkLocationAssign } from '../components/BulkLocationAssign'
import { ItemList } from '../components/ItemList'

type Tab = 'items' | 'categories' | 'locations'

/** The web's Products page: products, categories and bulk location assignment; the header's button adds to the open tab. */
export function ItemsPage() {
  const { t } = useTranslation('items')
  const [tab, setTab] = useState<Tab>('items')
  const [count, setCount] = useState(0)
  const controls = useRef<PageControls | null>(null)
  const onItemsChange = useCallback((n: number) => setCount(n), [])

  const add = tab === 'items' ? t('addProduct') : tab === 'categories' ? t('addCategory') : null

  return (
    <AppScreen
      icon={PackageIcon}
      hue="amber"
      title={t('title')}
      subtitle={t('subtitle', { count })}
      withLocation={false}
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
      {tab === 'items' ? <ItemList controlsRef={controls} onItemsChange={onItemsChange} /> : null}
      {tab === 'categories' ? <CategoryList controlsRef={controls} /> : null}
      {tab === 'locations' ? <BulkLocationAssign /> : null}
    </AppScreen>
  )
}
