import { useState } from 'react'
import { Pressable, StyleSheet, View } from 'react-native'
import { Plus, X } from 'lucide-react-native'
import { serverText } from '@/i18n/serverText'
import { toAppError, userMessageKey, type AppError } from '@/shared/api/errors'
import { theme } from '@/shared/theme/theme'
import { Button } from '@/shared/ui/Button'
import { SelectField } from '@/shared/ui/SelectField'
import { SheetModal } from '@/shared/ui/SheetModal'
import { Text } from '@/shared/ui/Text'
import { TextField } from '@/shared/ui/TextField'
import { CategoryAddForm } from '@/features/category/components/CategoryForms'
import type { CategoryRow } from '@/features/category/schemas'
import { categoryApi } from '@/features/category/services/categoryService'
import { useDesktopItems, useItemsText } from '../../hooks/useDesktopItems'

/** The category picker with the web's "+": create a category without leaving the product, and pick it right away. */
export function CategoryField({ value, categories, onChange, onCreated }: { value: string | null; categories: CategoryRow[]; onChange: (id: string | null) => void; onCreated: (category: CategoryRow) => void }) {
  const { t } = useItemsText()
  const desktop = useDesktopItems() !== null
  const [adding, setAdding] = useState(false)
  const [name, setName] = useState('')
  const [busy, setBusy] = useState(false)
  const [failure, setFailure] = useState<AppError | null>(null)

  async function create() {
    if (!name.trim()) return
    setBusy(true)
    setFailure(null)
    try {
      const created = await categoryApi.create(name.trim())
      if (created) {
        onCreated(created)
        onChange(created.id)
      }
      setName('')
      setAdding(false)
    } catch (err) {
      setFailure(toAppError(err))
    } finally {
      setBusy(false)
    }
  }

  return (
    <View style={styles.wrap}>
      <View style={styles.row}>
        <View style={styles.flex}>
          <SelectField
            label={t('form.category')}
            placeholder={t('form.noCategory')}
            value={value ?? ''}
            options={[{ value: '', label: t('form.noCategory') }, ...categories.filter((c) => c.isActive || c.id === value).map((c) => ({ value: c.id, label: c.name }))]}
            onChange={(id) => onChange(id || null)}
          />
        </View>
        <Pressable
          onPress={() => setAdding((a) => !a)}
          accessibilityRole="button"
          accessibilityLabel={adding && !desktop ? t('form.cancel') : t('addCategory')}
          style={({ pressed }) => [styles.plus, pressed ? styles.pressed : null]}
        >
          {adding && !desktop ? <X size={18} color={theme.color.primary} /> : <Plus size={18} color={theme.color.primary} />}
        </Pressable>
      </View>
      {desktop ? (
        <SheetModal visible={adding} title={t('addCategory')} onClose={() => setAdding(false)}>
          {adding ? (
            <CategoryAddForm
              onClose={() => setAdding(false)}
              onCreated={(created) => {
                onCreated(created)
                onChange(created.id)
              }}
            />
          ) : null}
        </SheetModal>
      ) : adding ? (
        <View style={styles.row}>
          <View style={styles.flex}>
            <TextField placeholder={t('form.newCategoryName')} value={name} onChangeText={setName} autoFocus autoCapitalize="sentences" onSubmitEditing={() => void create()} returnKeyType="done" />
          </View>
          <Button label={t('form.add')} onPress={() => void create()} loading={busy} disabled={!name.trim()} block={false} />
        </View>
      ) : null}
      {failure ? (
        <Text variant="caption" tone="error">
          {serverText(failure.serverMessage) ?? t(userMessageKey(failure))}
        </Text>
      ) : null}
    </View>
  )
}

const styles = StyleSheet.create({
  wrap: { gap: theme.space.sm },
  row: { flexDirection: 'row', alignItems: 'flex-end', gap: theme.space.sm },
  flex: { flex: 1 },
  plus: { width: theme.touch.minTarget, height: theme.touch.minTarget, borderRadius: theme.radius.field, borderWidth: theme.borderWidth, borderColor: theme.color.primary, alignItems: 'center', justifyContent: 'center' },
  pressed: { opacity: 0.7 }
})
