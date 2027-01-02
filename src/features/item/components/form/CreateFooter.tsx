import { StyleSheet, View } from 'react-native'
import type { AppError } from '@/shared/api/errors'
import { theme } from '@/shared/theme/theme'
import { Button } from '@/shared/ui/Button'
import { ErrorText } from '@/shared/ui/ErrorText'
import { Text } from '@/shared/ui/Text'
import type { DuplicateField } from '../../domain/duplicates'
import { useItemsText } from '../../hooks/useDesktopItems'
import type { Item } from '../../schemas'

type Props = {
  failure: AppError | null
  /** Its photo could not be uploaded: it is tried again or taken off before saving. */
  photoFailed: boolean
  /** The product that already has that name or code. */
  duplicate: { item: Item; field: DuplicateField } | null
  busy: boolean
  blocked: boolean
  onOpenDuplicate: () => void
  onCancel: () => void
  onSave: () => void
}

/** The end of the form of a new product: what stops it from being saved, and the buttons. */
export function CreateFooter({ failure, photoFailed, duplicate, busy, blocked, onOpenDuplicate, onCancel, onSave }: Props) {
  const { t } = useItemsText()
  return (
    <View style={styles.footer}>
      <ErrorText error={failure} />
      {photoFailed ? (
        <Text variant="caption" tone="error" accessibilityLiveRegion="polite">
          {t('photo.saveBlocked')}
        </Text>
      ) : null}
      {duplicate ? (
        <>
          <Text variant="caption" tone="error" accessibilityLiveRegion="polite">
            {t(`duplicate.${duplicate.field}${duplicate.item.isActive ? '' : 'Off'}`, { name: duplicate.item.name })}
          </Text>
          <Button variant="ghost" label={duplicate.item.isActive ? t('duplicate.open') : t('duplicate.turnOnAndEdit')} onPress={onOpenDuplicate} loading={busy} />
        </>
      ) : null}
      <View style={styles.row}>
        <View style={styles.cancel}>
          <Button variant="ghost" label={t('form.cancel')} onPress={onCancel} disabled={busy} />
        </View>
        <View style={styles.save}>
          <Button label={t('form.saveProduct')} onPress={onSave} loading={busy} disabled={blocked} />
        </View>
      </View>
    </View>
  )
}

const styles = StyleSheet.create({
  footer: { gap: theme.space.sm },
  row: { flexDirection: 'row', gap: theme.space.md },
  cancel: { flex: 1 },
  save: { flex: 2 }
})
