import type { ReactNode } from 'react'
import { StyleSheet, View } from 'react-native'
import type { LucideIcon } from 'lucide-react-native'
import { theme } from '@/shared/theme/theme'
import { Badge } from '@/shared/ui/Badge'
import { Text } from '@/shared/ui/Text'

type Props = {
  icon?: LucideIcon
  title: string
  /** How many there are, after the title. */
  count?: number
  /** Right side of the header: a switch, an "+ Add" button, a value. */
  right?: ReactNode
  /** Muted note under the content (what the section means). */
  footnote?: string | null
  children?: ReactNode
}

/**
 * One block of the product form, as on the web's item page: a header (icon, title, action on the right) divided from
 * its content. Every section of the add / edit sheet uses it so spacing stays identical.
 */
export function FormSection({ icon: Icon, title, count = 0, right, footnote, children }: Props) {
  const hasBody = Boolean(children) || Boolean(footnote)
  return (
    <View style={styles.card}>
      <View style={[styles.header, hasBody ? styles.headerDivided : null]}>
        {Icon ? <Icon size={18} color={theme.color.textMuted} /> : null}
        <View style={styles.title}>
          <Text weight="semibold" style={styles.words} numberOfLines={1}>
            {title}
          </Text>
          {count > 0 ? <Badge label={String(count)} tone="neutral" /> : null}
        </View>
        {right}
      </View>
      {hasBody ? (
        <View style={styles.body}>
          {children}
          {footnote ? (
            <Text variant="caption" tone="muted">
              {footnote}
            </Text>
          ) : null}
        </View>
      ) : null}
    </View>
  )
}

/** "Nothing here yet" inside a section: a dashed box, like the web. */
export function DashedEmpty({ children }: { children: string }) {
  return (
    <View style={styles.empty}>
      <Text tone="muted">{children}</Text>
    </View>
  )
}

/** A small uppercase heading inside a section ("STARTING STOCK"). */
export function SubHeading({ children }: { children: string }) {
  return (
    <Text variant="label" tone="muted" style={styles.sub}>
      {children}
    </Text>
  )
}

const styles = StyleSheet.create({
  card: { borderRadius: theme.radius.hero, borderWidth: theme.borderWidth, borderColor: theme.color.border, backgroundColor: theme.color.surface, overflow: 'hidden' },
  header: { flexDirection: 'row', alignItems: 'center', gap: theme.space.md, paddingHorizontal: theme.cardPadding, paddingVertical: theme.space.md, minHeight: 56 },
  headerDivided: { borderBottomWidth: theme.borderWidth, borderBottomColor: theme.color.border },
  title: { flex: 1, minWidth: 0, flexDirection: 'row', alignItems: 'center', gap: theme.space.sm },
  words: { flexShrink: 1 },
  body: { padding: theme.cardPadding, gap: theme.space.lg },
  empty: { padding: theme.space.lg, borderRadius: theme.radius.box, borderWidth: theme.borderWidth, borderStyle: 'dashed', borderColor: theme.color.border },
  sub: { textTransform: 'uppercase', letterSpacing: 0.6 }
})
