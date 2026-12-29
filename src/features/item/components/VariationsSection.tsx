import { useState, type ReactNode } from 'react'
import { Plus, Shapes } from 'lucide-react-native'
import { serverText } from '@/i18n/serverText'
import { toAppError, userMessageKey, type AppError } from '@/shared/api/errors'
import { useAutoSave } from '@/shared/hooks/useAutoSave'
import { useFormatters } from '@/shared/hooks/useFormatters'
import { Button } from '@/shared/ui/Button'
import { confirmAction } from '@/shared/ui/confirm'
import { SheetModal } from '@/shared/ui/SheetModal'
import { Text } from '@/shared/ui/Text'
import { TextField } from '@/shared/ui/TextField'
import { findCodeConflicts } from '../domain/duplicates'
import { useCatalog } from '../hooks/useCatalog'
import { usePhotoUpload } from '../hooks/usePhotoUpload'
import { emptyVariationForm, toVariationPayload, validateVariationForm, type VariationFormValues } from '../domain/itemForm'
import { itemService } from '../services/itemService'
import type { Item, Variation } from '../schemas'
import { CostSection } from './form/CostSection'
import { AutoSaveBar, FormActions } from './form/FormActions'
import { DashedEmpty, FormSection } from './form/FormSection'
import { PartCard, PartGrid } from './form/PartCard'
import { PriceField, VariationFields } from './form/VariationFields'
import { PhotoField } from './form/PhotoField'
import { useItemsText } from '../hooks/useDesktopItems'

/** A product's variations (sizes, flavours): list, add, edit and remove. Each carries its own price and codes. */
export function VariationsSection({ item, onChanged, initialId = null, trackSwitch, note }: {
  item: Item
  onChanged: () => Promise<void>
  /** Opened from its row in the list. */
  initialId?: string | null
  /** The desktop has it here: there is no Inventory card then. */
  trackSwitch?: ReactNode
  note?: string | null
}) {
  const { t } = useItemsText()
  const format = useFormatters()
  const [target, setTarget] = useState<Variation | 'new' | null>(() => item.variations.find((v) => v.id === initialId) ?? null)
  const [failure, setFailure] = useState<AppError | null>(null)
  const active = item.variations.filter((v) => v.isActive)
  // The sheet's own product is replaced by its live copy, so variations added a moment ago count too.
  const loaded = useCatalog()
  const catalog = loaded.map((i) => (i.id === item.id ? item : i))

  async function remove(id: string) {
    setFailure(null)
    try {
      await itemService.deleteVariation(id)
      await onChanged()
    } catch (err) {
      setFailure(toAppError(err))
    }
  }

  return (
    <FormSection icon={Shapes} title={t('variations.title')} count={active.length} right={<Button size="sm" icon={Plus} label={t('form.add')} onPress={() => setTarget('new')} block={false} />}>
      {trackSwitch}
      {active.length === 0 ? (
        <DashedEmpty>{t('variations.empty')}</DashedEmpty>
      ) : (
        <PartGrid>
          {active.map((v) => (
            <PartCard
              key={v.id}
              title={v.name}
              detail={format.money(v.price)}
              photoId={v.photoId}
              onPress={() => setTarget(v)}
              removeLabel={t('removeVariation')}
              onRemove={() => confirmAction({ title: t('removeVariationConfirm'), body: v.name, confirmLabel: t('removeVariation'), cancelLabel: t('form.cancel'), onConfirm: () => remove(v.id) })}
            />
          ))}
        </PartGrid>
      )}
      {failure ? (
        <Text variant="caption" tone="error">
          {serverText(failure.serverMessage) ?? t(userMessageKey(failure))}
        </Text>
      ) : null}
      {note ? (
        <Text variant="caption" tone="muted">
          {note}
        </Text>
      ) : null}
      <SheetModal visible={target !== null} title={target === 'new' ? t('variations.addVariation') : t('variations.editVariation')} onClose={() => setTarget(null)}>
        {target ? (
          <VariationForm
            key={target === 'new' ? 'new' : target.id}
            itemId={item.id}
            catalog={catalog}
            target={target}
            // The live cost (the sheet's target is a snapshot from when it opened).
            currentCost={target === 'new' ? null : (item.variations.find((v) => v.id === target.id)?.cost ?? target.cost)}
            onDone={async () => {
              setTarget(null)
              await onChanged()
            }}
            onSaved={onChanged}
            onCancel={() => setTarget(null)}
          />
        ) : null}
      </SheetModal>
    </FormSection>
  )
}

/** Adding saves with a button; editing autosaves (no button, a status line instead). Removing stays a confirmed action. */
function VariationForm({ itemId, catalog, target, currentCost, onDone, onSaved, onCancel }: { itemId: string; catalog: Item[]; target: Variation | 'new'; currentCost: number | null; onDone: () => Promise<void>; onSaved: () => Promise<void>; onCancel: () => void }) {
  const { t } = useItemsText()
  const editing = target === 'new' ? null : target
  const [values, setValues] = useState<VariationFormValues>(() =>
    editing ? { name: editing.name, price: String(editing.price), cost: editing.cost === null ? '' : String(editing.cost), sku: editing.sku ?? '', barcode: editing.barcode ?? '' } : emptyVariationForm()
  )
  const [submitted, setSubmitted] = useState(false)
  const [failure, setFailure] = useState<AppError | null>(null)
  const [busy, setBusy] = useState(false)
  const set = (key: keyof VariationFormValues, value: string) => setValues((v) => ({ ...v, [key]: value }))

  async function run(action: () => Promise<void>) {
    setBusy(true)
    setFailure(null)
    try {
      await action()
      await onDone()
    } catch (err) {
      setFailure(toAppError(err))
    } finally {
      setBusy(false)
    }
  }

  const found = validateVariationForm(values)
  const taken = findCodeConflicts(catalog, values, { itemId, variationId: editing?.id })
  const codeError = (key: 'sku' | 'barcode') => (taken[key] !== undefined ? t(`codeTaken.${key}`, { name: taken[key] }) : null)
  const hasTaken = Object.keys(taken).length > 0
  // Editing shows problems as you type; adding waits for the first Save.
  const errors = editing || submitted ? found : {}

  const { saving, invalid, error } = useAutoSave({
    data: values,
    enabled: editing !== null,
    validate: (v) => Object.keys(validateVariationForm(v)).length === 0 && Object.keys(findCodeConflicts(catalog, v, { itemId, variationId: editing?.id })).length === 0,
    onSave: async (v) => {
      if (!editing) return
      // Cost has its own history on the web; editing a variation here never touches it.
      const { cost: _cost, ...payload } = toVariationPayload(v)
      await itemService.updateVariation({ id: editing.id, ...payload })
      await onSaved()
    }
  })
  const saveFailure = error ? toAppError(error) : null
  const photo = usePhotoUpload(
    editing?.photoId ?? null,
    editing
      ? async (photoId) => {
          await itemService.updateVariation({ id: editing.id, photoId })
          await onSaved()
        }
      : undefined
  )

  async function create() {
    setSubmitted(true)
    if (Object.keys(found).length > 0 || hasTaken) return
    setBusy(true)
    const { settled, photoId } = await photo.settle()
    if (!settled) return setBusy(false)
    await run(async () => {
      await itemService.createVariation({ ...toVariationPayload(values, itemId), ...(photoId ? { photoId } : {}) })
    })
  }

  const err = (key: 'name' | 'price' | 'cost') => (errors[key] ? t(errors[key] as string) : null)

  return (
    <>
      {editing ? (
        <VariationFields values={values} set={set} errorOf={err} codeError={codeError} withPrice={false}>
          <CostSection
            itemId={itemId}
            variationId={editing.id}
            currentCost={currentCost}
            beside={<PriceField value={values.price} onChange={(v) => set('price', v)} error={err('price')} />}
            onSave={(cost) => itemService.updateVariation({ id: editing.id, cost })}
            onSaved={() => void onSaved()}
          />
        </VariationFields>
      ) : (
        <VariationFields values={values} set={set} errorOf={err} codeError={codeError}>
          <TextField label={t('form.cost')} placeholder="0.00" value={values.cost} onChangeText={(v) => set('cost', v)} keyboardType="decimal-pad" error={err('cost')} />
        </VariationFields>
      )}
      <PhotoField photo={photo} size="small" hint={t('photo.variationHint')} disabled={busy} />
      {failure ? (
        <Text variant="caption" tone="error">
          {serverText(failure.serverMessage) ?? t(userMessageKey(failure))}
        </Text>
      ) : null}
      {editing ? (
        <AutoSaveBar saving={saving} invalid={invalid} error={saveFailure ? (serverText(saveFailure.serverMessage) ?? t(userMessageKey(saveFailure))) : null} onClose={onCancel} />
      ) : (
        <FormActions label={t('form.save')} onConfirm={() => void create()} onCancel={onCancel} loading={busy} disabled={hasTaken} />
      )}
    </>
  )
}
