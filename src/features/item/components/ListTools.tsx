import { Pressable, StyleSheet, View } from 'react-native'
import { LayoutGrid, List } from 'lucide-react-native'
import { theme } from '@/shared/theme/theme'
import { Text } from '@/shared/ui/Text'
import { useItemsText } from '../hooks/useDesktopItems'

export type ItemsView = 'cards' | 'list'

/** Cards or list, the desktop's two joined buttons. */
export function ViewToggle({ value, onChange }: { value: ItemsView; onChange: (view: ItemsView) => void }) {
  const { t } = useItemsText()
  return (
    <View style={styles.join} accessibilityRole="radiogroup">
      {(['cards', 'list'] as const).map((view) => {
        const chosen = view === value
        const Icon = view === 'cards' ? LayoutGrid : List
        return (
          <Pressable key={view} onPress={() => onChange(view)} accessibilityRole="radio" accessibilityState={{ checked: chosen }} accessibilityLabel={t(view === 'cards' ? 'list.viewCards' : 'list.viewList')} style={[styles.view, chosen ? styles.chosen : null]}>
            <Icon size={18} color={chosen ? theme.color.on.primary : theme.color.text} />
          </Pressable>
        )
      })}
    </View>
  )
}

type Option = { value: string; label: string }

/** The categories beside the products, where there is room. */
export function CategorySidebar({ options, value, onChange }: { options: readonly Option[]; value: string; onChange: (value: string) => void }) {
  const { t } = useItemsText()
  return (
    <View style={styles.sidebar} accessibilityRole="radiogroup" accessibilityLabel={t('list.category')}>
      <Text variant="label" weight="bold" tone="muted" style={styles.overline}>
        {t('list.category').toUpperCase()}
      </Text>
      {options.map((option) => {
        const chosen = option.value === value
        return (
          <Pressable key={option.value} onPress={() => onChange(option.value)} accessibilityRole="radio" accessibilityState={{ checked: chosen }} style={({ pressed }) => [styles.category, chosen || pressed ? styles.categoryOn : null]}>
            <View style={[styles.dot, chosen ? styles.dotOn : null]} />
            <Text variant="caption" weight="semibold" tone={chosen ? 'primary' : 'secondary'} style={styles.flex} numberOfLines={1}>
              {option.label}
            </Text>
          </Pressable>
        )
      })}
    </View>
  )
}

const styles = StyleSheet.create({
  flex: { flex: 1 },
  join: { flexDirection: 'row', borderRadius: theme.radius.field, borderWidth: theme.borderWidth, borderColor: theme.color.border, backgroundColor: theme.color.surface, overflow: 'hidden' },
  view: { width: theme.touch.minTarget, height: theme.touch.minTarget, alignItems: 'center', justifyContent: 'center' },
  chosen: { backgroundColor: theme.color.primary },
  sidebar: { width: 180, gap: theme.space.xs },
  overline: { letterSpacing: 1.2, paddingHorizontal: theme.space.md, paddingBottom: theme.space.xs },
  category: { minHeight: theme.touch.minTarget, flexDirection: 'row', alignItems: 'center', gap: theme.space.md, paddingHorizontal: theme.space.md, borderRadius: theme.radius.box },
  categoryOn: { backgroundColor: theme.color.primaryTint },
  dot: { width: 8, height: 8, borderRadius: 4, backgroundColor: theme.color.neutral },
  dotOn: { backgroundColor: theme.color.primary }
})
