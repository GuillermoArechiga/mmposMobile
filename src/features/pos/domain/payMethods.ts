import { withPaymentLabels } from '../../../engine/paymentLabels.js'

export type PayMethod = { code: string; label: string }

/** The methods offered when charging: the ones that are on, by the name the business gave them. */
export const methodsToCharge = (methods: readonly { code: string; label?: string | null; isEnabled: boolean }[], nameOf: (code: string) => string): PayMethod[] =>
  withPaymentLabels(
    methods.filter((method) => method.isEnabled),
    nameOf
  ).map(({ code, label }) => ({ code, label }))
