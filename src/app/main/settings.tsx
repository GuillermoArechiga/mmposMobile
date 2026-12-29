import { MainPage } from '@/features/mainPos/components/MainPage'
import { SettingsPage } from '@/features/mainPos/pages/SettingsPage'

export default function Route() {
  return (
    <MainPage screen="settings">
      <SettingsPage />
    </MainPage>
  )
}
