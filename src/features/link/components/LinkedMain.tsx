import type { ReactNode } from 'react'
import { StyleSheet, View } from 'react-native'
import { Store, UtensilsCrossed } from 'lucide-react-native'
import { useTranslation } from 'react-i18next'
import { useLinkStore } from '@/shared/lan/linkStore'
import { theme } from '@/shared/theme/theme'
import { Text } from '@/shared/ui/Text'
import { businessKindOf } from '@/features/setup/domain/modes'

/** Which main this phone is linked to, whether it is a restaurant or a store, and whether it answers now. */
export function LinkedMain({ right }: { right?: ReactNode }) {
  const { t } = useTranslation('link')
  const mainName = useLinkStore((s) => s.mainName)
  const reachable = useLinkStore((s) => s.reachable)
  const kind = businessKindOf(useLinkStore((s) => s.posType))
  const Icon = kind === 'restaurant' ? UtensilsCrossed : Store
  return (
    <View style={styles.row}>
      <View style={styles.tile}>
        <Icon size={18} color={theme.color.primary} />
      </View>
      <View style={styles.text}>
        <Text weight="semibold" numberOfLines={1}>
          {t('linkedTo', { main: mainName ?? 'mmPOS' })}
        </Text>
        <Text variant="caption" tone="muted" style={reachable === false ? styles.away : null} accessibilityLiveRegion="polite">
          {[kind && t(kind === 'restaurant' ? 'posTypeRestaurant' : 'posTypeRetail'), t(reachable === null ? 'checking' : reachable ? 'connected' : 'notAnswering')].filter(Boolean).join(' · ')}
        </Text>
      </View>
      {right}
    </View>
  )
}

const styles = StyleSheet.create({
  row: { flexDirection: 'row', alignItems: 'center', gap: theme.space.md, padding: theme.space.md, borderRadius: theme.radius.box, borderWidth: theme.borderWidth, borderColor: theme.color.border, backgroundColor: theme.color.surface },
  tile: { width: 34, height: 34, borderRadius: theme.radius.field, alignItems: 'center', justifyContent: 'center', backgroundColor: theme.color.primaryTint },
  text: { flex: 1, minWidth: 0 },
  away: { color: theme.color.warning }
})
