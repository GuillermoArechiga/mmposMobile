import { Redirect } from 'expo-router'
import { FEATURES } from '@/shared/config/features'
import { MainPage } from '@/features/mainPos/components/MainPage'
import { IntegrationsPage } from '@/features/integration/pages/IntegrationsPage'

export default function Route() {
  return <MainPage screen="integrations">{FEATURES.integrations ? <IntegrationsPage /> : <Redirect href="/main/settings" />}</MainPage>
}
