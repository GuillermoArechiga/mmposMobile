import { Package } from 'lucide-react-native'
import { SegmentedControl } from '@/shared/ui/SegmentedControl'
import { SwitchRow } from '@/shared/ui/SwitchRow'
import { Text } from '@/shared/ui/Text'
import { TextField } from '@/shared/ui/TextField'
import type { ProductType } from '../../domain/itemForm'
import { useItemsText } from '../../hooks/useDesktopItems'
import { FormSection } from './FormSection'
import type { DetailsProps } from './ItemDetails'
import { PhotoField } from './PhotoField'

type Props = Omit<DetailsProps, 'photoHint' | 'children'> & {
  /** There are variations added that switching would lose. */
  locked: boolean
  onType: (type: ProductType) => void
}

/** The product's details as the web lays them out: one column, with its type on top. ItemDetails is the desktop's. */
export function CloudDetails({ values, variation, locked, set, onFlag, onType, errorOf, codeError, photo, busy, category }: Props) {
  const { t } = useItemsText()
  return (
    <FormSection icon={Package} title={t('sectionDetails')}>
      <SegmentedControl
        options={[
          { value: 'SINGLE', label: t('singleProduct') },
          { value: 'VARIATION', label: t('hasVariations') }
        ]}
        value={variation ? 'VARIATION' : 'SINGLE'}
        onChange={onType}
      />
      <Text variant="caption" tone="muted">
        {locked ? t('removeVariationsToSwitch') : variation ? t('hasVariationsHint') : t('singleProductHint')}
      </Text>
      <PhotoField photo={photo} disabled={busy} />
      <TextField label={t('form.productName')} value={values.name} onChangeText={(v) => set('name', v)} error={errorOf('name')} />
      {variation ? (
        <Text variant="caption" tone="muted">
          {t('priceSetPerVariationHint')}
        </Text>
      ) : (
        <>
          {!values.variablePrice ? <TextField label={values.soldByWeight ? t('form.pricePerKg') : t('form.price')} value={values.price} onChangeText={(v) => set('price', v)} keyboardType="decimal-pad" error={errorOf('price')} /> : null}
          <SwitchRow label={t('form.variablePrice')} value={values.variablePrice} onChange={(on) => onFlag('variablePrice', on)} />
          <SwitchRow label={t('form.soldByWeight')} value={values.soldByWeight} onChange={(on) => onFlag('soldByWeight', on)} />
          <TextField label={t('form.sku')} value={values.sku} onChangeText={(v) => set('sku', v)} onScan={(code) => set('sku', code)} autoCapitalize="characters" error={codeError('sku')} />
          <TextField label={t('form.barcode')} value={values.barcode} onChangeText={(v) => set('barcode', v)} onScan={(code) => set('barcode', code)} keyboardType="number-pad" hint={t('itemCodeHint')} error={codeError('barcode')} />
        </>
      )}
      {category}
    </FormSection>
  )
}
