import { useState } from 'react'
import { Platform, Pressable, StyleSheet, View } from 'react-native'
import DateTimePicker, { type DateTimePickerEvent } from '@react-native-community/datetimepicker'
import { CalendarDays } from 'lucide-react-native'
import { useFormatters } from '../hooks/useFormatters'
import { theme } from '../theme/theme'
import { SheetModal } from './SheetModal'
import { Text } from './Text'

/** "2026-11-16" → local Date at noon (no timezone edge cases). */
const toDate = (value: string): Date => {
  const [y, m, d] = value.split('-').map(Number)
  return y ? new Date(y, (m ?? 1) - 1, d ?? 1, 12) : new Date()
}
const toDay = (date: Date): string => {
  const pad = (n: number) => String(n).padStart(2, '0')
  return `${date.getFullYear()}-${pad(date.getMonth() + 1)}-${pad(date.getDate())}`
}

/** Today in the local calendar, YYYY-MM-DD. */
export const todayDay = (): string => toDay(new Date())

/** A day picker (native dialog on Android, inline calendar in a sheet on iOS). Values are YYYY-MM-DD. */
export function DateField({ label, value, onChange, maxDay, closeLabel }: { label: string; value: string; onChange: (day: string) => void; maxDay?: string; closeLabel: string }) {
  const [open, setOpen] = useState(false)
  const format = useFormatters()

  const handle = (event: DateTimePickerEvent, date?: Date) => {
    if (Platform.OS === 'android') setOpen(false)
    if (event.type === 'set' && date) onChange(toDay(date))
  }
  const picker = (
    <DateTimePicker value={toDate(value)} mode="date" display={Platform.OS === 'ios' ? 'inline' : 'default'} accentColor={theme.color.primary} maximumDate={maxDay ? toDate(maxDay) : undefined} onChange={handle} themeVariant="dark" />
  )

  return (
    <View style={styles.wrap}>
      <Text variant="label">{label}</Text>
      <Pressable onPress={() => setOpen(true)} accessibilityRole="button" accessibilityLabel={label} style={styles.field}>
        <CalendarDays size={14} color={theme.color.primary} />
        <Text variant="caption" weight="medium" numberOfLines={1}>
          {value ? format.date(toDate(value)) : '—'}
        </Text>
      </Pressable>
      {open && Platform.OS === 'android' ? picker : null}
      {Platform.OS === 'ios' ? (
        <SheetModal visible={open} title={label} onClose={() => setOpen(false)}>
          {picker}
          <Pressable onPress={() => setOpen(false)} accessibilityRole="button">
            <Text weight="semibold" tone="primary" style={styles.done}>
              {closeLabel}
            </Text>
          </Pressable>
        </SheetModal>
      ) : null}
    </View>
  )
}

const styles = StyleSheet.create({
  wrap: { flex: 1, gap: theme.space.xs },
  field: { minHeight: theme.touch.minTarget, flexDirection: 'row', alignItems: 'center', gap: theme.space.sm, paddingHorizontal: theme.space.md, borderRadius: theme.radius.field, borderWidth: theme.borderWidth, borderColor: theme.color.neutral, backgroundColor: theme.color.surface },
  done: { textAlign: 'center', paddingVertical: theme.space.md }
})
