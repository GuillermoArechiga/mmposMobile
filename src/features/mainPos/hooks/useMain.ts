import { createContext, useContext } from 'react'
import type { ClaimedMain } from '../domain/mainClaim'

const Context = createContext<ClaimedMain | null>(null)
export const MainProvider = Context.Provider

/** The location this device is the main of, for the pages under /main (MainUnlocked provides it). */
export function useMain(): ClaimedMain {
  const claimed = useContext(Context)
  if (!claimed) throw new Error('Only for the pages of a main POS')
  return claimed
}
