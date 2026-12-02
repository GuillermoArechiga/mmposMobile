import { useEffect, useState } from 'react'
import { AccessibilityInfo, Animated, Easing, StyleSheet, View } from 'react-native'
import { Check, Monitor } from 'lucide-react-native'
import { useTranslation } from 'react-i18next'
import { withOpacity } from '@/shared/theme/color'
import { theme } from '@/shared/theme/theme'
import { Text } from '@/shared/ui/Text'

/** How long the confirmation stays before the POS opens. */
export const LINKED_SUCCESS_MS = 1800

/**
 * The moment the phone links: a check that pops in, the main device it is now connected to and the name this phone
 * has there. It moves on by itself after LINKED_SUCCESS_MS (screen readers hear it once, as an announcement).
 */
export function LinkedSuccess({ mainName, deviceName, onDone }: { mainName: string | null; deviceName: string | null; onDone: () => void }) {
  const { t } = useTranslation('link')
  const [pop] = useState(() => new Animated.Value(0))
  const [fade] = useState(() => new Animated.Value(0))
  const main = mainName || t('successMainFallback')

  useEffect(() => {
    AccessibilityInfo.announceForAccessibility(t('successAnnounce', { main }))
    const intro = Animated.parallel([
      Animated.spring(pop, { toValue: 1, friction: 5, tension: 90, useNativeDriver: true }),
      Animated.timing(fade, { toValue: 1, duration: 260, delay: 120, easing: Easing.out(Easing.quad), useNativeDriver: true })
    ])
    intro.start()
    const timer = setTimeout(onDone, LINKED_SUCCESS_MS)
    return () => {
      intro.stop()
      clearTimeout(timer)
    }
  }, [pop, fade, onDone, t, main])

  const scale = pop.interpolate({ inputRange: [0, 1], outputRange: [0.4, 1] })
  const rise = fade.interpolate({ inputRange: [0, 1], outputRange: [12, 0] })

  return (
    <View style={styles.page}>
      <Animated.View style={[styles.halo, { opacity: pop, transform: [{ scale }] }]}>
        <View style={styles.badge}>
          <Check size={44} strokeWidth={3} color={theme.color.on.primary} />
        </View>
      </Animated.View>

      <Animated.View style={[styles.text, { opacity: fade, transform: [{ translateY: rise }] }]}>
        <Text variant="title" style={styles.center}>
          {t('successTitle')}
        </Text>
        <View style={styles.mainRow}>
          <Monitor size={16} color={theme.color.textMuted} />
          <Text tone="secondary" style={styles.center}>
            {t('successConnectedTo')}{' '}
            <Text weight="semibold">{main}</Text>
          </Text>
        </View>
        {deviceName ? (
          <Text variant="caption" tone="muted" style={styles.center}>
            {t('successAs', { device: deviceName })}
          </Text>
        ) : null}
      </Animated.View>
    </View>
  )
}

const styles = StyleSheet.create({
  page: { flex: 1, alignItems: 'center', justifyContent: 'center', gap: theme.space.xl, padding: theme.gutter, backgroundColor: theme.color.page },
  halo: { width: 128, height: 128, borderRadius: 64, alignItems: 'center', justifyContent: 'center', backgroundColor: withOpacity(theme.color.primary, 0.16) },
  badge: { width: 84, height: 84, borderRadius: 42, alignItems: 'center', justifyContent: 'center', backgroundColor: theme.color.primary },
  text: { alignItems: 'center', gap: theme.space.sm, maxWidth: 320 },
  mainRow: { flexDirection: 'row', alignItems: 'center', gap: theme.space.xs },
  center: { textAlign: 'center' }
})
