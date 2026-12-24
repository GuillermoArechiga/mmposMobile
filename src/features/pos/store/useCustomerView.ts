import { create } from 'zustand'
import { registerResettableStore } from '../../../shared/store/resettable.ts'
import type { Order } from '../schemas.ts'

/** How long "paid / change / thank you" stays up (the desktop's). */
export const PAID_SCREEN_MS = 7000

type Payment = { remaining: number; received: number | null; change: number | null }
type Paid = { total: number; received: number | null; change: number }

type CustomerViewState = {
  order: Order | null
  payment: Payment | null
  paid: Paid | null
  setOrder: (order: Order | null) => void
  setPayment: (payment: Payment | null) => void
  markPaid: (paid: Paid) => void
}

let paidTimer: ReturnType<typeof setTimeout> | null = null

/** What the customer may see of the sale on this screen. Only a main shows it, on a device linked as second display. */
export const useCustomerView = create<CustomerViewState>((set) => ({
  order: null,
  payment: null,
  paid: null,
  setOrder: (order) => set({ order }),
  setPayment: (payment) => set({ payment }),
  markPaid: (paid) => {
    if (paidTimer) clearTimeout(paidTimer)
    set({ paid, payment: null })
    paidTimer = setTimeout(() => set({ paid: null }), PAID_SCREEN_MS)
  }
}))

registerResettableStore(() => useCustomerView.setState({ order: null, payment: null, paid: null }))
