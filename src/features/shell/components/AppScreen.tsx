import { useState, type ReactNode } from 'react'
import { RefreshControl, ScrollView, StyleSheet, View } from 'react-native'
import { SafeAreaView } from 'react-native-safe-area-context'
import type { LucideIcon } from 'lucide-react-native'
import { theme } from '@/shared/theme/theme'
import { PageHeader, type HeaderAction, type Hue } from '@/shared/ui/PageHeader'
import { LocationPicker } from '@/features/location/components/LocationPicker'
import { TopBar } from './TopBar'

type Props = {
  title: string
  subtitle?: string | null
  /** The page's icon and identity hue (same as its sidebar entry on the web). */
  icon: LucideIcon
  hue?: Hue
  children: ReactNode
  /**
   * Pull-to-refresh. The spinner shows only for a pull, until the returned promise settles; background reloads
   * (focus, polling) never show it: pages load with skeletons.
   */
  onRefresh?: () => unknown
  /** The location scope bar under the header (hidden when the business has a single location). */
  withLocation?: boolean
  /** Sub-pages (Users, Business, Profile, Mexico) go back instead of opening the menu. */
  backTo?: string
  /** Header actions (add, history...): one full-width row under the title. */
  actions?: readonly HeaderAction[]
}

/** Every admin page: the top bar, then the scrolling page with the web's PageHeader and the content. */
export function AppScreen({ title, subtitle, icon, hue = 'primary', children, onRefresh, withLocation = true, backTo, actions }: Props) {
  const [pulling, setPulling] = useState(false)
  const pull = async () => {
    setPulling(true)
    try {
      await onRefresh?.()
    } finally {
      setPulling(false)
    }
  }

  return (
    <SafeAreaView style={styles.safe} edges={['top', 'left', 'right']}>
      <TopBar backTo={backTo} />
      <ScrollView
        contentContainerStyle={styles.content}
        keyboardShouldPersistTaps="handled"
        // iOS: scroll the focused field above the keyboard. Tapping empty space hides it (taps="handled"); no
        // drag-to-dismiss: the automatic scroll into view can count as a drag and close the keyboard as it opens.
        automaticallyAdjustKeyboardInsets
        refreshControl={onRefresh ? <RefreshControl refreshing={pulling} onRefresh={() => void pull()} tintColor={theme.color.primary} /> : undefined}
      >
        <PageHeader icon={icon} hue={hue} title={title} subtitle={subtitle} actions={actions} />
        {withLocation ? <LocationPicker /> : null}
        <View style={styles.body}>{children}</View>
      </ScrollView>
    </SafeAreaView>
  )
}

const styles = StyleSheet.create({
  safe: { flex: 1, backgroundColor: theme.color.page },
  content: { padding: theme.gutter, paddingBottom: theme.space.x5, gap: theme.space.xl },
  body: { gap: theme.space.lg }
})
