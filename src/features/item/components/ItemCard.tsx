import { Pressable, StyleSheet, View } from 'react-native'
import { Package, Power, PowerOff, Trash2 } from 'lucide-react-native'
import { useFormatters } from '@/shared/hooks/useFormatters'
import { useFormPhotos } from '@/shared/photo/photos'
import { ProductPhoto } from '@/shared/photo/ProductPhoto'
import { theme } from '@/shared/theme/theme'
import { Badge } from '@/shared/ui/Badge'
import { cardBody, cardOutside } from '@/shared/ui/splitAccess'
import { Text } from '@/shared/ui/Text'
import { toneColors } from '@/shared/ui/tone'
import { getActiveVariations, priceRange } from '../domain/itemType'
import { useDesktopItems, useItemsText } from '../hooks/useDesktopItems'
import type { Item } from '../schemas'

/** Price label shown on cards and rows: "Variable Price", a range for variations, or the plain price. */
export function usePriceLabel() {
  const { t } = useItemsText()
  const format = useFormatters()
  return (item: Item): string => {
    if (item.variablePrice) return t('form.variablePrice')
    const range = priceRange(item)
    if (!range) return format.money(item.price)
    return range.min === range.max ? format.money(range.min) : `${format.money(range.min)} – ${format.money(range.max)}`
  }
}

type Props = { item: Item; categoryName: string | null; onEdit: () => void; onDelete: () => void; onEnable: () => void }

/** One product as a tile: icon, name, category, price, variation count, off badge and a turn-off / turn-on action. */
export function ItemCard({ item, categoryName, onEdit, onDelete, onEnable }: Props) {
  const { t } = useItemsText()
  const desktop = useDesktopItems() !== null
  const priceLabel = usePriceLabel()
  const photos = useFormPhotos()
  const TurnOff = desktop ? Trash2 : PowerOff
  const variations = getActiveVariations(item).length

  return (
    <Pressable onPress={onEdit} {...cardOutside} style={[styles.card, item.isActive ? null : styles.off]}>
      <View style={styles.body} {...cardBody(onEdit, [item.name, categoryName, priceLabel(item), item.isActive ? null : t('list.offBadge')].filter(Boolean).join(', '))}>
        {desktop && item.photoId ? (
          <View style={styles.strip}>
            <ProductPhoto source={photos} photoId={item.photoId} style={styles.stripPhoto} />
          </View>
        ) : (
          <ProductPhoto source={photos} photoId={item.photoId} style={[styles.icon, item.photoId ? styles.photo : null]}>
            <Package size={22} color={theme.color.textFaint} />
          </ProductPhoto>
        )}
        <Text weight="semibold" numberOfLines={1}>
          {item.name}
        </Text>
        {categoryName ? (
          <Text variant="label" numberOfLines={1}>
            {categoryName}
          </Text>
        ) : null}
        <Text weight="bold" tone="primary" numberOfLines={1}>
          {priceLabel(item)}
        </Text>
      </View>
      <View style={styles.footer}>
        {variations > 0 ? <Badge label={t('variationCount', { count: variations })} tone="neutral" /> : <View />}
        <Pressable onPress={item.isActive ? onDelete : onEnable} hitSlop={10} accessibilityRole="button" accessibilityLabel={item.isActive ? t(desktop ? 'categoryDelete' : 'turnOffProduct') : t('turnOnProduct')}>
          {item.isActive ? <TurnOff size={15} color={toneColors('error').fg} /> : <Power size={15} color={toneColors('success').fg} />}
        </Pressable>
      </View>
      {!item.isActive ? (
        <View style={styles.offBadge}>
          <Badge label={t('list.offBadge')} tone="neutral" />
        </View>
      ) : null}
    </Pressable>
  )
}

const styles = StyleSheet.create({
  card: { flexGrow: 1, gap: theme.space.xs, padding: theme.space.md, borderRadius: theme.radius.card, borderWidth: theme.borderWidth, borderColor: theme.color.border, backgroundColor: theme.color.surface },
  body: { gap: theme.space.xs },
  off: { opacity: 0.55 },
  icon: { height: 48, marginBottom: theme.space.sm },
  photo: { height: 96 },
  strip: { height: 48, alignItems: 'center', marginBottom: theme.space.sm, borderRadius: theme.radius.field, backgroundColor: theme.color.primaryTint, overflow: 'hidden' },
  stripPhoto: { width: 48, height: 48 },
  footer: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', marginTop: theme.space.xs },
  offBadge: { position: 'absolute', top: theme.space.sm, right: theme.space.sm }
})
