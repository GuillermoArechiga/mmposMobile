import { Pressable, StyleSheet, View } from 'react-native'
import { useTranslation } from 'react-i18next'
import { ChevronLeft, ChevronRight, type LucideIcon } from 'lucide-react-native'
import { theme } from '../theme/theme'
import { Text } from './Text'

type Props = {
  page: number
  pages: number
  /** "Page 2 of 7". */
  label: string
  /** What is being paged ("48 products"). */
  caption?: string
  onSelect: (page: number) => void
  disabled?: boolean
}

/** Previous / next around "Page 2 of 7" and the total: thumb-sized, nothing to aim at. Hidden with a single page. */
export function Pager({ page, pages, label, caption, onSelect, disabled }: Props) {
  const { t } = useTranslation('common')
  if (pages <= 1) return null
  return (
    <View style={styles.bar}>
      <Step icon={ChevronLeft} label={t('previous')} enabled={!disabled && page > 1} onPress={() => onSelect(page - 1)} />
      <View style={styles.center} accessibilityLiveRegion="polite">
        <Text weight="semibold" numberOfLines={1}>
          {label}
        </Text>
        {caption ? (
          <Text variant="label" numberOfLines={1}>
            {caption}
          </Text>
        ) : null}
      </View>
      <Step icon={ChevronRight} label={t('next')} enabled={!disabled && page < pages} onPress={() => onSelect(page + 1)} />
    </View>
  )
}

function Step({ icon: Icon, label, enabled, onPress }: { icon: LucideIcon; label: string; enabled: boolean; onPress: () => void }) {
  return (
    <Pressable
      onPress={enabled ? onPress : undefined}
      disabled={!enabled}
      hitSlop={6}
      accessibilityRole="button"
      accessibilityLabel={label}
      accessibilityState={{ disabled: !enabled }}
      style={({ pressed }) => [styles.step, !enabled ? styles.off : null, pressed ? styles.pressed : null]}
    >
      <Icon size={20} color={enabled ? theme.color.text : theme.color.textSubtle} />
    </Pressable>
  )
}

const styles = StyleSheet.create({
  bar: { flexDirection: 'row', alignItems: 'center', gap: theme.space.md, padding: theme.space.sm, borderRadius: theme.radius.card, borderWidth: theme.borderWidth, borderColor: theme.color.border, backgroundColor: theme.color.surface },
  center: { flex: 1, alignItems: 'center', gap: 2 },
  step: { width: 44, height: 44, alignItems: 'center', justifyContent: 'center', borderRadius: theme.radius.box, borderWidth: theme.borderWidth, borderColor: theme.color.neutral, backgroundColor: theme.color.page },
  off: { opacity: 0.4 },
  pressed: { backgroundColor: theme.color.primaryTint, borderColor: theme.color.primary }
})
