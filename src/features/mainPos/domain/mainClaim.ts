import { z } from 'zod'
import type { AppError } from '../../../shared/api/errors.ts'
import { mainInfoSchema, type MainInfo } from '../schemas.ts'

const targetSchema = z.object({
  businessId: z.string().nullable(),
  locationId: z.string(),
  locationName: z.string(),
  posType: z.enum(['RETAIL', 'RESTAURANT'])
})
/** The location a device is, or wants to be, the main of. */
export type MainTarget = z.infer<typeof targetSchema>
export type PosType = MainTarget['posType']

const claimedSchema = targetSchema.extend({ deviceId: z.string() })
/** A claim the server confirmed, remembered on this device so it can open without internet. */
export type ClaimedMain = z.infer<typeof claimedSchema>

export function parseClaimed(stored: string | null): ClaimedMain | null {
  if (!stored) return null
  try {
    return claimedSchema.safeParse(JSON.parse(stored)).data ?? null
  } catch {
    return null
  }
}

/** The device that is already the main, when that is why the server refused; null for any other failure. */
export function conflictFrom(error: AppError): MainInfo | null {
  if (error.serverMessage !== 'MAIN_ALREADY_ASSIGNED') return null
  const main = (error.data as { main?: unknown } | null)?.main
  return mainInfoSchema.safeParse(main).data ?? { name: '', lastSeenAt: null, appVersion: null, claimedAt: null }
}

const ERROR_KEYS = {
  Unauthorized: 'onlyAdmin',
  INVALID_CREDENTIALS: 'wrongPassword',
  APP_UPDATE_REQUIRED: 'updateRequired',
  LOCATION_NOT_FOUND: 'locationNotFound'
} as const
export type MainErrorKey = 'offline' | 'failed' | 'openShift' | 'unsent' | 'unreadable' | (typeof ERROR_KEYS)[keyof typeof ERROR_KEYS]

/** What to tell the person (mainPos:errors.*). */
export function mainErrorKey(error: AppError): MainErrorKey {
  if (error.isConnectivity) return 'offline'
  return ERROR_KEYS[error.serverMessage as keyof typeof ERROR_KEYS] ?? 'failed'
}

type Account = { role: string; businessId: string | null; business?: { id: string } | null }

export const businessOf = (user: Account | null): string | null => user?.businessId ?? user?.business?.id ?? null

/** The server sends a platform account every business's data: it must never fill a store's device. */
export const isPlatformAccount = (user: Pick<Account, 'role'> | null): boolean => user?.role === 'SUPER_ADMIN'

/** Is there a session that may send this device's data? Never one business's with another's. */
export const maySync = (claimed: ClaimedMain, session: { status: string; user: Account | null }): boolean => session.status === 'signedIn' && !isOtherBusiness(claimed, session.user)

/** Signed in with an account this device must not sync with: another business's, or the platform's. */
export const isOtherBusiness = (claimed: ClaimedMain, user: Account | null): boolean =>
  Boolean(user && (isPlatformAccount(user) || (claimed.businessId !== null && businessOf(user) !== claimed.businessId)))
