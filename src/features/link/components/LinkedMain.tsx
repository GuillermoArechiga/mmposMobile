import type { ReactNode } from 'react'
import { Store, UtensilsCrossed } from 'lucide-react-native'
import { useTranslation } from 'react-i18next'
import { useLinkStore } from '@/shared/lan/linkStore'
import { IconTile } from '@/shared/ui/IconTile'
import { StatusCard } from '@/shared/ui/StatusCard'
import { businessKindOf } from '@/features/setup/domain/modes'

/** Which main this phone is linked to, whether it is a restaurant or a store, and whether it answers now. */
export function LinkedMain({ right }: { right?: ReactNode }) {
  const { t } = useTranslation('link')
  const mainName = useLinkStore((s) => s.mainName)
  const reachable = useLinkStore((s) => s.reachable)
  const kind = businessKindOf(useLinkStore((s) => s.posType))
  return (
    <StatusCard
      left={<IconTile icon={kind === 'restaurant' ? UtensilsCrossed : Store} tone="primary" />}
      title={t('linkedTo', { main: mainName ?? 'mmPOS' })}
      status={[kind && t(kind === 'restaurant' ? 'posTypeRestaurant' : 'posTypeRetail'), t(reachable === null ? 'checking' : reachable ? 'connected' : 'notAnswering')].filter(Boolean).join(' · ')}
      tone={reachable === null ? 'neutral' : reachable ? 'success' : 'warning'}
      right={right}
    />
  )
}
