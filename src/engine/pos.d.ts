/** Types for pos.js. What a call answers is checked by whoever makes it (features/pos/schemas.ts). */
export const STAFF_SESSION_IDLE_MS: number
export const PIN_MAX_FAILURES: number
export const PIN_LOCKOUT_MS: number
export function endStaffSession(): void
export function keepStaffSession(): void
export const DEFAULT_PIN: string
/** Only after the server accepted that administrator's password. */
export function resetForgottenPin(userId: string, pin: string): Promise<void>
export function callPos(channel: string, args?: unknown[]): Promise<unknown>
export function posState(): unknown
/** One query of the admin pages, for an unlocked administrator (admin.js). */
export function askAdmin(operation: string, variables: Record<string, unknown>): Promise<unknown>
export function hasOpenShift(locationId: string): boolean
export function onPosChange(listener: () => void): () => void
/** The printers with something that did not print; empty once it is printed or forgotten. */
export function printProblems(): ('receipt' | 'kitchen')[]
export function onPrintProblems(listener: () => void): () => void
export function retryPrints(): Promise<void>
export function forgetPrintProblems(): void
