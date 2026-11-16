import { ActivityIndicator, StyleSheet, View } from 'react-native'
import { useTranslation } from 'react-i18next'
import { AlertTriangle, Inbox, WifiOff } from 'lucide-react-native'
import { theme } from '../theme/theme'
import { userMessageKey, type AppError } from '../api/errors.ts'
import { Button } from './Button'
import { Text } from './Text'

export function LoadingState() {
  const { t } = useTranslation()
  return (
    <View style={styles.center} accessibilityLiveRegion="polite">
      <ActivityIndicator color={theme.color.primary} />
      <Text variant="caption" tone="muted">
        {t('loading')}
      </Text>
    </View>
  )
}

export function EmptyState({ message }: { message: string }) {
  return (
    <View style={styles.center}>
      <Inbox size={28} color={theme.color.textFaint} />
      <Text tone="muted" style={styles.centerText}>
        {message}
      </Text>
    </View>
  )
}

/** A failed load with nothing cached to show: say what went wrong in plain words and offer a retry. */
export function ErrorState({ error, onRetry }: { error: AppError; onRetry?: () => void }) {
  const { t } = useTranslation()
  const Icon = error.isConnectivity ? WifiOff : AlertTriangle
  return (
    <View style={styles.center}>
      <Icon size={28} color={theme.color.warning} />
      <Text style={styles.centerText}>{t(userMessageKey(error))}</Text>
      {onRetry ? <Button variant="outline" label={t('retry')} onPress={onRetry} /> : null}
    </View>
  )
}

const styles = StyleSheet.create({
  center: { alignItems: 'center', justifyContent: 'center', gap: theme.space.md, paddingVertical: theme.space.x4 },
  centerText: { textAlign: 'center', maxWidth: 320 }
})
