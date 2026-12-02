import { StyleSheet, View } from 'react-native'
import { Tabs } from 'expo-router'
import { useWindowClass } from '@/shared/layout/useWindowClass'
import { theme } from '@/shared/theme/theme'
import { AppMenu, PermanentMenu } from '@/features/shell/components/AppMenu'
import { AdminGate } from '@/features/shell/pages/AdminGate'
import { MANAGER_SCREENS } from '@/features/shell/domain/screens'

/**
 * The admin console (same menu as the web). A tab navigator with the bar hidden, driven by the sidebar: each page is
 * built once and then kept, so switching is instant and keeps its scroll and filters (like the web's sidebar); pages
 * out of view are frozen (no re-renders, no polling). Tabs render only declared screens: see MANAGER_SCREENS.
 * On a big tablet (iPad landscape...) the menu is a permanent sidebar beside the page instead of a drawer.
 */
export default function ManagerLayout() {
  const { sidebar } = useWindowClass()
  return (
    <AdminGate>
      <View style={styles.row}>
        {sidebar ? <PermanentMenu /> : null}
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
            {MANAGER_SCREENS.map((name) => (
              <Tabs.Screen key={name} name={name} />
            ))}
          </Tabs>
        </View>
      </View>
      <AppMenu />
    </AdminGate>
  )
}

const styles = StyleSheet.create({
  row: { flex: 1, flexDirection: 'row', backgroundColor: theme.color.page },
  page: { flex: 1, minWidth: 0 }
})
