import { MainPage } from '@/features/mainPos/components/MainPage'
import { BackupsPage } from '@/features/mainPos/pages/DeviceSetupPages'

export default function Route() {
  return (
    <MainPage screen="backups">
      <BackupsPage />
    </MainPage>
  )
}
