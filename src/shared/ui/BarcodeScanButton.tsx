import { useState, type ReactNode } from 'react'
import { Pressable, StyleSheet } from 'react-native'
import { useTranslation } from 'react-i18next'
import { ScanBarcode } from 'lucide-react-native'
import { theme } from '../theme/theme'
import { BarcodeScanner } from './BarcodeScanner'

/**
 * The scanner and what opens it, for any trigger (a button, a card): `start()` opens the camera, one scanned code
 * closes it and goes to `onScan`. Render `scanner` once, anywhere in the tree.
 */
export function useBarcodeScan(onScan: (code: string) => void): { start: () => void; scanner: ReactNode } {
  const [open, setOpen] = useState(false)
  const scanner = (
    <BarcodeScanner
      visible={open}
      onClose={() => setOpen(false)}
      onScan={(code) => {
        setOpen(false)
        onScan(code)
      }}
    />
  )
  return { start: () => setOpen(true), scanner }
}

/**
 * A camera button for barcode fields and product searches. `inline` sits inside a text field (TextField's `onScan`);
 * `square` stands beside one, the size of a field.
 */
export function BarcodeScanButton({ onScan, variant = 'square' }: { onScan: (code: string) => void; variant?: 'inline' | 'square' }) {
  const { t } = useTranslation()
  const { start, scanner } = useBarcodeScan(onScan)
  const inline = variant === 'inline'
  return (
    <>
      <Pressable
        onPress={start}
        hitSlop={inline ? 8 : 0}
        accessibilityRole="button"
        accessibilityLabel={t('inventory:scanTitle')}
        style={({ pressed }) => [inline ? styles.inline : styles.square, pressed ? styles.pressed : null]}
      >
        <ScanBarcode size={inline ? 17 : 20} color={theme.color.primary} />
      </Pressable>
      {scanner}
    </>
  )
}

const styles = StyleSheet.create({
  inline: { width: 30, height: 30, marginRight: -4, borderRadius: theme.radius.selector, alignItems: 'center', justifyContent: 'center', backgroundColor: theme.color.primaryTint },
  square: { width: 46, height: 46, alignItems: 'center', justifyContent: 'center', borderRadius: theme.radius.field, borderWidth: theme.borderWidth, borderColor: theme.color.border, backgroundColor: theme.color.surface },
  pressed: { backgroundColor: theme.color.primaryTint, borderColor: theme.color.primary }
})
