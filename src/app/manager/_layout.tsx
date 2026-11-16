import { Tabs } from 'expo-router'
import { theme } from '@/shared/theme/theme'
import { AppMenu } from '@/features/shell/components/AppMenu'
import { AdminGate } from '@/features/shell/pages/AdminGate'

/**
 * The admin console (same menu as the web). A tab navigator with the bar hidden, driven by the sidebar: each page is
 * built once and then kept, so switching is instant and keeps its scroll and filters (like the web's sidebar); pages
 * out of view are frozen (no re-renders, no polling).
 */
export default function ManagerLayout() {
  return (
    <AdminGate>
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
      />
      <AppMenu />
    </AdminGate>
  )
}
