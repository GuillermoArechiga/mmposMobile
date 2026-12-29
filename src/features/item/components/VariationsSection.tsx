import { useState } from 'react'
import { StyleSheet, View } from 'react-native'
import { Plus, Shirt, Trash2 } from 'lucide-react-native'
import { useTranslation } from 'react-i18next'
import { serverText } from '@/i18n/serverText'
import { toAppError, userMessageKey, type AppError } from '@/shared/api/errors'
import { useAutoSave } from '@/shared/hooks/useAutoSave'
import { useFormatters } from '@/shared/hooks/useFormatters'
import { theme } from '@/shared/theme/theme'
import { AutoSaveStatus } from '@/shared/ui/AutoSaveStatus'
import { Button } from '@/shared/ui/Button'
import { confirmAction } from '@/shared/ui/confirm'
import { photoOf } from '@/shared/photo/photoPlace'
import { useFormPhotos } from '@/shared/photo/photos'
import { PhotoThumb } from '@/shared/photo/ProductPhoto'
import { Row } from '@/shared/ui/Row'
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
import { DashedEmpty, FormSection } from './form/FormSection'
import { PhotoField } from './form/PhotoField'

/** A product's variations (sizes, flavours): list, add, edit and remove. Each carries its own price and codes. */
export function VariationsSection({ item, onChanged }: { item: Item; onChanged: () => Promise<void> }) {
  const { t } = useTranslation('items')
  const format = useFormatters()
  const [target, setTarget] = useState<Variation | 'new' | null>(null)
  const active = item.variations.filter((v) => v.isActive)
  const photos = useFormPhotos()
  const withPhotos = active.some((v) => photoOf(item, v))
  // The sheet's own product is replaced by its live copy, so variations added a moment ago count too.
  const loaded = useCatalog()
  const catalog = loaded.map((i) => (i.id === item.id ? item : i))

  return (
    <FormSection icon={Shirt} title={t('variations.title')} right={<Button size="sm" icon={Plus} label={t('form.add')} onPress={() => setTarget('new')} block={false} />}>
      {active.length === 0 ? (
        <DashedEmpty>{t('variations.empty')}</DashedEmpty>
      ) : (
        active.map((v) => (
          <Row
            key={v.id}
            left={withPhotos ? <PhotoThumb source={photos} photoId={photoOf(item, v)} /> : undefined}
            title={v.name}
            subtitle={[v.sku, v.barcode].filter(Boolean).join(' · ')}
            right={<Text variant="money">{format.money(v.price)}</Text>}
            onPress={() => setTarget(v)}
          />
        ))
      )}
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
  const { t } = useTranslation('items')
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
        <View style={styles.status}>
          <AutoSaveStatus saving={saving} invalid={invalid} error={saveFailure ? (serverText(saveFailure.serverMessage) ?? t(userMessageKey(saveFailure))) : null} />
        </View>
      ) : null}
      <PhotoField photo={photo} size="small" hint={t('photo.variationHint')} disabled={busy} />
      <TextField label={t('form.nameLabel')} value={values.name} onChangeText={(v) => set('name', v)} error={err('name')} />
      <TextField label={t('form.price')} value={values.price} onChangeText={(v) => set('price', v)} keyboardType="decimal-pad" error={err('price')} />
      {!editing ? <TextField label={t('form.cost')} value={values.cost} onChangeText={(v) => set('cost', v)} keyboardType="decimal-pad" error={err('cost')} /> : null}
      <TextField label={t('form.sku')} value={values.sku} onChangeText={(v) => set('sku', v)} onScan={(code) => set('sku', code)} autoCapitalize="characters" error={codeError('sku')} />
      <TextField label={t('form.barcode')} value={values.barcode} onChangeText={(v) => set('barcode', v)} onScan={(code) => set('barcode', code)} keyboardType="number-pad" error={codeError('barcode')} />
      {failure ? (
        <Text variant="caption" tone="error">
          {serverText(failure.serverMessage) ?? t(userMessageKey(failure))}
        </Text>
      ) : null}
      {editing ? (
        <View style={styles.costBlock}>
          <Text weight="semibold">{t('form.cost')}</Text>
          <CostSection
            framed={false}
            itemId={itemId}
            variationId={editing.id}
            currentCost={currentCost}
            onSave={(cost) => itemService.updateVariation({ id: editing.id, cost })}
            onSaved={() => void onSaved()}
          />
        </View>
      ) : null}
      {editing ? null : <Button label={t('form.save')} onPress={() => void create()} loading={busy} disabled={hasTaken} />}
      {editing ? (
        <Button
          variant="dangerSoft"
          icon={Trash2}
          label={t('removeVariation')}
          disabled={busy}
          onPress={() =>
            confirmAction({
              title: t('removeVariationConfirm'),
              body: editing.name,
              confirmLabel: t('removeVariation'),
              cancelLabel: t('form.cancel'),
              onConfirm: () => run(() => itemService.deleteVariation(editing.id))
            })
          }
        />
      ) : null}
      {editing ? null : <Button variant="ghost" label={t('form.cancel')} onPress={onCancel} disabled={busy} />}
    </>
  )
}

const styles = StyleSheet.create({
  costBlock: { gap: theme.space.sm, paddingTop: theme.space.sm, borderTopWidth: theme.borderWidth, borderTopColor: theme.color.border },
  status: { paddingHorizontal: theme.space.md, paddingVertical: theme.space.sm, borderRadius: theme.radius.box, backgroundColor: theme.color.page }
})
