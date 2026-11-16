import { create } from 'zustand'
import { registerResettableStore } from '../store/resettable.ts'

/** Currency of the signed-in business; set by the auth feature, read by every money display. */
type FormatSettings = { currency: string; setCurrency: (currency: string | null | undefined) => void }

const DEFAULT_CURRENCY = 'USD'

export const useFormatSettings = create<FormatSettings>((set) => ({
  currency: DEFAULT_CURRENCY,
  setCurrency: (currency) => set({ currency: currency || DEFAULT_CURRENCY })
}))

registerResettableStore(() => useFormatSettings.setState({ currency: DEFAULT_CURRENCY }))
