import type { ReactNode } from 'react'
import { RefreshControl, ScrollView, StyleSheet, View } from 'react-native'
import { SafeAreaView } from 'react-native-safe-area-context'
import { theme } from '../theme/theme'

type Props = {
  children: ReactNode
  /** Scrolls the content (forms, lists). Off for full-screen boards. */
  scroll?: boolean
  /** Pull-to-refresh. */
  refreshing?: boolean
  onRefresh?: () => void
  /** Pinned above the scrolling content (titles, filters). */
  header?: ReactNode
  /** Safe-area edges to respect; tab screens leave the bottom to the tab bar. */
  edges?: ('top' | 'bottom' | 'left' | 'right')[]
}

/** Page shell: safe areas, page background, the 16px gutter and optional pull-to-refresh. */
export function Screen({
  children,
  scroll = true,
  refreshing,
  onRefresh,
  header,
  edges = ['top', 'left', 'right', 'bottom']
}: Props) {
  return (
    <SafeAreaView style={styles.safe} edges={edges}>
      {header ? <View style={styles.header}>{header}</View> : null}
      {scroll ? (
        <ScrollView
          showsVerticalScrollIndicator={false}
          contentContainerStyle={styles.content}
          keyboardShouldPersistTaps="handled"
          // iOS: scroll the focused field above the keyboard. Tapping empty space hides it (taps="handled"); no
          // drag-to-dismiss: the automatic scroll into view can count as a drag and close the keyboard as it opens.
          automaticallyAdjustKeyboardInsets
          refreshControl={
            onRefresh ? (
              <RefreshControl
                refreshing={Boolean(refreshing)}
                onRefresh={onRefresh}
                tintColor={theme.color.primary}
              />
            ) : undefined
          }
        >
          {children}
        </ScrollView>
      ) : (
        <View style={[styles.content, styles.fill]}>{children}</View>
      )}
    </SafeAreaView>
  )
}

const styles = StyleSheet.create({
  safe: { flex: 1, backgroundColor: theme.color.page },
  header: { paddingHorizontal: theme.gutter, paddingTop: theme.space.lg, gap: theme.space.md },
  content: { padding: theme.gutter, gap: theme.space.lg },
  fill: { flex: 1 }
})
