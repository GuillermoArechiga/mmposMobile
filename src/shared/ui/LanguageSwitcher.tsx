import { useState } from 'react'
import { Pressable, StyleSheet, View } from 'react-native'
import { Check } from 'lucide-react-native'
import { theme } from '../theme/theme'
import { CountryFlag } from './CountryFlag'
import { SheetModal } from './SheetModal'
import { Text } from './Text'

export type LanguageOption<T extends string> = { code: T; label: string; flag: string }

type Props<T extends string> = {
  options: readonly LanguageOption<T>[]
  value: T
  onChange: (code: T) => void | Promise<void>
  title: string
  busy?: boolean
}

/** The web's header language switcher: a small flag + code; tapping opens the list (flag + name). */
export function LanguageSwitcher<T extends string>({ options, value, onChange, title, busy }: Props<T>) {
  const [open, setOpen] = useState(false)
  const current = options.find((o) => o.code === value) ?? options[0]
  return (
    <>
      <Pressable onPress={() => setOpen(true)} disabled={busy} accessibilityRole="button" accessibilityLabel={`${title}: ${current.label}`} hitSlop={6} style={({ pressed }) => [styles.button, pressed ? styles.pressed : null]}>
        <CountryFlag iso={current.flag} />
        <Text variant="label" weight="semibold" style={styles.code}>
          {current.code.toUpperCase()}
        </Text>
      </Pressable>
      <SheetModal visible={open} title={title} onClose={() => setOpen(false)}>
        <View style={styles.list}>
          {options.map((o) => {
            const selected = o.code === value
            return (
              <Pressable
                key={o.code}
                accessibilityRole="button"
                accessibilityState={{ selected }}
                onPress={() => {
                  setOpen(false)
                  if (!selected) void onChange(o.code)
                }}
                style={[styles.option, selected ? styles.optionOn : null]}
              >
                <CountryFlag iso={o.flag} scale={1.2} />
                <Text weight={selected ? 'semibold' : 'medium'} tone={selected ? 'primary' : 'default'} style={styles.flex}>
                  {o.label}
                </Text>
                {selected ? <Check size={16} color={theme.color.primary} /> : null}
              </Pressable>
            )
          })}
        </View>
      </SheetModal>
    </>
  )
}

const styles = StyleSheet.create({
  button: { minHeight: 36, flexDirection: 'row', alignItems: 'center', gap: theme.space.sm, paddingHorizontal: theme.space.md, borderRadius: theme.radius.selector },
  pressed: { backgroundColor: theme.color.surface },
  code: { color: theme.color.textSecondary },
  list: { gap: theme.space.xs },
  option: { minHeight: theme.touch.button, flexDirection: 'row', alignItems: 'center', gap: theme.space.md, paddingHorizontal: theme.space.md, borderRadius: theme.radius.box },
  optionOn: { backgroundColor: theme.color.primaryTint },
  flex: { flex: 1 }
})
