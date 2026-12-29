import { useLiveQuery } from '@/shared/hooks/useLiveQuery'
import { queryKey } from '@/shared/query/queryState'
import { QueryBoundary } from '@/shared/ui/QueryBoundary'
import { ListSkeleton } from '@/shared/ui/Skeleton'
import { useTranslation } from 'react-i18next'
import { usePosSession } from '@/features/pos/store/usePosSession'
import { AppScreen } from '@/features/shell/components/AppScreen'
import { ShiftBody } from '../components/ShiftBody'
import type { ShiftSummary } from '../schemas'
import { mainShiftService } from '../services/mainShiftService'

/** The till's shift, open or not. Its own card says whose it is, in place of the page's title. */
export function ShiftPage() {
  const { t } = useTranslation('mainAdmin')
  const liveTick = usePosSession((s) => s.liveTick)
  const summary = useLiveQuery<ShiftSummary>({ cacheKey: queryKey('main', 'shiftSummary', { liveTick }), fetcher: mainShiftService.summary })
  return (
    <AppScreen onRefresh={() => summary.refetch()}>
      <QueryBoundary state={summary} onRetry={() => void summary.refetch()} skeleton={<ListSkeleton rows={5} label={t('menu.shifts')} />}>
        {(data) => <ShiftBody data={data} onChanged={() => summary.refetch()} />}
      </QueryBoundary>
    </AppScreen>
  )
}
