import { StyleSheet, View } from 'react-native'
import { useTranslation } from 'react-i18next'
import { theme } from '@/shared/theme/theme'
import { AutoSaveStatus } from '@/shared/ui/AutoSaveStatus'
import { Button } from '@/shared/ui/Button'

/** The end of a form that saves with its button. */
export function FormActions({ label, onConfirm, onCancel, loading, disabled }: { label: string; onConfirm: () => void; onCancel: () => void; loading?: boolean; disabled?: boolean }) {
  const { t } = useTranslation('common')
  return (
    <View style={[styles.row, styles.end]}>
      <Button variant="ghost" block={false} label={t('cancel')} onPress={onCancel} disabled={loading} />
      <Button block={false} label={label} onPress={onConfirm} loading={loading} disabled={disabled} />
    </View>
  )
}

/** The end of a form that saves by itself (the desktop's AutoSaveBar). */
export function AutoSaveBar({ saving, invalid, error, onClose }: { saving: boolean; invalid: boolean; error: string | null; onClose: () => void }) {
  const { t } = useTranslation('common')
  return (
    <View style={[styles.row, styles.rule]}>
      <View style={styles.flex}>
        <AutoSaveStatus saving={saving} invalid={invalid} error={error} />
      </View>
      <Button variant="ghost" block={false} label={t('close')} onPress={onClose} />
    </View>
  )
}

const styles = StyleSheet.create({
  row: { flexDirection: 'row', alignItems: 'center', gap: theme.space.sm },
  end: { justifyContent: 'flex-end' },
  rule: { paddingTop: theme.space.md, borderTopWidth: theme.borderWidth, borderTopColor: theme.color.border },
  flex: { flex: 1, minWidth: 0 }
})
