import { MainPage } from '@/features/mainPos/components/MainPage'
import { ReceivePage } from '@/features/mainPos/pages/StockPages'

export default function Route() {
  return (
    <MainPage screen="receive">
      <ReceivePage />
    </MainPage>
  )
}
