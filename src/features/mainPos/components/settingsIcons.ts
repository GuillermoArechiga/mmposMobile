import {
  Building2,
  ChefHat,
  Clock,
  CreditCard,
  Database,
  DownloadCloud,
  KeyRound,
  Link2,
  MapPin,
  Monitor,
  MonitorSmartphone,
  Plug,
  Printer,
  Receipt,
  Users,
  type LucideIcon
} from 'lucide-react-native'
import type { SettingsCard } from '../domain/mainMenu'

/** The staff PINs have no card: administrators set them in Users, as on the desktop. */
export type SettingsPageName = SettingsCard['screen'] | 'pins'

/** The desktop's icons (Settings.jsx). */
export const SETTINGS_ICONS: Record<SettingsPageName, LucideIcon> = {
  users: Users,
  pins: KeyRound,
  device: Monitor,
  pairing: Link2,
  business: Building2,
  locations: MapPin,
  printers: Printer,
  'customer-display': MonitorSmartphone,
  tables: Clock,
  kitchen: ChefHat,
  payments: CreditCard,
  taxes: Receipt,
  updates: DownloadCloud,
  integrations: Plug,
  backups: Database
}
