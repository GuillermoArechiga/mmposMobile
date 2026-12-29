import { MainPage } from '@/features/mainPos/components/MainPage'
import { ShiftPage } from '@/features/mainPos/pages/ShiftPage'

export default function Route() {
  return (
    <MainPage screen="shift">
      <ShiftPage />
    </MainPage>
  )
}
