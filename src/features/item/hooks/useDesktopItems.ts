import { createContext, useContext } from 'react'
import { useTranslation } from 'react-i18next'

export type PrinterChoice = { id: string; name: string; station: string | null }

/** What only a main POS knows about products. Its pages are the desktop's; the cloud console's are the web's. */
export type DesktopItems = { restaurant: boolean; printers: readonly PrinterChoice[] }

const Context = createContext<DesktopItems | null>(null)
export const DesktopItemsProvider = Context.Provider

/** Null in the cloud console. */
export const useDesktopItems = (): DesktopItems | null => useContext(Context)

/** The products' texts: on a main POS, the desktop's own words where they differ (`main` in the locale files). */
export function useItemsText() {
  const { t: translate } = useTranslation('items')
  const desktop = useDesktopItems()
  const t = (key: string, options: Record<string, unknown> = {}): string => {
    if (!desktop || key.includes(':')) return translate(key, options)
    const own = [`main.${key}`, key]
    return translate(desktop.restaurant ? own : [`main.${key}Combo`, ...own], options)
  }
  return { t }
}
