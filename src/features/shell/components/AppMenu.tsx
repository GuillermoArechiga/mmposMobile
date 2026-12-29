import { useEffect, useState } from 'react'
import { Animated, BackHandler, Easing, Keyboard, Pressable, ScrollView, StyleSheet, View } from 'react-native'
import { usePathname, useRouter } from 'expo-router'
import { SafeAreaView } from 'react-native-safe-area-context'
import { useTranslation } from 'react-i18next'
import { BarChart3, Boxes, ClipboardList, Home, LayoutDashboard, MapPin, Monitor, Package, PackagePlus, Plug, Settings, ShoppingCart, Wallet, WalletCards, Warehouse, X, type LucideIcon } from 'lucide-react-native'
import { withOpacity } from '@/shared/theme/color'
import { theme } from '@/shared/theme/theme'
import { useWindowClass } from '@/shared/layout/useWindowClass'
import { SIDEBAR_WIDTH } from '@/shared/layout/windowClass'
import { Brand } from '@/shared/ui/Brand'
import { Button } from '@/shared/ui/Button'
import { Text } from '@/shared/ui/Text'
import { isMenuItemActive, isMenuItemEnabled } from '../domain/menu'
import { useShellFrame } from '../shellFrame'
import { useMenuStore } from '../store/useMenuStore'

const ICONS: Record<string, LucideIcon> = {
  statistics: LayoutDashboard,
  reports: BarChart3,
  expenses: Wallet,
  orders: ClipboardList,
  products: Package,
  inventory: Warehouse,
  locations: MapPin,
  integrations: Plug,
  settings: Settings,
  // The main POS's own (features/mainPos/domain/mainMenu.ts), with the desktop's icons.
  home: Home,
  sell: ShoppingCart,
  shift: WalletCards,
  receive: PackagePlus,
  stock: Boxes,
  device: Monitor
}

/**
 * The web's sidebar as a drawer on a phone or small tablet; on a big tablet / iPad landscape the same menu is a
 * permanent sidebar (see PermanentMenu, used by the admin layout), so this drawer is not drawn at all.
 */
export function AppMenu() {
  const { t } = useTranslation('nav')
  const { width: windowWidth, sidebar: wide } = useWindowClass()
  const { drawer } = useShellFrame()
  const sidebar = wide && !drawer
  const open = useMenuStore((s) => s.open)
  const setOpen = useMenuStore((s) => s.setOpen)

  // A quick slide like the web's mobile sidebar. The layer is always mounted over the pages (no Modal: a Modal's
  // window appears after the slide has started, which left the panel off-screen and an invisible window eating every
  // touch). Closed, it ignores touches whatever the animation is doing.
  const width = Math.min(SIDEBAR_WIDTH + 20, windowWidth * 0.84)
  const [progress] = useState(() => new Animated.Value(0))
  useEffect(() => {
    const animation = Animated.timing(progress, { toValue: open ? 1 : 0, duration: open ? 220 : 180, easing: open ? Easing.out(Easing.cubic) : Easing.in(Easing.cubic), useNativeDriver: true })
    animation.start()
    return () => animation.stop()
  }, [open, progress])
  const translateX = progress.interpolate({ inputRange: [0, 1], outputRange: [-width, 0] })

  // A search's keyboard would cover half the menu and swallow the first tap on it.
  useEffect(() => {
    if (open) Keyboard.dismiss()
  }, [open])

  // Android's back button closes the drawer before it leaves the page.
  useEffect(() => {
    if (!open) return
    const sub = BackHandler.addEventListener('hardwareBackPress', () => {
      setOpen(false)
      return true
    })
    return () => sub.remove()
  }, [open, setOpen])

  // The device became a big tablet (rotation, split view): the sidebar takes over, so the drawer must not stay open.
  useEffect(() => {
    if (sidebar && open) setOpen(false)
  }, [sidebar, open, setOpen])
  if (sidebar) return null

  return (
    <View
      style={[StyleSheet.absoluteFill, styles.fill]}
      pointerEvents={open ? 'auto' : 'none'}
      accessibilityElementsHidden={!open}
      importantForAccessibility={open ? 'auto' : 'no-hide-descendants'}
      accessibilityViewIsModal={open}
    >
      <Animated.View style={[StyleSheet.absoluteFill, styles.backdropTint, { opacity: progress }]} pointerEvents="none" />
      <Animated.View style={[styles.panelWrap, { width, transform: [{ translateX }] }]}>
        <MenuPanel onClose={() => setOpen(false)} />
      </Animated.View>
      <Pressable style={styles.backdrop} onPress={() => setOpen(false)} accessibilityLabel={t('common:close')} />
    </View>
  )
}

/** The menu as a fixed column beside the page (big tablets). */
export function PermanentMenu() {
  return (
    <View style={styles.permanent}>
      <MenuPanel />
    </View>
  )
}

/** The menu itself: brand + business, sections, tinted entries, the signed-in user and logout. */
function MenuPanel({ onClose }: { onClose?: () => void }) {
  const { t } = useTranslation('nav')
  const { t: tUser } = useTranslation('user')
  const router = useRouter()
  const pathname = usePathname()
  const { sections, place, person, leave } = useShellFrame()

  // Switch the page first (same frame), then slide the drawer away over the NEW page.
  const go = (route: string) => {
    if (route !== pathname) router.navigate(route as never)
    onClose?.()
  }

  return (
    <SafeAreaView style={styles.panel} edges={['top', 'bottom', 'left']}>
      <View style={styles.head}>
        <View style={styles.flex}>
          <Brand subtitle={place} />
        </View>
        {onClose ? (
          <Pressable onPress={onClose} hitSlop={12} accessibilityRole="button" accessibilityLabel={t('common:close')} style={styles.close}>
            <X size={18} color={theme.color.textSecondary} />
          </Pressable>
        ) : null}
      </View>
      <ScrollView showsVerticalScrollIndicator={false} contentContainerStyle={styles.nav}>
        {sections.map((section) => (
          <View key={section.id} style={styles.section}>
            {section.label ? (
              <Text variant="label" weight="bold" style={styles.sectionLabel}>
                {t(section.label).toUpperCase()}
              </Text>
            ) : null}
            {section.items.map((item) => {
              const Icon = ICONS[item.id]
              const hue = theme.color.hue[item.hue]
              const active = isMenuItemActive(item, pathname)
              const enabled = isMenuItemEnabled(item)
              return (
                <Pressable
                  key={item.id}
                  accessibilityRole="button"
                  accessibilityState={{ selected: active, disabled: !enabled }}
                  accessibilityHint={enabled ? undefined : t('comingSoon')}
                  disabled={!enabled}
                  onPress={() => go(item.route)}
                  style={({ pressed }) => [
                    styles.item,
                    active ? { backgroundColor: withOpacity(hue, 0.15), borderColor: withOpacity(hue, 0.2) } : null,
                    pressed && !active ? styles.pressed : null,
                    enabled ? null : styles.off
                  ]}
                >
                  <View style={[styles.iconTile, { backgroundColor: active ? withOpacity(theme.color.surface, 0.7) : withOpacity(hue, 0.1) }]}>
                    <Icon size={16} color={hue} />
                  </View>
                  <Text weight={active ? 'semibold' : 'medium'} numberOfLines={1} style={[styles.flex, { color: active ? hue : theme.color.textSecondary }]}>
                    {t(item.label)}
                  </Text>
                  {active ? <View style={[styles.dot, { backgroundColor: hue }]} /> : null}
                  {enabled ? null : (
                    <View style={styles.soon}>
                      <Text variant="label" weight="semibold">
                        {t('comingSoon')}
                      </Text>
                    </View>
                  )}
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
              {(person.name[0] ?? '?').toUpperCase()}
            </Text>
          </View>
          <View style={styles.flex}>
            <Text weight="semibold" numberOfLines={1}>
              {person.name}
            </Text>
            <Text variant="label" weight="medium" style={styles.role}>
              {tUser(`roles.${person.role}`, { defaultValue: person.role }).toUpperCase()}
            </Text>
          </View>
        </View>
        <Button
          variant="dangerSoft"
          size="sm"
          icon={leave.icon}
          label={leave.label}
          onPress={() => {
            onClose?.()
            leave.onPress()
          }}
        />
      </View>
    </SafeAreaView>
  )
}

const styles = StyleSheet.create({
  fill: { flexDirection: 'row', zIndex: 10, elevation: 10 },
  backdrop: { flex: 1 },
  permanent: { width: SIDEBAR_WIDTH },
  backdropTint: { backgroundColor: theme.color.scrim },
  panelWrap: { height: '100%' },
  panel: { flex: 1, backgroundColor: theme.color.surface, borderRightWidth: theme.borderWidth, borderRightColor: withOpacity(theme.color.primary, 0.1) },
  head: { flexDirection: 'row', alignItems: 'center', gap: theme.space.md, padding: theme.space.lg, borderBottomWidth: theme.borderWidth, borderBottomColor: withOpacity(theme.color.primary, 0.1) },
  close: { width: 36, height: 36, alignItems: 'center', justifyContent: 'center', borderRadius: theme.radius.selector },
  flex: { flex: 1 },
  nav: { paddingHorizontal: theme.space.md, paddingVertical: theme.space.md, gap: theme.space.lg },
  section: { gap: theme.space.sm },
  sectionLabel: { paddingHorizontal: theme.space.sm, letterSpacing: 1.8, fontSize: 10, color: withOpacity(theme.color.text, 0.25) },
  // All nine entries fit above the user card on a common phone: at 48 the last one (Settings) was half under it.
  item: {
    minHeight: theme.touch.minTarget,
    flexDirection: 'row',
    alignItems: 'center',
    gap: theme.space.md,
    paddingHorizontal: theme.space.md,
    borderRadius: theme.radius.box,
    borderWidth: theme.borderWidth,
    borderColor: 'transparent'
  },
  pressed: { backgroundColor: theme.color.page },
  off: { opacity: 0.45 },
  soon: { paddingHorizontal: theme.space.sm, paddingVertical: 2, borderRadius: theme.radius.pill, backgroundColor: withOpacity(theme.color.text, 0.08) },
  iconTile: { width: 32, height: 32, borderRadius: theme.radius.selector, alignItems: 'center', justifyContent: 'center' },
  dot: { width: 8, height: 8, borderRadius: 4 },
  footer: { gap: theme.space.md, padding: theme.space.md, borderTopWidth: theme.borderWidth, borderTopColor: withOpacity(theme.color.primary, 0.1) },
  userCard: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: theme.space.md,
    padding: theme.space.md,
    borderRadius: theme.radius.box,
    borderWidth: theme.borderWidth,
    borderColor: withOpacity(theme.color.chrome, 0.7),
    backgroundColor: withOpacity(theme.color.page, 0.7)
  },
  avatar: {
    width: 40,
    height: 40,
    borderRadius: theme.radius.box,
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: withOpacity(theme.color.primary, 0.15),
    borderWidth: theme.borderWidth,
    borderColor: withOpacity(theme.color.primary, 0.2)
  },
  role: { color: withOpacity(theme.color.primary, 0.7), letterSpacing: 0.6 }
})
