import { Redirect } from 'expo-router'
import { FEATURES } from '@/shared/config/features'
import { IntegrationsPage } from '@/features/integration/pages/IntegrationsPage'

export default function Route() {
  return FEATURES.integrations ? <IntegrationsPage /> : <Redirect href="/manager" />
}
