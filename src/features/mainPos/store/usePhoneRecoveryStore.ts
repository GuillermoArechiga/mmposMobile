import { getLocalDb } from '../../../shared/db/database.ts'
import { createPhoneRecoveryStore } from './createPhoneRecoveryStore.ts'

export const usePhoneRecoveryStore = createPhoneRecoveryStore(async () => (await getLocalDb()).meta)
