import { AppError } from './errors.ts'

/** A change the server refused answers `success: false` with why, instead of failing: here it becomes an error. */
export function ensureSaved<T extends { success: boolean; message: string | null }>(result: T): T {
  if (!result.success) throw new AppError('VALIDATION', result.message ?? 'failed', result.message ?? 'failed')
  return result
}
