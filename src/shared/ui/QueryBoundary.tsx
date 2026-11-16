import type { ReactNode } from 'react'
import { View } from 'react-native'
import { useTranslation } from 'react-i18next'
import { useFormatters } from '../hooks/useFormatters.ts'
import { isOfflineCopy, type QueryState } from '../query/queryState.ts'
import { EmptyState, ErrorState, LoadingState } from './StateViews'
import { OfflineBanner } from './OfflineBanner'

type Props<T> = {
  state: QueryState<T>
  onRetry: () => void
  /** Rendered with the data once there is any (fresh or cached). */
  children: (data: T) => ReactNode
  isEmpty?: (data: T) => boolean
  emptyMessage?: string
}

/**
 * The one place that decides what a live query looks like: loading, error
 * (nothing to show), empty, or content — with an "as of hh:mm" banner when we
 * are showing the last answer because the main device can't be reached.
 */
export function QueryBoundary<T>({ state, onRetry, children, isEmpty, emptyMessage }: Props<T>) {
  const { t } = useTranslation()
  const format = useFormatters()

  if (state.data === null) {
    if (state.status === 'error' && state.error) return <ErrorState error={state.error} onRetry={onRetry} />
    return <LoadingState />
  }

  const empty = isEmpty?.(state.data) ?? false
  return (
    <View style={{ gap: 16 }}>
      {isOfflineCopy(state) ? (
        <OfflineBanner message={t('offlineBanner', { time: format.time(state.savedAt) })} />
      ) : null}
      {empty ? <EmptyState message={emptyMessage ?? t('none')} /> : children(state.data)}
    </View>
  )
}
