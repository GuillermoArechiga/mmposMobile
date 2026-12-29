import { MainPage } from '@/features/mainPos/components/MainPage'
import { InventoryPage } from '@/features/inventory/pages/InventoryPage'

export default function Route() {
  return (
    <MainPage screen="inventory">
      <InventoryPage />
    </MainPage>
  )
}
