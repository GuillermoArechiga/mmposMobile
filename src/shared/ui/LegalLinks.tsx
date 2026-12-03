import { Linking, StyleSheet, View } from 'react-native'
import { useTranslation } from 'react-i18next'
import { legalUrl, type LegalPage } from '../config/links.ts'
import { theme } from '../theme/theme'
import { TextLink } from './TextLink'

const PAGES: LegalPage[] = ['privacy', 'terms', 'support']

/** Privacy, terms and support, reachable without signing in (Apple asks for the privacy policy inside the app). */
export function LegalLinks() {
  const { t, i18n } = useTranslation('common')
  return (
    <View style={styles.row}>
      {PAGES.map((page) => (
        <TextLink key={page} label={t(`legal.${page}`)} onPress={() => void Linking.openURL(legalUrl(page, i18n.language))} />
      ))}
    </View>
  )
}

const styles = StyleSheet.create({
  row: { flexDirection: 'row', flexWrap: 'wrap', justifyContent: 'center', gap: theme.space.xl, paddingVertical: theme.space.sm }
})
