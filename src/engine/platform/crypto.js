import { platform } from './platform.js'

export default { randomUUID: () => platform().randomUUID() }
