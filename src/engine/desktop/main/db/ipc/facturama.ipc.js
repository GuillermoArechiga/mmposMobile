// COPY of mmPosApp/src/main/db/ipc/facturama.ipc.js (npm run engine). Do not edit here.
import { ipcMain } from '../../../../platform/electron.js'
import { ConfigService } from '../services/config.service.js'
import { graphqlRequest } from '../../../../platform/graphqlClient.js'
import { isFacturamaActiveForLocation } from '../../lib/facturamaInvoice.js'

function getRequiredAccessToken() {
  const token = ConfigService.getAccessToken()
  if (!token) throw new Error('Not authenticated')
  return token
}

// Drops the answer isFacturamaActiveForLocation remembers (facturamaInvoice.js
// owns the key), so the next ticket sees an account just connected or turned off.
function forgetFacturamaActive(locationId) {
  if (locationId) ConfigService.set(`facturama_active_${locationId}`, '')
}

const INVOICE_FIELDS = `
  id
  orderId
  status
  satUuid
  errorMessage
  publicUrl
  createdAt
  customer { email }
`

const INVOICE_FOR_ORDER_QUERY = `
  query InvoiceForOrder($orderId: ID!) {
    invoiceForOrder(orderId: $orderId) { ${INVOICE_FIELDS} }
  }
`

const INVOICES_FOR_ORDERS_QUERY = `
  query InvoicesForOrders($orderIds: [ID!]!) {
    invoicesForOrders(orderIds: $orderIds) { orderId status }
  }
`

const SEND_INVOICE_MUTATION = `
  mutation SendInvoice($invoiceId: ID!, $email: String!) {
    sendInvoice(invoiceId: $invoiceId, email: $email) { success message }
  }
`

const CUSTOMER_FIELDS = `
  rfc
  name
  cfdiUse
  fiscalRegime
  taxZipCode
  email
`

const CUSTOMER_BY_RFC_QUERY = `
  query FacturamaCustomer($rfc: String!) {
    facturamaCustomer(rfc: $rfc) { ${CUSTOMER_FIELDS} }
  }
`

const LIST_CUSTOMERS_QUERY = `
  query FacturamaCustomers($search: String) {
    facturamaCustomers(search: $search) { ${CUSTOMER_FIELDS} }
  }
`

const CREATE_INVOICE_MUTATION = `
  mutation CreateInvoice($orderId: ID!, $receiver: InvoiceReceiverInput) {
    createInvoice(orderId: $orderId, receiver: $receiver) {
      success
      message
      invoice { ${INVOICE_FIELDS} }
    }
  }
`

const CONNECTION_OPTION_FIELDS = `
  id
  isActive
  environment
  expeditionPlace
  location { id name }
`

const LIST_CONNECTIONS_QUERY = `
  query FacturamaConnections {
    facturamaConnections {
      ${CONNECTION_OPTION_FIELDS}
    }
  }
`

const ACCOUNT_CONNECTION_FIELDS = `
  ${CONNECTION_OPTION_FIELDS}
  locationId
  storeUrl
  rfc
  legalName
  fiscalRegime
  needsKey
`

const SETUP_QUERY = `
  query FacturamaSetup {
    integrationCountries
    facturamaConnections { ${ACCOUNT_CONNECTION_FIELDS} }
  }
`

const ACCOUNT_QUERY = `
  query FacturamaAccount($connectionId: ID!) {
    facturamaAccount(connectionId: $connectionId) {
      success
      message
      account { rfc taxName remainingFolios }
    }
  }
`

const CREATE_CONNECTION_MUTATION = `
  mutation CreateFacturamaConnection($input: CreateFacturamaConnectionInput!) {
    createFacturamaConnection(input: $input) {
      success
      message
      connection { ${ACCOUNT_CONNECTION_FIELDS} }
    }
  }
`

const UPDATE_CONNECTION_MUTATION = `
  mutation UpdateFacturamaConnection($input: UpdateFacturamaConnectionInput!) {
    updateFacturamaConnection(input: $input) {
      success
      message
      connection { ${ACCOUNT_CONNECTION_FIELDS} }
    }
  }
`

const DEVICE_INTEGRATION_QUERY = `
  query DeviceIntegration {
    deviceIntegration(type: FACTURAMA_MX) {
      ${CONNECTION_OPTION_FIELDS}
    }
  }
`

const SET_DEVICE_INTEGRATION_MUTATION = `
  mutation SetDeviceIntegration($integrationId: ID!) {
    setDeviceIntegration(integrationId: $integrationId) {
      success
      message
      connection { ${CONNECTION_OPTION_FIELDS} }
    }
  }
`

const CLEAR_DEVICE_INTEGRATION_MUTATION = `
  mutation ClearDeviceIntegration {
    clearDeviceIntegration(type: FACTURAMA_MX) {
      success
      message
    }
  }
`

export function registerFacturamaIPC() {
  // Cached/never-throws on its own — same helper the QR-on-receipt feature
  // uses, so "is Facturama active" answers the same way everywhere.
  ipcMain.handle('facturama:isActiveForLocation', async (_, locationId) => {
    try {
      return await isFacturamaActiveForLocation(locationId)
    } catch {
      return false
    }
  })

  ipcMain.handle('facturama:getInvoiceForOrder', async (_, orderId) => {
    try {
      const data = await graphqlRequest({
        query: INVOICE_FOR_ORDER_QUERY,
        variables: { orderId },
        token: getRequiredAccessToken()
      })
      return data.invoiceForOrder
    } catch (err) {
      console.error('facturama:getInvoiceForOrder error', err)
      throw new Error(err.message)
    }
  })

  ipcMain.handle('facturama:getCustomerByRfc', async (_, rfc) => {
    try {
      const data = await graphqlRequest({
        query: CUSTOMER_BY_RFC_QUERY,
        variables: { rfc },
        token: getRequiredAccessToken()
      })
      return data.facturamaCustomer
    } catch (err) {
      console.error('facturama:getCustomerByRfc error', err)
      return null
    }
  })

  ipcMain.handle('facturama:createInvoice', async (_, { orderId, receiver } = {}) => {
    try {
      const data = await graphqlRequest({
        query: CREATE_INVOICE_MUTATION,
        variables: { orderId, receiver: receiver ?? null },
        token: getRequiredAccessToken()
      })
      const result = data.createInvoice
      if (!result.success) throw new Error(result.message)
      return result.invoice
    } catch (err) {
      console.error('facturama:createInvoice error', err)
      throw new Error(err.message)
    }
  })

  // ── The business's invoicing account (see Settings > Integrations) ──────

  // Its key is only passed along to the backend. It is never stored or logged here.
  const accountRequest = async (query, variables, key) => {
    const data = await graphqlRequest({ query, variables, token: getRequiredAccessToken() })
    if (!key) return data
    if (!data[key].success) throw new Error(data[key].message)
    return data[key]
  }

  ipcMain.handle('facturama:getInvoicesForOrders', async (_, orderIds) => {
    return (await accountRequest(INVOICES_FOR_ORDERS_QUERY, { orderIds })).invoicesForOrders
  })

  ipcMain.handle('facturama:sendInvoice', async (_, { invoiceId, email } = {}) => {
    await accountRequest(SEND_INVOICE_MUTATION, { invoiceId, email }, 'sendInvoice')
    return true
  })

  ipcMain.handle('facturama:listCustomers', async (_, search) => {
    return (await accountRequest(LIST_CUSTOMERS_QUERY, { search })).facturamaCustomers
  })

  ipcMain.handle('facturama:getSetup', async () => accountRequest(SETUP_QUERY, {}))

  ipcMain.handle('facturama:getAccount', async (_, connectionId) => {
    return (await accountRequest(ACCOUNT_QUERY, { connectionId }, 'facturamaAccount')).account
  })

  ipcMain.handle('facturama:createConnection', async (_, input) => {
    const { connection } = await accountRequest(
      CREATE_CONNECTION_MUTATION,
      { input },
      'createFacturamaConnection'
    )
    forgetFacturamaActive(connection.locationId)
    return connection
  })

  ipcMain.handle('facturama:updateConnection', async (_, input) => {
    const { connection } = await accountRequest(
      UPDATE_CONNECTION_MUTATION,
      { input },
      'updateFacturamaConnection'
    )
    forgetFacturamaActive(connection.locationId)
    return connection
  })

  // ── Per-device integration override (see Settings > Device) ────────────────

  ipcMain.handle('facturama:listConnections', async () => {
    try {
      const data = await graphqlRequest({
        query: LIST_CONNECTIONS_QUERY,
        variables: {},
        token: getRequiredAccessToken()
      })
      return data.facturamaConnections
    } catch (err) {
      console.error('facturama:listConnections error', err)
      throw new Error(err.message)
    }
  })

  ipcMain.handle('facturama:getDeviceIntegration', async () => {
    try {
      const data = await graphqlRequest({
        query: DEVICE_INTEGRATION_QUERY,
        variables: {},
        token: getRequiredAccessToken()
      })
      return data.deviceIntegration
    } catch (err) {
      console.error('facturama:getDeviceIntegration error', err)
      return null
    }
  })

  ipcMain.handle('facturama:setDeviceIntegration', async (_, integrationId) => {
    try {
      const data = await graphqlRequest({
        query: SET_DEVICE_INTEGRATION_MUTATION,
        variables: { integrationId },
        token: getRequiredAccessToken()
      })
      const result = data.setDeviceIntegration
      if (!result.success) throw new Error(result.message)
      return result.connection
    } catch (err) {
      console.error('facturama:setDeviceIntegration error', err)
      throw new Error(err.message)
    }
  })

  ipcMain.handle('facturama:clearDeviceIntegration', async () => {
    try {
      const data = await graphqlRequest({
        query: CLEAR_DEVICE_INTEGRATION_MUTATION,
        variables: {},
        token: getRequiredAccessToken()
      })
      const result = data.clearDeviceIntegration
      if (!result.success) throw new Error(result.message)
      return true
    } catch (err) {
      console.error('facturama:clearDeviceIntegration error', err)
      throw new Error(err.message)
    }
  })
}
