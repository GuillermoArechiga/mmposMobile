import { MainPage } from '@/features/mainPos/components/MainPage'
import { HomePage } from '@/features/mainPos/pages/HomePage'

export default function Route() {
  return (
    <MainPage screen="index">
      <HomePage />
    </MainPage>
  )
}
