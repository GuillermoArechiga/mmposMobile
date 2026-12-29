import { MainPage } from '@/features/mainPos/components/MainPage'
import { UpdatesPage } from '@/features/mainPos/pages/DeviceSetupPages'

export default function Route() {
  return (
    <MainPage screen="updates">
      <UpdatesPage />
    </MainPage>
  )
}
