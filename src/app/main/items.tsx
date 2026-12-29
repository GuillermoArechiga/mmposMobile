import { MainPage } from '@/features/mainPos/components/MainPage'
import { ItemsPage } from '@/features/item/pages/ItemsPage'

export default function Route() {
  return (
    <MainPage screen="items">
      <ItemsPage />
    </MainPage>
  )
}
