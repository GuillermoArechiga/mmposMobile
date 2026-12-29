import { useEffect, useRef, useState } from 'react'
import { StyleSheet, View } from 'react-native'
import { CheckCircle2, ChefHat, Clock, Printer, type LucideIcon } from 'lucide-react-native'
import { theme } from '@/shared/theme/theme'
import { Text } from '@/shared/ui/Text'
import { toneColors, type Tone } from '@/shared/ui/tone'

export type FlashKind = 'paid' | 'held' | 'kitchen' | 'bill'
/** Shows a short confirmation: with a kind, the desktop's big one in the middle; without, a line on top. */
export type Flash = (message: string, kind?: FlashKind) => void

const LOOK: Record<FlashKind, { icon: LucideIcon; tone: Tone }> = {
  paid: { icon: CheckCircle2, tone: 'success' },
  held: { icon: Clock, tone: 'warning' },
  kitchen: { icon: ChefHat, tone: 'primary' },
  bill: { icon: Printer, tone: 'info' }
}

const SHOWN_MS = 2000

/** `node` goes over the page, and over the sheet that is open: it never stops the next tap. */
export function useFlash() {
  const [shown, setShown] = useState<{ message: string; kind?: FlashKind } | null>(null)
  const timer = useRef<ReturnType<typeof setTimeout> | null>(null)
  useEffect(
    () => () => {
      if (timer.current) clearTimeout(timer.current)
    },
    []
  )
  const flash: Flash = (message, kind) => {
    if (timer.current) clearTimeout(timer.current)
    setShown({ message, kind })
    timer.current = setTimeout(() => setShown(null), SHOWN_MS)
  }
  return { flash, node: shown ? shown.kind ? <Done message={shown.message} kind={shown.kind} /> : <Line message={shown.message} /> : null }
}

function Done({ message, kind }: { message: string; kind: FlashKind }) {
  const { icon: Icon, tone } = LOOK[kind]
  const { fg, bg } = toneColors(tone)
  return (
    <View style={styles.middle} pointerEvents="none" accessibilityLiveRegion="polite">
      <View style={styles.card}>
        <View style={[styles.circle, { backgroundColor: bg }]}>
          <Icon size={40} strokeWidth={1.5} color={fg} />
        </View>
        <Text variant="heading" weight="bold" style={[styles.text, { color: fg }]}>
          {message}
        </Text>
      </View>
    </View>
  )
}

function Line({ message }: { message: string }) {
  return (
    <View style={styles.top} pointerEvents="none">
      <View style={styles.line} accessibilityLiveRegion="polite">
        <Text weight="semibold" style={[styles.text, { color: theme.color.on.primary }]}>
          {message}
        </Text>
      </View>
    </View>
  )
}

const styles = StyleSheet.create({
  middle: { ...StyleSheet.absoluteFill, zIndex: 10, alignItems: 'center', justifyContent: 'center', padding: theme.gutter, backgroundColor: theme.color.scrim },
  card: {
    width: '100%',
    maxWidth: 320,
    alignItems: 'center',
    gap: theme.space.xl,
    paddingVertical: theme.space.x4,
    paddingHorizontal: theme.space.xl,
    borderRadius: theme.radius.hero,
    borderWidth: theme.borderWidth,
    borderColor: theme.color.border,
    backgroundColor: theme.color.surface
  },
  circle: { width: 80, height: 80, borderRadius: 40, alignItems: 'center', justifyContent: 'center' },
  // Full width on a phone; on a tablet a centred, readable banner instead of one stretched across the screen.
  top: { position: 'absolute', top: theme.space.sm, left: 0, right: 0, zIndex: 10, alignItems: 'center', paddingHorizontal: theme.gutter },
  line: { width: '100%', maxWidth: 520, padding: theme.space.md, borderRadius: theme.radius.box, backgroundColor: theme.color.primary },
  text: { textAlign: 'center' }
})
