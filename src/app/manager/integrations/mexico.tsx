import { Redirect } from 'expo-router'
import { FEATURES } from '@/shared/config/features'
import { MexicoIntegrationsPage } from '@/features/integration/pages/MexicoIntegrationsPage'

export default function Route() {
  return FEATURES.integrations ? <MexicoIntegrationsPage /> : <Redirect href="/manager" />
}
