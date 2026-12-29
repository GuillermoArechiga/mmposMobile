import { MainPage } from '@/features/mainPos/components/MainPage'
import { PrintersPage } from '@/features/mainPos/pages/DeviceSetupPages'

export default function Route() {
  return (
    <MainPage screen="printers">
      <PrintersPage />
    </MainPage>
  )
}
