import { useEffect } from 'react'
import { Modal, Pressable, ScrollView, StyleSheet, View } from 'react-native'
import { usePathname, useRouter } from 'expo-router'
import { SafeAreaView } from 'react-native-safe-area-context'
import { useTranslation } from 'react-i18next'
import { BarChart3, ClipboardList, LayoutDashboard, LogOut, MapPin, Package, Plug, Settings, Wallet, Warehouse, X, type LucideIcon } from 'lucide-react-native'
import { withOpacity } from '@/shared/theme/color'
import { theme } from '@/shared/theme/theme'
import { Brand } from '@/shared/ui/Brand'
import { Button } from '@/shared/ui/Button'
import { Text } from '@/shared/ui/Text'
import { useAuthStore } from '@/features/auth/store/useAuthStore'
import { isMenuItemActive, menuFor } from '../domain/menu'
import { useMenuStore } from '../store/useMenuStore'

const ICONS: Record<string, LucideIcon> = { statistics: LayoutDashboard, reports: BarChart3, expenses: Wallet, orders: ClipboardList, products: Package, inventory: Warehouse, locations: MapPin, integrations: Plug, settings: Settings }

/** The web's sidebar as a drawer: brand + business, sections, tinted entries, the signed-in user and logout. */
export function AppMenu() {
  const { t } = useTranslation('nav')
  const { t: tUser } = useTranslation('user')
  const router = useRouter()
  const pathname = usePathname()
  const open = useMenuStore((s) => s.open)
  const setOpen = useMenuStore((s) => s.setOpen)
  const user = useAuthStore((s) => s.user)
  const logout = useAuthStore((s) => s.logout)

  // Navigate first and keep the drawer up until the new screen is mounted, so closing reveals the NEW page instead
  // of flashing the old one while the route loads. A safety timeout closes it anyway.
  const pending = useMenuStore((s) => s.pending)
  const startNavigation = useMenuStore((s) => s.startNavigation)
  const settle = useMenuStore((s) => s.settle)
  useEffect(() => {
    if (!pending) return
    if (pathname === pending) return settle()
    const timer = setTimeout(settle, 1500)
    return () => clearTimeout(timer)
  }, [pathname, pending, settle])

  const go = (route: string) => {
    if (route === pathname) return setOpen(false)
    startNavigation(route)
    router.navigate(route as never)
  }

  const sections = menuFor(user?.role)
  const displayName = [user?.name, user?.lastName].filter(Boolean).join(' ') || user?.email || ''
  const initial = (user?.name?.[0] ?? user?.email?.[0] ?? '?').toUpperCase()

  return (
    <Modal visible={open} transparent animationType="fade" onRequestClose={() => setOpen(false)}>
      <View style={styles.fill}>
        <SafeAreaView style={styles.panel} edges={['top', 'bottom', 'left']}>
          <View style={styles.head}>
            <View style={styles.flex}>
              <Brand subtitle={user?.business?.name ?? t('adminConsole')} />
            </View>
            <Pressable onPress={() => setOpen(false)} hitSlop={12} accessibilityRole="button" accessibilityLabel={t('common:close')} style={styles.close}>
              <X size={18} color={theme.color.textSecondary} />
            </Pressable>
          </View>

          <ScrollView contentContainerStyle={styles.nav}>
            {sections.map((section) => (
              <View key={section.id} style={styles.section}>
                <Text variant="label" weight="bold" style={styles.sectionLabel}>
                  {t(section.label).toUpperCase()}
                </Text>
                {section.items.map((item) => {
                  const Icon = ICONS[item.id]
                  const hue = theme.color.hue[item.hue]
                  const active = pending ? item.route === pending : isMenuItemActive(item, pathname)
                  return (
                    <Pressable
                      key={item.id}
                      accessibilityRole="button"
                      accessibilityState={{ selected: active }}
                      onPress={() => go(item.route)}
                      style={({ pressed }) => [styles.item, active ? { backgroundColor: withOpacity(hue, 0.15), borderColor: withOpacity(hue, 0.2) } : null, pressed && !active ? styles.pressed : null]}
                    >
                      <View style={[styles.iconTile, { backgroundColor: active ? withOpacity(theme.color.surface, 0.7) : withOpacity(hue, 0.1) }]}>
                        <Icon size={16} color={hue} />
                      </View>
                      <Text weight={active ? 'semibold' : 'medium'} numberOfLines={1} style={[styles.flex, { color: active ? hue : theme.color.textSecondary }]}>
                        {t(item.label)}
                      </Text>
                      {active ? <View style={[styles.dot, { backgroundColor: hue }]} /> : null}
                    </Pressable>
                  )
                })}
              </View>
            ))}
          </ScrollView>

          <View style={styles.footer}>
            <View style={styles.userCard}>
              <View style={styles.avatar}>
                <Text variant="caption" weight="bold" tone="primary">
                  {initial}
                </Text>
              </View>
              <View style={styles.flex}>
                <Text weight="semibold" numberOfLines={1}>
                  {displayName}
                </Text>
                <Text variant="label" weight="medium" style={styles.role}>
                  {tUser(`roles.${user?.role}`, { defaultValue: user?.role ?? '' }).toUpperCase()}
                </Text>
              </View>
            </View>
            <Button
              variant="dangerSoft"
              size="sm"
              icon={LogOut}
              label={t('logout')}
              onPress={() => {
                setOpen(false)
                void logout()
              }}
            />
          </View>
        </SafeAreaView>
        <Pressable style={styles.backdrop} onPress={() => setOpen(false)} accessibilityLabel={t('common:close')} />
      </View>
    </Modal>
  )
}

const styles = StyleSheet.create({
  fill: { flex: 1, flexDirection: 'row' },
  backdrop: { flex: 1, backgroundColor: theme.color.scrim },
  panel: { width: '84%', maxWidth: 300, backgroundColor: theme.color.surface, borderRightWidth: theme.borderWidth, borderRightColor: withOpacity(theme.color.primary, 0.1) },
  head: { flexDirection: 'row', alignItems: 'center', gap: theme.space.md, padding: theme.space.lg, borderBottomWidth: theme.borderWidth, borderBottomColor: withOpacity(theme.color.primary, 0.1) },
  close: { width: 36, height: 36, alignItems: 'center', justifyContent: 'center', borderRadius: theme.radius.selector },
  flex: { flex: 1 },
  nav: { paddingHorizontal: theme.space.md, paddingVertical: theme.space.lg, gap: theme.space.xl },
  section: { gap: theme.space.sm },
  sectionLabel: { paddingHorizontal: theme.space.sm, letterSpacing: 1.8, fontSize: 10, color: withOpacity(theme.color.text, 0.25) },
  item: { minHeight: 48, flexDirection: 'row', alignItems: 'center', gap: theme.space.md, paddingHorizontal: theme.space.md, borderRadius: theme.radius.box, borderWidth: theme.borderWidth, borderColor: 'transparent' },
  pressed: { backgroundColor: theme.color.page },
  iconTile: { width: 32, height: 32, borderRadius: theme.radius.selector, alignItems: 'center', justifyContent: 'center' },
  dot: { width: 8, height: 8, borderRadius: 4 },
  footer: { gap: theme.space.md, padding: theme.space.md, borderTopWidth: theme.borderWidth, borderTopColor: withOpacity(theme.color.primary, 0.1) },
  userCard: { flexDirection: 'row', alignItems: 'center', gap: theme.space.md, padding: theme.space.md, borderRadius: theme.radius.box, borderWidth: theme.borderWidth, borderColor: withOpacity(theme.color.chrome, 0.7), backgroundColor: withOpacity(theme.color.page, 0.7) },
  avatar: { width: 40, height: 40, borderRadius: theme.radius.box, alignItems: 'center', justifyContent: 'center', backgroundColor: withOpacity(theme.color.primary, 0.15), borderWidth: theme.borderWidth, borderColor: withOpacity(theme.color.primary, 0.2) },
  role: { color: withOpacity(theme.color.primary, 0.7), letterSpacing: 0.6 }
})
