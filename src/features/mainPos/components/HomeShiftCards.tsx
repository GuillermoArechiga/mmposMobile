import { Pressable, StyleSheet, View } from 'react-native'
import { useRouter } from 'expo-router'
import { ArrowRight, ShoppingCart, WalletCards } from 'lucide-react-native'
import { useTranslation } from 'react-i18next'
import { useFormatters } from '@/shared/hooks/useFormatters'
import { useWindowClass } from '@/shared/layout/useWindowClass'
import { staffMay } from '@/shared/lan/staffPermissions'
import { useStaffSession } from '@/shared/lan/staffSession'
import { withOpacity } from '@/shared/theme/color'
import { theme } from '@/shared/theme/theme'
import { Button } from '@/shared/ui/Button'
import { GradientFill } from '@/shared/ui/GradientFill'
import { Bone, SkeletonGroup } from '@/shared/ui/Skeleton'
import { Text } from '@/shared/ui/Text'
import type { Shift } from '@/features/pos/schemas'
import { describeShift, durationParts } from '../domain/homeShift'

type Props = { ready: boolean; shift: Shift | null; now: number }

/** The shift in words, and the button that goes with it. */
function useShiftWords(shift: Shift | null, now: number) {
  const { t } = useTranslation('mainAdmin')
  const format = useFormatters()
  const mayRun = staffMay(
    useStaffSession((s) => s.user),
    'shift'
  )
  const seen = describeShift(shift, now)
  if (seen.state === 'none') {
    return {
      ...seen,
      healthy: false,
      title: t('home.shiftClosed'),
      hint: t('home.shiftClosedHint'),
      action: t(mayRun ? 'home.openShiftCta' : 'home.viewShift')
    }
  }
  const stale = seen.state === 'stale'
  const { unit, ...parts } = durationParts(seen.elapsed)
  return {
    ...seen,
    healthy: !stale,
    title: stale ? t('home.shiftStale', { count: seen.days }) : t('home.shiftOpen'),
    hint: stale
      ? t('home.shiftStaleHint', { time: format.dateTime(seen.openedAt) })
      : t('home.shiftSince', {
          time: format.time(seen.openedAt),
          duration: t(`home.duration.${unit}`, parts)
        }),
    action: t(stale && mayRun ? 'home.closeShiftCta' : 'home.viewShift')
  }
}

/** The one thing to do next: sell with a shift open, open one without (the desktop's ShiftBar). */
export function ShiftBar({ ready, shift, now }: Props) {
  const { t } = useTranslation('mainAdmin')
  const router = useRouter()
  const { isCompact } = useWindowClass()
  const words = useShiftWords(shift, now)
  const color = words.healthy ? theme.color.success : theme.color.warning
  if (!ready) {
    return (
      <SkeletonGroup>
        <Bone height={96} radius={theme.radius.hero} />
      </SkeletonGroup>
    )
  }
  const openShift = () => router.navigate('/main/shift')
  return (
    <View
      style={[
        styles.bar,
        isCompact ? styles.barCompact : null,
        {
          borderColor: withOpacity(color, 0.3),
          backgroundColor: withOpacity(color, 0.05)
        }
      ]}
    >
      <View style={[styles.barWords, isCompact ? null : styles.fill]}>
        <View style={[styles.barIcon, { backgroundColor: withOpacity(color, 0.15) }]}>
          <ShoppingCart size={22} color={color} />
        </View>
        <View style={styles.fill}>
          <Text variant="heading">{words.title}</Text>
          <Text variant="caption" tone="subtle">
            {words.hint}
          </Text>
        </View>
      </View>
      <View style={[styles.buttons, isCompact ? styles.buttonsCompact : null]}>
        {shift ? (
          <>
            <Button block={isCompact} variant="outline" label={words.action} onPress={openShift} />
            <Button block={isCompact} label={t('home.goToPos')} iconRight={ArrowRight} onPress={() => router.navigate('/main/sell')} />
          </>
        ) : (
          <Button block={isCompact} label={words.action} iconRight={ArrowRight} onPress={openShift} />
        )}
      </View>
    </View>
  )
}

/** Selling, for someone who only sells (the desktop's CashierActions). */
export function PosCard({ ready, shift }: Props) {
  const { t } = useTranslation('mainAdmin')
  const router = useRouter()
  if (!ready) return <CardBone />
  const ink = shift ? theme.color.on.primary : theme.color.text
  return (
    <Pressable onPress={() => router.navigate('/main/sell')} accessibilityRole="button" style={({ pressed }) => [styles.big, shift ? null : styles.bigOff, pressed ? styles.pressed : null]}>
      {shift ? <GradientFill {...theme.color.module.pos} /> : null}
      <View
        style={[
          styles.bigIcon,
          {
            backgroundColor: withOpacity(shift ? theme.color.on.primary : theme.color.primary, 0.15)
          }
        ]}
      >
        <ShoppingCart size={36} color={shift ? ink : theme.color.primary} />
      </View>
      <View style={styles.bigWords}>
        <Text variant="display" style={{ color: ink }}>
          {t('menu.pos')}
        </Text>
        <Text style={{ color: withOpacity(ink, shift ? 0.8 : 0.5) }}>{t(shift ? 'desc.pos' : 'home.posNeedsShift')}</Text>
      </View>
      <View style={styles.bigArrow}>
        <ArrowRight size={26} color={ink} />
      </View>
    </Pressable>
  )
}

export function ShiftCard({ ready, shift, now }: Props) {
  const router = useRouter()
  const words = useShiftWords(shift, now)
  const color = words.healthy ? theme.color.success : theme.color.warning
  if (!ready) return <CardBone />
  return (
    <Pressable
      onPress={() => router.navigate('/main/shift')}
      accessibilityRole="button"
      style={({ pressed }) => [
        styles.big,
        {
          borderColor: withOpacity(color, 0.3),
          backgroundColor: withOpacity(color, 0.05)
        },
        pressed ? styles.pressed : null
      ]}
    >
      <View style={[styles.bigIcon, { backgroundColor: withOpacity(color, 0.15) }]}>
        <WalletCards size={36} color={color} />
      </View>
      <View style={styles.bigWords}>
        <Text variant="title">{words.title}</Text>
        <Text tone="muted">{words.hint}</Text>
        <View style={[styles.pill, { backgroundColor: withOpacity(color, 0.15) }]}>
          <Text variant="caption" weight="bold" style={{ color }}>
            {words.action}
          </Text>
          <ArrowRight size={16} color={color} />
        </View>
      </View>
    </Pressable>
  )
}

const CardBone = () => (
  <SkeletonGroup>
    <Bone height={BIG_HEIGHT} radius={theme.radius.hero} />
  </SkeletonGroup>
)

const BIG_HEIGHT = 240
const styles = StyleSheet.create({
  fill: { flex: 1, minWidth: 0 },
  bar: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: theme.space.lg,
    padding: theme.space.xl,
    borderRadius: theme.radius.hero,
    borderWidth: theme.borderWidth
  },
  barCompact: { flexDirection: 'column', alignItems: 'stretch' },
  barWords: { flexDirection: 'row', alignItems: 'center', gap: theme.space.lg },
  barIcon: {
    width: 48,
    height: 48,
    borderRadius: 14,
    alignItems: 'center',
    justifyContent: 'center'
  },
  buttons: { flexDirection: 'row', alignItems: 'center', gap: theme.space.sm },
  // The one that sells first, under the thumb.
  buttonsCompact: { flexDirection: 'column-reverse', alignItems: 'stretch' },
  big: {
    flex: 1,
    minHeight: BIG_HEIGHT,
    justifyContent: 'space-between',
    gap: theme.space.xl,
    padding: theme.space.xxl,
    borderRadius: theme.radius.hero,
    borderWidth: theme.borderWidth,
    borderColor: 'transparent',
    overflow: 'hidden'
  },
  bigOff: {
    borderColor: theme.color.border,
    backgroundColor: theme.color.surface
  },
  bigIcon: {
    width: 72,
    height: 72,
    borderRadius: 18,
    alignItems: 'center',
    justifyContent: 'center'
  },
  bigWords: { gap: theme.space.sm },
  bigArrow: {
    position: 'absolute',
    right: theme.space.xxl,
    top: theme.space.xxl
  },
  pill: {
    flexDirection: 'row',
    alignItems: 'center',
    alignSelf: 'flex-start',
    gap: theme.space.sm,
    marginTop: theme.space.sm,
    paddingHorizontal: theme.space.lg,
    paddingVertical: theme.space.sm,
    borderRadius: theme.radius.pill
  },
  pressed: { opacity: 0.85 }
})
