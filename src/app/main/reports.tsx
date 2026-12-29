import { MainPage } from '@/features/mainPos/components/MainPage'
import { ReportsPage } from '@/features/report/pages/ReportsPage'

export default function Route() {
  return (
    <MainPage screen="reports">
      <ReportsPage />
    </MainPage>
  )
}
