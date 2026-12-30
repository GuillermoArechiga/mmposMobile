import type { ReactNode } from 'react'
import { StyleSheet, View } from 'react-native'
import { theme } from '@/shared/theme/theme'
import { withOpacity } from '@/shared/theme/color'
import { Brand } from '@/shared/ui/Brand'
import { LegalFooter } from '@/shared/ui/LegalFooter'
import { Screen } from '@/shared/ui/Screen'
import { Text } from '@/shared/ui/Text'
import { HomeButton } from '@/features/setup/components/HomeButton'
import { AppLanguageSwitcher } from '@/features/shell/components/AppLanguageSwitcher'

/**
 * The frame of the sign-in and password-reset screens (the web's AuthShell on a phone): brand row with the language
 * flag on the right, the title block, the form, and the small footer, always at the bottom of the screen.
 */
export function AuthShell({ title, subtitle, children, below, home = false }: { title: string; subtitle?: string | null; children: ReactNode; below?: ReactNode; /** This device is not in use yet: the main menu is one tap away. */ home?: boolean }) {
  // Logo and language stay put; only what is under them scrolls.
  return (
    <Screen
      header={
        <View style={styles.brand}>
          <Brand size="lg" right={<AppLanguageSwitcher />} />
        </View>
      }
      footer={<LegalFooter />}
    >
      <View style={styles.column}>
        {home ? <HomeButton /> : null}
        <View style={styles.titles}>
          <Text variant="title">{title}</Text>
          {subtitle ? (
            <Text variant="caption" style={styles.subtitle}>
              {subtitle}
            </Text>
          ) : null}
        </View>
        <View style={styles.form}>{children}</View>
        {below ? <View style={styles.below}>{below}</View> : null}
      </View>
    </Screen>
  )
}

const styles = StyleSheet.create({
  brand: { width: '100%', maxWidth: 400, alignSelf: 'center', paddingTop: theme.space.lg },
  column: { width: '100%', maxWidth: 400, alignSelf: 'center', gap: theme.space.x3 },
  titles: { gap: theme.space.sm },
  subtitle: { color: withOpacity(theme.color.text, 0.5) },
  form: { gap: theme.space.xl },
  below: { alignItems: 'center' }
})
