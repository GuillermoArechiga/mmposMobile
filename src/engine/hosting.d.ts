/** Types for hosting.js. */
export type LinkedDevice = { deviceId: string; deviceName: string; role: string; pairedAt: number | null; lastSeenAt: string | null; connected: boolean }
export type CustomerView = {
  order: { items: unknown[]; subtotal: number; discount: number; tax: number; total: number } | null
  payment: { remaining: number; received: number | null; change: number | null } | null
  paid: { total: number; received: number | null; change: number } | null
  businessName: string | null
  currency: string
  locale: string
}
export const PAIRING_PIN_MS: number
export const MAX_WRONG_PAIRINGS: number
export function startHosting(options?: { onFailed?: (reason: string) => void; port?: number }): void
export function stopHosting(): void
export function linkedDevices(): LinkedDevice[]
export function isPairingPinWaiting(): boolean
export function showToCustomer(view: CustomerView): void
