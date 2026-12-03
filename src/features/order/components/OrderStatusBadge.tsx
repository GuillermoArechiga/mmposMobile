import { useTranslation } from 'react-i18next'
import { Badge } from '@/shared/ui/Badge'
import { statusTone } from '../domain/orderStatus'

/** An order's status in words (translated), coloured by meaning. Unknown statuses show their raw code. */
export function OrderStatusBadge({ status }: { status: string }) {
  const { t } = useTranslation('orders')
  return <Badge label={t(`status.${status}`, { defaultValue: status })} tone={statusTone(status)} />
}
