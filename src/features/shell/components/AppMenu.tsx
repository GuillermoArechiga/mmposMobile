import { Modal, Pressable, ScrollView, StyleSheet, View } from 'react-native'
import { usePathname, useRouter } from 'expo-router'
import { useTranslation } from 'react-i18next'
import {
  BarChart3,
  ClipboardList,
  LayoutDashboard,
  LogOut,
  MapPin,
  Package,
  Plug,
  Settings,
  Wallet,
  Warehouse,
  X,
  type LucideIcon
} from 'lucide-react-native'
import { theme } from '@/shared/theme/theme'
import { BrandMark } from '@/shared/ui/BrandMark'
import { LanguageSelector } from '@/shared/ui/LanguageSelector'
import { Text } from '@/shared/ui/Text'
import { LANGUAGES } from '@/i18n/language'
import { useLanguageStore } from '@/i18n/languageStore'
import { useAuthStore } from '@/features/auth/store/useAuthStore'
import { isMenuItemActive, menuFor } from '../domain/menu'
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
  settings: Settings
}

/** The web's sidebar as a drawer: brand and business, the same sections and entries, language and logout. */
export function AppMenu() {
  const { t } = useTranslation('nav')
  const router = useRouter()
  const pathname = usePathname()
  const open = useMenuStore((s) => s.open)
  const setOpen = useMenuStore((s) => s.setOpen)
  const user = useAuthStore((s) => s.user)
  const logout = useAuthStore((s) => s.logout)
  const language = useLanguageStore((s) => s.language)
  const setChoice = useLanguageStore((s) => s.setChoice)

  const sections = menuFor(user?.role)
  const displayName = [user?.name, user?.lastName].filter(Boolean).join(' ') || user?.email || ''

  return (
    <Modal visible={open} transparent animationType="fade" onRequestClose={() => setOpen(false)}>
      <View style={styles.fill}>
        <View style={styles.panel}>
          <View style={styles.brand}>
            <View style={styles.logo}>
              <BrandMark size={18} color={theme.color.on.primary} />
            </View>
            <View style={styles.brandText}>
              <Text weight="bold">
                mm<Text weight="bold" tone="primary">POS</Text>
              </Text>
              <Text variant="caption" tone="muted" numberOfLines={1}>
                {user?.business?.name ?? t('adminConsole')}
              </Text>
            </View>
            <Pressable onPress={() => setOpen(false)} hitSlop={12} accessibilityRole="button" accessibilityLabel={t('common:close')}>
              <X size={20} color={theme.color.textSecondary} />
            </Pressable>
          </View>

          <ScrollView contentContainerStyle={styles.sections}>
            {sections.map((section) => (
              <View key={section.id} style={styles.section}>
                <Text variant="label">{t(section.label)}</Text>
                {section.items.map((item) => {
                  const Icon = ICONS[item.id]
                  const tint = theme.color.module[item.module].from
                  const active = isMenuItemActive(item, pathname)
                  return (
                    <Pressable
                      key={item.id}
                      accessibilityRole="button"
                      accessibilityState={{ selected: active }}
                      onPress={() => {
                        setOpen(false)
                        router.navigate(item.route as never)
                      }}
                      style={[styles.item, active ? { backgroundColor: theme.color.primaryTint } : null]}
                    >
                      <View style={[styles.icon, { borderColor: tint }]}>
                        <Icon size={theme.icon.sizes[3]} color={tint} strokeWidth={theme.icon.stroke} />
                      </View>
                      <Text weight={active ? 'semibold' : 'medium'} tone={active ? 'primary' : 'default'}>
                        {t(item.label)}
                      </Text>
                    </Pressable>
                  )
                })}
              </View>
            ))}
          </ScrollView>

          <View style={styles.footer}>
            <LanguageSelector languages={LANGUAGES} value={language} onChange={(code) => void setChoice(code)} />
            <Text variant="caption" tone="muted" numberOfLines={1}>
              {displayName}
            </Text>
            <Pressable
              accessibilityRole="button"
              onPress={() => {
                setOpen(false)
                void logout()
              }}
              style={styles.logout}
            >
              <LogOut size={theme.icon.sizes[3]} color={theme.color.textSecondary} />
              <Text weight="medium" tone="secondary">
                {t('logout')}
              </Text>
            </Pressable>
          </View>
        </View>
        <Pressable style={styles.backdrop} onPress={() => setOpen(false)} accessibilityLabel={t('common:close')} />
      </View>
    </Modal>
  )
}

const styles = StyleSheet.create({
  fill: { flex: 1, flexDirection: 'row' },
  backdrop: { flex: 1, backgroundColor: theme.color.scrim },
  panel: {
    width: '82%',
    maxWidth: 340,
    backgroundColor: theme.color.surface,
    borderRightWidth: theme.borderWidth,
    borderRightColor: theme.color.border,
    paddingTop: theme.space.x4
  },
  brand: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: theme.space.md,
    padding: theme.space.lg,
    borderBottomWidth: theme.borderWidth,
    borderBottomColor: theme.color.border
  },
  logo: {
    width: theme.touch.minTarget - 8,
    height: theme.touch.minTarget - 8,
    borderRadius: theme.radius.field,
    backgroundColor: theme.color.primary,
    alignItems: 'center',
    justifyContent: 'center'
  },
  brandText: { flex: 1 },
  sections: { padding: theme.space.lg, gap: theme.space.xl },
  section: { gap: theme.space.xs },
  item: {
    minHeight: theme.touch.button,
    flexDirection: 'row',
    alignItems: 'center',
    gap: theme.space.md,
    paddingHorizontal: theme.space.md,
    borderRadius: theme.radius.field
  },
  icon: {
    width: theme.touch.minTarget - 8,
    height: theme.touch.minTarget - 8,
    borderRadius: theme.radius.field,
    borderWidth: theme.borderWidth,
    alignItems: 'center',
    justifyContent: 'center'
  },
  footer: {
    gap: theme.space.md,
    padding: theme.space.lg,
    borderTopWidth: theme.borderWidth,
    borderTopColor: theme.color.border
  },
  logout: { minHeight: theme.touch.button, flexDirection: 'row', alignItems: 'center', gap: theme.space.md }
})
