import { mainEngine } from '../services/mainEngine.ts'
import { createMainDataStore } from './createMainDataStore.ts'

export const useMainDataStore = createMainDataStore(mainEngine)
