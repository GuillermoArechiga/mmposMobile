import { Pressable, StyleSheet, View } from 'react-native'
import { LayoutDashboard, PackageSearch, Timer } from 'lucide-react-native'
import { theme } from '@/shared/theme/theme'
import { Text } from '@/shared/ui/Text'
import { useReportText } from '../hooks/useReportText'
import type { ReportTab } from './OverviewTab'

const KINDS = [
  { id: 'overview', icon: LayoutDashboard },
  { id: 'items', icon: PackageSearch },
  { id: 'operations', icon: Timer }
] as const

/** The desktop's three reports in one bar. */
export function KindMenu({ value, onChange }: { value: ReportTab; onChange: (kind: ReportTab) => void }) {
  const { t } = useReportText()
  return (
    <View style={styles.bar} accessibilityRole="tablist">
      {KINDS.map(({ id, icon: Icon }) => {
        const chosen = id === value
        const color = chosen ? theme.color.on.primary : theme.color.textSecondary
        return (
          <Pressable key={id} onPress={() => onChange(id)} accessibilityRole="tab" accessibilityState={{ selected: chosen }} style={[styles.kind, chosen ? styles.chosen : null]}>
            <Icon size={16} color={color} />
            <Text variant="caption" weight="semibold" numberOfLines={1} adjustsFontSizeToFit style={[styles.label, { color }]}>
              {t(`tabs.${id}`)}
            </Text>
          </Pressable>
        )
      })}
    </View>
  )
}

const styles = StyleSheet.create({
  bar: { flexDirection: 'row', gap: theme.space.xs, padding: theme.space.xs, borderRadius: theme.radius.card, borderWidth: theme.borderWidth, borderColor: theme.color.border, backgroundColor: theme.color.surface },
  kind: { flex: 1, minWidth: 0, minHeight: theme.touch.minTarget, flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: theme.space.xs, paddingHorizontal: theme.space.xs, borderRadius: theme.radius.field },
  chosen: { backgroundColor: theme.color.primary },
  label: { flexShrink: 1 }
})
