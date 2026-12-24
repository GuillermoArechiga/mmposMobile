import { z } from 'zod'
import { optStr, str } from '../../shared/api/schema.ts'

/** What the server says about the device that is a location's main (backend publicMainInfo). */
export const mainInfoSchema = z.object({ name: str, lastSeenAt: optStr, appVersion: optStr, claimedAt: optStr })
export type MainInfo = z.infer<typeof mainInfoSchema>

export const mainStatusSchema = z.object({ isMain: z.boolean(), main: mainInfoSchema.nullish() })
export const mainClaimSchema = z.object({ isMain: z.literal(true), deviceId: z.string(), locationId: z.string() })
export const mainReleaseSchema = z.object({ released: z.boolean() })
