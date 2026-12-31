/** The name the business gave each method or, while it has the stock one, `nameOf(code)` in the language on screen. */
export function withPaymentLabels<T extends { code: string; label?: string | null }>(methods: readonly T[], nameOf: (code: string) => string): (T & { label: string })[]
