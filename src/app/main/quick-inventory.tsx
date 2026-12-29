import { MainPage } from '@/features/mainPos/components/MainPage'
import { QuickInventoryPage } from '@/features/inventory/pages/QuickInventoryPage'

export default function Route() {
  return (
    <MainPage screen="quick-inventory">
      <QuickInventoryPage />
    </MainPage>
  )
}
