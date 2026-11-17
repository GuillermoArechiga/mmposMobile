import { createContext, useContext, useEffect, useState, type ReactNode } from 'react'
import { AccessibilityInfo, Animated, Easing, StyleSheet, View, type DimensionValue, type ViewStyle } from 'react-native'
import { withOpacity } from '../theme/color'
import { theme } from '../theme/theme'

// Loading placeholders that keep the page's shape while data arrives (port of the web's Skeletons.jsx). Every block
// in one placeholder pulses together from a single animated value; with "Reduce motion" on they stay still.

const Pulse = createContext<Animated.Value | number>(1)

export function SkeletonGroup({ children, label }: { children: ReactNode; label?: string }) {
  const [value] = useState(() => new Animated.Value(0.55))
  const [still, setStill] = useState(false)
  useEffect(() => {
    let loop: Animated.CompositeAnimation | null = null
    let alive = true
    void AccessibilityInfo.isReduceMotionEnabled().then((reduce) => {
      if (!alive) return
      if (reduce) return setStill(true)
      loop = Animated.loop(
        Animated.sequence([
          Animated.timing(value, { toValue: 1, duration: 700, easing: Easing.inOut(Easing.quad), useNativeDriver: true }),
          Animated.timing(value, { toValue: 0.55, duration: 700, easing: Easing.inOut(Easing.quad), useNativeDriver: true })
        ])
      )
      loop.start()
    })
    return () => {
      alive = false
      loop?.stop()
    }
  }, [value])
  return (
    <Pulse.Provider value={still ? 0.8 : value}>
      <View accessible accessibilityRole="progressbar" accessibilityLabel={label} accessibilityState={{ busy: true }}>
        {children}
      </View>
    </Pulse.Provider>
  )
}

/** One placeholder block. */
export function Bone({ width = '100%', height = 14, radius = theme.radius.selector, style }: { width?: DimensionValue; height?: number; radius?: number; style?: ViewStyle }) {
  const opacity = useContext(Pulse)
  return <Animated.View style={[styles.bone, { width, height, borderRadius: radius, opacity }, style]} />
}

/** Rows like a list: icon tile + two lines + a trailing value (orders, users, stock, movements...). */
export function ListSkeleton({ rows = 6, label }: { rows?: number; label?: string }) {
  return (
    <SkeletonGroup label={label}>
      <View style={styles.stack}>
        {Array.from({ length: rows }).map((_, i) => (
          <View key={i} style={styles.row}>
            <Bone width={40} height={40} radius={theme.radius.box} />
            <View style={styles.lines}>
              <Bone width={`${55 - (i % 3) * 8}%`} height={14} />
              <Bone width={`${38 + (i % 2) * 14}%`} height={11} />
            </View>
            <Bone width={56} height={14} />
          </View>
        ))}
      </View>
    </SkeletonGroup>
  )
}

/** A two-column grid of tiles (product cards, KPI tiles). */
export function CardGridSkeleton({ count = 6, height = 112, columns = 2, label }: { count?: number; height?: number; columns?: 1 | 2; label?: string }) {
  return (
    <SkeletonGroup label={label}>
      <View style={styles.grid}>
        {Array.from({ length: count }).map((_, i) => (
          <View key={i} style={columns === 1 ? styles.fullCell : styles.gridCell}>
            <Bone height={height} radius={theme.radius.card} />
          </View>
        ))}
      </View>
    </SkeletonGroup>
  )
}

/** Label + field pairs, then the button: the shape of a form while its data loads. */
export function FormSkeleton({ fields = 4, label }: { fields?: number; label?: string }) {
  return (
    <SkeletonGroup label={label}>
      <View style={styles.card}>
        {Array.from({ length: fields }).map((_, i) => (
          <View key={i} style={styles.field}>
            <Bone width={`${28 + (i % 3) * 8}%`} height={11} />
            <Bone height={theme.touch.minTarget} radius={theme.radius.field} />
          </View>
        ))}
        <Bone height={theme.touch.minTarget} radius={theme.radius.field} style={styles.button} />
      </View>
    </SkeletonGroup>
  )
}

/** Text lines inside a card (settings, details). */
export function LinesSkeleton({ lines = 3, label }: { lines?: number; label?: string }) {
  return (
    <SkeletonGroup label={label}>
      <View style={styles.stack}>
        {Array.from({ length: lines }).map((_, i) => (
          <Bone key={i} width={`${90 - i * 15}%`} height={14} />
        ))}
      </View>
    </SkeletonGroup>
  )
}

/** The dashboard / report shape: hero card, four KPI tiles, two chart cards. */
export function DashboardSkeleton({ label }: { label?: string }) {
  return (
    <SkeletonGroup label={label}>
      <View style={styles.stack}>
        <View style={styles.card}>
          <Bone width={90} height={11} />
          <Bone width="60%" height={32} />
          <Bone width="45%" height={12} />
          <View style={styles.grid}>
            <View style={styles.gridCell}>
              <Bone height={64} radius={theme.radius.field} />
            </View>
            <View style={styles.gridCell}>
              <Bone height={64} radius={theme.radius.field} />
            </View>
          </View>
        </View>
        <View style={styles.grid}>
          {Array.from({ length: 4 }).map((_, i) => (
            <View key={i} style={[styles.gridCell, styles.kpi]}>
              <Bone width={36} height={36} radius={theme.radius.selector} />
              <Bone width="70%" height={18} />
              <Bone width="50%" height={11} />
            </View>
          ))}
        </View>
        <View style={styles.card}>
          <Bone width="40%" height={16} />
          <Bone height={180} radius={theme.radius.box} />
        </View>
        <View style={styles.card}>
          <Bone width="35%" height={16} />
          {Array.from({ length: 4 }).map((_, i) => (
            <Bone key={i} width={`${85 - i * 12}%`} height={12} />
          ))}
        </View>
      </View>
    </SkeletonGroup>
  )
}

const card: ViewStyle = { gap: theme.space.md, padding: theme.cardPadding, borderRadius: theme.radius.hero, borderWidth: theme.borderWidth, borderColor: theme.color.border, backgroundColor: theme.color.surface }

const styles = StyleSheet.create({
  bone: { backgroundColor: withOpacity(theme.color.text, 0.09) },
  stack: { gap: theme.space.md },
  row: { flexDirection: 'row', alignItems: 'center', gap: theme.space.md, padding: theme.space.md, borderRadius: theme.radius.box, borderWidth: theme.borderWidth, borderColor: theme.color.border, backgroundColor: theme.color.surface },
  lines: { flex: 1, gap: theme.space.sm },
  grid: { flexDirection: 'row', flexWrap: 'wrap', gap: theme.space.md },
  gridCell: { flexBasis: '47%', flexGrow: 1 },
  fullCell: { flexBasis: '100%' },
  kpi: { ...card, gap: theme.space.sm },
  card,
  field: { gap: theme.space.sm },
  button: { marginTop: theme.space.sm }
})
