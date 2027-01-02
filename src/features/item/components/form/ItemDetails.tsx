import type { ReactNode } from 'react'
import { StyleSheet, View } from 'react-native'
import { Layers, Package, Shapes } from 'lucide-react-native'
import { useWindowClass } from '@/shared/layout/useWindowClass'
import { theme } from '@/shared/theme/theme'
import { CheckRow } from '@/shared/ui/CheckRow'
import { ResponsiveGrid } from '@/shared/ui/ResponsiveGrid'
import { SegmentedControl } from '@/shared/ui/SegmentedControl'
import { SelectField } from '@/shared/ui/SelectField'
import { Text } from '@/shared/ui/Text'
import { TextField } from '@/shared/ui/TextField'
import type { ItemFormErrors, ItemFormValues, ProductType } from '../../domain/itemForm'
import { useDesktopItems, useItemsText } from '../../hooks/useDesktopItems'
import type { PhotoUpload } from '../../hooks/usePhotoUpload'
import { FormSection } from './FormSection'
import { PhotoField } from './PhotoField'

const FIELD_WIDTH = 240

/** Simple or with variations. `locked`: there are variations added that switching would lose. */
export function ProductTypeField({ variation, locked, onChange }: { variation: boolean; locked: boolean; onChange: (type: ProductType) => void }) {
  const { t } = useItemsText()
  const { isCompact } = useWindowClass()
  return (
    <View style={isCompact ? styles.type : styles.typeWide}>
      <View style={isCompact ? null : styles.flex}>
        <View style={styles.typeTitle}>
          <Shapes size={16} color={theme.color.textMuted} />
          <Text weight="medium">{t('productType')}</Text>
        </View>
        <Text variant="caption" tone="muted">
          {locked ? t('removeVariationsToSwitch') : variation ? t('hasVariationsHint') : t('singleProductHint')}
        </Text>
      </View>
      <View style={isCompact ? null : styles.typeChoice}>
        <SegmentedControl
          options={[
            { value: 'SINGLE', label: t('singleProduct'), icon: Package },
            { value: 'VARIATION', label: t('hasVariations'), icon: Layers }
          ]}
          value={variation ? 'VARIATION' : 'SINGLE'}
          onChange={onChange}
        />
      </View>
    </View>
  )
}

export type DetailsProps = {
  values: ItemFormValues
  variation: boolean
  set: <K extends keyof ItemFormValues>(key: K, value: ItemFormValues[K]) => void
  onFlag: (key: 'variablePrice' | 'soldByWeight', on: boolean) => void
  errorOf: (key: keyof ItemFormErrors) => string | null
  codeError: (key: 'sku' | 'barcode') => string | null
  photo: PhotoUpload
  photoHint: string | null
  busy: boolean
  category: ReactNode
  /** Above the fields: the product's type when editing. */
  children?: ReactNode
}

/** The desktop's Detalles card, in its two columns when they fit. */
export function ItemDetails({ values, variation, set, onFlag, errorOf, codeError, photo, photoHint, busy, category, children }: DetailsProps) {
  const { t } = useItemsText()
  const printers = useDesktopItems()?.printers ?? []
  return (
    <FormSection icon={Package} title={t('sectionDetails')}>
      {children}
      <ResponsiveGrid minItem={FIELD_WIDTH} max={variation ? 1 : 2} gap={theme.space.lg}>
        <TextField label={`${t('form.productName')} *`} value={values.name} onChangeText={(v) => set('name', v)} error={errorOf('name')} />
        {variation ? null : (
          <View>
            <TextField
              label={`${values.soldByWeight ? t('form.pricePerKg') : t('form.price')}${values.variablePrice ? '' : ' *'}`}
              value={values.price}
              onChangeText={(v) => set('price', v)}
              keyboardType="decimal-pad"
              editable={!values.variablePrice}
              error={values.variablePrice ? null : errorOf('price')}
            />
            <CheckRow label={t('form.variablePrice')} checked={values.variablePrice} onChange={(on) => onFlag('variablePrice', on)} />
            <CheckRow label={t('form.soldByWeight')} checked={values.soldByWeight} onChange={(on) => onFlag('soldByWeight', on)} />
          </View>
        )}
      </ResponsiveGrid>
      {variation ? null : (
        <View style={styles.codes}>
          <ResponsiveGrid minItem={FIELD_WIDTH} max={2} gap={theme.space.lg}>
            <TextField label={t('form.sku')} placeholder="—" value={values.sku} onChangeText={(v) => set('sku', v)} onScan={(code) => set('sku', code)} autoCapitalize="characters" error={codeError('sku')} />
            <TextField label={t('form.barcode')} placeholder="—" value={values.barcode} onChangeText={(v) => set('barcode', v)} onScan={(code) => set('barcode', code)} keyboardType="number-pad" error={codeError('barcode')} />
          </ResponsiveGrid>
          <Text variant="caption" tone="muted">
            {t('itemCodeHint')}
          </Text>
        </View>
      )}
      <ResponsiveGrid minItem={FIELD_WIDTH} max={2} gap={theme.space.lg}>
        {category}
        <View style={styles.codes}>
          <SelectField
            label={t('printTo')}
            placeholder={t('noPrinter')}
            value={values.printerId ?? ''}
            options={[{ value: '', label: t('noPrinter') }, ...printers.map((printer) => ({ value: printer.id, label: [printer.name, printer.station].filter(Boolean).join(' · ') }))]}
            onChange={(id) => set('printerId', id || null)}
          />
          <Text variant="caption" tone="muted">
            {t('printToHint')}
          </Text>
        </View>
      </ResponsiveGrid>
      <PhotoField photo={photo} hint={photoHint} disabled={busy} />
    </FormSection>
  )
}

const styles = StyleSheet.create({
  flex: { flex: 1, minWidth: 0 },
  type: { gap: theme.space.md },
  typeWide: { flexDirection: 'row', alignItems: 'center', gap: theme.space.xl },
  typeTitle: { flexDirection: 'row', alignItems: 'center', gap: theme.space.sm },
  typeChoice: { width: 340 },
  codes: { gap: theme.space.sm }
})
