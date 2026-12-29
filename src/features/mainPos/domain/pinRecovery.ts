/** What a locked main offers to who forgot their PIN: only an administrator's account can choose a new one. */
export type PinRecovery = 'login' | 'offline' | 'reset' | 'notAdmin' | 'wait'

export function pinRecoveryFor(status: 'loading' | 'signedOut' | 'signedIn' | 'unreachable', role: string | null | undefined): PinRecovery {
  if (status === 'signedOut') return 'login'
  if (status === 'unreachable') return 'offline'
  if (status === 'loading') return 'wait'
  return role === 'ADMIN' ? 'reset' : 'notAdmin'
}
