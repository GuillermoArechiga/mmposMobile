import type { ReactNode } from 'react'
import { View } from 'react-native'
import { useTranslation } from 'react-i18next'
import { useFormatters } from '../hooks/useFormatters.ts'
import { isOfflineCopy, type QueryState } from '../query/queryState.ts'
import { EmptyState, ErrorState } from './StateViews'
import { ListSkeleton } from './Skeleton'
import { theme } from '../theme/theme'
import { OfflineBanner } from './OfflineBanner'

type Props<T> = {
  state: QueryState<T>
  onRetry: () => void
  /** Rendered with the data once there is any (fresh or cached). */
  children: (data: T) => ReactNode
  isEmpty?: (data: T) => boolean
  emptyMessage?: string
  /** Placeholder in the shape of the content while it loads (defaults to list rows; never a spinner). */
  skeleton?: ReactNode
}

/**
 * The one place that decides what a live query looks like: loading, error
 * (nothing to show), empty, or content — with an "as of hh:mm" banner when we
 * are showing the last answer because the main device can't be reached.
 */
export function QueryBoundary<T>({ state, onRetry, children, isEmpty, emptyMessage, skeleton }: Props<T>) {
  const { t } = useTranslation()
  const format = useFormatters()

  if (state.data === null) {
    if (state.status === 'error' && state.error) return <ErrorState error={state.error} onRetry={onRetry} />
    return <>{skeleton ?? <ListSkeleton label={t('loading')} />}</>
  }

  const empty = isEmpty?.(state.data) ?? false
  return (
    <View style={{ gap: theme.space.lg }}>
      {isOfflineCopy(state) ? (
        <OfflineBanner message={t('offlineBanner', { time: format.time(state.savedAt) })} />
      ) : null}
      {empty ? <EmptyState message={emptyMessage ?? t('none')} /> : children(state.data)}
    </View>
  )
}
