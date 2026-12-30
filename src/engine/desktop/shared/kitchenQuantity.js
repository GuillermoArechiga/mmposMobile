// COPY of mmPosApp/src/shared/kitchenQuantity.js (npm run engine). Do not edit here.
/**
 * How much of a product the kitchen prepares, as it is said out loud: "2×", or for one sold by weight "350 g" and
 * "1.25 kg" (its quantity is stored in kilos, and "0.35×" means nothing to a cook).
 */
export function kitchenQuantity(quantity, soldByWeight) {
  const value = Number(quantity) || 0
  if (!soldByWeight) return `${Number(value.toFixed(2))}×`
  const grams = Math.round(value * 1000)
  return grams < 1000 ? `${grams} g` : `${Number((grams / 1000).toFixed(3))} kg`
}
