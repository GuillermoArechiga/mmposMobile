import { MainPage } from '@/features/mainPos/components/MainPage'
import { CustomerDisplayPage } from '@/features/mainPos/pages/DeviceSetupPages'

export default function Route() {
  return (
    <MainPage screen="customer-display">
      <CustomerDisplayPage />
    </MainPage>
  )
}
