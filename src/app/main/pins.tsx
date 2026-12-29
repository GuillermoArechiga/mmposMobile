import { MainPage } from '@/features/mainPos/components/MainPage'
import { PinsPage } from '@/features/mainPos/pages/DeviceSetupPages'

export default function Route() {
  return (
    <MainPage screen="pins">
      <PinsPage />
    </MainPage>
  )
}
