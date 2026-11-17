import { useState } from 'react'
import { useTranslation } from 'react-i18next'
import { toAppError, userMessageKey, type AppError } from '@/shared/api/errors'
import { useFormatters } from '@/shared/hooks/useFormatters'
import { Button } from '@/shared/ui/Button'
import { confirmAction } from '@/shared/ui/confirm'
import { EmptyNote } from '@/shared/ui/EmptyNote'
import { Row } from '@/shared/ui/Row'
import { SectionCard } from '@/shared/ui/SectionCard'
import { SheetModal } from '@/shared/ui/SheetModal'
import { Text } from '@/shared/ui/Text'
import { TextField } from '@/shared/ui/TextField'
import { emptyVariationForm, toVariationPayload, validateVariationForm, type VariationFormValues } from '../domain/itemForm'
import { itemService } from '../services/itemService'
import type { Item, Variation } from '../schemas'

/** A product's variations (sizes, flavours): list, add, edit and remove. Each carries its own price and codes. */
export function VariationsSection({ item, onChanged }: { item: Item; onChanged: () => Promise<void> }) {
  const { t } = useTranslation('items')
  const format = useFormatters()
  const [target, setTarget] = useState<Variation | 'new' | null>(null)
  const active = item.variations.filter((v) => v.isActive)

  return (
    <SectionCard
      title={t('variations.title')}
      action={<Button variant="outline" label={t('variations.addVariation')} onPress={() => setTarget('new')} />}
    >
      {active.length === 0 ? (
        <EmptyNote>{t('variations.empty')}</EmptyNote>
      ) : (
        active.map((v) => <Row key={v.id} title={v.name} subtitle={[v.sku, v.barcode].filter(Boolean).join(' · ')} right={<Text variant="money">{format.money(v.price)}</Text>} onPress={() => setTarget(v)} />)
      )}
      <SheetModal visible={target !== null} title={target === 'new' ? t('variations.addVariation') : t('variations.editVariation')} onClose={() => setTarget(null)}>
        {target ? (
          <VariationForm
            key={target === 'new' ? 'new' : target.id}
            itemId={item.id}
            target={target}
            onDone={async () => {
              setTarget(null)
              await onChanged()
            }}
            onCancel={() => setTarget(null)}
          />
        ) : null}
      </SheetModal>
    </SectionCard>
  )
}

function VariationForm({ itemId, target, onDone, onCancel }: { itemId: string; target: Variation | 'new'; onDone: () => Promise<void>; onCancel: () => void }) {
  const { t } = useTranslation('items')
  const editing = target === 'new' ? null : target
  const [values, setValues] = useState<VariationFormValues>(() =>
    editing ? { name: editing.name, price: String(editing.price), cost: editing.cost === null ? '' : String(editing.cost), sku: editing.sku ?? '', barcode: editing.barcode ?? '' } : emptyVariationForm()
  )
  const [errors, setErrors] = useState<Partial<Record<'name' | 'price' | 'cost', string>>>({})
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

  function save() {
    const found = validateVariationForm(values)
    setErrors(found)
    if (Object.keys(found).length > 0) return
    void run(async () => {
      if (editing) {
        // Cost has its own history on the web; editing a variation here never touches it.
        const { cost: _cost, ...payload } = toVariationPayload(values)
        await itemService.updateVariation({ id: editing.id, ...payload })
      } else await itemService.createVariation(toVariationPayload(values, itemId))
    })
  }

  const err = (key: 'name' | 'price' | 'cost') => (errors[key] ? t(errors[key] as string) : null)

  return (
    <>
      <TextField label={t('form.nameLabel')} value={values.name} onChangeText={(v) => set('name', v)} error={err('name')} />
      <TextField label={t('form.price')} value={values.price} onChangeText={(v) => set('price', v)} keyboardType="decimal-pad" error={err('price')} />
      {!editing ? <TextField label={t('form.cost')} value={values.cost} onChangeText={(v) => set('cost', v)} keyboardType="decimal-pad" error={err('cost')} /> : null}
      <TextField label={t('form.sku')} value={values.sku} onChangeText={(v) => set('sku', v)} onScan={(code) => set('sku', code)} autoCapitalize="characters" />
      <TextField label={t('form.barcode')} value={values.barcode} onChangeText={(v) => set('barcode', v)} onScan={(code) => set('barcode', code)} keyboardType="number-pad" />
      {failure ? (
        <Text variant="caption" tone="error">
          {failure.serverMessage ?? t(userMessageKey(failure))}
        </Text>
      ) : null}
      <Button label={t('form.save')} onPress={save} loading={busy} />
      {editing ? (
        <Button
          variant="danger"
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
      <Button variant="ghost" label={t('form.cancel')} onPress={onCancel} disabled={busy} />
    </>
  )
}
