import type { ReactNode } from 'react'
import { RefreshControl, ScrollView, StyleSheet, View } from 'react-native'
import { SafeAreaView } from 'react-native-safe-area-context'
import type { LucideIcon } from 'lucide-react-native'
import { theme } from '@/shared/theme/theme'
import { PageHeader, type Hue } from '@/shared/ui/PageHeader'
import { LocationPicker } from '@/features/location/components/LocationPicker'
import { TopBar } from './TopBar'

type Props = {
  title: string
  subtitle?: string | null
  /** The page's icon and identity hue (same as its sidebar entry on the web). */
  icon: LucideIcon
  hue?: Hue
  children: ReactNode
  refreshing?: boolean
  onRefresh?: () => void
  /** The web's per-page LocationPicker, among the header actions. */
  withLocation?: boolean
  /** Sub-pages (Users, Business, Profile, Mexico) go back instead of opening the menu. */
  backTo?: string
  /** Header actions (add buttons, history...). */
  actions?: ReactNode
}

/** Every admin page: the top bar, then the scrolling page with the web's PageHeader and the content. */
export function AppScreen({ title, subtitle, icon, hue = 'primary', children, refreshing, onRefresh, withLocation = true, backTo, actions }: Props) {
  const headerActions =
    actions || withLocation ? (
      <>
        {withLocation ? <LocationPicker /> : null}
        {actions}
      </>
    ) : undefined
  return (
    <SafeAreaView style={styles.safe} edges={['top', 'left', 'right']}>
      <TopBar backTo={backTo} />
      <ScrollView
        contentContainerStyle={styles.content}
        keyboardShouldPersistTaps="handled"
        // iOS: scroll the focused field above the keyboard. Tapping empty space hides it (taps="handled"); no
          // drag-to-dismiss: the automatic scroll into view can count as a drag and close the keyboard as it opens.
        automaticallyAdjustKeyboardInsets
        refreshControl={onRefresh ? <RefreshControl refreshing={Boolean(refreshing)} onRefresh={onRefresh} tintColor={theme.color.primary} /> : undefined}
      >
        <PageHeader icon={icon} hue={hue} title={title} subtitle={subtitle} actions={headerActions} />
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
