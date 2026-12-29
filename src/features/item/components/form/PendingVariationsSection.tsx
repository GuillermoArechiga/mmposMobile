import { useState } from 'react'
import { StyleSheet, View } from 'react-native'
import { Pencil, Plus, Shirt, Trash2 } from 'lucide-react-native'
import { useTranslation } from 'react-i18next'
import { useFormatters } from '@/shared/hooks/useFormatters'
import { parseDecimal } from '@/shared/format/parseDecimal'
import { useFormPhotos } from '@/shared/photo/photos'
import { PhotoThumb } from '@/shared/photo/ProductPhoto'
import { theme } from '@/shared/theme/theme'
import { Button } from '@/shared/ui/Button'
import { IconButton } from '@/shared/ui/IconButton'
import { SheetModal } from '@/shared/ui/SheetModal'
import { Text } from '@/shared/ui/Text'
import { TextField } from '@/shared/ui/TextField'
import { findCodeConflicts } from '../../domain/duplicates'
import type { Item } from '../../schemas'
import { emptyStock, emptyVariationForm, validateVariationForm, type StockValues, type VariationFormValues } from '../../domain/itemForm'
import { usePhotoUpload } from '../../hooks/usePhotoUpload'
import { DashedEmpty, FormSection } from './FormSection'
import { StockFields } from './InventorySection'
import { PhotoField } from './PhotoField'

export type PendingVariation = { key: string; values: VariationFormValues; photoId: string | null; stock: StockValues }

/**
 * Variations of a product that is being added (nothing is saved until "Save product"): each with its own price and,
 * when the product tracks stock, its own starting quantity / alert / max right on its card, like the web.
 */
export function PendingVariationsSection({ rows, onChange, tracking, error, catalog }: { rows: PendingVariation[]; onChange: (rows: PendingVariation[]) => void; tracking: boolean; error: string | null; catalog: Item[] }) {
  const { t } = useTranslation('items')
  const format = useFormatters()
  const photos = useFormPhotos()
  // 'new' adds one; a row's key reopens that row, so a repeated code is fixed in place instead of deleting and re-adding.
  const [editing, setEditing] = useState<string | 'new' | null>(null)
  const editedRow = editing && editing !== 'new' ? rows.find((r) => r.key === editing) : undefined

  return (
    <FormSection icon={Shirt} title={t('variations.title')} right={<Button size="sm" icon={Plus} label={t('form.add')} onPress={() => setEditing('new')} block={false} />}>
      {rows.length === 0 ? (
        <DashedEmpty>{t('variations.empty')}</DashedEmpty>
      ) : (
        rows.map((row) => (
          <View key={row.key} style={styles.card}>
            <View style={styles.head}>
              {rows.some((r) => r.photoId) ? <PhotoThumb source={photos} photoId={row.photoId} /> : null}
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
              <IconButton icon={Pencil} label={t('editPendingVariation')} onPress={() => setEditing(row.key)} />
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

      <SheetModal visible={editing !== null} title={editedRow ? t('editPendingVariation') : t('variations.addVariation')} onClose={() => setEditing(null)}>
        {editing ? (
          <NewVariation
            key={editing}
            initial={editedRow?.values}
            initialPhotoId={editedRow?.photoId ?? null}
            catalog={catalog}
            siblings={rows.filter((r) => r.key !== editing).map((r) => r.values)}
            onAdd={(values, photoId) => {
              if (editedRow) onChange(rows.map((r) => (r.key === editedRow.key ? { ...r, values, photoId } : r)))
              else onChange([...rows, { key: `${Date.now()}-${rows.length}`, values, photoId, stock: emptyStock() }])
              setEditing(null)
            }}
          />
        ) : null}
      </SheetModal>
    </FormSection>
  )
}

function NewVariation({ initial, initialPhotoId, catalog, siblings, onAdd }: { initial?: VariationFormValues; initialPhotoId: string | null; catalog: Item[]; siblings: VariationFormValues[]; onAdd: (values: VariationFormValues, photoId: string | null) => void }) {
  const { t } = useTranslation('items')
  const [values, setValues] = useState<VariationFormValues>(initial ?? emptyVariationForm())
  const [submitted, setSubmitted] = useState(false)
  const [busy, setBusy] = useState(false)
  const photo = usePhotoUpload(initialPhotoId)
  const errors = submitted ? validateVariationForm(values) : {}
  const set = (key: keyof VariationFormValues, value: string) => setValues((v) => ({ ...v, [key]: value }))
  // A product that has variations does not save its own codes, so only the catalog and the other pending rows can hold them.
  const taken = findCodeConflicts(catalog, values, { others: siblings })
  const codeError = (key: 'sku' | 'barcode') => (taken[key] !== undefined ? t(`codeTaken.${key}`, { name: taken[key] }) : null)
  const err = (key: 'name' | 'price' | 'cost') => (errors[key] ? t(errors[key] as string) : null)

  async function add() {
    setSubmitted(true)
    if (Object.keys(taken).length > 0 || Object.keys(validateVariationForm(values)).length > 0) return
    setBusy(true)
    const { settled, photoId } = await photo.settle()
    setBusy(false)
    if (settled) onAdd(values, photoId)
  }

  return (
    <>
      <PhotoField photo={photo} size="small" hint={t('photo.variationHint')} disabled={busy} />
      <TextField label={t('form.nameLabel')} value={values.name} onChangeText={(v) => set('name', v)} autoFocus error={err('name')} />
      <TextField label={t('form.price')} value={values.price} onChangeText={(v) => set('price', v)} keyboardType="decimal-pad" error={err('price')} />
      <TextField label={t('form.cost')} value={values.cost} onChangeText={(v) => set('cost', v)} keyboardType="decimal-pad" hint={t('initialCostHint')} error={err('cost')} />
      <TextField label={t('form.sku')} value={values.sku} onChangeText={(v) => set('sku', v)} onScan={(code) => set('sku', code)} autoCapitalize="characters" error={codeError('sku')} />
      <TextField label={t('form.barcode')} value={values.barcode} onChangeText={(v) => set('barcode', v)} onScan={(code) => set('barcode', code)} keyboardType="number-pad" error={codeError('barcode')} />
      <Button
        label={initial ? t('form.save') : t('form.add')}
        disabled={Object.keys(taken).length > 0}
        icon={Plus}
        loading={busy}
        onPress={() => void add()}
      />
    </>
  )
}

const styles = StyleSheet.create({
  flex: { flex: 1, minWidth: 0 },
  card: { gap: theme.space.md, padding: theme.space.md, borderRadius: theme.radius.box, borderWidth: theme.borderWidth, borderColor: theme.color.border },
  head: { flexDirection: 'row', alignItems: 'center', gap: theme.space.md }
})
