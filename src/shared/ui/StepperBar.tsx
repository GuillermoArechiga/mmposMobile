import { Pressable, StyleSheet, View } from 'react-native'
import { ChevronLeft, ChevronRight, type LucideIcon } from 'lucide-react-native'
import { theme } from '../theme/theme'
import { Text } from './Text'

type Props = {
  label: string
  caption?: string
  onPrev: () => void
  onNext: () => void
  prevLabel: string
  nextLabel: string
  canPrev?: boolean
  canNext?: boolean
}

/** ‹ label › in one bar: thumb-sized steps around a centred label (pages, months). */
export function StepperBar({ label, caption, onPrev, onNext, prevLabel, nextLabel, canPrev = true, canNext = true }: Props) {
  return (
    <View style={styles.bar}>
      <Step icon={ChevronLeft} label={prevLabel} enabled={canPrev} onPress={onPrev} />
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
      <Step icon={ChevronRight} label={nextLabel} enabled={canNext} onPress={onNext} />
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
