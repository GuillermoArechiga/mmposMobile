import { StyleSheet, View } from 'react-native'
import { Barcode, type LucideIcon } from 'lucide-react-native'
import { theme } from '@/shared/theme/theme'
import { Text } from '@/shared/ui/Text'

/** An empty ticket: a big quiet icon (the barcode for the retail "ready to scan", like the desktop's) and a line, centred. */
export function ScanReady({ label, icon: Icon = Barcode }: { label: string; icon?: LucideIcon }) {
  return (
    <View style={styles.box} accessibilityRole="text" accessibilityLabel={label}>
      <Icon size={72} strokeWidth={1.5} color={theme.color.textFaint} />
      <Text tone="muted" style={styles.text}>
        {label}
      </Text>
    </View>
  )
}

const styles = StyleSheet.create({
  box: { alignItems: 'center', justifyContent: 'center', gap: theme.space.md, paddingVertical: theme.space.x4 },
  text: { textAlign: 'center' }
})
