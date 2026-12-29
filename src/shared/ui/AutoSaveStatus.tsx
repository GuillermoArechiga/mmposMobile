import { StyleSheet, View } from 'react-native'
import { Check, CircleAlert, CloudUpload } from 'lucide-react-native'
import { useTranslation } from 'react-i18next'
import { theme } from '../theme/theme'
import { Text } from './Text'
import { toneColors } from './tone'

/** The web's AutoSaveBar status: a tinted icon + "Saving changes…", "All changes saved", or the error in words. */
type Props = { saving: boolean; invalid?: boolean; error: string | null }

export function AutoSaveStatus({ saving, invalid, error: failed }: Props) {
  const { t } = useTranslation('common')
  const error = invalid ? t('autoSave.notSaved') : failed
  const tone = error ? 'error' : saving ? 'warning' : 'success'
  const { fg, bg } = toneColors(tone)
  const Icon = error ? CircleAlert : saving ? CloudUpload : Check
  const label = error ?? (saving ? t('autoSave.saving') : t('autoSave.saved'))
  return (
    <View style={styles.row} accessibilityLiveRegion="polite" accessibilityLabel={label}>
      <View style={[styles.dot, { backgroundColor: bg }]}>
        <Icon size={12} color={fg} strokeWidth={2.5} />
      </View>
      <Text variant="caption" weight="medium" style={[styles.text, { color: fg }]} numberOfLines={2}>
        {label}
      </Text>
    </View>
  )
}

const styles = StyleSheet.create({
  row: { flexDirection: 'row', alignItems: 'center', gap: theme.space.sm },
  dot: { width: 22, height: 22, borderRadius: 11, alignItems: 'center', justifyContent: 'center' },
  text: { flexShrink: 1 }
})
