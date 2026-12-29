import { useState } from 'react'
import { Pressable, StyleSheet, View } from 'react-native'
import { Play, Wallet } from 'lucide-react-native'
import { useTranslation } from 'react-i18next'
import { useFormatters } from '@/shared/hooks/useFormatters'
import { useWindowClass } from '@/shared/layout/useWindowClass'
import { withOpacity } from '@/shared/theme/color'
import { theme } from '@/shared/theme/theme'
import { Alert } from '@/shared/ui/Alert'
import { Button } from '@/shared/ui/Button'
import { Text } from '@/shared/ui/Text'
import { amountOf, digitsOf, pressAmount, splitAmount } from '../domain/openingCash'
import { OPENING_CASH_SHORTCUTS } from '../domain/orderRules'
import { Keypad } from './Keypad'

type Props = {
  userName: string
  busy: boolean
  error: string | null
  onConfirm: (openingCash: number) => void
  /** Without it there is nothing to go back to from here. */
  onCancel?: () => void
}

/** The cash a shift starts with (the desktop's OpeningCashPad): the keys beside the amount on a tablet, under it on a phone. */
export function OpeningCashPad({ userName, busy, error, onConfirm, onCancel }: Props) {
  const { t } = useTranslation('pos')
  const { money, moneyWhole } = useFormatters()
  const { split } = useWindowClass()
  const [digits, setDigits] = useState('')
  const amount = amountOf(digits)
  const { whole, cents } = splitAmount(money(amount))
  const color = digits ? theme.color.primary : withOpacity(theme.color.text, 0.25)
  const actions = (
    <View style={styles.row}>
      {onCancel ? (
        <View style={styles.cell}>
          <Button variant="outline" label={t('common:cancel')} onPress={onCancel} disabled={busy} />
        </View>
      ) : null}
      <View style={styles.cell}>
        <Button icon={Play} label={t('shift.start')} onPress={() => onConfirm(amount)} loading={busy} />
      </View>
    </View>
  )
  return (
    <View style={split ? styles.split : styles.stack}>
      <View style={[styles.stack, split ? styles.half : null]}>
        <View style={styles.head}>
          <View style={styles.icon}>
            <Wallet size={26} color={theme.color.primary} />
          </View>
          <View style={styles.cell}>
            <Text variant="title">{t('shift.openingCash')}</Text>
            {userName ? (
              <Text tone="muted" numberOfLines={1}>
                {userName}
              </Text>
            ) : null}
          </View>
        </View>
        <Text tone="secondary">{t('shift.openingCashHint')}</Text>
        <View style={styles.amount}>
          <Text variant="display" style={[styles.whole, { color }]} numberOfLines={1} adjustsFontSizeToFit accessibilityLiveRegion="polite">
            {whole}
            <Text variant="title" style={{ color }}>
              {cents}
            </Text>
          </Text>
        </View>
        <View style={styles.row}>
          {OPENING_CASH_SHORTCUTS.map((value) => {
            const chosen = amount === value
            return (
              <Pressable
                key={value}
                onPress={() => setDigits(digitsOf(value))}
                disabled={busy}
                accessibilityRole="button"
                accessibilityState={{ selected: chosen }}
                style={[styles.quick, chosen ? styles.quickChosen : null]}
              >
                <Text weight="semibold" tone={chosen ? 'onPrimary' : 'default'} numberOfLines={1} adjustsFontSizeToFit style={styles.number}>
                  {moneyWhole(value)}
                </Text>
              </Pressable>
            )
          })}
        </View>
        {error ? <Alert message={error} /> : null}
        {split ? actions : null}
      </View>
      <View style={split ? styles.half : null}>
        <Keypad onPress={(key) => setDigits((now) => pressAmount(now, key))} disabled={busy} />
      </View>
      {split ? null : actions}
    </View>
  )
}

const styles = StyleSheet.create({
  // The keys on the left, as on the desktop.
  split: { flexDirection: 'row-reverse', gap: theme.space.x3 },
  half: { flex: 1, minWidth: 0 },
  stack: { gap: theme.space.lg },
  head: { flexDirection: 'row', alignItems: 'center', gap: theme.space.md },
  icon: { width: 52, height: 52, borderRadius: theme.radius.hero, alignItems: 'center', justifyContent: 'center', backgroundColor: theme.color.primaryTint },
  cell: { flex: 1, minWidth: 0 },
  row: { flexDirection: 'row', gap: theme.space.md },
  amount: { paddingHorizontal: theme.space.lg, paddingVertical: theme.space.xl, borderRadius: theme.radius.hero, backgroundColor: theme.color.page },
  whole: { fontSize: 48, lineHeight: 58, textAlign: 'center', fontVariant: ['tabular-nums'] },
  quick: {
    flex: 1,
    minHeight: theme.touch.button,
    paddingHorizontal: theme.space.xs,
    alignItems: 'center',
    justifyContent: 'center',
    borderRadius: theme.radius.field,
    borderWidth: theme.borderWidth,
    borderColor: theme.color.border
  },
  quickChosen: { borderColor: theme.color.primary, backgroundColor: theme.color.primary },
  number: { fontVariant: ['tabular-nums'] }
})
