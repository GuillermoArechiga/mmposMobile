import { useState, type ReactNode } from 'react'
import { RefreshControl, ScrollView, StyleSheet, View, type NativeScrollEvent, type NativeSyntheticEvent } from 'react-native'
import { SafeAreaView } from 'react-native-safe-area-context'
import type { LucideIcon } from 'lucide-react-native'
import { createScrollEnd, ScrollEndContext } from '@/shared/hooks/useProgressiveList'
import { theme } from '@/shared/theme/theme'
import { useWindowClass } from '@/shared/layout/useWindowClass'
import { ContentColumn } from '@/shared/ui/ContentColumn'
import { PageHeader, type HeaderAction, type Hue } from '@/shared/ui/PageHeader'
import { LocationPicker } from '@/features/location/components/LocationPicker'
import type { LocationSection } from '@/features/location/domain/sectionLocation'
import { TopBar } from './TopBar'

/** The page's icon and identity hue (same as its sidebar entry on the web). A page with a banner of its own has none. */
type Header = { title: string; icon: LucideIcon } | { title?: undefined; icon?: undefined }

type Props = Header & {
  subtitle?: string | null
  hue?: Hue
  children: ReactNode
  /**
   * Pull-to-refresh. The spinner shows only for a pull, until the returned promise settles; background reloads
   * (focus, polling) never show it: pages load with skeletons.
   */
  onRefresh?: () => unknown
  /** Shows this section's location bar under the header (hidden when the business has a single location). */
  location?: LocationSection
  /** Sub-pages (Users, Business, Profile, Mexico) go back instead of opening the menu: the only back button a page has. */
  backTo?: string | (() => void)
  /** Header actions (add, history...): one full-width row under the title. */
  actions?: readonly HeaderAction[]
}

/** Every admin page: the top bar, then the scrolling page with the web's PageHeader and the content. */
export function AppScreen({ subtitle, hue = 'primary', children, onRefresh, location, backTo, actions, ...header }: Props) {
  const [pulling, setPulling] = useState(false)
  const { gutter } = useWindowClass()
  // Long lists draw in chunks (useProgressiveList); this tells them when the bottom is near.
  const [scrollEnd] = useState(createScrollEnd)
  const onScroll = ({ nativeEvent: { layoutMeasurement, contentOffset, contentSize } }: NativeSyntheticEvent<NativeScrollEvent>) => {
    if (layoutMeasurement.height + contentOffset.y >= contentSize.height - NEAR_END_PX) scrollEnd.notify()
  }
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
        showsVerticalScrollIndicator={false}
        contentContainerStyle={[styles.content, { padding: gutter, paddingBottom: theme.space.x5 }]}
        keyboardShouldPersistTaps="handled"
        // iOS: scroll the focused field above the keyboard. Tapping empty space hides it (taps="handled"); no
        // drag-to-dismiss: the automatic scroll into view can count as a drag and close the keyboard as it opens.
        automaticallyAdjustKeyboardInsets
        onScroll={onScroll}
        scrollEventThrottle={120}
        refreshControl={onRefresh ? <RefreshControl refreshing={pulling} onRefresh={() => void pull()} tintColor={theme.color.primary} /> : undefined}
      >
        {/* A readable width, centred, on a tablet; the full width on a phone. */}
        <ContentColumn max="page" style={styles.column}>
          {header.title !== undefined ? <PageHeader icon={header.icon} hue={hue} title={header.title} subtitle={subtitle} actions={actions} /> : null}
          {location ? <LocationPicker section={location} /> : null}
          <ScrollEndContext.Provider value={scrollEnd}>
            <View style={styles.body}>{children}</View>
          </ScrollEndContext.Provider>
        </ContentColumn>
      </ScrollView>
    </SafeAreaView>
  )
}

/** Load the next chunk this far before the bottom, so it is drawn before the user gets there. */
const NEAR_END_PX = 900

const styles = StyleSheet.create({
  safe: { flex: 1, backgroundColor: theme.color.page },
  content: { padding: theme.gutter, paddingBottom: theme.space.x5 },
  column: { gap: theme.space.xl },
  body: { gap: theme.space.lg }
})
