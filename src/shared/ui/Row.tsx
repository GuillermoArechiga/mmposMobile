import type { ReactNode } from 'react'
import { Pressable, StyleSheet, View } from 'react-native'
import { ChevronRight } from 'lucide-react-native'
import { theme } from '../theme/theme'
import { cardBody, cardOutside } from './splitAccess'
import { Text } from './Text'

type Props = {
  title: string
  subtitle?: string | null
  /** Before the title: a small picture. */
  left?: ReactNode
  /** Right-aligned value or badge. */
  right?: ReactNode
  /** `right` is a button of its own, not a value. */
  rightIsButton?: boolean
  onPress?: () => void
  /** Show a chevron when tappable. */
  chevron?: boolean
}

/** A list row: title, optional subtitle, right slot. 48px minimum touch target. */
export function Row({ title, subtitle, left, right, rightIsButton = false, onPress, chevron }: Props) {
  const content = (
    <View style={styles.row}>
      {left}
      <View style={styles.text} {...(onPress && rightIsButton ? cardBody(onPress) : null)}>
        <Text weight="medium" numberOfLines={2}>
          {title}
        </Text>
        {subtitle ? (
          <Text variant="caption" tone="muted" numberOfLines={2}>
            {subtitle}
          </Text>
        ) : null}
      </View>
      {right ? <View style={styles.right}>{right}</View> : null}
      {onPress && chevron !== false ? <ChevronRight size={16} color={theme.color.textFaint} /> : null}
    </View>
  )
  if (!onPress) return content
  return (
    <Pressable onPress={onPress} {...(rightIsButton ? cardOutside : { accessibilityRole: 'button' })} style={({ pressed }) => (pressed ? styles.pressed : null)}>
      {content}
    </Pressable>
  )
}

const styles = StyleSheet.create({
  row: {
    minHeight: theme.touch.button,
    flexDirection: 'row',
    alignItems: 'center',
    gap: theme.space.md,
    paddingVertical: theme.space.md
  },
  text: { flex: 1, gap: theme.space.xs },
  right: { alignItems: 'flex-end' },
  pressed: { opacity: 0.7 }
})
