import Constants from 'expo-constants'
import { API_URL } from '../config/env.ts'
import { sessionEvents } from '../session/sessionEvents.ts'
import { tokenStore } from '../session/tokenStore.ts'
import { refreshAccessToken } from './gql.ts'
import { createRestClient } from './restClient.ts'

/** The app's authenticated connection to the cloud's REST endpoints (main POS and product photos). */
export const rest = createRestClient({
  baseUrl: API_URL,
  appVersion: Constants.expoConfig?.version ?? '0.0.0',
  getAccessToken: () => tokenStore.getAccess(),
  refresh: refreshAccessToken,
  onSessionExpired: () => sessionEvents.emitExpired()
})
