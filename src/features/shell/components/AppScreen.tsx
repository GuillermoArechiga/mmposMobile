import type { ReactNode } from 'react'
import { Pressable, StyleSheet, View } from 'react-native'
import { useRouter } from 'expo-router'
import { useTranslation } from 'react-i18next'
import { ChevronLeft, Menu } from 'lucide-react-native'
import { theme } from '@/shared/theme/theme'
import { Screen } from '@/shared/ui/Screen'
import { Text } from '@/shared/ui/Text'
import { LocationPicker } from '@/features/location/components/LocationPicker'
import { useMenuStore } from '../store/useMenuStore'

type Props = {
  title: string
  subtitle?: string | null
  children: ReactNode
  refreshing?: boolean
  onRefresh?: () => void
  /** The web's per-page LocationPicker. */
  withLocation?: boolean
  /** Sub-pages (Users, Business) go back to Settings instead of opening the menu. */
  backTo?: string
  /** Right-hand header actions (add buttons, etc.). */
  actions?: ReactNode
}

/** Every admin page's shell: hamburger (or back), title, the location picker, pull-to-refresh. */
export function AppScreen({ title, subtitle, children, refreshing, onRefresh, withLocation = true, backTo, actions }: Props) {
  const { t } = useTranslation('nav')
  const router = useRouter()
  const setOpen = useMenuStore((s) => s.setOpen)
  const Icon = backTo ? ChevronLeft : Menu

  return (
    <Screen
      edges={['top', 'left', 'right', 'bottom']}
      refreshing={refreshing}
      onRefresh={onRefresh}
      header={
        <View style={styles.header}>
          <Pressable
            onPress={() => (backTo ? router.navigate(backTo as never) : setOpen(true))}
            hitSlop={8}
            accessibilityRole="button"
            accessibilityLabel={backTo ? t('common:back') : t('menu')}
            style={styles.iconButton}
          >
            <Icon size={theme.icon.sizes[4]} color={theme.color.text} />
          </Pressable>
          <View style={styles.titleBlock}>
            <Text variant="title" numberOfLines={1}>
              {title}
            </Text>
            {subtitle ? (
              <Text variant="caption" tone="muted" numberOfLines={1}>
                {subtitle}
              </Text>
            ) : null}
          </View>
          {actions}
          {withLocation ? <LocationPicker /> : null}
        </View>
      }
    >
      {children}
    </Screen>
  )
}

const styles = StyleSheet.create({
  header: { flexDirection: 'row', alignItems: 'center', gap: theme.space.md },
  iconButton: {
    width: theme.touch.minTarget,
    height: theme.touch.minTarget,
    alignItems: 'center',
    justifyContent: 'center',
    borderRadius: theme.radius.field,
    borderWidth: theme.borderWidth,
    borderColor: theme.color.neutral
  },
  titleBlock: { flex: 1 }
})
