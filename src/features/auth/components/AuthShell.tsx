import type { ReactNode } from 'react'
import { StyleSheet, View } from 'react-native'
import { theme } from '@/shared/theme/theme'
import { withOpacity } from '@/shared/theme/color'
import { Brand } from '@/shared/ui/Brand'
import { LegalLinks } from '@/shared/ui/LegalLinks'
import { Screen } from '@/shared/ui/Screen'
import { Text } from '@/shared/ui/Text'
import { AppLanguageSwitcher } from '@/features/shell/components/AppLanguageSwitcher'

/**
 * The frame of the sign-in and password-reset screens (the web's AuthShell on a phone): brand row with the language
 * flag on the right, the title block, the form, and the small footer.
 */
export function AuthShell({ title, subtitle, children, below }: { title: string; subtitle?: string | null; children: ReactNode; below?: ReactNode }) {
  // Logo and language stay put; only what is under them scrolls.
  return (
    <Screen
      header={
        <View style={styles.brand}>
          <Brand size="lg" right={<AppLanguageSwitcher />} />
        </View>
      }
    >
      <View style={styles.column}>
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
        <View style={styles.footerBlock}>
          <LegalLinks />
          <Text variant="label" style={styles.footer}>
            mmPOS · mmpos.cc
          </Text>
        </View>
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
  below: { alignItems: 'center' },
  footerBlock: { gap: theme.space.sm, marginTop: theme.space.x3 },
  footer: { textAlign: 'center', color: withOpacity(theme.color.text, 0.25) }
})
