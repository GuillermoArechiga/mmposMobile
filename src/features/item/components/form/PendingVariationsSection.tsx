import { useState, type ReactNode } from 'react'
import { Plus, Shapes } from 'lucide-react-native'
import { useFormatters } from '@/shared/hooks/useFormatters'
import { parseDecimal } from '@/shared/format/parseDecimal'
import { Button } from '@/shared/ui/Button'
import { SheetModal } from '@/shared/ui/SheetModal'
import { Text } from '@/shared/ui/Text'
import { TextField } from '@/shared/ui/TextField'
import { findCodeConflicts } from '../../domain/duplicates'
import type { Item } from '../../schemas'
import { emptyStock, emptyVariationForm, validateVariationForm, type StockValues, type VariationFormValues } from '../../domain/itemForm'
import { usePhotoUpload } from '../../hooks/usePhotoUpload'
import { FormActions } from './FormActions'
import { DashedEmpty, FormSection } from './FormSection'
import { PartCard, PartGrid } from './PartCard'
import { VariationFields } from './VariationFields'
import { StockFields } from './InventorySection'
import { PhotoField } from './PhotoField'
import { useItemsText } from '../../hooks/useDesktopItems'

export type PendingVariation = { key: string; values: VariationFormValues; photoId: string | null; stock: StockValues }

/**
 * Variations of a product that is being added (nothing is saved until "Save product"): each with its own price and,
 * when the product tracks stock, its own starting quantity / alert / max right on its card, like the web.
 */
export function PendingVariationsSection({ rows, onChange, tracking, trackSwitch, error, catalog }: { rows: PendingVariation[]; onChange: (rows: PendingVariation[]) => void; tracking: boolean; /** The desktop has it here: there is no Inventory card then. */ trackSwitch?: ReactNode; error: string | null; catalog: Item[] }) {
  const { t } = useItemsText()
  const format = useFormatters()
  // 'new' adds one; a row's key reopens that row, so a repeated code is fixed in place instead of deleting and re-adding.
  const [editing, setEditing] = useState<string | 'new' | null>(null)
  const editedRow = editing && editing !== 'new' ? rows.find((r) => r.key === editing) : undefined

  return (
    <FormSection icon={Shapes} title={t('variations.title')} count={rows.length} right={<Button size="sm" icon={Plus} label={t('form.add')} onPress={() => setEditing('new')} block={false} />}>
      {trackSwitch}
      {rows.length === 0 ? (
        <DashedEmpty>{t('variations.empty')}</DashedEmpty>
      ) : (
        <PartGrid wide={tracking}>
          {rows.map((row) => (
            <PartCard
              key={row.key}
              title={row.values.name}
              detail={format.money(parseDecimal(row.values.price) ?? 0)}
              photoId={row.photoId}
              onPress={() => setEditing(row.key)}
              removeLabel={t('removeVariation')}
              onRemove={() => onChange(rows.filter((r) => r.key !== row.key))}
            >
              {tracking ? <StockFields compact value={row.stock} onChange={(stock) => onChange(rows.map((r) => (r.key === row.key ? { ...r, stock } : r)))} /> : null}
            </PartCard>
          ))}
        </PartGrid>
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
            onCancel={() => setEditing(null)}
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

function NewVariation({ initial, initialPhotoId, catalog, siblings, onCancel, onAdd }: { onCancel: () => void; initial?: VariationFormValues; initialPhotoId: string | null; catalog: Item[]; siblings: VariationFormValues[]; onAdd: (values: VariationFormValues, photoId: string | null) => void }) {
  const { t } = useItemsText()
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
      <VariationFields values={values} set={set} errorOf={err} codeError={codeError}>
        <TextField label={t('form.cost')} placeholder="0.00" value={values.cost} onChangeText={(v) => set('cost', v)} keyboardType="decimal-pad" error={err('cost')} />
      </VariationFields>
      <PhotoField photo={photo} size="small" hint={t('photo.variationHint')} disabled={busy} />
      <FormActions label={initial ? t('form.save') : t('form.add')} onConfirm={() => void add()} onCancel={onCancel} loading={busy} disabled={Object.keys(taken).length > 0} />
    </>
  )
}
