import { useState } from 'react'
import { Pressable, StyleSheet, View } from 'react-native'
import { Layers, Plus, Trash2, X } from 'lucide-react-native'
import { useTranslation } from 'react-i18next'
import { serverText } from '@/i18n/serverText'
import { toAppError, userMessageKey, type AppError } from '@/shared/api/errors'
import { useDebouncedValue } from '@/shared/hooks/useDebouncedValue'
import { useLiveQuery } from '@/shared/hooks/useLiveQuery'
import { parseDecimal } from '@/shared/format/parseDecimal'
import { queryKey } from '@/shared/query/queryState'
import { theme } from '@/shared/theme/theme'
import { Button } from '@/shared/ui/Button'
import { confirmAction } from '@/shared/ui/confirm'
import { IconButton } from '@/shared/ui/IconButton'
import { SelectField } from '@/shared/ui/SelectField'
import { SheetModal } from '@/shared/ui/SheetModal'
import { Text } from '@/shared/ui/Text'
import { TextField } from '@/shared/ui/TextField'
import { isDuplicateIngredient } from '../../domain/itemForm'
import { getActiveVariations } from '../../domain/itemType'
import { itemService } from '../../services/itemService'
import type { Item, Variation } from '../../schemas'
import { DashedEmpty, FormSection } from './FormSection'

export type RecipeRow = { key: string; ingredientId: string | null; ingredientVariationId: string | null; name: string; variationName: string | null; quantity: number }
export type RecipeInput = { ingredient: Item; variation: Variation | null; quantity: number }

/** The web's Receta/Combo card: selling this product takes its ingredients from stock instead of its own. */
export function RecipesSection({ selfId, rows, onAdd, onRemove }: { selfId: string | null; rows: RecipeRow[]; onAdd: (input: RecipeInput) => Promise<void>; onRemove: (row: RecipeRow) => Promise<void> }) {
  const { t } = useTranslation('items')
  const [adding, setAdding] = useState(false)
  const [failure, setFailure] = useState<AppError | null>(null)

  async function remove(row: RecipeRow) {
    setFailure(null)
    try {
      await onRemove(row)
    } catch (err) {
      setFailure(toAppError(err))
    }
  }

  return (
    <FormSection icon={Layers} title={t('recipes.title')} right={<Button size="sm" icon={Plus} label={t('form.add')} onPress={() => setAdding(true)} block={false} />} footnote={t('recipes.hint')}>
      {rows.length === 0 ? (
        <DashedEmpty>{t('recipes.empty')}</DashedEmpty>
      ) : (
        rows.map((row) => (
          <View key={row.key} style={styles.row}>
            <View style={styles.flex}>
              <Text weight="medium" numberOfLines={1}>
                {row.name}
              </Text>
              {row.variationName ? (
                <Text variant="caption" tone="muted" numberOfLines={1}>
                  {row.variationName}
                </Text>
              ) : null}
            </View>
            <Text tone="secondary">{t('recipes.quantityLine', { quantity: row.quantity })}</Text>
            <IconButton
              icon={Trash2}
              tone="error"
              label={t('recipes.remove')}
              onPress={() => confirmAction({ title: t('recipes.removeConfirm'), body: row.name, confirmLabel: t('recipes.remove'), cancelLabel: t('form.cancel'), onConfirm: () => remove(row) })}
            />
          </View>
        ))
      )}
      {failure ? (
        <Text variant="caption" tone="error">
          {serverText(failure.serverMessage) ?? t(userMessageKey(failure))}
        </Text>
      ) : null}

      <SheetModal visible={adding} title={t('recipes.addIngredient')} onClose={() => setAdding(false)}>
        {adding ? (
          <AddIngredient
            selfId={selfId}
            rows={rows}
            onAdd={async (input) => {
              await onAdd(input)
              setAdding(false)
            }}
          />
        ) : null}
      </SheetModal>
    </FormSection>
  )
}

function AddIngredient({ selfId, rows, onAdd }: { selfId: string | null; rows: RecipeRow[]; onAdd: (input: RecipeInput) => Promise<void> }) {
  const { t } = useTranslation('items')
  const [search, setSearch] = useState('')
  const term = useDebouncedValue(search.trim(), 300)
  const results = useLiveQuery<Item[]>({ cacheKey: queryKey('all', 'recipeIngredientSearch', { term }), fetcher: () => itemService.list({ search: term }), enabled: term.length > 0 })
  const [picked, setPicked] = useState<Item | null>(null)
  const [variationId, setVariationId] = useState<string | null>(null)
  const [quantity, setQuantity] = useState('1')
  const [error, setError] = useState<string | null>(null)
  const [busy, setBusy] = useState(false)
  // Not itself, and not something that is a combo already (a recipe cannot contain a recipe).
  const options = (results.data ?? []).filter((i) => i.id !== selfId && i.recipes.length === 0)
  const variations = picked ? getActiveVariations(picked) : []

  async function add() {
    if (!picked) return
    const qty = parseDecimal(quantity)
    const variation = variations.find((v) => v.id === variationId) ?? null
    if (variations.length > 0 && !variation) return setError(t('recipes.variationRequired'))
    if (qty === null || qty <= 0) return setError(t('recipes.quantityInvalid'))
    if (isDuplicateIngredient(rows, picked.id, variation?.id ?? null)) return setError(t('recipes.alreadyAdded'))
    setBusy(true)
    setError(null)
    try {
      await onAdd({ ingredient: picked, variation, quantity: qty })
    } catch (err) {
      const e = toAppError(err)
      setError(serverText(e.serverMessage) ?? t(userMessageKey(e)))
    } finally {
      setBusy(false)
    }
  }

  if (picked) {
    return (
      <>
        <View style={styles.picked}>
          <Text weight="semibold" style={styles.flex} numberOfLines={1}>
            {picked.name}
          </Text>
          <IconButton
            icon={X}
            label={t('form.cancel')}
            onPress={() => {
              setPicked(null)
              setVariationId(null)
              setError(null)
            }}
          />
        </View>
        {variations.length > 0 ? (
          <SelectField label={t('recipes.variationLabel')} placeholder={t('recipes.selectVariation')} value={variationId} options={variations.map((v) => ({ value: v.id, label: v.name }))} onChange={setVariationId} />
        ) : null}
        <TextField label={t('recipes.quantityLabel')} hint={t('recipes.quantityHint')} value={quantity} onChangeText={setQuantity} keyboardType="decimal-pad" />
        {error ? (
          <Text variant="caption" tone="error">
            {error}
          </Text>
        ) : null}
        <Button label={t('form.add')} icon={Plus} onPress={() => void add()} loading={busy} />
      </>
    )
  }

  return (
    <>
      <TextField placeholder={t('recipes.searchPlaceholder')} value={search} onChangeText={setSearch} onClear={() => setSearch('')} autoFocus />
      {!term ? (
        <Text variant="caption" tone="muted">
          {t('recipes.searchHint')}
        </Text>
      ) : results.data && options.length === 0 ? (
        <DashedEmpty>{t('recipes.noResults')}</DashedEmpty>
      ) : (
        options.map((i) => (
          <Pressable key={i.id} onPress={() => setPicked(i)} accessibilityRole="button" accessibilityLabel={i.name} style={({ pressed }) => [styles.option, pressed ? styles.pressed : null]}>
            <Text weight="medium" style={styles.flex} numberOfLines={1}>
              {i.name}
            </Text>
            <Plus size={16} color={theme.color.primary} />
          </Pressable>
        ))
      )}
    </>
  )
}

const styles = StyleSheet.create({
  flex: { flex: 1, minWidth: 0 },
  row: { flexDirection: 'row', alignItems: 'center', gap: theme.space.md, paddingVertical: theme.space.xs },
  picked: { flexDirection: 'row', alignItems: 'center', gap: theme.space.md, padding: theme.space.md, borderRadius: theme.radius.box, backgroundColor: theme.color.primaryTint },
  option: { flexDirection: 'row', alignItems: 'center', gap: theme.space.md, minHeight: theme.touch.minTarget, paddingHorizontal: theme.space.md, borderRadius: theme.radius.field, borderWidth: theme.borderWidth, borderColor: theme.color.border },
  pressed: { opacity: 0.7 }
})
