import { MainPage } from '@/features/mainPos/components/MainPage'
import { PrintersPage } from '@/features/mainPos/pages/PrintersPage'

export default function Route() {
  return (
    <MainPage screen="printers">
      <PrintersPage />
    </MainPage>
  )
}
