import type { ReactNode } from 'react'
import { StyleSheet, View } from 'react-native'
import { useSafeAreaInsets } from 'react-native-safe-area-context'
import { WifiOff } from 'lucide-react-native'
import { withOpacity } from '../theme/color'
import { theme } from '../theme/theme'
import { BrandMark } from './BrandMark'
import { Text } from './Text'

/** Without the space of the status bar, which it also covers. */
export const APP_BAR_HEIGHT = 60

type Props = {
  /** A BarButton (the main menu, back, the side menu); the app's mark when it is left out, and nothing with null. */
  leading?: ReactNode
  /** The app's name when it is left out. */
  title?: string
  subtitle?: string | null
  /** Before the subtitle: the state of the connection. */
  subtitleIcon?: ReactNode
  /** After the title: a count. */
  badge?: ReactNode
  /** On the right: BarButtons, or the language. */
  actions?: ReactNode
  /** The main device does not answer: said right under the bar, in words. */
  offline?: string | null
}

/**
 * The one top bar of the app, whatever the screen: what goes back (or home) on the left, who or what this is, and the
 * screen's buttons on the right, always at the same height and place. It covers the status bar too, so a screen with it
 * leaves the top edge to it.
 */
export function AppBar({ leading, title, subtitle, subtitleIcon, badge, actions, offline }: Props) {
  const { top } = useSafeAreaInsets()
  const button = Boolean(leading)
  return (
    <>
      <View style={[styles.bar, { paddingTop: top, height: top + APP_BAR_HEIGHT }, button ? styles.withButton : null]}>
        {leading === undefined ? (
          <View style={styles.mark}>
            <BrandMark size={18} color={theme.color.primary} />
          </View>
        ) : (
          leading
        )}
        <View style={styles.text}>
          {title === undefined ? (
            <Text style={styles.word}>
              mm<Text style={[styles.word, styles.pos]}>POS</Text>
            </Text>
          ) : (
            <View style={styles.row}>
              <Text weight="semibold" numberOfLines={1} style={styles.shrink}>
                {title}
              </Text>
              {badge}
            </View>
          )}
          {subtitle ? (
            <View style={styles.row}>
              {subtitleIcon}
              <Text variant="label" numberOfLines={1} style={styles.shrink}>
                {subtitle}
              </Text>
            </View>
          ) : null}
        </View>
        <View style={styles.actions}>{actions}</View>
      </View>
      {offline ? (
        <View style={styles.offline} accessibilityRole="alert">
          <WifiOff size={14} color={theme.color.warning} />
          <Text variant="caption" style={styles.offlineText}>
            {offline}
          </Text>
        </View>
      ) : null}
    </>
  )
}

/** So that the icon of a bar button, not its touch area, lines up with the page under it. */
const BUTTON_INSET = (theme.touch.minTarget - 20) / 2

const styles = StyleSheet.create({
  bar: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: theme.space.sm,
    paddingLeft: theme.gutter,
    paddingRight: theme.gutter - BUTTON_INSET,
    backgroundColor: theme.color.surface,
    borderBottomWidth: theme.borderWidth,
    borderBottomColor: theme.color.border
  },
  withButton: { paddingLeft: theme.gutter - BUTTON_INSET },
  mark: { width: 32, height: 32, borderRadius: theme.radius.field, alignItems: 'center', justifyContent: 'center', borderWidth: theme.borderWidth, borderColor: withOpacity(theme.color.primary, 0.25), backgroundColor: theme.color.primaryTint },
  text: { flex: 1, minWidth: 0 },
  row: { flexDirection: 'row', alignItems: 'center', gap: theme.space.xs },
  shrink: { flexShrink: 1 },
  word: { fontFamily: theme.font.display, fontSize: theme.fontSize.xl, letterSpacing: -0.4, color: theme.color.text },
  pos: { color: theme.color.primary },
  actions: { flexDirection: 'row', alignItems: 'center' },
  offline: { flexDirection: 'row', alignItems: 'center', gap: theme.space.sm, paddingHorizontal: theme.gutter, paddingVertical: theme.space.xs, backgroundColor: theme.color.warningTint },
  offlineText: { flexShrink: 1, color: theme.color.warning }
})
