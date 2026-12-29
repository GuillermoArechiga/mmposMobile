/** Types for admin.js. What it answers is checked by whoever asks (each feature's schemas.ts). */
type Who = { staff: { id: string; role: string }; locationId: string | null }
/** Is this query of the admin pages answered by this device while it is the main? */
export function answersOperation(operation: string): boolean
export function answerOperation(operation: string, variables: Record<string, unknown>, who: Who): Promise<unknown>
export const ADMIN_CALLS: Record<string, (input: Record<string, unknown>, who: Who) => unknown>
