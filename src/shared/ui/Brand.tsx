import type { ReactNode } from 'react'
import { StyleSheet, View } from 'react-native'
import { withOpacity } from '../theme/color'
import { theme } from '../theme/theme'
import { BrandMark } from './BrandMark'
import { Text } from './Text'

/** The "m." mark in a tinted tile + "mmPOS" (POS in primary), as on the web; `right` sits on the same row (language). `title` takes the place of the name: whose till this is. */
export function Brand({ size = 'md', title, subtitle, right }: { size?: 'md' | 'lg'; title?: string; subtitle?: string | null; right?: ReactNode }) {
  const lg = size === 'lg'
  return (
    <View style={styles.row}>
      <View style={[styles.tile, lg ? styles.tileLg : null]}>
        <BrandMark size={lg ? 24 : 20} color={theme.color.primary} />
      </View>
      <View style={styles.text}>
        {title ? (
          <Text weight="semibold" numberOfLines={1}>
            {title}
          </Text>
        ) : (
          <Text style={[styles.word, lg ? styles.wordLg : null]}>
            mm<Text style={[styles.word, lg ? styles.wordLg : null, styles.pos]}>POS</Text>
          </Text>
        )}
        {subtitle ? (
          <Text variant="label" numberOfLines={1}>
            {subtitle}
          </Text>
        ) : null}
      </View>
      {right}
    </View>
  )
}

const styles = StyleSheet.create({
  row: { flexDirection: 'row', alignItems: 'center', gap: theme.space.md },
  tile: { width: 36, height: 36, borderRadius: theme.radius.box, alignItems: 'center', justifyContent: 'center', borderWidth: theme.borderWidth, borderColor: withOpacity(theme.color.primary, 0.25), backgroundColor: theme.color.primaryTint },
  tileLg: { width: 44, height: 44 },
  text: { flex: 1 },
  word: { fontFamily: theme.font.display, fontSize: theme.fontSize.xl, letterSpacing: -0.4, color: theme.color.text },
  wordLg: { fontSize: theme.fontSize['2xl'] },
  pos: { color: theme.color.primary }
})
