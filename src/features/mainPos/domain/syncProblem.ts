/** Why the last sync did not finish; the words are mainPos:problems.*. Selling goes on in every case. */
export type SyncProblem = 'offline' | 'signIn' | 'subscription' | 'update' | 'partial'

const BY_REASON: Record<string, SyncProblem> = {
  SYNC_SERVER_UNAVAILABLE: 'offline',
  SESSION_EXPIRED: 'signIn',
  NO_TOKEN: 'signIn',
  SUBSCRIPTION_REQUIRED: 'subscription',
  APP_UPDATE_REQUIRED: 'update'
}

export const syncProblem = (err: unknown): SyncProblem => BY_REASON[err instanceof Error ? err.message : ''] ?? 'partial'
