import { Banknote, CreditCard, Ellipsis, Globe, Layers, Wallet, type LucideIcon } from 'lucide-react-native'
import { theme } from './theme'

/** The same icon and colour for a way of paying when charging and in the shift (the desktop's paymentTileStyle). */
const STYLE: Record<string, { icon: LucideIcon; color: string }> = {
  CASH: { icon: Banknote, color: theme.color.success },
  CARD: { icon: CreditCard, color: theme.color.primary },
  OTHERS: { icon: Layers, color: theme.color.info },
  WALLET: { icon: Wallet, color: theme.color.secondary },
  ONLINE: { icon: Globe, color: theme.color.accent }
}
export const paymentTileStyle = (code: string) => STYLE[code] ?? { icon: Ellipsis, color: theme.color.textMuted }
