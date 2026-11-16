import type { ReactNode } from 'react'
import { StyleSheet, View } from 'react-native'
import type { LucideIcon } from 'lucide-react-native'
import { theme } from '../theme/theme'
import { Text } from './Text'
import { TextLink } from './TextLink'
import { toneColors, type Tone } from './tone'

type Props = { icon: LucideIcon; tone: Extract<Tone, 'error' | 'warning'>; title: string; children?: ReactNode; cta?: { label: string; onPress: () => void } }

/** Something that needs a look: coloured icon, a title in words, optional details and a way to go fix it. */
export function AlertRow({ icon: Icon, tone, title, children, cta }: Props) {
  const { fg, bg } = toneColors(tone)
  return (
    <View style={styles.row}>
      <View style={[styles.icon, { backgroundColor: bg }]}>
        <Icon size={15} color={fg} />
      </View>
      <View style={styles.body}>
        <Text weight="semibold">{title}</Text>
        {children}
        {cta ? <TextLink label={cta.label} onPress={cta.onPress} /> : null}
      </View>
    </View>
  )
}

/** A "label … value" detail line under an alert. */
export function AlertDetail({ label, value, valueColor }: { label: string; value: string; valueColor?: string }) {
  return (
    <View style={styles.detail}>
      <Text variant="caption" tone="muted" numberOfLines={1} style={styles.detailLabel}>
        {label}
      </Text>
      <Text variant="caption" weight="medium" style={valueColor ? { color: valueColor } : undefined}>
        {value}
      </Text>
    </View>
  )
}

const styles = StyleSheet.create({
  row: { flexDirection: 'row', gap: theme.space.md, padding: theme.space.md, borderRadius: theme.radius.field, borderWidth: theme.borderWidth, borderColor: theme.color.border },
  icon: { width: 32, height: 32, borderRadius: theme.radius.field, alignItems: 'center', justifyContent: 'center' },
  body: { flex: 1, gap: theme.space.xs },
  detail: { flexDirection: 'row', justifyContent: 'space-between', gap: theme.space.md },
  detailLabel: { flex: 1 }
})
