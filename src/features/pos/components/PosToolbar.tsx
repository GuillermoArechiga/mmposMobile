import { Pressable, StyleSheet, View } from 'react-native'
import { Banknote, PauseCircle, ScanBarcode, Search, Tag, type LucideIcon } from 'lucide-react-native'
import { useTranslation } from 'react-i18next'
import { theme } from '@/shared/theme/theme'
import { Text } from '@/shared/ui/Text'
import { toneColors, type Tone } from '@/shared/ui/tone'
import type { RetailActivity } from '../domain/activity'

// Green = selling, blue = looking something up, amber = held sales, red = the last code was not found.
const LOOK: Record<RetailActivity, { icon: LucideIcon; tone: Tone; solid?: boolean; strong?: boolean }> = {
  ready: { icon: ScanBarcode, tone: 'success' },
  selling: { icon: ScanBarcode, tone: 'success', strong: true },
  paying: { icon: Banknote, tone: 'success', solid: true },
  price: { icon: Tag, tone: 'info' },
  search: { icon: Search, tone: 'info' },
  held: { icon: PauseCircle, tone: 'warning' },
  notFound: { icon: ScanBarcode, tone: 'error' }
}

/** The status area on top of the retail checkout, like the desktop's. On a phone it is also the way to the camera. */
export function ActivityBar({ activity, onScan }: { activity: RetailActivity; onScan: () => void }) {
  const { t } = useTranslation('pos')
  const { icon: Icon, tone, solid, strong } = LOOK[activity]
  const { fg, bg } = toneColors(tone)
  const label = t(`activity.${activity}`)
  return (
    <Pressable
      onPress={onScan}
      accessibilityRole="button"
      accessibilityLabel={`${label}. ${t('menu.scan')}`}
      accessibilityLiveRegion="polite"
      style={({ pressed }) => [styles.bar, { backgroundColor: solid ? fg : bg, borderColor: strong || solid ? fg : 'transparent' }, pressed ? styles.pressed : null]}
    >
      <Icon size={22} color={solid ? theme.color.on.primary : fg} />
      <Text weight="semibold" numberOfLines={1} style={[styles.shrink, solid ? { color: theme.color.on.primary } : null]}>
        {label}
      </Text>
    </Pressable>
  )
}

type ToolProps = { icon: LucideIcon; label: string; /** Its whole name, when the label is a short one. */ name?: string; onPress: () => void; count?: number; active?: boolean; disabled?: boolean; tone?: 'neutral' | 'warning' }

/** A tool of the bar: icon, label and an optional count that stays in place at zero. Solid blue while in use. */
export function ToolButton({ icon: Icon, label, name = label, onPress, count, active = false, disabled = false, tone = 'neutral' }: ToolProps) {
  const warning = tone === 'warning'
  const text = active ? theme.color.on.info : theme.color.text
  const icon = active ? theme.color.on.info : warning ? theme.color.warning : theme.color.primary
  const background = active ? theme.color.info : warning ? theme.color.warningTint : theme.color.neutral
  return (
    <Pressable
      onPress={onPress}
      disabled={disabled}
      accessibilityRole="button"
      accessibilityLabel={count === undefined ? name : `${name}, ${count}`}
      accessibilityState={{ disabled, selected: active }}
      style={({ pressed }) => [styles.tool, { backgroundColor: background }, pressed ? styles.pressed : null, disabled ? styles.disabled : null]}
    >
      <Icon size={18} color={icon} />
      <Text weight="semibold" numberOfLines={1} style={[styles.shrink, { color: text }]}>
        {label}
      </Text>
      {count === undefined ? null : (
        <View style={[styles.count, warning ? styles.countOn : null]}>
          <Text variant="caption" weight="bold" style={{ color: warning ? theme.color.on.warning : theme.color.textSecondary }}>
            {count}
          </Text>
        </View>
      )}
    </Pressable>
  )
}

const styles = StyleSheet.create({
  bar: {
    minHeight: 48,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: theme.space.sm,
    paddingHorizontal: theme.space.md,
    borderRadius: theme.radius.box,
    borderWidth: theme.borderWidth
  },
  shrink: { flexShrink: 1 },
  pressed: { opacity: 0.85 },
  disabled: { opacity: theme.opacity.disabled },
  tool: {
    minHeight: theme.touch.minTarget,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: theme.space.sm,
    paddingHorizontal: theme.space.md,
    borderRadius: theme.radius.field
  },
  count: { minWidth: 22, alignItems: 'center', paddingHorizontal: 6, borderRadius: 11, backgroundColor: theme.color.surface },
  countOn: { backgroundColor: theme.color.warning }
})
