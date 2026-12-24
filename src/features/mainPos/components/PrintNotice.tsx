import { useState, useSyncExternalStore } from 'react'
import { StyleSheet, View } from 'react-native'
import { useTranslation } from 'react-i18next'
import { theme } from '@/shared/theme/theme'
import { Alert } from '@/shared/ui/Alert'
import { Button } from '@/shared/ui/Button'
import { mainEngine } from '../services/mainEngine'

const { printing } = mainEngine
// Text, so that nothing is drawn again while nothing changes.
const failedPrinters = () => printing.problems().join(',')

/** Under the top bar while a ticket did not reach its printer. The sale itself is already saved. */
export function PrintNotice() {
  const { t } = useTranslation('mainPos')
  const failed = useSyncExternalStore(printing.onChange, failedPrinters)
  const [busy, setBusy] = useState(false)
  if (!failed) return null

  const retry = async () => {
    setBusy(true)
    try {
      await printing.retry()
    } finally {
      setBusy(false)
    }
  }
  const what = failed
    .split(',')
    .map((type) => t(`printers.${type}`))
    .join(', ')
  return (
    <View style={styles.box}>
      <Alert kind="warning" message={t('printers.failed', { what })} />
      <View style={styles.actions}>
        <Button variant="outline" block={false} label={t('printers.retry')} loading={busy} onPress={() => void retry()} />
        <Button variant="ghost" block={false} label={t('printers.dismiss')} disabled={busy} onPress={printing.forget} />
      </View>
    </View>
  )
}

const styles = StyleSheet.create({
  box: { gap: theme.space.sm, paddingHorizontal: theme.gutter, paddingVertical: theme.space.md },
  actions: { flexDirection: 'row', gap: theme.space.md }
})
