import type { ReactNode } from 'react'
import { useRouter } from 'expo-router'
import { useTranslation } from 'react-i18next'
import { Button } from '@/shared/ui/Button'
import { Screen } from '@/shared/ui/Screen'
import { ScreenHeader } from '@/shared/ui/ScreenHeader'
import { LocationSwitcher } from '@/features/business/components/LocationSwitcher'
import { useBusinessStore } from '@/features/business/store/useBusinessStore'

type Props = {
  title: string
  children: ReactNode
  refreshing?: boolean
  onRefresh?: () => void
  /** Show the location picker in the header (when the business has several). */
  withLocation?: boolean
  /** A section opened from "More": shows a back button to it. */
  back?: boolean
}

/** Every manager tab's shell: header with title + location, pull-to-refresh, tab-bar-aware safe area. */
export function ManagerScreen({ title, children, refreshing, onRefresh, withLocation = true, back = false }: Props) {
  const router = useRouter()
  const { t } = useTranslation()
  const locationName = useBusinessStore((s) => s.locations.find((l) => l.id === s.locationId)?.name ?? null)
  return (
    <Screen
      edges={['top', 'left', 'right']}
      refreshing={refreshing}
      onRefresh={onRefresh}
      header={
        <ScreenHeader
          title={title}
          subtitle={withLocation ? locationName : null}
          right={withLocation ? <LocationSwitcher /> : undefined}
        />
      }
    >
      {back ? (
        <Button variant="ghost" label={`‹ ${t('common:back')}`} onPress={() => router.navigate('/manager/more' as never)} />
      ) : null}
      {children}
    </Screen>
  )
}
