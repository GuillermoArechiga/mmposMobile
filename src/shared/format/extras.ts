/** The extras of a sold line, as the till shows them: "Queso extra +$12.00, NO Cebolla". */
export const extrasText = (extras: readonly { name: string; action?: string | null; price: number }[], money: (n: number) => string): string =>
  extras
    .map((extra) => {
      const name = extra.action === 'NO' ? `NO ${extra.name}` : extra.name
      return extra.price ? `${name} +${money(extra.price)}` : name
    })
    .join(', ')
