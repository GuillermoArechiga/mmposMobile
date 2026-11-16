import { Stack } from 'expo-router'
import { theme } from '@/shared/theme/theme'
import { AppMenu } from '@/features/shell/components/AppMenu'
import { AdminGate } from '@/features/shell/pages/AdminGate'

/** The admin console (same menu as the web): the sign-in gate, the sidebar, and one screen per entry. */
export default function ManagerLayout() {
  return (
    <AdminGate>
      <Stack screenOptions={{ headerShown: false, animation: 'none', contentStyle: { backgroundColor: theme.color.page } }} />
      <AppMenu />
    </AdminGate>
  )
}
