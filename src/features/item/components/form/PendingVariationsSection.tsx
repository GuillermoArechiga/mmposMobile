import { useState } from 'react'
import { StyleSheet, View } from 'react-native'
import { Plus, Shirt, Trash2 } from 'lucide-react-native'
import { useTranslation } from 'react-i18next'
import { useFormatters } from '@/shared/hooks/useFormatters'
import { parseDecimal } from '@/shared/format/parseDecimal'
import { theme } from '@/shared/theme/theme'
import { Button } from '@/shared/ui/Button'
import { IconButton } from '@/shared/ui/IconButton'
import { SheetModal } from '@/shared/ui/SheetModal'
import { Text } from '@/shared/ui/Text'
import { TextField } from '@/shared/ui/TextField'
import { emptyStock, emptyVariationForm, validateVariationForm, type StockValues, type VariationFormValues } from '../../domain/itemForm'
import { DashedEmpty, FormSection } from './FormSection'
import { StockFields } from './InventorySection'

export type PendingVariation = { key: string; values: VariationFormValues; stock: StockValues }

/**
 * Variations of a product that is being added (nothing is saved until "Save product"): each with its own price and,
 * when the product tracks stock, its own starting quantity / alert / max right on its card, like the web.
 */
export function PendingVariationsSection({ rows, onChange, tracking, error }: { rows: PendingVariation[]; onChange: (rows: PendingVariation[]) => void; tracking: boolean; error: string | null }) {
  const { t } = useTranslation('items')
  const format = useFormatters()
  const [adding, setAdding] = useState(false)

  return (
    <FormSection icon={Shirt} title={t('variations.title')} right={<Button size="sm" icon={Plus} label={t('form.add')} onPress={() => setAdding(true)} block={false} />}>
      {rows.length === 0 ? (
        <DashedEmpty>{t('variations.empty')}</DashedEmpty>
      ) : (
        rows.map((row) => (
          <View key={row.key} style={styles.card}>
            <View style={styles.head}>
              <View style={styles.flex}>
                <Text weight="semibold" numberOfLines={1}>
                  {row.values.name}
                </Text>
                {[row.values.sku, row.values.barcode].some((c) => c.trim()) ? (
                  <Text variant="caption" tone="muted" numberOfLines={1}>
                    {[row.values.sku, row.values.barcode].filter((c) => c.trim()).join(' · ')}
                  </Text>
                ) : null}
              </View>
              <Text weight="semibold">{format.money(parseDecimal(row.values.price) ?? 0)}</Text>
              <IconButton icon={Trash2} tone="error" label={t('removeVariation')} onPress={() => onChange(rows.filter((r) => r.key !== row.key))} />
            </View>
            {tracking ? <StockFields compact value={row.stock} onChange={(stock) => onChange(rows.map((r) => (r.key === row.key ? { ...r, stock } : r)))} /> : null}
          </View>
        ))
      )}
      {error ? (
        <Text variant="caption" tone="error">
          {error}
        </Text>
      ) : null}

      <SheetModal visible={adding} title={t('variations.addVariation')} onClose={() => setAdding(false)}>
        {adding ? (
          <NewVariation
            onAdd={(values) => {
              onChange([...rows, { key: `${Date.now()}-${rows.length}`, values, stock: emptyStock() }])
              setAdding(false)
            }}
          />
        ) : null}
      </SheetModal>
    </FormSection>
  )
}

function NewVariation({ onAdd }: { onAdd: (values: VariationFormValues) => void }) {
  const { t } = useTranslation('items')
  const [values, setValues] = useState<VariationFormValues>(emptyVariationForm)
  const [submitted, setSubmitted] = useState(false)
  const errors = submitted ? validateVariationForm(values) : {}
  const set = (key: keyof VariationFormValues, value: string) => setValues((v) => ({ ...v, [key]: value }))
  const err = (key: 'name' | 'price' | 'cost') => (errors[key] ? t(errors[key] as string) : null)
  return (
    <>
      <TextField label={t('form.nameLabel')} value={values.name} onChangeText={(v) => set('name', v)} autoFocus error={err('name')} />
      <TextField label={t('form.price')} value={values.price} onChangeText={(v) => set('price', v)} keyboardType="decimal-pad" error={err('price')} />
      <TextField label={t('form.cost')} value={values.cost} onChangeText={(v) => set('cost', v)} keyboardType="decimal-pad" hint={t('initialCostHint')} error={err('cost')} />
      <TextField label={t('form.sku')} value={values.sku} onChangeText={(v) => set('sku', v)} onScan={(code) => set('sku', code)} autoCapitalize="characters" />
      <TextField label={t('form.barcode')} value={values.barcode} onChangeText={(v) => set('barcode', v)} onScan={(code) => set('barcode', code)} keyboardType="number-pad" />
      <Button
        label={t('form.add')}
        icon={Plus}
        onPress={() => {
          setSubmitted(true)
          if (Object.keys(validateVariationForm(values)).length === 0) onAdd(values)
        }}
      />
    </>
  )
}

const styles = StyleSheet.create({
  flex: { flex: 1, minWidth: 0 },
  card: { gap: theme.space.md, padding: theme.space.md, borderRadius: theme.radius.box, borderWidth: theme.borderWidth, borderColor: theme.color.border },
  head: { flexDirection: 'row', alignItems: 'center', gap: theme.space.md }
})
