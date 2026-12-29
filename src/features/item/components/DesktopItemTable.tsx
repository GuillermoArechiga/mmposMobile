import { StyleSheet, View } from 'react-native'
import { useFormatters } from '@/shared/hooks/useFormatters'
import { useFormPhotos } from '@/shared/photo/photos'
import { PhotoThumb } from '@/shared/photo/ProductPhoto'
import { theme } from '@/shared/theme/theme'
import { Badge } from '@/shared/ui/Badge'
import { DataTable, type Column } from '@/shared/ui/DataTable'
import { Text } from '@/shared/ui/Text'
import { itemTableRows, type ItemTableRow } from '../domain/itemTable'
import { useItemsText } from '../hooks/useDesktopItems'
import type { Item } from '../schemas'

/** The desktop's list view. A row opens its product, on its variation. */
export function DesktopItemTable({ items, categoryName, onEdit }: { items: readonly Item[]; categoryName: (id: string | null) => string | null; onEdit: (itemId: string, variationId: string | null) => void }) {
  const { t } = useItemsText()
  const format = useFormatters()
  const photos = useFormPhotos()
  const amount = (value: number | null, perKg: boolean) => (value === null ? null : `${format.money(value)}${perKg ? '/kg' : ''}`)
  const price = (row: ItemTableRow) => amount(row.price, row.perKg) ?? t('form.variablePrice')
  const columns: Column<ItemTableRow>[] = [
    {
      key: 'name',
      label: t('form.productName'),
      width: 210,
      cell: (row) => (
        <View style={styles.product}>
          <PhotoThumb source={photos} photoId={row.photoId} />
          <View style={styles.names}>
            <Text weight="semibold" numberOfLines={1}>
              {row.name}
            </Text>
            {row.variationName ? (
              <Text variant="caption" tone="muted" numberOfLines={1}>
                {row.variationName}
              </Text>
            ) : null}
          </View>
        </View>
      )
    },
    { key: 'category', label: t('form.category'), width: 120, cell: (row) => categoryName(row.categoryId) },
    { key: 'sku', label: t('form.sku'), width: 110, cell: (row) => row.sku },
    { key: 'barcode', label: t('form.barcode'), width: 130, cell: (row) => row.barcode },
    {
      key: 'price',
      label: t('form.price'),
      width: 110,
      right: true,
      cell: (row) => (
        <Text weight="semibold" numberOfLines={1} style={styles.right}>
          {price(row)}
        </Text>
      )
    },
    { key: 'cost', label: t('form.cost'), width: 100, right: true, cell: (row) => amount(row.cost, row.perKg) },
    { key: 'margin', label: t('form.revenue'), width: 100, right: true, cell: (row) => amount(row.margin, row.perKg) },
    { key: 'status', label: t('list.status'), width: 90, cell: (row) => <Badge label={row.active ? t('list.active') : t('list.inactive')} tone={row.active ? 'success' : 'neutral'} /> }
  ]
  return (
    <DataTable
      columns={columns}
      rows={itemTableRows(items)}
      rowKey={(row) => row.key}
      onPress={(row) => onEdit(row.itemId, row.variationId)}
      rowLabel={(row) => [row.name, row.variationName, price(row)].filter(Boolean).join(', ')}
    />
  )
}

const styles = StyleSheet.create({
  product: { flexDirection: 'row', alignItems: 'center', gap: theme.space.sm },
  names: { flex: 1, minWidth: 0 },
  right: { textAlign: 'right' }
})
