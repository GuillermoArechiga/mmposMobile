import type { ReactNode } from 'react'
import { StyleSheet, View } from 'react-native'
import { theme } from '@/shared/theme/theme'
import { TextField } from '@/shared/ui/TextField'
import type { VariationFormValues } from '../../domain/itemForm'
import { useItemsText } from '../../hooks/useDesktopItems'

type Props = {
  values: VariationFormValues
  set: (key: keyof VariationFormValues, value: string) => void
  errorOf: (key: 'name' | 'price' | 'cost') => string | null
  codeError: (key: 'sku' | 'barcode') => string | null
  /** The cost, beside the price. A variation already saved has its price in there too (CostSection). */
  children: ReactNode
  withPrice?: boolean
}

/** What a variation is: its name, price and cost, SKU and barcode, in the desktop's rows. */
export function VariationFields({ values, set, errorOf, codeError, withPrice = true, children }: Props) {
  const { t } = useItemsText()
  return (
    <>
      <TextField label={`${t('variationName')} *`} placeholder={t('variationPlaceholder')} value={values.name} onChangeText={(v) => set('name', v)} error={errorOf('name')} />
      {withPrice ? (
        <Pair>
          <PriceField value={values.price} onChange={(v) => set('price', v)} error={errorOf('price')} />
          {children}
        </Pair>
      ) : (
        children
      )}
      <Pair>
        <TextField label={t('form.sku')} placeholder="—" value={values.sku} onChangeText={(v) => set('sku', v)} onScan={(code) => set('sku', code)} autoCapitalize="characters" error={codeError('sku')} />
        <TextField label={t('form.barcode')} placeholder="—" value={values.barcode} onChangeText={(v) => set('barcode', v)} onScan={(code) => set('barcode', code)} keyboardType="number-pad" error={codeError('barcode')} />
      </Pair>
    </>
  )
}

export function PriceField({ value, onChange, error }: { value: string; onChange: (value: string) => void; error: string | null }) {
  const { t } = useItemsText()
  return <TextField label={`${t('form.price')} *`} placeholder="0.00" value={value} onChangeText={onChange} keyboardType="decimal-pad" error={error} />
}

function Pair({ children }: { children: [ReactNode, ReactNode] }) {
  return (
    <View style={styles.pair}>
      <View style={styles.half}>{children[0]}</View>
      <View style={styles.half}>{children[1]}</View>
    </View>
  )
}

const styles = StyleSheet.create({
  pair: { flexDirection: 'row', gap: theme.space.md },
  half: { flex: 1, minWidth: 0 }
})
