import { useState } from 'react'
import { Pressable, StyleSheet, View } from 'react-native'
import * as Clipboard from 'expo-clipboard'
import { Check, Copy } from 'lucide-react-native'
import { theme } from '../theme/theme'
import { Text } from './Text'

/** A value (URL, secret) with a copy button; the icon turns into a check for a moment. */
export function CopyField({ value, copyLabel }: { value: string; copyLabel: string }) {
  const [copied, setCopied] = useState(false)
  async function copy() {
    try {
      await Clipboard.setStringAsync(value)
      setCopied(true)
      setTimeout(() => setCopied(false), 1500)
    } catch {
      /* clipboard unavailable: nothing to do here */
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
