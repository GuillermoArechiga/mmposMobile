import { getLocalDb } from '../../../shared/db/database.ts'
import { mainService } from '../services/mainService.ts'
import { createMainStore } from './createMainStore.ts'
import { useMainDataStore } from './useMainDataStore.ts'

/** Which location this device is the main POS of, if any. */
export const useMainPosStore = createMainStore({ service: mainService, meta: async () => (await getLocalDb()).meta, data: useMainDataStore.getState() })
