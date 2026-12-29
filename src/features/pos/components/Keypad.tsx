import { Pressable, StyleSheet, View } from 'react-native'
import { Delete } from 'lucide-react-native'
import { useTranslation } from 'react-i18next'
import { theme } from '@/shared/theme/theme'
import { Text } from '@/shared/ui/Text'

// The desktop's pad: 1–9, then clear (red), 0 and delete (amber).
const KEYS = ['1', '2', '3', '4', '5', '6', '7', '8', '9', 'clear', '0', 'back'] as const
export type KeypadKey = (typeof KEYS)[number]

/** The number keys of the lock screen and of the opening cash. */
export function Keypad({ onPress, disabled }: { onPress: (key: KeypadKey) => void; disabled: boolean }) {
  const { t } = useTranslation('pos')
  return (
    <View style={styles.pad}>
      {KEYS.map((key) => (
        <Pressable
          key={key}
          onPress={() => onPress(key)}
          disabled={disabled}
          accessibilityRole="button"
          accessibilityLabel={key === 'back' ? t('lock.deleteDigit') : key === 'clear' ? t('lock.clear') : key}
          style={({ pressed }) => [
            styles.key,
            key === 'clear' ? styles.keyClear : key === 'back' ? styles.keyBack : styles.keyDigit,
            pressed ? styles.keyPressed : null,
            disabled ? styles.keyBusy : null
          ]}
        >
          {key === 'back' ? (
            <Delete size={26} color={theme.color.on.warning} />
          ) : key === 'clear' ? (
            <Text variant="title" style={styles.onError}>
              C
            </Text>
          ) : (
            <Text variant="title" style={styles.digit}>
              {key}
            </Text>
          )}
        </Pressable>
      ))}
    </View>
  )
}

const styles = StyleSheet.create({
  pad: { flexDirection: 'row', flexWrap: 'wrap', justifyContent: 'space-between', rowGap: theme.space.md },
  key: { width: '31%', height: 68, borderRadius: theme.radius.selector, alignItems: 'center', justifyContent: 'center' },
  keyDigit: { borderWidth: 1.5, borderColor: theme.color.primary, backgroundColor: 'transparent' },
  keyClear: { backgroundColor: theme.color.error },
  keyBack: { backgroundColor: theme.color.warning },
  keyPressed: { opacity: 0.85, transform: [{ scale: 0.95 }] },
  keyBusy: { opacity: theme.opacity.disabled },
  digit: { color: theme.color.primary, fontSize: 28, lineHeight: 34 },
  onError: { color: theme.color.on.error, fontSize: 26, lineHeight: 32 }
})
