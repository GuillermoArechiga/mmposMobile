import { useEffect, useState } from 'react'
import { StyleSheet, View } from 'react-native'
import { useRouter } from 'expo-router'
import { Coins, Package } from 'lucide-react-native'
import { serverText } from '@/i18n/serverText'
import { toAppError, userMessageKey, type AppError } from '@/shared/api/errors'
import { useAutoSave } from '@/shared/hooks/useAutoSave'
import { theme } from '@/shared/theme/theme'
import { AutoSaveStatus } from '@/shared/ui/AutoSaveStatus'
import { Button } from '@/shared/ui/Button'
import { confirmAction } from '@/shared/ui/confirm'
import { ResponsiveGrid } from '@/shared/ui/ResponsiveGrid'
import { SegmentedControl } from '@/shared/ui/SegmentedControl'
import { SwitchRow } from '@/shared/ui/SwitchRow'
import { Text } from '@/shared/ui/Text'
import { TextField } from '@/shared/ui/TextField'
import { adminRoute } from '@/shared/navigation/adminRoute'
import { isAnsweredHere } from '@/shared/lan/rpc'
import type { CategoryRow } from '@/features/category/schemas'
import { inventoryService } from '@/features/inventory/services/inventoryService'
import { useLocationStore, useSectionLocation } from '@/features/location/store/useLocationStore'
import { findCodeConflicts, findDuplicate, type DuplicateField } from '../domain/duplicates'
import { useCatalog } from '../hooks/useCatalog'
import { activationConflicts } from '../domain/reactivation'
import {
  emptyItemForm,
  emptyStock,
  formFromItem,
  parseStock,
  toCreatePayload,
  toUpdatePayload,
  toVariationPayload,
  validateItemForm,
  withFlag,
  type ItemFormErrors,
  type ItemFormValues,
  type ProductType,
  type StockValues
} from '../domain/itemForm'
import { isVariationProduct } from '../domain/itemType'
import { productsUsing } from '../domain/photoUpload'
import { useDesktopItems, useItemsText } from '../hooks/useDesktopItems'
import { usePhotoUpload } from '../hooks/usePhotoUpload'
import { itemService } from '../services/itemService'
import type { Item } from '../schemas'
import { CategoryField } from './form/CategoryField'
import { CostSection } from './form/CostSection'
import { AutoSaveBar } from './form/FormActions'
import { FormSection } from './form/FormSection'
import { InventorySection } from './form/InventorySection'
import { ItemDetails, ProductTypeField } from './form/ItemDetails'
import { LocationsSection } from './form/LocationsSection'
import { ModifiersSection, type ModifierRow } from './form/ModifiersSection'
import { PhotoField } from './form/PhotoField'
import { PendingVariationsSection, type PendingVariation } from './form/PendingVariationsSection'
import { RecipesSection, type RecipeRow } from './form/RecipesSection'
import { ReactivateForm, ReactivateSheet, type Reactivation } from './ReactivateSheet'
import { VariationsSection } from './VariationsSection'

export type ItemFormProps = {
  target: Item | 'new'
  /** The variation to open right away. */
  variationId?: string | null
  categories: CategoryRow[]
  onClose: () => void
  /** A new product was created (the form closes). */
  onSaved: () => void
  /** An edit was saved (the form stays open; the list behind it refreshes). */
  onChanged: () => void
  /** Adding found the product already there: show that one instead. */
  onOpenExisting: (item: Item) => void
}

let rowKey = 0
const nextKey = () => `p${++rowKey}`

/**
 * Add or edit a product, as sections: details, variations, cost, inventory, locations, modifiers and recipe/combo.
 * Adding saves everything with one button; editing autosaves the details and saves each section's own actions (cost
 * update, modifier, ingredient) as they happen. The rules are one; a main POS lays it out as the desktop does
 * (ItemAdd, ItemEdit), the cloud console as the web.
 */
export function ItemForm({ target, variationId = null, categories, onClose, onSaved, onChanged, onOpenExisting }: ItemFormProps) {
  const { t } = useItemsText()
  const desktop = useDesktopItems() !== null
  const router = useRouter()
  const [item, setItem] = useState<Item | null>(target === 'new' ? null : target)
  const [values, setValues] = useState<ItemFormValues>(() => (target === 'new' ? emptyItemForm() : formFromItem(target)))
  const [createType, setCreateType] = useState<ProductType>('SINGLE')
  const [newCategories, setNewCategories] = useState<CategoryRow[]>([])
  const [submitted, setSubmitted] = useState(false)
  const [failure, setFailure] = useState<AppError | null>(null)
  const [notice, setNotice] = useState<string | null>(null)
  const [busy, setBusy] = useState(false)
  const [duplicate, setDuplicate] = useState<{ item: Item; field: DuplicateField } | null>(null)
  const [reactivation, setReactivation] = useState<Reactivation | null>(null)
  const catalog = useCatalog()

  // Adding only: everything below is saved together by "Save product".
  const [stock, setStock] = useState<StockValues>(emptyStock)
  const [stockLocationId, setStockLocationId] = useState<string | null>(null)
  const [pendingVariations, setPendingVariations] = useState<PendingVariation[]>([])
  const [pendingModifiers, setPendingModifiers] = useState<ModifierRow[]>([])
  const [pendingRecipes, setPendingRecipes] = useState<RecipeRow[]>([])

  const allLocations = useLocationStore((s) => s.locations)
  const selectedLocationId = useSectionLocation('items')
  const fetchLocations = useLocationStore((s) => s.fetchLocations)
  useEffect(() => {
    void fetchLocations()
  }, [fetchLocations])
  const locations = allLocations.filter((l) => l.isActive)
  // A main POS only has the stock of its own location.
  const stockLocations = isAnsweredHere() ? locations.filter((l) => l.id === selectedLocationId) : locations
  const stockLocation = stockLocationId ?? selectedLocationId ?? (locations.length === 1 ? locations[0].id : null)

  const isVariation = item ? isVariationProduct(item) : createType === 'VARIATION'
  const priceRequired = !isVariation && !values.variablePrice
  const isCombo = item ? item.recipes.length > 0 : !isVariation && pendingRecipes.length > 0
  // What was typed changes, so the "already exists" banner no longer describes it.
  const set = <K extends keyof ItemFormValues>(key: K, value: ItemFormValues[K]) => {
    if (key === 'name' || key === 'sku' || key === 'barcode') setDuplicate(null)
    setValues((v) => ({ ...v, [key]: value }))
  }
  const allCategories = [...categories, ...newCategories.filter((c) => !categories.some((x) => x.id === c.id))]

  const found = validateItemForm(values, { priceRequired })
  // Editing shows problems as you type; adding waits for the first Save.
  const errors: ItemFormErrors = item || submitted ? found : {}
  // A single product's own SKU / barcode (a variation product does not keep its own: its variations hold the codes).
  const taken = isVariation ? {} : findCodeConflicts(catalog, values, { itemId: item?.id })
  const codeError = (key: 'sku' | 'barcode') => (taken[key] !== undefined ? t(`codeTaken.${key}`, { name: taken[key] }) : null)
  const hasTaken = Object.keys(taken).length > 0
  const fieldError = (key: keyof ItemFormErrors) => (errors[key] ? t(errors[key] as string) : null)

  const { saving, invalid, error, markSaved } = useAutoSave({
    data: values,
    enabled: item !== null,
    validate: (v) => Object.keys(validateItemForm(v, { priceRequired })).length === 0 && (isVariation || Object.keys(findCodeConflicts(catalog, v, { itemId: item?.id })).length === 0),
    onSave: async (v) => {
      if (!item) return
      await itemService.update(toUpdatePayload(item.id, v, { variation: isVariation, printer: desktop }))
      onChanged()
    }
  })
  const saveFailure = error ? toAppError(error) : null

  // Editing saves the photo by itself as soon as it is uploaded; adding sends it with the rest.
  const photo = usePhotoUpload(
    item?.photoId ?? null,
    item
      ? async (photoId) => {
          await itemService.update({ id: item.id, photoId })
          setItem((current) => (current ? { ...current, photoId } : current))
          onChanged()
        }
      : undefined
  )

  async function act(action: () => Promise<void>) {
    setBusy(true)
    setFailure(null)
    try {
      await action()
    } catch (err) {
      setFailure(toAppError(err))
    } finally {
      setBusy(false)
    }
  }

  /** Reload after a section's own save (modifiers, recipes, cost, variations). A new recipe turns stock off server-side. */
  async function refreshItem() {
    if (!item) return
    const fresh = await itemService.get(item.id)
    if (!fresh) return
    setItem(fresh)
    if (fresh.trackInventory !== values.trackInventory) setValues((v) => ({ ...v, trackInventory: fresh.trackInventory }))
    onChanged()
  }

  /** Switching type never deletes anything: variation rows and stock rows are kept, the unused ones just hidden. */
  function changeType(next: ProductType) {
    if (!item) {
      if (next === 'SINGLE' && pendingVariations.length > 0) return
      setCreateType(next)
      if (next === 'VARIATION') setValues((v) => ({ ...v, variablePrice: false, soldByWeight: false }))
      return
    }
    if ((isVariation ? 'VARIATION' : 'SINGLE') === next) return
    const apply = () =>
      act(async () => {
        await itemService.update({ id: item.id, productType: next, ...(next === 'VARIATION' ? { variablePrice: false, soldByWeight: false } : {}) })
        onChanged()
        const fresh = await itemService.get(item.id)
        if (fresh) {
          const reloaded = formFromItem(fresh)
          markSaved(reloaded)
          setItem(fresh)
          setValues(reloaded)
        }
      })
    // Variations cannot be variable-price or sold by weight: say so before turning those off.
    if (next === 'VARIATION' && (values.variablePrice || values.soldByWeight)) {
      confirmAction({ title: t('hasVariations'), body: t('switchTurnsOffPricingConfirm'), confirmLabel: t('hasVariations'), cancelLabel: t('form.cancel'), onConfirm: apply })
    } else void apply()
  }

  // ── adding ────────────────────────────────────────────────────────────────

  const stockParsed = parseStock(stock)
  const variationStocksValid = pendingVariations.every((p) => parseStock(p.stock) !== null)
  const needsStockLocation = values.trackInventory && !isCombo && locations.length > 0 && !stockLocation
  const stockError = !submitted ? null : needsStockLocation ? t('stockNeedsLocationError') : !isVariation && values.trackInventory && !stockParsed ? t('stockInvalid') : null
  const variationsError = submitted && isVariation && pendingVariations.length === 0 ? t('variations.atLeastOneRequired') : submitted && values.trackInventory && !variationStocksValid ? t('stockInvalid') : null

  async function create() {
    setSubmitted(true)
    if (Object.keys(found).length > 0 || hasTaken) return
    if (isVariation && (pendingVariations.length === 0 || (values.trackInventory && !variationStocksValid))) return
    if (needsStockLocation || (!isVariation && values.trackInventory && !isCombo && !stockParsed)) return

    setBusy(true)
    setFailure(null)
    setDuplicate(null)
    // A photo on its way is waited for; one that failed is shown with its ways out (try again or save without it).
    const { settled, photoId } = await photo.settle()
    if (!settled) return setBusy(false)
    const payload = { ...toCreatePayload({ ...values, trackInventory: values.trackInventory && !isCombo }, createType, { printer: desktop }), ...(photoId ? { photoId } : {}) }

    // Looked up before saving: the variations are saved one by one after the product, so a taken code would leave the
    // product without them. A failed lookup is not a reason to block — the server checks again.
    // A variation product's own codes are not saved (see toCreatePayload), so only its variations' are looked up.
    const codes = isVariation ? { variations: pendingVariations.map((p) => p.values) } : { sku: values.sku, barcode: values.barcode }
    const existing = findDuplicate(await itemService.list().catch(() => []), { name: values.name, ...codes })
    if (existing) {
      setDuplicate(existing)
      setBusy(false)
      return
    }

    let created: Item | null = null
    try {
      created = await itemService.create(payload)
    } catch (err) {
      setFailure(toAppError(err))
      setBusy(false)
      return
    }
    if (!created) {
      setBusy(false)
      onSaved()
      return
    }

    // The product exists now: never create it twice. Every other piece is tried; what fails is reported below.
    const itemId = created.id
    const tracking = values.trackInventory && !isCombo && stockLocation !== null
    const failed: string[] = []
    const step = async (label: string, run: () => Promise<void>) => {
      try {
        await run()
      } catch {
        failed.push(label)
      }
    }
    if (!isVariation && tracking && stockParsed) await step(t('initialStockHeading'), () => inventoryService.init({ locationId: stockLocation, itemId, variationId: null, ...stockParsed }))
    if (isVariation) {
      for (const p of pendingVariations) {
        await step(p.values.name, async () => {
          const variationId = await itemService.createVariation({ ...toVariationPayload(p.values, itemId), ...(p.photoId ? { photoId: p.photoId } : {}) })
          const s = parseStock(p.stock)
          if (tracking && variationId && s) await inventoryService.init({ locationId: stockLocation, itemId, variationId, ...s })
        })
      }
    }
    for (const m of pendingModifiers) {
      await step(m.name, () => (m.modifierId ? itemService.linkModifier({ itemId, modifierId: m.modifierId }) : itemService.createModifier({ itemId, name: m.name, price: m.price, ...(m.photoId ? { photoId: m.photoId } : {}) })))
    }
    if (!isVariation) {
      for (const r of pendingRecipes) {
        await step(r.name, () => itemService.createRecipe({ itemId, ingredientId: r.ingredientId ?? '', ingredientVariationId: r.ingredientVariationId, quantity: r.quantity }))
      }
    }
    setBusy(false)
    if (failed.length === 0) return onSaved()

    // Partly saved: turn this sheet into the new product's edit form, so what failed can be retried here.
    onChanged()
    const fresh = await itemService.get(itemId)
    if (fresh) {
      const reloaded = formFromItem(fresh)
      markSaved(reloaded)
      setItem(fresh)
      setValues(reloaded)
    }
    setNotice(t('partialSaved', { steps: failed.join(', ') }))
  }

  async function showExisting(id: string) {
    const fresh = await itemService.get(id)
    onChanged()
    if (fresh) onOpenExisting(fresh)
  }

  /** Turns the existing product back on if needed, then shows it for editing. */
  async function openDuplicate() {
    if (!duplicate) return
    const { item: found } = duplicate
    await act(async () => {
      if (!found.isActive) {
        // Repeated data is sorted out first (the same step the list's turn-on button takes).
        const all = await itemService.list()
        if (activationConflicts(all, found).length) return setReactivation({ item: found, items: all })
        await itemService.setActive(found.id, true)
      }
      await showExisting(found.id)
    })
  }

  // ── sections ──────────────────────────────────────────────────────────────

  const modifierRows: ModifierRow[] = item
    ? item.modifiers.filter((m) => m.isActive).map((m) => ({ key: m.id, modifierId: m.modifierId ?? m.modifier?.id ?? null, name: m.modifier?.name ?? '—', price: m.modifier?.price ?? 0, photoId: m.modifier?.photoId ?? null }))
    : pendingModifiers
  const recipeRows: RecipeRow[] = item
    ? item.recipes.map((r) => ({ key: r.id, ingredientId: r.ingredientId, ingredientVariationId: r.ingredientVariationId, name: r.ingredientName ?? '—', variationName: r.ingredientVariationName, quantity: r.quantity }))
    : pendingRecipes
  const failureText = saveFailure ? (serverText(saveFailure.serverMessage) ?? t(userMessageKey(saveFailure))) : failure ? (serverText(failure.serverMessage) ?? t(userMessageKey(failure))) : null

  const reactivationRemoved = () => {
    setReactivation(null)
    setDuplicate(null)
    onChanged()
  }
  // In a sheet it takes the form's place, so what was typed is still there on the way back. A page opens it on top.
  if (reactivation && !desktop) {
    return (
      <ReactivateForm
        {...reactivation}
        onClose={() => setReactivation(null)}
        onActivated={(id) => void act(() => showExisting(id))}
        onRemoved={reactivationRemoved}
      />
    )
  }

  const modifiersSection = (
    <ModifiersSection
      rows={modifierRows}
      usedIn={(modifierId) => productsUsing(catalog, modifierId)}
      onAddNew={async (name, price, photoId) => {
        if (!item) return setPendingModifiers((list) => [...list, { key: nextKey(), modifierId: null, name, price, photoId }])
        await itemService.createModifier({ itemId: item.id, name, price, ...(photoId ? { photoId } : {}) })
        await refreshItem()
      }}
      onLink={async (m) => {
        if (!item) return setPendingModifiers((list) => [...list, { key: nextKey(), modifierId: m.id, name: m.name, price: m.price, photoId: m.photoId }])
        await itemService.linkModifier({ itemId: item.id, modifierId: m.id })
        await refreshItem()
      }}
      onRemove={async (row) => {
        if (!item) return setPendingModifiers((list) => list.filter((r) => r.key !== row.key))
        await itemService.deleteModifier(row.key)
        await refreshItem()
      }}
      onEdit={
        item
          ? async (row, name, price) => {
              await itemService.updateModifier({ id: row.key, name, price })
              await refreshItem()
            }
          : undefined
      }
      onPhoto={async (row, photoId) => {
        await itemService.updateModifier({ id: row.key, photoId })
        await refreshItem()
      }}
    />
  )
  const recipesSection = (
    <RecipesSection
      selfId={item?.id ?? null}
      rows={recipeRows}
      onAdd={async ({ ingredient, variation, quantity }) => {
        if (!item) {
          setPendingRecipes((list) => [...list, { key: nextKey(), ingredientId: ingredient.id, ingredientVariationId: variation?.id ?? null, name: ingredient.name, variationName: variation?.name ?? null, quantity }])
          // A combo takes stock from its ingredients: it never tracks its own.
          set('trackInventory', false)
          return
        }
        await itemService.createRecipe({ itemId: item.id, ingredientId: ingredient.id, ingredientVariationId: variation?.id ?? null, quantity })
        await refreshItem()
      }}
      onRemove={async (row) => {
        if (!item) return setPendingRecipes((list) => list.filter((r) => r.key !== row.key))
        await itemService.deleteRecipe(row.key)
        await refreshItem()
      }}
    />
  )
  const locationsSection = <LocationsSection locations={locations} value={values.locationIds} onChange={(ids) => set('locationIds', ids)} />
  const categoryField = <CategoryField value={values.categoryId} categories={allCategories} onChange={(id) => set('categoryId', id)} onCreated={(c) => setNewCategories((list) => [...list, c])} />
  const inventorySection = (
    <InventorySection
      tracking={values.trackInventory && !isCombo}
      onTracking={(on) => set('trackInventory', on)}
      isCombo={isCombo}
      create={item ? undefined : { stock: isVariation ? null : stock, onStock: setStock, locations: stockLocations, locationId: stockLocation, onLocation: setStockLocationId, stockError }}
      onGoToInventory={() => {
        onClose()
        router.navigate(adminRoute('/manager/inventory') as never)
      }}
    />
  )
  const costSection = item ? (
    <CostSection itemId={item.id} currentCost={item.cost} perKg={values.soldByWeight} onSave={(cost) => itemService.update({ id: item.id, cost })} onSaved={() => void refreshItem()} />
  ) : (
    <FormSection icon={desktop ? Coins : undefined} title={values.soldByWeight ? t('form.costPerKg') : t('form.cost')} footnote={t('initialCostHint')}>
      <TextField value={values.cost} onChangeText={(v) => set('cost', v)} keyboardType="decimal-pad" placeholder="0.00" accessibilityLabel={t('form.cost')} error={fieldError('cost')} />
    </FormSection>
  )
  const noticeText = notice ? (
    <Text variant="caption" tone="error">
      {notice}
    </Text>
  ) : null
  const createFooter = (
    <View style={styles.footer}>
      {failure ? (
        <Text variant="caption" tone="error">
          {serverText(failure.serverMessage) ?? t(userMessageKey(failure))}
        </Text>
      ) : null}
      {submitted && photo.state.phase === 'failed' ? (
        <Text variant="caption" tone="error" accessibilityLiveRegion="polite">
          {t('photo.saveBlocked')}
        </Text>
      ) : null}
      {duplicate ? (
        <>
          <Text variant="caption" tone="error" accessibilityLiveRegion="polite">
            {t(`duplicate.${duplicate.field}${duplicate.item.isActive ? '' : 'Off'}`, { name: duplicate.item.name })}
          </Text>
          <Button variant="ghost" label={duplicate.item.isActive ? t('duplicate.open') : t('duplicate.turnOnAndEdit')} onPress={() => void openDuplicate()} loading={busy} />
        </>
      ) : null}
      <View style={styles.footerRow}>
        <View style={styles.flex}>
          <Button variant="ghost" label={t('form.cancel')} onPress={onClose} disabled={busy} />
        </View>
        <View style={styles.flex2}>
          <Button label={t('form.saveProduct')} onPress={() => void create()} loading={busy} disabled={hasTaken} />
        </View>
      </View>
    </View>
  )

  if (desktop) {
    const typeField = <ProductTypeField variation={isVariation} locked={!item && pendingVariations.length > 0} onChange={changeType} />
    const trackSwitch = <SwitchRow label={t('form.trackInventory')} value={values.trackInventory && !isCombo} disabled={isCombo} onChange={(on) => set('trackInventory', on)} />
    return (
      <>
        {noticeText}
        {item ? null : <View style={styles.typeCard}>{typeField}</View>}
        <ItemDetails
          values={values}
          variation={isVariation}
          set={set}
          onFlag={(key, on) => setValues((v) => withFlag(v, key, on))}
          errorOf={fieldError}
          codeError={codeError}
          photo={photo}
          photoHint={item ? null : t('photo.savedWithProduct')}
          busy={busy}
          category={categoryField}
        >
          {item ? typeField : null}
        </ItemDetails>
        {isVariation ? null : (
          <ResponsiveGrid minItem={320} max={2} gap={theme.space.lg}>
            {costSection}
            {inventorySection}
          </ResponsiveGrid>
        )}
        {item ? locationsSection : null}
        {!isVariation ? null : item ? (
          <VariationsSection item={item} initialId={variationId} onChanged={refreshItem} trackSwitch={trackSwitch} note={isCombo ? t('recipes.comboNoOwnStock') : values.trackInventory ? null : t('trackInventoryHint')} />
        ) : (
          <PendingVariationsSection rows={pendingVariations} onChange={setPendingVariations} tracking={values.trackInventory} trackSwitch={trackSwitch} error={variationsError} catalog={catalog} />
        )}
        {modifiersSection}
        {item || !isVariation ? recipesSection : null}
        {item ? (
          <View style={styles.typeCard}>
            <AutoSaveBar saving={saving || busy} invalid={invalid} error={failureText} onClose={onClose} />
          </View>
        ) : (
          createFooter
        )}
        <ReactivateSheet target={reactivation} onClose={() => setReactivation(null)} onActivated={(id) => void act(() => showExisting(id))} onRemoved={reactivationRemoved} />
      </>
    )
  }

  return (
    <>
      {item ? (
        <View style={styles.status}>
          <AutoSaveStatus saving={saving || busy} invalid={invalid} error={failureText} />
        </View>
      ) : null}
      {noticeText}

      <FormSection icon={Package} title={t('sectionDetails')}>
        <SegmentedControl
          options={[
            { value: 'SINGLE', label: t('singleProduct') },
            { value: 'VARIATION', label: t('hasVariations') }
          ]}
          value={isVariation ? 'VARIATION' : 'SINGLE'}
          onChange={changeType}
        />
        <Text variant="caption" tone="muted">
          {!item && isVariation && pendingVariations.length > 0 ? t('removeVariationsToSwitch') : isVariation ? t('hasVariationsHint') : t('singleProductHint')}
        </Text>
        <PhotoField photo={photo} disabled={busy} />
        <TextField label={t('form.productName')} value={values.name} onChangeText={(v) => set('name', v)} error={fieldError('name')} />
        {isVariation ? (
          <Text variant="caption" tone="muted">
            {t('priceSetPerVariationHint')}
          </Text>
        ) : (
          <>
            {!values.variablePrice ? <TextField label={values.soldByWeight ? t('form.pricePerKg') : t('form.price')} value={values.price} onChangeText={(v) => set('price', v)} keyboardType="decimal-pad" error={fieldError('price')} /> : null}
            <SwitchRow label={t('form.variablePrice')} value={values.variablePrice} onChange={(on) => setValues((v) => withFlag(v, 'variablePrice', on))} />
            <SwitchRow label={t('form.soldByWeight')} value={values.soldByWeight} onChange={(on) => setValues((v) => withFlag(v, 'soldByWeight', on))} />
            <TextField label={t('form.sku')} value={values.sku} onChangeText={(v) => set('sku', v)} onScan={(code) => set('sku', code)} autoCapitalize="characters" error={codeError('sku')} />
            <TextField label={t('form.barcode')} value={values.barcode} onChangeText={(v) => set('barcode', v)} onScan={(code) => set('barcode', code)} keyboardType="number-pad" hint={t('itemCodeHint')} error={codeError('barcode')} />
          </>
        )}
        {categoryField}
      </FormSection>

      {isVariation ? (
        item ? (
          <VariationsSection item={item} onChanged={refreshItem} />
        ) : (
          <PendingVariationsSection rows={pendingVariations} onChange={setPendingVariations} tracking={values.trackInventory} error={variationsError} catalog={catalog} />
        )
      ) : (
        costSection
      )}

      {inventorySection}

      {locationsSection}
      {modifiersSection}
      {isVariation ? null : recipesSection}
      {item ? null : createFooter}
    </>
  )
}

const styles = StyleSheet.create({
  typeCard: { padding: theme.cardPadding, borderRadius: theme.radius.hero, borderWidth: theme.borderWidth, borderColor: theme.color.border, backgroundColor: theme.color.surface },
  status: { paddingHorizontal: theme.space.md, paddingVertical: theme.space.sm, borderRadius: theme.radius.box, backgroundColor: theme.color.page },
  footer: { gap: theme.space.sm },
  footerRow: { flexDirection: 'row', gap: theme.space.md },
  flex: { flex: 1 },
  flex2: { flex: 2 }
})
