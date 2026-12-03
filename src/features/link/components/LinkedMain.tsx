import { StyleSheet, View } from 'react-native'
import { Store, UtensilsCrossed } from 'lucide-react-native'
import { useTranslation } from 'react-i18next'
import { useLinkStore } from '@/shared/lan/linkStore'
import { theme } from '@/shared/theme/theme'
import { Badge } from '@/shared/ui/Badge'
import { Text } from '@/shared/ui/Text'
import { businessKindOf } from '@/features/setup/domain/modes'

/** Which main this phone is linked to, and whether it is a restaurant or a store. */
export function LinkedMain() {
  const { t } = useTranslation('link')
  const mainName = useLinkStore((s) => s.mainName)
  const kind = businessKindOf(useLinkStore((s) => s.posType))
  const Icon = kind === 'restaurant' ? UtensilsCrossed : Store
  return (
    <View style={styles.row}>
      <View style={styles.tile}>
        <Icon size={18} color={theme.color.primary} />
      </View>
      <Text variant="caption" weight="semibold" numberOfLines={1} style={styles.flex}>
        {t('linkedTo', { main: mainName ?? 'mmPos' })}
      </Text>
      {kind ? <Badge label={kind === 'restaurant' ? t('posTypeRestaurant') : t('posTypeRetail')} tone="primary" /> : null}
    </View>
  )
}

const styles = StyleSheet.create({
  row: { flexDirection: 'row', alignItems: 'center', gap: theme.space.md, padding: theme.space.md, borderRadius: theme.radius.box, borderWidth: theme.borderWidth, borderColor: theme.color.border, backgroundColor: theme.color.surface },
  tile: { width: 34, height: 34, borderRadius: theme.radius.field, alignItems: 'center', justifyContent: 'center', backgroundColor: theme.color.primaryTint },
  flex: { flex: 1, minWidth: 0 }
})
