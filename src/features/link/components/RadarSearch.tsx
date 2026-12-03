import { useEffect, useState } from 'react'
import { AccessibilityInfo, Animated, Easing, StyleSheet, View } from 'react-native'
import type { LucideIcon } from 'lucide-react-native'
import { withOpacity } from '@/shared/theme/color'
import { theme } from '@/shared/theme/theme'

const RING_COUNT = 3
const PERIOD_MS = 2600

/**
 * The "looking for devices" animation: rings that expand and fade from a breathing centre, like a radar ping. It only
 * moves while `active` (and not when the phone asks for reduced motion); otherwise it rests as a calm static badge.
 * Purely decorative, so screen readers skip it (the text next to it says what is happening).
 */
export function RadarSearch({ active, icon: Icon, color = theme.color.primary, size = 176 }: { active: boolean; icon: LucideIcon; color?: string; size?: number }) {
  const [rings] = useState(() => Array.from({ length: RING_COUNT }, () => new Animated.Value(0)))
  const [breath] = useState(() => new Animated.Value(0))
  const [reduceMotion, setReduceMotion] = useState(false)

  useEffect(() => {
    let alive = true
    AccessibilityInfo.isReduceMotionEnabled()
      .then((on) => alive && setReduceMotion(on))
      .catch(() => undefined)
    return () => {
      alive = false
    }
  }, [])

  useEffect(() => {
    if (!active || reduceMotion) return undefined
    const loops = rings.map((ring, i) =>
      Animated.sequence([
        Animated.delay(i * (PERIOD_MS / RING_COUNT)),
        Animated.loop(Animated.timing(ring, { toValue: 1, duration: PERIOD_MS, easing: Easing.out(Easing.quad), useNativeDriver: true }))
      ])
    )
    const heartbeat = Animated.loop(
      Animated.sequence([
        Animated.timing(breath, { toValue: 1, duration: 900, easing: Easing.inOut(Easing.quad), useNativeDriver: true }),
        Animated.timing(breath, { toValue: 0, duration: 900, easing: Easing.inOut(Easing.quad), useNativeDriver: true })
      ])
    )
    loops.forEach((loop) => loop.start())
    heartbeat.start()
    return () => {
      loops.forEach((loop) => loop.stop())
      heartbeat.stop()
      rings.forEach((ring) => ring.setValue(0))
      breath.setValue(0)
    }
  }, [active, reduceMotion, rings, breath])

  const core = size * 0.34
  return (
    <View style={{ width: size, height: size }} accessibilityElementsHidden importantForAccessibility="no-hide-descendants">
      <View style={[styles.layer, { borderRadius: size / 2, borderWidth: 1, borderColor: withOpacity(color, 0.18) }]} />
      <View style={[styles.layer, { margin: size * 0.17, borderRadius: size / 2, borderWidth: 1, borderColor: withOpacity(color, 0.12) }]} />
      {rings.map((ring, i) => (
        <Animated.View
          key={i}
          style={[
            styles.layer,
            {
              borderRadius: size / 2,
              borderWidth: 2,
              borderColor: color,
              opacity: ring.interpolate({ inputRange: [0, 0.12, 1], outputRange: [0, 0.55, 0] }),
              transform: [{ scale: ring.interpolate({ inputRange: [0, 1], outputRange: [0.34, 1] }) }]
            }
          ]}
        />
      ))}
      <View style={styles.center}>
        <Animated.View
          style={{
            width: core,
            height: core,
            borderRadius: core / 2,
            alignItems: 'center',
            justifyContent: 'center',
            backgroundColor: withOpacity(color, 0.16),
            borderWidth: 1.5,
            borderColor: withOpacity(color, 0.5),
            transform: [{ scale: breath.interpolate({ inputRange: [0, 1], outputRange: [1, 1.1] }) }]
          }}
        >
          <Icon size={core * 0.46} color={color} />
        </Animated.View>
      </View>
    </View>
  )
}

const styles = StyleSheet.create({
  layer: { ...StyleSheet.absoluteFill },
  center: { ...StyleSheet.absoluteFill, alignItems: 'center', justifyContent: 'center' }
})
