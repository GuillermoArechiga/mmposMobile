/** The tax fields of the business and location forms. Empty / 'none' = not set, as on the web. */
export type TaxChoice = 'none' | 'yes' | 'no'
export type TaxFormValues = { taxPercent: string; pricesIncludeTax: TaxChoice }

export const emptyTaxForm = (): TaxFormValues => ({ taxPercent: '', pricesIncludeTax: 'none' })

export const taxFormFrom = (row: { taxRate?: number | null; pricesIncludeTax?: boolean | null }): TaxFormValues => ({
  taxPercent: row.taxRate == null ? '' : String(Number((row.taxRate * 100).toFixed(4))),
  pricesIncludeTax: row.pricesIncludeTax == null ? 'none' : row.pricesIncludeTax ? 'yes' : 'no'
})

const percent = (text: string): number => Number(text.trim().replace(',', '.'))

export const validTaxPercent = (text: string): boolean => text.trim() === '' || (percent(text) >= 0 && percent(text) <= 100)

export const taxInput = (values: TaxFormValues) => ({
  taxRate: values.taxPercent.trim() === '' ? null : percent(values.taxPercent) / 100,
  pricesIncludeTax: values.pricesIncludeTax === 'none' ? null : values.pricesIncludeTax === 'yes'
})
