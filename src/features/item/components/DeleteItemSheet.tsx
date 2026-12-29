import { useState } from 'react'
import { StyleSheet, View } from 'react-native'
import { EyeOff, PackageX, RefreshCw, ShieldCheck } from 'lucide-react-native'
import { serverText } from '@/i18n/serverText'
import { toAppError, userMessageKey, type AppError } from '@/shared/api/errors'
import { theme } from '@/shared/theme/theme'
import { Button } from '@/shared/ui/Button'
import { SheetModal } from '@/shared/ui/SheetModal'
import { Text } from '@/shared/ui/Text'
import { itemService } from '../services/itemService'
import type { Item } from '../schemas'
import { useItemsText } from '../hooks/useDesktopItems'

const EFFECTS = [
  { key: 'deleteEffectHidden', icon: EyeOff },
  { key: 'deleteEffectRestore', icon: RefreshCw },
  { key: 'deleteEffectHistory', icon: ShieldCheck },
  { key: 'deleteEffectSync', icon: PackageX }
] as const

/** "Delete" a product = turn it off: it leaves the menu but keeps its history and can be turned back on. */
export function DeleteItemSheet({ item, onClose, onDone }: { item: Item | null; onClose: () => void; onDone: () => void }) {
  const { t } = useItemsText()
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
          <View style={styles.product}>
            <Text weight="semibold" numberOfLines={1}>
              {item.name}
            </Text>
          </View>
          <Text tone="secondary">{t('list.deleteIntro', { name: item.name })}</Text>
          {EFFECTS.map(({ key, icon: Icon }) => (
            <View key={key} style={styles.effect}>
              <Icon size={16} color={theme.color.textMuted} />
              <Text variant="caption" tone="secondary" style={styles.flex}>
                {t(`list.${key}`)}
              </Text>
            </View>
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

const styles = StyleSheet.create({
  product: { paddingHorizontal: theme.space.lg, paddingVertical: theme.space.md, borderRadius: theme.radius.box, borderWidth: theme.borderWidth, borderColor: theme.color.border, backgroundColor: theme.color.page },
  effect: { flexDirection: 'row', alignItems: 'flex-start', gap: theme.space.md },
  flex: { flex: 1 }
})
