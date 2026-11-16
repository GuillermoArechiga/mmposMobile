import { Tabs } from 'expo-router'
import { useTranslation } from 'react-i18next'
import { BarChart3, Boxes, Clock, Receipt, Settings, type LucideIcon } from 'lucide-react-native'
import { theme } from '@/shared/theme/theme'
import { ManagerGate } from '@/features/manager/pages/ManagerGate'

const TABS: { name: string; key: string; icon: LucideIcon }[] = [
  { name: 'index', key: 'today', icon: BarChart3 },
  { name: 'orders', key: 'orders', icon: Receipt },
  { name: 'shifts', key: 'shifts', icon: Clock },
  { name: 'products', key: 'products', icon: Boxes },
  { name: 'more', key: 'more', icon: Settings }
]

// Sections opened from "More": real routes, but not tabs.
const HIDDEN = ['reports', 'team', 'locations', 'business']

/** Manage-my-business shell: the link gate, then five tabs. */
export default function ManagerLayout() {
  const { t } = useTranslation('nav')
  return (
    <ManagerGate>
      <Tabs
        screenOptions={{
          headerShown: false,
          tabBarActiveTintColor: theme.color.primary,
          tabBarInactiveTintColor: theme.color.textMuted,
          tabBarStyle: { backgroundColor: theme.color.surface, borderTopColor: theme.color.border },
          tabBarLabelStyle: { fontFamily: theme.font.medium, fontSize: theme.fontSize.xs },
          sceneStyle: { backgroundColor: theme.color.page }
        }}
      >
        {TABS.map(({ name, key, icon: Icon }) => (
          <Tabs.Screen
            key={name}
            name={name}
            options={{
              title: t(key),
              tabBarIcon: ({ color, size }) => <Icon size={size} color={color} strokeWidth={theme.icon.stroke} />
            }}
          />
        ))}
        {HIDDEN.map((name) => (
          <Tabs.Screen key={name} name={name} options={{ href: null }} />
        ))}
      </Tabs>
    </ManagerGate>
  )
}
