// COPY of mmPosApp/src/main/db/ipc/subscription.ipc.js (npm run engine). Do not edit here.
import { answer } from './answer.js'
import { SubscriptionService } from '../services/subscription.service.js'

const service = new SubscriptionService()

export function registerSubscriptionIPC() {
  answer('subscription:getAll', () => service.getAll())

  answer('subscription:getById', async (_, id) => {
    if (!id) throw new Error('Subscription ID required')
    return await service.getById(id)
  })

  answer('subscription:getActive', async (_, params) => {
    const { businessId } = params || {}
    // When businessId is provided, return a computed status object (isActive, daysLeft, etc.)
    // consistent with the backend's getSubscriptionStatus() shape — used by the renderer
    // to recompute subscription state from SQLite during offline init.
    if (businessId) return service.computeStatus(businessId)
    return await service.getActive()
  })

  answer('subscription:upsert', async (_, payload) => {
    if (!payload?.id) throw new Error('Invalid payload')
    return await service.upsert(payload)
  })

  answer('subscription:bulkUpsert', (_, list) => {
    if (!Array.isArray(list)) {
      throw new Error('Invalid payload')
    }

    return service.bulkUpsert(list)
  })

  answer('subscription:getUpdatedSince', (_, since) =>
    service.getUpdatedSince(since || '1970-01-01')
  )
}
