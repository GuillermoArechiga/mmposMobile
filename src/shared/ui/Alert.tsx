import { StyleSheet, View } from 'react-native'
import { AlertCircle, CheckCircle2, Info, TriangleAlert, type LucideIcon } from 'lucide-react-native'
import { withOpacity } from '../theme/color'
import { theme } from '../theme/theme'
import { Text } from './Text'
import { toneColors } from './tone'

type Kind = 'error' | 'success' | 'warning' | 'info'
const ICON: Record<Kind, LucideIcon> = { error: AlertCircle, success: CheckCircle2, warning: TriangleAlert, info: Info }

/** An inline message box (the web's alert): tinted background, soft border, icon + words. Announced to screen readers. */
export function Alert({ kind = 'error', message }: { kind?: Kind; message: string }) {
  const { fg } = toneColors(kind)
  const Icon = ICON[kind]
  return (
    <View accessibilityRole="alert" accessibilityLiveRegion="polite" style={[styles.box, { backgroundColor: withOpacity(fg, 0.1), borderColor: withOpacity(fg, 0.3) }]}>
      <Icon size={16} color={fg} />
      <Text variant="caption" style={[styles.text, { color: fg }]}>
        {message}
      </Text>
    </View>
  )
}

const styles = StyleSheet.create({
  box: { flexDirection: 'row', alignItems: 'flex-start', gap: theme.space.md, paddingHorizontal: theme.space.md, paddingVertical: theme.space.md, borderRadius: theme.radius.selector, borderWidth: theme.borderWidth },
  text: { flex: 1 }
})
