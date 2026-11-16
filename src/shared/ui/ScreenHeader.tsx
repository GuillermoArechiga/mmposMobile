import type { ReactNode } from 'react'
import { StyleSheet, View } from 'react-native'
import { theme } from '../theme/theme'
import { Text } from './Text'

/** Title block for a screen: display title, optional subtitle and a right-hand slot (pickers, actions). */
export function ScreenHeader({ title, subtitle, right }: { title: string; subtitle?: string | null; right?: ReactNode }) {
  return (
    <View style={styles.row}>
      <View style={styles.text}>
        <Text variant="title" numberOfLines={1}>
          {title}
        </Text>
        {subtitle ? (
          <Text variant="caption" tone="muted" numberOfLines={1}>
            {subtitle}
          </Text>
        ) : null}
      </View>
      {right ? <View>{right}</View> : null}
    </View>
  )
}

const styles = StyleSheet.create({
  row: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: theme.space.md },
  text: { flex: 1, gap: theme.space.xs }
})
