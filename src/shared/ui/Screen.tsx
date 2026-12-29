import type { ReactNode } from 'react'
import { RefreshControl, ScrollView, StyleSheet, View } from 'react-native'
import { SafeAreaView } from 'react-native-safe-area-context'
import { theme } from '../theme/theme'
import { useWindowClass } from '../layout/useWindowClass.ts'
import { ContentColumn } from './ContentColumn'

type Props = {
  children: ReactNode
  /** Scrolls the content (forms, lists). Off for full-screen boards. */
  scroll?: boolean
  /** Pull-to-refresh. */
  refreshing?: boolean
  onRefresh?: () => void
  /** Pinned above the scrolling content (titles, filters). */
  header?: ReactNode
  /** Pinned at the bottom of the screen, under the scrolling content. */
  footer?: ReactNode
  /** Safe-area edges to respect; tab screens leave the bottom to the tab bar. */
  edges?: ('top' | 'bottom' | 'left' | 'right')[]
  /** How wide the content grows on a tablet: a form column (default) or a full page. Phones use the full width. */
  max?: 'form' | 'page'
}

/** Page shell: safe areas, page background, the 16px gutter and optional pull-to-refresh. */
export function Screen({ children, scroll = true, refreshing, onRefresh, header, footer, edges = ['top', 'left', 'right', 'bottom'], max = 'form' }: Props) {
  const { gutter } = useWindowClass()
  return (
    <SafeAreaView style={styles.safe} edges={edges}>
      {header ? (
        <View style={[styles.header, { paddingHorizontal: gutter }]}>
          <ContentColumn max={max} style={styles.headerColumn}>
            {header}
          </ContentColumn>
        </View>
      ) : null}
      {scroll ? (
        <ScrollView
          showsVerticalScrollIndicator={false}
          contentContainerStyle={[styles.content, { padding: gutter }]}
          keyboardShouldPersistTaps="handled"
          // iOS: scroll the focused field above the keyboard. Tapping empty space hides it (taps="handled"); no
          // drag-to-dismiss: the automatic scroll into view can count as a drag and close the keyboard as it opens.
          automaticallyAdjustKeyboardInsets
          refreshControl={onRefresh ? <RefreshControl refreshing={Boolean(refreshing)} onRefresh={onRefresh} tintColor={theme.color.primary} /> : undefined}
        >
          <ContentColumn max={max} style={styles.column}>
            {children}
          </ContentColumn>
        </ScrollView>
      ) : (
        <View style={[styles.content, styles.fill, { padding: gutter }]}>
          <ContentColumn max={max} style={styles.fill}>
            {children}
          </ContentColumn>
        </View>
      )}
      {footer ? <View style={[styles.footer, { paddingHorizontal: gutter }]}>{footer}</View> : null}
    </SafeAreaView>
  )
}

const styles = StyleSheet.create({
  safe: { flex: 1, backgroundColor: theme.color.page },
  header: { paddingTop: theme.space.lg },
  footer: { paddingTop: theme.space.sm, paddingBottom: theme.space.md },
  content: { padding: theme.gutter },
  headerColumn: { gap: theme.space.md },
  column: { gap: theme.space.lg },
  fill: { flex: 1 }
})
