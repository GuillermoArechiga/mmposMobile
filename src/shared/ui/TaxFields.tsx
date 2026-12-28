import { useTranslation } from 'react-i18next'
import { validTaxPercent, type TaxChoice, type TaxFormValues } from '../format/taxForm'
import { SelectField } from './SelectField'
import { Text } from './Text'
import { TextField } from './TextField'

/** Tax rate and whether product prices include it, for the business or for one location. */
export function TaxFields({ values, onChange, emptyLabel }: { values: TaxFormValues; onChange: (patch: Partial<TaxFormValues>) => void; emptyLabel: string }) {
  const { t } = useTranslation('common')
  return (
    <>
      <TextField
        label={t('taxSetting.rate')}
        placeholder={emptyLabel}
        value={values.taxPercent}
        onChangeText={(taxPercent) => onChange({ taxPercent })}
        keyboardType="decimal-pad"
        error={validTaxPercent(values.taxPercent) ? null : t('taxSetting.invalid')}
      />
      <SelectField<TaxChoice>
        label={t('taxSetting.prices')}
        value={values.pricesIncludeTax}
        options={[
          { value: 'none', label: emptyLabel },
          { value: 'yes', label: t('taxSetting.included') },
          { value: 'no', label: t('taxSetting.added') }
        ]}
        onChange={(pricesIncludeTax) => onChange({ pricesIncludeTax })}
      />
      <Text variant="caption" tone="muted">
        {t('taxSetting.hint')}
      </Text>
    </>
  )
}
