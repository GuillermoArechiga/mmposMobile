import { useState } from 'react'
import { Pressable, StyleSheet, View } from 'react-native'
import { Check, Copy } from 'lucide-react-native'
import { theme } from '../theme/theme'
import { Text } from './Text'

/** A value (URL, secret) with a copy button; the icon turns into a check for a moment. */
export function CopyField({ value, copyLabel }: { value: string; copyLabel: string }) {
  const [copied, setCopied] = useState(false)
  async function copy() {
    try {
      // Loaded on first use: a build without the native clipboard module (an older Expo Go) must not crash the
      // screen just by importing it. The value is selectable text, so it can still be copied by hand.
      const Clipboard = await import('expo-clipboard')
      await Clipboard.setStringAsync(value)
      setCopied(true)
      setTimeout(() => setCopied(false), 1500)
    } catch {
      /* clipboard unavailable: hold-and-select the text instead */
    }
  }
  return (
    <View style={styles.row}>
      <Text variant="caption" selectable numberOfLines={2} style={styles.value}>
        {value}
      </Text>
      <Pressable onPress={() => void copy()} accessibilityRole="button" accessibilityLabel={copyLabel} hitSlop={10}>
        {copied ? <Check size={16} color={theme.color.primary} /> : <Copy size={16} color={theme.color.textSecondary} />}
      </Pressable>
    </View>
  )
}

const styles = StyleSheet.create({
  row: { flexDirection: 'row', alignItems: 'center', gap: theme.space.md, padding: theme.space.md, borderRadius: theme.radius.field, backgroundColor: theme.color.page },
  value: { flex: 1 }
})
