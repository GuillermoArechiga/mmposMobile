import { StyleSheet, View } from 'react-native'
import { Tabs } from 'expo-router'
import { useWindowClass } from '@/shared/layout/useWindowClass'
import { theme } from '@/shared/theme/theme'
import { useShellFrame } from '../shellFrame'
import { AppMenu, PermanentMenu } from './AppMenu'

/**
 * The pages of the admin console or of the main POS, driven by the menu. A tab navigator with the bar hidden: each page
 * is built once and then kept, so switching is instant and keeps its scroll and filters (like the web's sidebar); pages
 * out of view are frozen (no re-renders, no polling). Only the declared `screens` are rendered.
 * On a big tablet (iPad landscape...) the menu is a permanent sidebar beside the page instead of a drawer.
 */
export function ShellPages({ screens }: { screens: readonly string[] }) {
  const { sidebar } = useWindowClass()
  const { drawer } = useShellFrame()
  return (
    <>
      <View style={styles.row}>
        {sidebar && !drawer ? <PermanentMenu /> : null}
        <View style={styles.page}>
          <Tabs
            backBehavior="history"
            screenOptions={{
              headerShown: false,
              tabBarStyle: { display: 'none' },
              lazy: true,
              freezeOnBlur: true,
              animation: 'none',
              sceneStyle: { backgroundColor: theme.color.page }
            }}
          >
            {screens.map((name) => (
              <Tabs.Screen key={name} name={name} />
            ))}
          </Tabs>
        </View>
      </View>
      <AppMenu />
    </>
  )
}

const styles = StyleSheet.create({
  row: { flex: 1, flexDirection: 'row', backgroundColor: theme.color.page },
  page: { flex: 1, minWidth: 0 }
})
