import { MainPage } from '@/features/mainPos/components/MainPage'
import { TaxesPage } from '@/features/mainPos/pages/TaxesPage'

export default function Route() {
  return (
    <MainPage screen="taxes">
      <TaxesPage />
    </MainPage>
  )
}
