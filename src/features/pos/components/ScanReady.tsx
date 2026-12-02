import { StyleSheet, View } from 'react-native'
import { Barcode } from 'lucide-react-native'
import { theme } from '@/shared/theme/theme'
import { Text } from '@/shared/ui/Text'

/** The empty sale of the retail POS (same as the desktop's): a big quiet barcode and "ready to scan", centred. */
export function ScanReady({ label }: { label: string }) {
  return (
    <View style={styles.box} accessibilityRole="text" accessibilityLabel={label}>
      <Barcode size={72} strokeWidth={1.5} color={theme.color.textFaint} />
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
