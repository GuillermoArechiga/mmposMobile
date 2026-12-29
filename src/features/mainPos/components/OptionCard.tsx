import { Pressable, StyleSheet, View } from 'react-native'
import type { LucideIcon } from 'lucide-react-native'
import { withOpacity } from '@/shared/theme/color'
import { theme } from '@/shared/theme/theme'
import { Badge } from '@/shared/ui/Badge'
import { Text } from '@/shared/ui/Text'

type Props = {
  title: string
  body: string
  selected: boolean
  onPress: () => void
  disabled?: boolean
  icon?: LucideIcon
  color?: string
  /** Said on the chosen one. */
  tag?: string
}

/** One of a few choices that need a sentence each (the desktop's radio cards). */
export function OptionCard({ title, body, selected, onPress, disabled, icon: Icon, color = theme.color.primary, tag }: Props) {
  return (
    <Pressable
      onPress={selected ? undefined : onPress}
      disabled={disabled}
      accessibilityRole="radio"
      accessibilityState={{ checked: selected, disabled }}
      accessibilityLabel={`${title}. ${body}`}
      style={({ pressed }) => [
        styles.card,
        selected
          ? {
              borderColor: withOpacity(color, 0.6),
              backgroundColor: withOpacity(color, 0.08)
            }
          : null,
        disabled ? styles.disabled : null,
        pressed && !selected ? styles.pressed : null
      ]}
    >
      {Icon ? (
        <View style={[styles.icon, selected ? { backgroundColor: withOpacity(color, 0.12) } : null]}>
          <Icon size={20} color={selected ? color : theme.color.textFaint} />
        </View>
      ) : (
        <View style={[styles.radio, selected ? { borderColor: color } : null]}>{selected ? <View style={[styles.dot, { backgroundColor: color }]} /> : null}</View>
      )}
      <View style={styles.words}>
        <View style={styles.title}>
          <Text weight="semibold" style={selected && Icon ? { color } : null}>
            {title}
          </Text>
          {selected && tag ? <Badge tone="primary" label={tag} /> : null}
        </View>
        <Text variant="caption" tone="subtle">
          {body}
        </Text>
      </View>
    </Pressable>
  )
}

const styles = StyleSheet.create({
  card: {
    flexGrow: 1,
    flexDirection: 'row',
    alignItems: 'flex-start',
    gap: theme.space.md,
    padding: theme.space.lg,
    borderRadius: theme.radius.card,
    borderWidth: theme.borderWidth,
    borderColor: theme.color.border
  },
  disabled: { opacity: theme.opacity.disabled },
  pressed: { borderColor: theme.color.primary },
  icon: {
    width: 40,
    height: 40,
    borderRadius: theme.radius.card,
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: theme.color.page
  },
  radio: {
    width: 20,
    height: 20,
    marginTop: 2,
    borderRadius: 10,
    borderWidth: 2,
    borderColor: theme.color.neutral,
    alignItems: 'center',
    justifyContent: 'center'
  },
  dot: { width: 10, height: 10, borderRadius: 5 },
  title: { flexDirection: 'row', flexWrap: 'wrap', alignItems: 'center', gap: theme.space.sm },
  words: { flex: 1, gap: theme.space.xs }
})
