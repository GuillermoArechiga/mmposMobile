import { LocationsPage } from '@/features/location/pages/LocationsPage'
import { MainLocationForm } from '../components/MainLocationForm'
import { useMain } from '../hooks/useMain'

/** The desktop's Settings → Locations. This device's own cannot be changed from here: that is logging out of the main. */
export function MainLocationsPage() {
  const { locationId } = useMain()
  return <LocationsPage ownLocationId={locationId} form={(props) => <MainLocationForm {...props} />} />
}
