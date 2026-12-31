import { Pressable, StyleSheet, View } from 'react-native'
import type { LucideIcon } from 'lucide-react-native'
import { withOpacity } from '@/shared/theme/color'
import { theme } from '@/shared/theme/theme'
import { Badge } from '@/shared/ui/Badge'
import { Text } from '@/shared/ui/Text'
import { IconTile } from '@/shared/ui/IconTile'
import { SelectMark } from '@/shared/ui/SelectMark'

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
export function OptionCard({ title, body, selected, onPress, disabled, icon, color = theme.color.primary, tag }: Props) {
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
      {icon ? <IconTile icon={icon} color={selected ? color : theme.color.textMuted} size={40} /> : <SelectMark selected={selected} color={color} />}
      <View style={styles.words}>
        <View style={styles.title}>
          <Text weight="semibold" style={selected && icon ? { color } : null}>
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
  title: { flexDirection: 'row', flexWrap: 'wrap', alignItems: 'center', gap: theme.space.sm },
  words: { flex: 1, gap: theme.space.xs }
})
