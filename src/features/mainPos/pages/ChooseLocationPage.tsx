import { useEffect, useState } from 'react'
import { useTranslation } from 'react-i18next'
import { Store, UtensilsCrossed } from 'lucide-react-native'
import { Alert } from '@/shared/ui/Alert'
import { Button } from '@/shared/ui/Button'
import { SegmentedControl } from '@/shared/ui/SegmentedControl'
import { SelectField } from '@/shared/ui/SelectField'
import { EmptyState, LoadingState } from '@/shared/ui/StateViews'
import { Text } from '@/shared/ui/Text'
import { TextLink } from '@/shared/ui/TextLink'
import { AuthShell } from '@/features/auth/components/AuthShell'
import { useAuthStore } from '@/features/auth/store/useAuthStore'
import { effectiveLocationId, pickableLocations } from '@/features/location/domain/pickerFilter'
import { useLocationStore } from '@/features/location/store/useLocationStore'
import { useChangeMode } from '@/features/setup/hooks/useChangeMode'
import { businessOf, type PosType } from '../domain/mainClaim'
import { useMainPosStore } from '../store/useMainPosStore'

/** Which location this device will be the main POS of, and which kind of POS it shows. */
export function ChooseLocationPage() {
  const { t } = useTranslation('mainPos')
  const { locations, loaded, error: loadError, fetchLocations } = useLocationStore()
  const { claim, busy, error, clearError } = useMainPosStore()
  const businessId = useAuthStore((s) => businessOf(s.user))
  const changeMode = useChangeMode()
  const [chosenId, setChosenId] = useState<string | null>(null)
  const [posType, setPosType] = useState<PosType>('RETAIL')

  useEffect(() => {
    void fetchLocations()
  }, [fetchLocations])

  const active = pickableLocations(locations, null, '')
  const locationId = effectiveLocationId(active, chosenId)
  const location = active.find((l) => l.id === locationId)

  function body() {
    if (!loaded && loadError) {
      return (
        <>
          <Alert message={t(loadError.isConnectivity ? 'errors.offline' : 'loadFailed')} />
          <Button label={t('common:retry')} onPress={() => void fetchLocations({ force: true })} />
        </>
      )
    }
    if (!loaded) return <LoadingState />
    if (active.length === 0) return <EmptyState message={t('noLocations')} />
    return (
      <>
        <SelectField
          label={t('common:location')}
          value={locationId}
          options={active.map((l) => ({ value: l.id, label: l.name }))}
          onChange={(id) => {
            clearError()
            setChosenId(id)
          }}
        />
        <Text variant="label">{t('kind')}</Text>
        <SegmentedControl
          options={[
            { value: 'RETAIL', label: t('kindRetail'), icon: Store },
            { value: 'RESTAURANT', label: t('kindRestaurant'), icon: UtensilsCrossed }
          ]}
          value={posType}
          onChange={setPosType}
        />
        {error ? <Alert message={t(`errors.${error}`)} /> : null}
        <Button
          label={t('useAsMain')}
          disabled={!location}
          loading={busy}
          onPress={() => {
            if (location) void claim({ businessId: location.businessId ?? businessId, locationId: location.id, locationName: location.name, posType })
          }}
        />
      </>
    )
  }

  return (
    <AuthShell title={t('chooseTitle')} subtitle={t('chooseBody')} below={<TextLink label={t('nav:changeMode')} onPress={() => void changeMode()} />}>
      {body()}
    </AuthShell>
  )
}
