import { StyleSheet, View } from 'react-native'
import { withOpacity } from '../theme/color'
import { theme } from '../theme/theme'
import { LegalLinks } from './LegalLinks'
import { Text } from './Text'

/** Privacy, terms, support and the app's name: the `footer` of the screens before the app itself (sign in, setup). */
export function LegalFooter() {
  return (
    <View>
      <LegalLinks />
      <Text variant="label" style={styles.name}>
        mmPOS · mmpos.cc
      </Text>
    </View>
  )
}

const styles = StyleSheet.create({
  name: { textAlign: 'center', color: withOpacity(theme.color.text, 0.25) }
})
