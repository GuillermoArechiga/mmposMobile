import { AppError } from '../../../shared/api/errors.ts'
import type { LocalAnswers } from '../../../shared/api/gql.ts'
import type { RpcClient, Validator } from '../../../shared/lan/rpcClient.ts'

type Deps = {
  callPos: (channel: string, args?: unknown[]) => Promise<unknown>
  posState: () => unknown
  onStaffLocked: () => void
}

function checked<T>(what: string, result: unknown, schema?: Validator<T>): T {
  if (!schema) return result as T
  const parsed = schema.safeParse(result)
  if (!parsed.success) throw new AppError('CONTRACT', `${what}: ${parsed.error.message}`.slice(0, 600))
  return parsed.data
}

/** What the engine refused, as the errors every screen knows. `what` is the call, for the log. */
async function asked(what: string, ask: () => Promise<unknown>, onStaffLocked: () => void): Promise<unknown> {
  try {
    return await ask()
  } catch (err) {
    const message = err instanceof Error ? err.message : String(err)
    if (message === 'STAFF_LOCKED') {
      onStaffLocked()
      throw new AppError('STAFF_LOCKED', what)
    }
    if (message === 'CHANNEL_NOT_ALLOWED') throw new AppError('FORBIDDEN', what)
    throw new AppError('VALIDATION', what, message)
  }
}

/** The admin pages' queries this device answers itself (engine/admin.js); any other goes to the server. */
export function createLocalAnswers({ answers, askAdmin, onStaffLocked }: { answers: (operation: string) => boolean; askAdmin: LocalAnswers['ask']; onStaffLocked: () => void }): LocalAnswers {
  return {
    answers,
    ask: (operation, variables) => asked(operation, () => askAdmin(operation, variables), onStaffLocked)
  }
}

/** The connection the sales screens use when this device is the main: same calls, same errors, no network. */
export function createLocalClient({ callPos, posState, onStaffLocked }: Deps): RpcClient {
  return {
    async call(channel, args = [], { schema } = {}) {
      const result = await asked(channel, () => callPos(channel, args), onStaffLocked)
      return checked(channel, result, schema)
    },
    async get(path, { schema } = {}) {
      if (path !== '/display/pos-state') throw new AppError('FORBIDDEN', path)
      return checked(path, posState(), schema)
    },
    async post(path) {
      throw new AppError('FORBIDDEN', path)
    }
  }
}
