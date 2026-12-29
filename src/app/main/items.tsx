import { MainPage } from '@/features/mainPos/components/MainPage'
import { MainItemsPage } from '@/features/mainPos/pages/MainItemsPage'

export default function Route() {
  return (
    <MainPage screen="items">
      <MainItemsPage />
    </MainPage>
  )
}
