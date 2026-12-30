import { Pressable, StyleSheet } from 'react-native'
import { House } from 'lucide-react-native'
import { useTranslation } from 'react-i18next'
import { withOpacity } from '@/shared/theme/color'
import { theme } from '@/shared/theme/theme'
import { IconButton } from '@/shared/ui/IconButton'
import { Text } from '@/shared/ui/Text'
import { useGoHome } from '../hooks/useGoHome'

/**
 * The way back to the main menu, at the top of every screen that is not a main POS (leaving that one is logging out).
 * With its name where there is room; `compact` in a bar full of buttons.
 */
export function HomeButton({ compact = false }: { compact?: boolean }) {
  const { t } = useTranslation('nav')
  const goHome = useGoHome()
  const press = () => void goHome()
  if (compact) return <IconButton icon={House} label={t('mainMenu')} onPress={press} />
  return (
    <Pressable onPress={press} hitSlop={6} accessibilityRole="button" accessibilityLabel={t('mainMenu')} style={({ pressed }) => [styles.pill, pressed ? styles.pressed : null]}>
      <House size={16} color={theme.color.textSecondary} />
      <Text variant="caption" weight="semibold" tone="secondary">
        {t('mainMenu')}
      </Text>
    </Pressable>
  )
}

const styles = StyleSheet.create({
  pill: {
    alignSelf: 'flex-start',
    minHeight: 36,
    flexDirection: 'row',
    alignItems: 'center',
    gap: theme.space.sm,
    paddingHorizontal: theme.space.lg,
    borderRadius: theme.radius.pill,
    borderWidth: theme.borderWidth,
    borderColor: withOpacity(theme.color.text, 0.15),
    backgroundColor: theme.color.surface
  },
  pressed: { opacity: 0.7 }
})
