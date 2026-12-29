import { MainPage } from '@/features/mainPos/components/MainPage'
import { BusinessSettingsPage } from '@/features/business/pages/BusinessSettingsPage'

export default function Route() {
  return (
    <MainPage screen="business">
      <BusinessSettingsPage />
    </MainPage>
  )
}
