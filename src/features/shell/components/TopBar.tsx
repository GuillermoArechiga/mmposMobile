import { Pressable, StyleSheet, View } from 'react-native'
import { useRouter } from 'expo-router'
import { useTranslation } from 'react-i18next'
import { ChevronLeft, Menu } from 'lucide-react-native'
import { withOpacity } from '@/shared/theme/color'
import { theme } from '@/shared/theme/theme'
import { useWindowClass } from '@/shared/layout/useWindowClass'
import { Brand } from '@/shared/ui/Brand'
import { useMenuStore } from '../store/useMenuStore'
import { useShellFrame } from '../shellFrame'

/**
 * The web's mobile header: menu (or back) on the left, the brand, and on the right of the same row the language flag, or
 * the buttons of the main POS. What needs attention goes right under it, on every page.
 */
export function TopBar({ backTo }: { /** A page, or how to leave what this one has open. */ backTo?: string | (() => void) }) {
  const { t } = useTranslation('nav')
  const router = useRouter()
  const setOpen = useMenuStore((s) => s.setOpen)
  const { sidebar } = useWindowClass()
  const { barTitle, place, actions, notice, drawer } = useShellFrame()
  const Icon = backTo ? ChevronLeft : Menu
  // With the permanent sidebar there is no menu to open (back arrows stay).
  const press = () => {
    if (typeof backTo === 'function') backTo()
    else if (backTo) router.navigate(backTo as never)
    else setOpen(true)
  }
  const showButton = Boolean(backTo) || !sidebar || drawer
  return (
    <>
      <View style={styles.bar}>
        {showButton ? (
          <Pressable
            onPress={press}
            hitSlop={8}
            accessibilityRole="button"
            accessibilityLabel={backTo ? t('common:back') : t('menu')}
            style={({ pressed }) => [styles.icon, pressed ? styles.pressed : null]}
          >
            <Icon size={20} color={theme.color.text} />
          </Pressable>
        ) : null}
        <View style={styles.brand}>
          <Brand title={barTitle} subtitle={barTitle ? place : undefined} right={actions} />
        </View>
      </View>
      {notice}
    </>
  )
}

const styles = StyleSheet.create({
  bar: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: theme.space.sm,
    minHeight: 56,
    paddingHorizontal: theme.space.md,
    backgroundColor: theme.color.surface,
    borderBottomWidth: theme.borderWidth,
    borderBottomColor: withOpacity(theme.color.primary, 0.1)
  },
  icon: { width: 40, height: 40, alignItems: 'center', justifyContent: 'center', borderRadius: theme.radius.selector },
  pressed: { backgroundColor: theme.color.page },
  brand: { flex: 1 }
})
