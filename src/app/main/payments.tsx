import { MainPage } from '@/features/mainPos/components/MainPage'
import { PaymentsPage } from '@/features/mainPos/pages/PaymentsPage'

export default function Route() {
  return (
    <MainPage screen="payments">
      <PaymentsPage />
    </MainPage>
  )
}
