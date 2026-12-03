import { stockAmount } from '../domain/stock'

/** "12", "250 g" or "1.5 kg": a stock quantity with its unit, numbers in the app's language. */
export function stockText(number: (value: number, maxDecimals?: number) => string, quantity: number, weight: boolean): string {
  const { amount, unit } = stockAmount(quantity, weight)
  return unit ? `${number(amount, 3)} ${unit}` : number(amount, 3)
}
