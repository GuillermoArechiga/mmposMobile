import { MainPage } from '@/features/mainPos/components/MainPage'
import { PairingPage } from '@/features/mainPos/pages/DeviceSetupPages'

export default function Route() {
  return (
    <MainPage screen="pairing">
      <PairingPage />
    </MainPage>
  )
}
