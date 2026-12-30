import { useMemo, useState } from 'react'
import { FlatList, Pressable, ScrollView, StyleSheet, View, type LayoutChangeEvent } from 'react-native'
import { Layers, ScanLine, Search } from 'lucide-react-native'
import { useTranslation } from 'react-i18next'
import { useFormatters } from '@/shared/hooks/useFormatters'
import { columnsFor } from '@/shared/layout/windowClass'
import { useMenuPhotos } from '@/shared/photo/photos'
import { ProductPhoto } from '@/shared/photo/ProductPhoto'
import { theme } from '@/shared/theme/theme'
import { Chip } from '@/shared/ui/Chip'
import { EmptyNote } from '@/shared/ui/EmptyNote'
import { IconButton } from '@/shared/ui/IconButton'
import { Text } from '@/shared/ui/Text'
import { TextField } from '@/shared/ui/TextField'
import { activeModifiers, activeVariations, filterMenu, priceRange } from '../domain/menu'
import type { Category, MenuItem } from '../schemas'

type Props = {
  items: MenuItem[]
  categories: Category[]
  locationId: string | null
  /** Units of each product already on the order (by product id): those cards show a count and stand out. */
  inCart?: Record<string, number>
  onPick: (item: MenuItem) => void
  onScan: () => void
  /** What a scanner plugged into the device types, ended with Enter. True when it was a product's code. */
  onCode: (code: string) => Promise<boolean>
  disabled?: boolean
}

/** The narrowest a product card may get. */
const CARD_MIN_WIDTH = 150

type Filler = { id: string; filler: true }

/**
 * The restaurant menu: a search (name, SKU, barcode) with camera scan, category chips, and a two-column grid of
 * products. A product already on the order is highlighted with how many there are, so the waiter sees what has been
 * taken without opening the order.
 */
export function MenuBrowser({ items, categories, locationId, inCart = {}, onPick, onScan, onCode, disabled }: Props) {
  const { t } = useTranslation('pos')
  const format = useFormatters()
  const photos = useMenuPhotos()
  const [categoryId, setCategoryId] = useState<string | null>(null)
  const [search, setSearch] = useState('')
  // Product cards in as many columns as fit this pane: two on a phone, three to five on a tablet.
  const [paneWidth, setPaneWidth] = useState(0)
  const columns = paneWidth > 0 ? columnsFor(paneWidth, CARD_MIN_WIDTH, theme.space.sm, 5) : 2
  const shown = useMemo(() => filterMenu(items, { locationId, categoryId, search }), [items, locationId, categoryId, search])
  // The last row is completed with empty cells, so a lone card does not stretch across a 4–5 column tablet row.
  const cells = useMemo<(MenuItem | Filler)[]>(() => {
    const missing = shown.length === 0 || columns < 2 ? 0 : (columns - (shown.length % columns)) % columns
    return [...shown, ...Array.from({ length: missing }, (_, i): Filler => ({ id: `filler-${i}`, filler: true }))]
  }, [shown, columns])
  const usedCategories = useMemo(() => categories.filter((c) => items.some((i) => i.categoryId === c.id)), [categories, items])

  /** A code goes to the order and leaves the box ready for the next one; anything else stays as a search. */
  const submit = async () => {
    const code = search.trim()
    if (code && (await onCode(code))) setSearch((now) => (now.trim() === code ? '' : now))
  }

  const priceOf = (item: MenuItem) => {
    const range = priceRange(item)
    if (item.soldByWeight) return `${format.money(item.price)}/kg`
    if (!range) return item.variablePrice ? t('menu.variablePrice') : format.money(item.price)
    return range.min === range.max ? format.money(range.min) : `${format.money(range.min)} – ${format.money(range.max)}`
  }

  /** "3 options" for a product with several variations, "Extras" when it only has modifiers, nothing otherwise. */
  const hintOf = (item: MenuItem) => {
    const variations = activeVariations(item).length
    if (variations > 1) return t('menu.optionsCount', { count: variations })
    return activeModifiers(item).length > 0 ? t('menu.extras') : null
  }

  return (
    <View style={styles.wrap} onLayout={(e: LayoutChangeEvent) => setPaneWidth(e.nativeEvent.layout.width)}>
      <View style={styles.searchRow}>
        <View style={styles.flex}>
          <TextField icon={Search} placeholder={t('menu.search')} value={search} onChangeText={setSearch} onClear={() => setSearch('')} autoCorrect={false} returnKeyType="search" forReader onSubmitEditing={() => void submit()} />
        </View>
        <IconButton icon={ScanLine} tone="primary" label={t('menu.scan')} onPress={onScan} />
      </View>

      {/* A fixed-height strip: a horizontal ScrollView on its own took whatever height the layout left it and clipped the chips. */}
      <View style={styles.chipStrip}>
        <ScrollView horizontal showsHorizontalScrollIndicator={false} keyboardShouldPersistTaps="handled" contentContainerStyle={styles.chips}>
          <Chip label={t('menu.all')} selected={categoryId === null} onPress={() => setCategoryId(null)} />
          {usedCategories.map((c) => (
            <Chip key={c.id} label={c.name} selected={categoryId === c.id} onPress={() => setCategoryId(c.id)} />
          ))}
        </ScrollView>
      </View>

      <FlatList
        data={cells}
        extraData={inCart}
        keyExtractor={(i) => i.id}
        // A FlatList cannot change its column count in place: a new key remounts it when the pane resizes.
        key={columns}
        numColumns={columns}
        columnWrapperStyle={columns > 1 ? styles.gridRow : undefined}
        contentContainerStyle={styles.grid}
        showsVerticalScrollIndicator={false}
        keyboardShouldPersistTaps="handled"
        ListEmptyComponent={<EmptyNote>{t('menu.empty')}</EmptyNote>}
        renderItem={({ item }) => {
          if ('filler' in item) return <View style={styles.filler} />
          const quantity = inCart[item.id] ?? 0
          const hint = hintOf(item)
          // Known before the picture arrives, so the card never changes size.
          const withPhoto = photos !== null && item.photoId !== null
          return (
            <Pressable
              onPress={() => onPick(item)}
              disabled={disabled}
              accessibilityRole="button"
              accessibilityLabel={quantity > 0 ? `${item.name}, ${priceOf(item)}, ${t('menu.onOrder', { count: quantity })}` : `${item.name}, ${priceOf(item)}`}
              style={({ pressed }) => [styles.card, quantity > 0 ? styles.cardOn : null, pressed ? styles.pressed : null, disabled ? styles.disabled : null]}
            >
              {withPhoto ? <ProductPhoto source={photos} photoId={item.photoId} style={styles.photo} /> : null}
              <Text weight="semibold" numberOfLines={2} style={quantity > 0 && !withPhoto ? styles.nameOn : null}>
                {item.name}
              </Text>
              <View style={styles.cardFoot}>
                <Text weight="semibold" tone={quantity > 0 ? 'primary' : 'default'} numberOfLines={1} style={styles.price}>
                  {priceOf(item)}
                </Text>
                {hint ? (
                  <View style={styles.hint}>
                    <Layers size={11} color={theme.color.textMuted} />
                    <Text variant="caption" tone="muted" numberOfLines={1}>
                      {hint}
                    </Text>
                  </View>
                ) : null}
              </View>
              {quantity > 0 ? (
                <View style={styles.badge}>
                  <Text variant="caption" weight="bold" style={styles.badgeText}>
                    {quantity}
                  </Text>
                </View>
              ) : null}
            </Pressable>
          )
        }}
      />
    </View>
  )
}

const styles = StyleSheet.create({
  wrap: { flex: 1, gap: theme.space.sm },
  flex: { flex: 1 },
  searchRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: theme.space.sm
  },
  chipStrip: { height: 48 },
  chips: {
    gap: theme.space.sm,
    alignItems: 'center',
    paddingRight: theme.gutter
  },
  grid: { gap: theme.space.sm, paddingBottom: theme.space.lg },
  gridRow: { gap: theme.space.sm },
  card: {
    flex: 1,
    minHeight: 92,
    justifyContent: 'space-between',
    gap: theme.space.sm,
    padding: theme.space.md,
    borderRadius: theme.radius.box,
    backgroundColor: theme.color.surface,
    borderWidth: theme.borderWidth,
    borderColor: theme.color.border
  },
  photo: { height: 88, alignSelf: 'stretch' },
  filler: { flex: 1 },
  cardOn: {
    borderColor: theme.color.primary,
    borderWidth: 1.5,
    backgroundColor: theme.color.primaryTint
  },
  nameOn: { paddingRight: 26 },
  pressed: { opacity: 0.8 },
  disabled: { opacity: theme.opacity.disabled },
  cardFoot: { gap: 2 },
  price: { fontVariant: ['tabular-nums'] },
  hint: { flexDirection: 'row', alignItems: 'center', gap: 4 },
  badge: {
    position: 'absolute',
    top: theme.space.sm,
    right: theme.space.sm,
    minWidth: 22,
    height: 22,
    paddingHorizontal: 6,
    borderRadius: 11,
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: theme.color.primary
  },
  badgeText: { color: theme.color.on.primary }
})
