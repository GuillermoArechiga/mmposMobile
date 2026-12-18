import { useState } from 'react'
import { useTranslation } from 'react-i18next'
import { serverText } from '@/i18n/serverText'
import { toAppError, userMessageKey, type AppError } from '@/shared/api/errors'
import { Button } from '@/shared/ui/Button'
import { SheetModal } from '@/shared/ui/SheetModal'
import { Text } from '@/shared/ui/Text'
import { itemService } from '../services/itemService'
import type { Item } from '../schemas'

/** "Delete" a product = turn it off: it leaves the menu but keeps its history and can be turned back on. */
export function DeleteItemSheet({ item, onClose, onDone }: { item: Item | null; onClose: () => void; onDone: () => void }) {
  const { t } = useTranslation('items')
  const [busy, setBusy] = useState(false)
  const [failure, setFailure] = useState<AppError | null>(null)

  async function confirm() {
    if (!item) return
    setBusy(true)
    setFailure(null)
    try {
      await itemService.setActive(item.id, false)
      onDone()
    } catch (err) {
      setFailure(toAppError(err))
    } finally {
      setBusy(false)
    }
  }

  return (
    <SheetModal visible={item !== null} title={t('list.deleteTitle')} onClose={onClose}>
      {item ? (
        <>
          <Text tone="secondary">{t('list.deleteIntro', { name: item.name })}</Text>
          {(['deleteEffectHidden', 'deleteEffectRestore', 'deleteEffectHistory', 'deleteEffectSync'] as const).map((key) => (
            <Text key={key} variant="caption" tone="muted">
              • {t(`list.${key}`)}
            </Text>
          ))}
          {failure ? (
            <Text variant="caption" tone="error">
              {serverText(failure.serverMessage) ?? t(userMessageKey(failure))}
            </Text>
          ) : null}
          <Button variant="danger" label={t('list.deleteConfirm')} onPress={() => void confirm()} loading={busy} />
          <Button variant="ghost" label={t('list.deleteCancel')} onPress={onClose} disabled={busy} />
        </>
      ) : null}
    </SheetModal>
  )
}
