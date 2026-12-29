import { MapPin } from 'lucide-react-native'
import { CheckRow } from '@/shared/ui/CheckRow'
import { ResponsiveGrid } from '@/shared/ui/ResponsiveGrid'
import { toggleLocation } from '../../domain/itemForm'
import { useItemsText } from '../../hooks/useDesktopItems'
import { FormSection } from './FormSection'

/** The Sucursales card: a checkbox per active location; none checked = sold everywhere. */
export function LocationsSection({ locations, value, onChange }: { locations: { id: string; name: string }[]; value: string[]; onChange: (ids: string[]) => void }) {
  const { t } = useItemsText()
  return (
    <FormSection icon={MapPin} title={t('sectionLocations')} count={value.length} footnote={locations.length > 0 ? t('locationsHint') : t('locationsEmptyHint')}>
      {locations.length > 0 ? (
        <ResponsiveGrid minItem={140} max={3}>
          {locations.map((l) => (
            <CheckRow key={l.id} boxed label={l.name} checked={value.includes(l.id)} onChange={() => onChange(toggleLocation(value, l.id))} />
          ))}
        </ResponsiveGrid>
      ) : null}
    </FormSection>
  )
}
