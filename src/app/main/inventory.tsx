import { MainPage } from '@/features/mainPos/components/MainPage'
import { MainInventoryPage } from '@/features/mainPos/pages/StockPages'

export default function Route() {
  return (
    <MainPage screen="inventory">
      <MainInventoryPage />
    </MainPage>
  )
}
