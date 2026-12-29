import { MainPage } from '@/features/mainPos/components/MainPage'
import { DevicePage } from '@/features/mainPos/pages/DevicePage'

export default function Route() {
  return (
    <MainPage screen="device">
      <DevicePage />
    </MainPage>
  )
}
