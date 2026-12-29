import { MainPage } from '@/features/mainPos/components/MainPage'
import { TablesPage } from '@/features/mainPos/pages/TablesPage'

export default function Route() {
  return (
    <MainPage screen="tables">
      <TablesPage />
    </MainPage>
  )
}
