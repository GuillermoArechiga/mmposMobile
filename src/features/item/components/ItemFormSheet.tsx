import { useState } from 'react'
import { useTranslation } from 'react-i18next'
import { toAppError, userMessageKey, type AppError } from '@/shared/api/errors'
import { Button } from '@/shared/ui/Button'
import { SegmentedControl } from '@/shared/ui/SegmentedControl'
import { SelectField } from '@/shared/ui/SelectField'
import { SheetModal } from '@/shared/ui/SheetModal'
import { SwitchRow } from '@/shared/ui/SwitchRow'
import { Text } from '@/shared/ui/Text'
import { TextField } from '@/shared/ui/TextField'
import type { CategoryRow } from '@/features/category/schemas'
import { emptyItemForm, formFromItem, toCreatePayload, toUpdatePayload, validateItemForm, withFlag, type ItemFormErrors, type ItemFormValues, type ProductType } from '../domain/itemForm'
import { isVariationProduct } from '../domain/itemType'
import { itemService } from '../services/itemService'
import type { Item } from '../schemas'
import { VariationsSection } from './VariationsSection'

type Props = { target: Item | 'new' | null; categories: CategoryRow[]; onClose: () => void; onSaved: () => void }

/** Add or edit a product: details, type (single / variations), the variations themselves, and the sales switches. */
export function ItemFormSheet({ target, categories, onClose, onSaved }: Props) {
  const { t } = useTranslation('items')
  return (
    <SheetModal visible={target !== null} title={target === 'new' ? t('addProduct') : t('editProduct')} onClose={onClose}>
      {target ? <ItemForm key={target === 'new' ? 'new' : target.id} target={target} categories={categories} onClose={onClose} onSaved={onSaved} /> : null}
    </SheetModal>
  )
}

function ItemForm({ target, categories, onClose, onSaved }: { target: Item | 'new'; categories: CategoryRow[]; onClose: () => void; onSaved: () => void }) {
  const { t } = useTranslation('items')
  const [item, setItem] = useState<Item | null>(target === 'new' ? null : target)
  const [values, setValues] = useState<ItemFormValues>(() => (target === 'new' ? emptyItemForm() : formFromItem(target)))
  const [errors, setErrors] = useState<ItemFormErrors>({})
  const [failure, setFailure] = useState<AppError | null>(null)
  const [busy, setBusy] = useState(false)

  const variation = item ? isVariationProduct(item) : false
  const priceRequired = !variation && !values.variablePrice
  const set = <K extends keyof ItemFormValues>(key: K, value: ItemFormValues[K]) => setValues((v) => ({ ...v, [key]: value }))

  async function run(action: () => Promise<void>, closes = true) {
    setBusy(true)
    setFailure(null)
    try {
      await action()
      if (closes) onSaved()
    } catch (err) {
      setFailure(toAppError(err))
    } finally {
      setBusy(false)
    }
  }

  function save() {
    const found = validateItemForm(values, { priceRequired })
    setErrors(found)
    if (Object.keys(found).length > 0) return
    void run(async () => {
      if (item) await itemService.update(toUpdatePayload(item.id, values, { variation }))
      else await itemService.create(toCreatePayload(values))
    })
  }

  /** Switching type never deletes anything: variation rows and stock rows are kept, the unused ones just hidden. */
  function changeType(next: ProductType) {
    if (!item || (item.productType ?? (variation ? 'VARIATION' : 'SINGLE')) === next) return
    void run(async () => {
      await itemService.update({ id: item.id, productType: next, ...(next === 'VARIATION' ? { variablePrice: false, soldByWeight: false } : {}) })
      const fresh = await itemService.get(item.id)
      if (fresh) {
        setItem(fresh)
        setValues(formFromItem(fresh))
      }
    }, false)
  }

  async function refreshItem() {
    if (!item) return
    const fresh = await itemService.get(item.id)
    if (fresh) setItem(fresh)
  }

  const fieldError = (key: keyof ItemFormErrors) => (errors[key] ? t(errors[key] as string) : null)

  return (
    <>
      <TextField label={t('form.productName')} value={values.name} onChangeText={(v) => set('name', v)} error={fieldError('name')} />
      <SelectField
        label={t('form.category')}
        placeholder={t('form.noCategory')}
        value={values.categoryId ?? ''}
        options={[{ value: '', label: t('form.noCategory') }, ...categories.filter((c) => c.isActive || c.id === values.categoryId).map((c) => ({ value: c.id, label: c.name }))]}
        onChange={(id) => set('categoryId', id || null)}
      />

      {item ? (
        <SegmentedControl
          options={[
            { value: 'SINGLE', label: t('singleProduct') },
            { value: 'VARIATION', label: t('hasVariations') }
          ]}
          value={variation ? 'VARIATION' : 'SINGLE'}
          onChange={changeType}
        />
      ) : null}
      {item ? (
        <Text variant="caption" tone="muted">
          {variation ? t('hasVariationsHint') : t('singleProductHint')}
        </Text>
      ) : null}

      {variation ? (
        <Text variant="caption" tone="muted">
          {t('priceSetPerVariationHint')}
        </Text>
      ) : (
        <>
          {!values.variablePrice ? (
            <TextField
              label={values.soldByWeight ? t('form.pricePerKg') : t('form.price')}
              value={values.price}
              onChangeText={(v) => set('price', v)}
              keyboardType="decimal-pad"
              error={fieldError('price')}
            />
          ) : null}
          {!item ? (
            <TextField
              label={values.soldByWeight ? t('form.costPerKg') : t('form.cost')}
              value={values.cost}
              onChangeText={(v) => set('cost', v)}
              keyboardType="decimal-pad"
              error={fieldError('cost')}
            />
          ) : (
            <Text variant="caption" tone="muted">
              {t('costReadOnly')}
            </Text>
          )}
          <TextField label={t('form.sku')} value={values.sku} onChangeText={(v) => set('sku', v)} onScan={(code) => set('sku', code)} autoCapitalize="characters" />
          <TextField label={t('form.barcode')} value={values.barcode} onChangeText={(v) => set('barcode', v)} onScan={(code) => set('barcode', code)} keyboardType="number-pad" />
          <SwitchRow label={t('form.variablePrice')} value={values.variablePrice} onChange={(on) => setValues((v) => withFlag(v, 'variablePrice', on))} />
          <SwitchRow label={t('form.soldByWeight')} value={values.soldByWeight} onChange={(on) => setValues((v) => withFlag(v, 'soldByWeight', on))} />
        </>
      )}
      <SwitchRow label={t('form.trackInventory')} value={values.trackInventory} onChange={(on) => set('trackInventory', on)} />

      {failure ? (
        <Text variant="caption" tone="error">
          {failure.serverMessage ?? t(userMessageKey(failure))}
        </Text>
      ) : null}
      <Button label={item ? t('form.updateProduct') : t('form.saveProduct')} onPress={save} loading={busy} />

      {item && variation ? <VariationsSection item={item} onChanged={refreshItem} /> : null}
      <Button variant="ghost" label={t('form.cancel')} onPress={onClose} disabled={busy} />
    </>
  )
}
