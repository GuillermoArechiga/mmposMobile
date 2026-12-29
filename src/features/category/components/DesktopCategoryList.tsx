import { useState } from 'react'
import { Pressable, StyleSheet, View } from 'react-native'
import { Check, Power, Trash2, X } from 'lucide-react-native'
import { useTranslation } from 'react-i18next'
import { serverText } from '@/i18n/serverText'
import { toAppError, userMessageKey } from '@/shared/api/errors'
import { theme } from '@/shared/theme/theme'
import { Alert } from '@/shared/ui/Alert'
import { Badge } from '@/shared/ui/Badge'
import { IconButton } from '@/shared/ui/IconButton'
import { cardBody, cardOutside } from '@/shared/ui/splitAccess'
import { Text } from '@/shared/ui/Text'
import { categoryApi } from '../services/categoryService'
import type { CategoryRow } from '../schemas'

/**
 * The desktop's table of categories: tapped to edit, deleted in the row after a second tap. Deleting turns it off; here
 * it stays in the list to be turned on again, because its name cannot be used by another one.
 */
export function DesktopCategoryList({ rows, onEdit, onChanged }: { rows: readonly CategoryRow[]; onEdit: (category: CategoryRow) => void; onChanged: () => Promise<unknown> }) {
  const { t } = useTranslation('items')
  const [confirming, setConfirming] = useState<string | null>(null)
  const [busy, setBusy] = useState(false)
  const [failure, setFailure] = useState<string | null>(null)

  async function turn(id: string, active: boolean) {
    setBusy(true)
    setFailure(null)
    try {
      await categoryApi.setActive(id, active)
      await onChanged()
    } catch (err) {
      const e = toAppError(err)
      setFailure(serverText(e.serverMessage) ?? t(userMessageKey(e)))
    } finally {
      setConfirming(null)
      setBusy(false)
    }
  }

  return (
    <>
      {failure ? <Alert message={failure} /> : null}
      <View style={styles.table}>
        <View style={[styles.row, styles.head]}>
          <Text variant="caption" weight="semibold" tone="muted" style={styles.flex}>
            {t('categoryName')}
          </Text>
          <Text variant="caption" weight="semibold" tone="muted">
            {t('categoryDelete')}
          </Text>
        </View>
        {rows.map((category, index) => {
          const open = () => onEdit(category)
          return (
            <Pressable key={category.id} onPress={open} {...cardOutside} style={({ pressed }) => [styles.row, index % 2 ? styles.striped : null, pressed ? styles.pressed : null]}>
              <View style={styles.name} {...cardBody(open, category.isActive ? category.name : `${category.name}, ${t('categoryDisabled')}`)}>
                <Text weight="medium" tone={category.isActive ? undefined : 'muted'} style={styles.shrink} numberOfLines={1}>
                  {category.name}
                </Text>
                {category.isActive ? null : <Badge label={t('categoryDisabled')} tone="neutral" />}
              </View>
              {!category.isActive ? (
                <IconButton icon={Power} tone="success" label={t('categoryEnable')} disabled={busy} onPress={() => void turn(category.id, true)} />
              ) : confirming === category.id ? (
                <View style={styles.actions}>
                  <IconButton icon={Check} tone="success" label={t('categoryDelete')} disabled={busy} onPress={() => void turn(category.id, false)} />
                  <IconButton icon={X} label={t('form.cancel')} disabled={busy} onPress={() => setConfirming(null)} />
                </View>
              ) : (
                <IconButton icon={Trash2} tone="error" label={t('categoryDelete')} disabled={busy} onPress={() => setConfirming(category.id)} />
              )}
            </Pressable>
          )
        })}
      </View>
    </>
  )
}

const styles = StyleSheet.create({
  table: { borderRadius: theme.radius.card, borderWidth: theme.borderWidth, borderColor: theme.color.border, backgroundColor: theme.color.surface, overflow: 'hidden' },
  row: { minHeight: 56, flexDirection: 'row', alignItems: 'center', gap: theme.space.md, paddingHorizontal: theme.space.lg },
  head: { minHeight: 44, borderBottomWidth: theme.borderWidth, borderBottomColor: theme.color.border },
  striped: { backgroundColor: theme.color.page },
  pressed: { backgroundColor: theme.color.primaryTint },
  flex: { flex: 1 },
  name: { flex: 1, minWidth: 0, flexDirection: 'row', alignItems: 'center', gap: theme.space.sm },
  shrink: { flexShrink: 1 },
  actions: { flexDirection: 'row', gap: theme.space.md }
})
