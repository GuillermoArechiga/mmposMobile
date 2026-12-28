// COPY of mmPosApp/src/main/db/ipc/deliveryPlatform.ipc.js (npm run engine). Do not edit here.
import { ipcMain } from '../../../../platform/electron.js'
import { ConfigService } from '../services/config.service.js'
import { graphqlRequest } from '../../../../platform/graphqlClient.js'
import { getBackendUrl } from '../../../../platform/restClient.js'

const WEBHOOK_PATHS = {
  RAPPI: '/webhooks/rappi/orders',
  DIDI: '/webhooks/didi/orders',
  UBER_EATS: '/webhooks/uber-eats/orders'
}

function getWebhookUrl(platform) {
  return `${getBackendUrl()}${WEBHOOK_PATHS[platform] ?? ''}`
}

function getRequiredAccessToken() {
  const token = ConfigService.getAccessToken()
  if (!token) throw new Error('Not authenticated')
  return token
}

const CONNECTION_FIELDS = `
  id
  businessId
  locationId
  platform
  externalStoreId
  isActive
  createdAt
  updatedAt
`

const LIST_QUERY = `
  query DeliveryPlatformConnections($businessId: ID) {
    deliveryPlatformConnections(businessId: $businessId) { ${CONNECTION_FIELDS} }
  }
`

const WEBHOOK_EVENTS_QUERY = `
  query DeliveryWebhookEvents($connectionId: ID!) {
    deliveryWebhookEvents(connectionId: $connectionId) {
      id
      platform
      externalOrderId
      signatureValid
      orderId
      error
      createdAt
    }
  }
`

const CREATE_MUTATION = `
  mutation CreateDeliveryPlatformConnection($input: CreateDeliveryPlatformConnectionInput!) {
    createDeliveryPlatformConnection(input: $input) {
      success
      message
      connection { ${CONNECTION_FIELDS} }
    }
  }
`

const UPDATE_MUTATION = `
  mutation UpdateDeliveryPlatformConnection($input: UpdateDeliveryPlatformConnectionInput!) {
    updateDeliveryPlatformConnection(input: $input) {
      success
      message
      connection { ${CONNECTION_FIELDS} }
    }
  }
`

const DEACTIVATE_MUTATION = `
  mutation DeactivateDeliveryPlatformConnection($id: ID!) {
    deactivateDeliveryPlatformConnection(id: $id) {
      success
      message
      connection { id isActive }
    }
  }
`

const UNLINKED_ITEMS_QUERY = `
  query UnlinkedDeliveryItems {
    deliveryItemLinks(unlinkedOnly: true) { id itemId externalName }
  }
`

const ACCEPT_ORDER_MUTATION = `
  mutation AcceptDeliveryOrder($orderId: ID!) {
    acceptDeliveryOrder(orderId: $orderId) { success message }
  }
`

const REJECT_ORDER_MUTATION = `
  mutation RejectDeliveryOrder($orderId: ID!, $reason: DeliveryRejectReason!) {
    rejectDeliveryOrder(orderId: $orderId, reason: $reason) { success message }
  }
`

const LINK_ITEM_MUTATION = `
  mutation LinkDeliveryItem($id: ID!, $itemId: ID!, $variationId: ID) {
    linkDeliveryItem(id: $id, itemId: $itemId, variationId: $variationId) { success message }
  }
`

// The platform only knows the backend, so answering an order needs internet.
async function runAction(query, field, variables) {
  const data = await graphqlRequest({ query, variables, token: getRequiredAccessToken() })
  if (!data[field].success) throw new Error(data[field].message)
}

export function registerDeliveryPlatformIPC() {
  ipcMain.handle('deliveryPlatform:acceptOrder', (_, orderId) =>
    runAction(ACCEPT_ORDER_MUTATION, 'acceptDeliveryOrder', { orderId })
  )

  ipcMain.handle('deliveryPlatform:rejectOrder', (_, { orderId, reason }) =>
    runAction(REJECT_ORDER_MUTATION, 'rejectDeliveryOrder', { orderId, reason })
  )

  ipcMain.handle('deliveryPlatform:listUnlinkedItems', async () => {
    const data = await graphqlRequest({
      query: UNLINKED_ITEMS_QUERY,
      token: getRequiredAccessToken()
    })
    return data.deliveryItemLinks
  })

  ipcMain.handle('deliveryPlatform:linkItem', (_, { id, itemId, variationId }) =>
    runAction(LINK_ITEM_MUTATION, 'linkDeliveryItem', { id, itemId, variationId })
  )

  ipcMain.handle('deliveryPlatform:getWebhookUrl', async (_, platform) => {
    return getWebhookUrl(platform)
  })

  ipcMain.handle('deliveryPlatform:list', async (_, { businessId } = {}) => {
    try {
      const data = await graphqlRequest({
        query: LIST_QUERY,
        variables: { businessId },
        token: getRequiredAccessToken()
      })
      return data.deliveryPlatformConnections
    } catch (err) {
      console.error('deliveryPlatform:list error', err)
      throw new Error(err.message)
    }
  })

  ipcMain.handle('deliveryPlatform:listWebhookEvents', async (_, connectionId) => {
    try {
      const data = await graphqlRequest({
        query: WEBHOOK_EVENTS_QUERY,
        variables: { connectionId },
        token: getRequiredAccessToken()
      })
      return data.deliveryWebhookEvents
    } catch (err) {
      console.error('deliveryPlatform:listWebhookEvents error', err)
      throw new Error(err.message)
    }
  })

  ipcMain.handle('deliveryPlatform:create', async (_, input) => {
    try {
      const data = await graphqlRequest({
        query: CREATE_MUTATION,
        variables: { input },
        token: getRequiredAccessToken()
      })
      const result = data.createDeliveryPlatformConnection
      if (!result.success) throw new Error(result.message)
      return {
        ...result,
        webhookUrl: result.connection ? getWebhookUrl(result.connection.platform) : null
      }
    } catch (err) {
      console.error('deliveryPlatform:create error', err)
      throw new Error(err.message)
    }
  })

  ipcMain.handle('deliveryPlatform:update', async (_, input) => {
    try {
      const data = await graphqlRequest({
        query: UPDATE_MUTATION,
        variables: { input },
        token: getRequiredAccessToken()
      })
      const result = data.updateDeliveryPlatformConnection
      if (!result.success) throw new Error(result.message)
      return result.connection
    } catch (err) {
      console.error('deliveryPlatform:update error', err)
      throw new Error(err.message)
    }
  })

  ipcMain.handle('deliveryPlatform:deactivate', async (_, id) => {
    try {
      const data = await graphqlRequest({
        query: DEACTIVATE_MUTATION,
        variables: { id },
        token: getRequiredAccessToken()
      })
      const result = data.deactivateDeliveryPlatformConnection
      if (!result.success) throw new Error(result.message)
      return result.connection
    } catch (err) {
      console.error('deliveryPlatform:deactivate error', err)
      throw new Error(err.message)
    }
  })
}
