import type { Order } from '../schemas.ts'

/** What the customer's screen says once everything is paid. */
export type Given = { total: number; received: number | null; change: number }
/** Saves one payment. Answers the order, or null when it was refused. */
export type Pay = (method: string, amount: number, given?: Given) => Promise<Order | null>
/** A way of paying with the words to show. */
export type Method = { code: string; label: string }
