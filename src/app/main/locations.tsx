import { MainPage } from '@/features/mainPos/components/MainPage'
import { MainLocationsPage } from '@/features/mainPos/pages/MainLocationsPage'

export default function Route() {
  return (
    <MainPage screen="locations">
      <MainLocationsPage />
    </MainPage>
  )
}
