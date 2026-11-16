import { useState } from 'react'
import { useTranslation } from 'react-i18next'
import { toAppError, userMessageKey, type AppError } from '@/shared/api/errors'
import { useLiveQuery } from '@/shared/hooks/useLiveQuery'
import { queryKey } from '@/shared/query/queryState'
import { Button } from '@/shared/ui/Button'
import { confirmAction } from '@/shared/ui/confirm'
import { SelectField } from '@/shared/ui/SelectField'
import { SheetModal } from '@/shared/ui/SheetModal'
import { SwitchRow } from '@/shared/ui/SwitchRow'
import { Text } from '@/shared/ui/Text'
import { TextField } from '@/shared/ui/TextField'
import { categoriesService } from '@/features/category/services/categoriesService'
import type { Category } from '@/features/category/schemas'
import {
  emptyProductForm,
  formFromProduct,
  toProductPayload,
  validateProductForm,
  type ProductFormErrors,
  type ProductFormValues
} from '../domain/productForm'
import { productsService } from '../services/productsService'
import type { Product } from '../schemas'

type Props = {
  /** null = closed; 'new' = creating; a product = editing it. */
  target: Product | 'new' | null
  onClose: () => void
  onSaved: () => void
}

export function ProductFormSheet({ target, onClose, onSaved }: Props) {
  const { t } = useTranslation('products')
  const title = target === 'new' ? t('newProduct') : target ? t('editProduct') : ''
  return (
    <SheetModal visible={target !== null} title={title} onClose={onClose}>
      {target ? <ProductForm key={target === 'new' ? 'new' : target.id} target={target} onClose={onClose} onSaved={onSaved} /> : null}
    </SheetModal>
  )
}

function ProductForm({ target, onClose, onSaved }: { target: Product | 'new'; onClose: () => void; onSaved: () => void }) {
  const { t } = useTranslation('products')
  const editing = target === 'new' ? null : target
  // Products with variations price and stock each variation: only the basics are edited from here.
  const pricing = !editing || editing.productType !== 'VARIATION'

  const [values, setValues] = useState<ProductFormValues>(() => (editing ? formFromProduct(editing) : emptyProductForm()))
  const [errors, setErrors] = useState<ProductFormErrors>({})
  const [failure, setFailure] = useState<AppError | null>(null)
  const [busy, setBusy] = useState(false)

  const categories = useLiveQuery<Category[]>({
    cacheKey: queryKey('all', 'categories'),
    fetcher: () => categoriesService.getAll()
  })

  const set = <K extends keyof ProductFormValues>(key: K, value: ProductFormValues[K]) =>
    setValues((current) => ({ ...current, [key]: value }))

  async function run(action: () => Promise<unknown>) {
    setBusy(true)
    setFailure(null)
    try {
      await action()
      onSaved()
    } catch (err) {
      setFailure(toAppError(err))
    } finally {
      setBusy(false)
    }
  }

  function save() {
    const found = validateProductForm(values, { pricing })
    setErrors(found)
    if (Object.keys(found).length > 0) return
    const payload = toProductPayload(values, { id: editing?.id, pricing })
    void run(() => (editing ? productsService.update(payload) : productsService.create(payload)))
  }

  function remove() {
    if (!editing) return
    confirmAction({
      title: t('deleteProductTitle', { name: editing.name }),
      body: t('deleteProductBody'),
      confirmLabel: t('delete'),
      cancelLabel: t('common:cancel'),
      onConfirm: () => run(() => productsService.remove(editing.id))
    })
  }

  const fieldError = (key: keyof ProductFormErrors) => (errors[key] ? t(errors[key] as string) : null)

  return (
    <>
      <TextField label={t('nameLabel')} value={values.name} onChangeText={(v) => set('name', v)} error={fieldError('name')} />
      <SelectField
        label={t('categoryLabel')}
        placeholder={t('noCategory')}
        value={values.categoryId}
        options={(categories.data ?? []).filter((c) => c.isActive || c.id === values.categoryId).map((c) => ({ value: c.id, label: c.name }))}
        onChange={(id) => set('categoryId', id)}
      />
      {pricing ? (
        <>
          <TextField
            label={t('priceLabel')}
            value={values.price}
            onChangeText={(v) => set('price', v)}
            keyboardType="decimal-pad"
            error={fieldError('price')}
          />
          <TextField
            label={t('costLabel')}
            value={values.cost}
            onChangeText={(v) => set('cost', v)}
            keyboardType="decimal-pad"
            error={fieldError('cost')}
          />
          <TextField label={t('skuLabel')} value={values.sku} onChangeText={(v) => set('sku', v)} autoCapitalize="characters" />
          <TextField label={t('barcodeLabel')} value={values.barcode} onChangeText={(v) => set('barcode', v)} keyboardType="number-pad" />
          <SwitchRow label={t('trackStock')} value={values.trackInventory} onChange={(v) => set('trackInventory', v)} />
          <SwitchRow label={t('soldByWeight')} value={values.soldByWeight} onChange={(v) => set('soldByWeight', v)} />
        </>
      ) : (
        <Text variant="caption" tone="muted">
          {t('variationsNote', { count: editing?.variations.length ?? 0 })}
        </Text>
      )}
      <SwitchRow label={t('activeLabel')} hint={values.isActive ? t('statusActive') : t('statusOff')} value={values.isActive} onChange={(v) => set('isActive', v)} />

      {failure ? (
        <Text variant="caption" tone="error">
          {failure.serverMessage ?? t(userMessageKey(failure))}
        </Text>
      ) : null}
      <Button label={t('common:save')} onPress={save} loading={busy} />
      {editing ? <Button variant="danger" label={t('delete')} onPress={remove} disabled={busy} /> : null}
      <Button variant="ghost" label={t('common:cancel')} onPress={onClose} disabled={busy} />
    </>
  )
}
