import { useState } from 'react'
import { Pressable, StyleSheet, View } from 'react-native'
import { Check } from 'lucide-react-native'
import { useTranslation } from 'react-i18next'
import { parseDecimal } from '@/shared/format/parseDecimal'
import { useFormatters } from '@/shared/hooks/useFormatters'
import { photoOf, type PhotoSource } from '@/shared/photo/photoPlace'
import { useMenuPhotos } from '@/shared/photo/photos'
import { PhotoThumb } from '@/shared/photo/ProductPhoto'
import { theme } from '@/shared/theme/theme'
import { Button } from '@/shared/ui/Button'
import { SegmentedControl } from '@/shared/ui/SegmentedControl'
import { SheetModal } from '@/shared/ui/SheetModal'
import { Text } from '@/shared/ui/Text'
import { TextField } from '@/shared/ui/TextField'
import { activeModifiers, activeVariations, addActionFor, asksPrice, isUnitPrice, MAX_UNIT_PRICE, weightToQuantity } from '../domain/menu'
import type { MenuItem, MenuVariation } from '../schemas'

/** What `order:addItem` needs for one tap (the desktop's payload; the main adds who and where). */
export type NewLine = {
  itemId: string
  variationId: string | null
  unitPrice: number
  quantity: number
  modifiers: { modifierId: string; action: 'NORMAL'; price: number }[]
}

/**
 * Turns a tapped product into a line: straight away, or after asking for options, weight or price. Render
 * `sheets` once and call `start(item, variation?)` on each tap.
 */
export function useAddItem(onAdd: (line: NewLine) => void) {
  const [pending, setPending] = useState<{
    item: MenuItem
    kind: 'options' | 'weight' | 'price'
    variation: MenuVariation | null
  } | null>(null)

  function start(item: MenuItem, variation: MenuVariation | null = null) {
    // A scanned variation is already chosen: only modifiers would still need asking.
    const action = variation && activeModifiers(item).length === 0 ? (item.soldByWeight ? 'weight' : 'direct') : addActionFor(item)
    if (action === 'direct') {
      onAdd({
        itemId: item.id,
        variationId: variation?.id ?? null,
        unitPrice: variation?.price ?? item.price,
        quantity: 1,
        modifiers: []
      })
      return
    }
    setPending({ item, kind: action, variation })
  }

  const close = () => setPending(null)
  const done = (line: NewLine) => {
    setPending(null)
    onAdd(line)
  }

  const sheets = (
    <>
      <SheetModal visible={pending?.kind === 'options'} title={pending?.item.name ?? ''} onClose={close}>
        {pending?.kind === 'options' ? <OptionsForm key={pending.item.id} item={pending.item} preset={pending.variation} onDone={done} /> : null}
      </SheetModal>
      <SheetModal visible={pending?.kind === 'weight'} title={pending?.item.name ?? ''} onClose={close}>
        {pending?.kind === 'weight' ? <WeightForm key={pending.item.id} item={pending.item} variation={pending.variation} onDone={done} /> : null}
      </SheetModal>
      <SheetModal visible={pending?.kind === 'price'} title={pending?.item.name ?? ''} onClose={close}>
        {pending?.kind === 'price' ? <PriceForm key={pending.item.id} item={pending.item} onDone={done} /> : null}
      </SheetModal>
    </>
  )
  return { start, sheets }
}

function OptionsForm({ item, preset, onDone }: { item: MenuItem; preset: MenuVariation | null; onDone: (line: NewLine) => void }) {
  const { t } = useTranslation('pos')
  const format = useFormatters()
  const variations = activeVariations(item)
  const modifiers = activeModifiers(item)
  const [variationId, setVariationId] = useState<string | null>(preset?.id ?? (variations.length === 1 ? variations[0].id : null))
  const [picked, setPicked] = useState<string[]>([])
  const [submitted, setSubmitted] = useState(false)
  const variation = variations.find((v) => v.id === variationId) ?? null
  // An open price is typed here too: its own is only a placeholder.
  const openPrice = asksPrice(item)
  const [priceText, setPriceText] = useState('')
  const typedPrice = parseDecimal(priceText)
  const missingPrice = openPrice && !isUnitPrice(typedPrice)
  const base = openPrice ? (isUnitPrice(typedPrice) ? typedPrice : 0) : (variation?.price ?? item.price)
  const chosen = modifiers.filter((m) => picked.includes(m.id))
  const total = base + chosen.reduce((s, m) => s + (m.modifier?.price ?? 0), 0)
  const missingVariation = variations.length > 0 && !variation
  const photos = useMenuPhotos()
  const variationPhotos = photos && variations.some((v) => photoOf(item, v)) ? photos : null
  const extraPhotos = photos && modifiers.some((m) => m.modifier?.photoId) ? photos : null

  return (
    <>
      {openPrice ? <OpenPriceField value={priceText} onChange={setPriceText} submitted={submitted} /> : null}
      {variations.length > 0 ? (
        <View style={styles.group}>
          <Text variant="label">{t('options.variation')}</Text>
          {variations.map((v) => (
            <Option key={v.id} photos={variationPhotos} photoId={photoOf(item, v)} label={v.name} detail={format.money(v.price)} selected={v.id === variationId} onPress={() => setVariationId(v.id)} />
          ))}
          {submitted && missingVariation ? (
            <Text variant="caption" tone="error">
              {t('options.chooseVariation')}
            </Text>
          ) : null}
        </View>
      ) : null}
      {modifiers.length > 0 ? (
        <View style={styles.group}>
          <Text variant="label">{t('options.modifiers')}</Text>
          {modifiers.map((m) => (
            <Option
              key={m.id}
              multi
              photos={extraPhotos}
              photoId={m.modifier?.photoId ?? null}
              label={m.modifier?.name ?? ''}
              detail={`+${format.money(m.modifier?.price ?? 0)}`}
              selected={picked.includes(m.id)}
              onPress={() => setPicked((p) => (p.includes(m.id) ? p.filter((x) => x !== m.id) : [...p, m.id]))}
            />
          ))}
        </View>
      ) : null}
      <Button
        label={t('options.add', { total: format.money(total) })}
        onPress={() => {
          setSubmitted(true)
          if (missingVariation || missingPrice) return
          onDone({
            itemId: item.id,
            variationId: variation?.id ?? null,
            unitPrice: base,
            quantity: 1,
            modifiers: chosen.map((m) => ({
              modifierId: m.modifierId ?? m.modifier?.id ?? '',
              action: 'NORMAL',
              price: m.modifier?.price ?? 0
            }))
          })
        }}
      />
    </>
  )
}

/** `photos` is given when any option of the group has one: the others keep the space, so labels stay aligned. */
function Option({ label, detail, selected, onPress, multi, photos, photoId }: { photos: PhotoSource | null; photoId: string | null; label: string; detail: string; selected: boolean; onPress: () => void; multi?: boolean }) {
  return (
    <Pressable
      onPress={onPress}
      accessibilityRole={multi ? 'checkbox' : 'radio'}
      accessibilityState={multi ? { checked: selected } : { selected }}
      style={({ pressed }) => [styles.option, selected ? styles.optionOn : null, pressed ? styles.pressed : null]}
    >
      <View style={[multi ? styles.box : styles.radio, selected ? styles.markOn : null]}>{selected ? <Check size={13} color={theme.color.on.primary} strokeWidth={3} /> : null}</View>
      {!photos ? null : photoId ? <PhotoThumb source={photos} photoId={photoId} /> : <View style={styles.noPhoto} />}
      <Text weight={selected ? 'semibold' : 'regular'} style={styles.flex}>
        {label}
      </Text>
      <Text tone="secondary">{detail}</Text>
    </Pressable>
  )
}

function WeightForm({ item, variation, onDone }: { item: MenuItem; variation: MenuVariation | null; onDone: (line: NewLine) => void }) {
  const { t } = useTranslation('pos')
  const format = useFormatters()
  const pricePerKg = variation?.price ?? item.price
  const [mode, setMode] = useState<'grams' | 'amount'>(pricePerKg > 0 ? 'amount' : 'grams')
  const [value, setValue] = useState('')
  const [submitted, setSubmitted] = useState(false)
  const kg = weightToQuantity({
    mode,
    value: parseDecimal(value) ?? NaN,
    pricePerKg
  })
  // A code read while this is open types its digits here.
  const looksScanned = (parseDecimal(value) ?? 0) > MAX_UNIT_PRICE
  return (
    <>
      <Text tone="secondary">{t('weight.perKg', { price: format.money(pricePerKg) })}</Text>
      {/* Without a price per kilo there is no weight to work out from an amount. */}
      {pricePerKg > 0 ? (
        <SegmentedControl
          options={[
            { value: 'amount', label: t('weight.amount') },
            { value: 'grams', label: t('weight.grams') }
          ]}
          value={mode}
          onChange={(next) => {
            setMode(next)
            setValue('')
            setSubmitted(false)
          }}
        />
      ) : null}
      <TextField
        big
        prefix={mode === 'grams' ? 'g' : format.moneySymbol}
        value={value}
        onChangeText={setValue}
        keyboardType="decimal-pad"
        autoFocus
        placeholder={mode === 'grams' ? '250' : '50.00'}
        accessibilityLabel={mode === 'grams' ? t('weight.grams') : t('weight.amount')}
        error={submitted && kg === null ? t(looksScanned ? 'weight.scanned' : 'weight.invalid') : null}
      />
      {kg !== null ? (
        <Text weight="semibold">
          {t('weight.result', {
            kg: kg.toFixed(3),
            total: format.money(kg * pricePerKg)
          })}
        </Text>
      ) : null}
      <Button
        label={t('weight.add')}
        onPress={() => {
          setSubmitted(true)
          if (kg !== null)
            onDone({
              itemId: item.id,
              variationId: variation?.id ?? null,
              unitPrice: pricePerKg,
              quantity: kg,
              modifiers: []
            })
        }}
      />
    </>
  )
}

/** The price of a product without a fixed one. */
function OpenPriceField({ value, onChange, submitted }: { value: string; onChange: (text: string) => void; submitted: boolean }) {
  const { t } = useTranslation('pos')
  const { moneySymbol } = useFormatters()
  const price = parseDecimal(value)
  const problem = submitted && !isUnitPrice(price) ? t(price !== null && price > MAX_UNIT_PRICE ? 'weight.scanned' : 'price.invalid') : null
  return <TextField big prefix={moneySymbol} label={t('price.label')} value={value} onChangeText={onChange} keyboardType="decimal-pad" autoFocus placeholder="0.00" error={problem} />
}

function PriceForm({ item, onDone }: { item: MenuItem; onDone: (line: NewLine) => void }) {
  const { t } = useTranslation('pos')
  const [value, setValue] = useState('')
  const [submitted, setSubmitted] = useState(false)
  const price = parseDecimal(value)
  return (
    <>
      <OpenPriceField value={value} onChange={setValue} submitted={submitted} />
      <Button
        label={t('weight.add')}
        onPress={() => {
          setSubmitted(true)
          if (isUnitPrice(price))
            onDone({
              itemId: item.id,
              variationId: null,
              unitPrice: price,
              quantity: 1,
              modifiers: []
            })
        }}
      />
    </>
  )
}

const styles = StyleSheet.create({
  flex: { flex: 1 },
  group: { gap: theme.space.sm },
  option: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: theme.space.md,
    minHeight: theme.touch.minTarget,
    paddingVertical: theme.space.xs,
    paddingHorizontal: theme.space.md,
    borderRadius: theme.radius.field,
    borderWidth: theme.borderWidth,
    borderColor: theme.color.border
  },
  noPhoto: { width: 40 },
  optionOn: {
    borderColor: theme.color.primary,
    backgroundColor: theme.color.primaryTint
  },
  pressed: { opacity: 0.7 },
  radio: {
    width: 20,
    height: 20,
    borderRadius: 10,
    borderWidth: 1.5,
    borderColor: theme.color.textFaint,
    alignItems: 'center',
    justifyContent: 'center'
  },
  box: {
    width: 20,
    height: 20,
    borderRadius: 5,
    borderWidth: 1.5,
    borderColor: theme.color.textFaint,
    alignItems: 'center',
    justifyContent: 'center'
  },
  markOn: {
    borderColor: theme.color.primary,
    backgroundColor: theme.color.primary
  }
})
