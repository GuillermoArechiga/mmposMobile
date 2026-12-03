import { Banknote, CreditCard, Home, Landmark, Megaphone, ShieldCheck, Tag, Users, Wifi, Wrench, Zap, type LucideIcon } from 'lucide-react-native'
import { theme } from '@/shared/theme/theme'
import { groupOf } from '../domain/expenseUtils'

const ICONS: Record<string, LucideIcon> = {
  RENT: Home,
  SALARIES: Users,
  UTILITIES: Zap,
  INTERNET_PHONE: Wifi,
  TAXES: Landmark,
  INSURANCE: ShieldCheck,
  MARKETING: Megaphone,
  LOAN: CreditCard,
  MAINTENANCE: Wrench,
  CUSTOM: Tag,
  DRAWER: Banknote
}

/** One fixed icon and colour per category (the colour group is shared by maintenance and custom). */
export function categoryMeta(category: string): { icon: LucideIcon; color: string } {
  const color = theme.color.category[groupOf(category) as keyof typeof theme.color.category] ?? theme.color.category.OTHER
  return { icon: ICONS[category] ?? Tag, color }
}

export const groupColor = (group: string): string => theme.color.category[group as keyof typeof theme.color.category] ?? theme.color.category.OTHER
