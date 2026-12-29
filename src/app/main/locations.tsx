import { MainPage } from '@/features/mainPos/components/MainPage'
import { LocationsPage } from '@/features/location/pages/LocationsPage'

export default function Route() {
  return (
    <MainPage screen="locations">
      <LocationsPage />
    </MainPage>
  )
}
