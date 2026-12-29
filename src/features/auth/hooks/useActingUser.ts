import { isAnsweredHere } from '@/shared/lan/rpc'
import { useStaffSession } from '@/shared/lan/staffSession'
import { useAuthStore } from '../store/useAuthStore'

/** Who is using the admin pages: whoever unlocked a main POS with their PIN, or the account signed in to the console. */
export function useActingUser(): { id: string; role: string } | null {
  const staff = useStaffSession((s) => s.user)
  const account = useAuthStore((s) => s.user)
  return isAnsweredHere() ? staff : account
}

/** A main POS holds one business and works signed out too: there it needs no id. */
const OWN_BUSINESS = 'own'

export function useActingBusinessId(): string | null {
  const accountBusinessId = useAuthStore((s) => s.user?.business?.id ?? s.user?.businessId ?? null)
  return isAnsweredHere() ? OWN_BUSINESS : accountBusinessId
}
