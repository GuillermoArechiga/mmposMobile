import { Children, Fragment, type ReactNode } from 'react'
import { Pressable, StyleSheet, View } from 'react-native'
import { ChevronRight, type LucideIcon } from 'lucide-react-native'
import { withOpacity } from '../theme/color'
import { theme } from '../theme/theme'
import { ICON_TILE, IconTile } from './IconTile'
import { useCloseSheet } from './SheetModal'
import { Text } from './Text'
import { Toggle } from './Toggle'

/** Options that belong together, as one block with a line between them. What cannot be undone goes in a block of its own. */
export function OptionGroup({ children }: { children: ReactNode }) {
  const rows = Children.toArray(children)
  if (rows.length === 0) return null
  return (
    <View style={styles.group}>
      {rows.map((row, i) => (
        <Fragment key={i}>
          {i > 0 ? <View style={styles.line} /> : null}
          {row}
        </Fragment>
      ))}
    </View>
  )
}

type Props = {
  icon: LucideIcon
  title: string
  /** What it does, or what is chosen now. */
  hint?: string | null
  danger?: boolean
} & (
  | {
      onPress: () => void
      /** It asks first: iOS takes the question away with a sheet that is closing, so whoever asks closes it. */
      asks?: boolean
    }
  | { value: boolean; onChange: (value: boolean) => void }
)

/** One option of a menu in a sheet: something to do (which closes the sheet) or something to turn on. */
export function OptionRow({ icon, title, hint, danger = false, ...rest }: Props) {
  const close = useCloseSheet()
  const words = (
    <>
      <IconTile icon={icon} tone={danger ? 'error' : 'neutral'} />
      <View style={styles.text}>
        <Text weight="medium" tone={danger ? 'error' : 'default'}>
          {title}
        </Text>
        {hint ? (
          <Text variant="caption" tone="muted">
            {hint}
          </Text>
        ) : null}
      </View>
    </>
  )
  if ('value' in rest) {
    return (
      <View style={styles.row}>
        {words}
        <Toggle label={title} value={rest.value} onChange={rest.onChange} />
      </View>
    )
  }
  const { onPress, asks } = rest
  return (
    <Pressable
      onPress={() => {
        if (!asks) close()
        onPress()
      }}
      accessibilityRole="button"
      accessibilityLabel={title}
      accessibilityHint={hint ?? undefined}
      style={({ pressed }) => [styles.row, pressed ? styles.pressed : null]}
    >
      {words}
      {danger ? null : <ChevronRight size={18} color={theme.color.textFaint} />}
    </Pressable>
  )
}

const styles = StyleSheet.create({
  group: { borderRadius: theme.radius.hero, borderWidth: theme.borderWidth, borderColor: withOpacity(theme.color.text, 0.06), backgroundColor: theme.color.page, overflow: 'hidden' },
  // Under the words, not under the icons.
  line: { height: theme.borderWidth, marginLeft: theme.space.md * 2 + ICON_TILE, backgroundColor: withOpacity(theme.color.text, 0.08) },
  row: { minHeight: 60, flexDirection: 'row', alignItems: 'center', gap: theme.space.md, paddingHorizontal: theme.space.md, paddingVertical: theme.space.md },
  pressed: { backgroundColor: withOpacity(theme.color.text, 0.05) },
  text: { flex: 1, minWidth: 0, gap: 2 }
})
