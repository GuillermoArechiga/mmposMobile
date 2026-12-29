import { StyleSheet, View } from 'react-native'
import { useTranslation } from 'react-i18next'
import { useFormatters } from '@/shared/hooks/useFormatters'
import { useFormPhotos } from '@/shared/photo/photos'
import { PhotoThumb } from '@/shared/photo/ProductPhoto'
import { theme } from '@/shared/theme/theme'
import { Badge } from '@/shared/ui/Badge'
import { Card } from '@/shared/ui/Card'
import { Row } from '@/shared/ui/Row'
import { Text } from '@/shared/ui/Text'
import { getActiveVariations } from '../domain/itemType'
import type { Item } from '../schemas'
import { usePriceLabel } from './ItemCard'

/** The flat list view: each product, then its variations indented under it. */
export function ItemTable({ items, categoryName, onEdit }: { items: readonly Item[]; categoryName: (id: string | null) => string | null; onEdit: (id: string) => void }) {
  const { t } = useTranslation('items')
  const format = useFormatters()
  const priceLabel = usePriceLabel()
  const photos = useFormPhotos()
  // With photos every row keeps the space, so names stay aligned.
  const withPhotos = items.some((item) => item.photoId)
  return (
    <Card>
      {items.map((item) => (
        <View key={item.id}>
          <Row
            left={withPhotos ? <PhotoThumb source={photos} photoId={item.photoId} /> : undefined}
            title={item.name}
            subtitle={[categoryName(item.categoryId), item.sku, item.barcode].filter(Boolean).join(' · ')}
            right={
              <View style={styles.right}>
                <Text variant="money" style={styles.price}>
                  {priceLabel(item)}
                </Text>
                {!item.isActive ? <Badge label={t('list.offBadge')} tone="neutral" /> : null}
              </View>
            }
            onPress={() => onEdit(item.id)}
          />
          {getActiveVariations(item).map((variation) => (
            <View key={variation.id} style={styles.variation}>
              <Text variant="caption" tone="secondary" style={styles.flex} numberOfLines={1}>
                ↳ {variation.name}
              </Text>
              <Text variant="caption" weight="semibold">
                {format.money(variation.price)}
              </Text>
            </View>
          ))}
        </View>
      ))}
    </Card>
  )
}

const styles = StyleSheet.create({
  right: { alignItems: 'flex-end', gap: theme.space.xs },
  price: { fontSize: theme.fontSize.base },
  variation: { flexDirection: 'row', gap: theme.space.md, paddingLeft: theme.space.xl, paddingBottom: theme.space.sm },
  flex: { flex: 1 }
})
