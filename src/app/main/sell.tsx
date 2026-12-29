import { MainPage } from '@/features/mainPos/components/MainPage'
import { SellPage } from '@/features/mainPos/pages/SellPage'

export default function Route() {
  return (
    <MainPage screen="sell">
      <SellPage />
    </MainPage>
  )
}
