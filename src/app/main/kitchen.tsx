import { MainPage } from '@/features/mainPos/components/MainPage'
import { KitchenPage } from '@/features/mainPos/pages/KitchenPage'

export default function Route() {
  return (
    <MainPage screen="kitchen">
      <KitchenPage />
    </MainPage>
  )
}
