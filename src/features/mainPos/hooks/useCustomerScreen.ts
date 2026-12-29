import { useEffect } from 'react'
import { lineTotal } from '@/features/pos/domain/orderRules'
import { useCustomerView } from '@/features/pos/store/useCustomerView'
import { mainEngine } from '../services/mainEngine'

type Shop = { businessName: string | null; currency: string; locale: string }
const NOTHING = { order: null, payment: null, paid: null }

/** Keeps the devices linked as second display showing the sale on this main's screen. */
export function useCustomerScreen({ businessName, currency, locale }: Shop) {
  useEffect(() => {
    let last = ''
    const show = ({ order, payment, paid }: Pick<ReturnType<typeof useCustomerView.getState>, 'order' | 'payment' | 'paid'>) => {
      // Each line with what its extras add, as on this screen.
      const priced = order && { ...order, items: order.items.map((line) => ({ ...line, total: lineTotal(line) })) }
      const view = { order: priced, payment, paid, businessName, currency, locale }
      const text = JSON.stringify(view)
      if (text === last) return
      last = text
      mainEngine.hosting.showToCustomer(view)
    }
    show(useCustomerView.getState())
    const stop = useCustomerView.subscribe(show)
    return () => {
      stop()
      show(NOTHING)
    }
  }, [businessName, currency, locale])
}
