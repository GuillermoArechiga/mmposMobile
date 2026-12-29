import { MainPage } from '@/features/mainPos/components/MainPage'
import { ShiftHistoryPage } from '@/features/mainPos/pages/ShiftHistoryPage'

export default function Route() {
  return (
    <MainPage screen="shift-history">
      <ShiftHistoryPage />
    </MainPage>
  )
}
