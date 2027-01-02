// COPY of mmPosApp/src/main/lib/stationAccess/till.js (npm run engine). Do not edit here.
export const STATION_REMOTE_CHANNELS = new Set([
  // Station bootstrap + ticket data (registered by station.ipc.js on the main)
  'station:getContext',
  'print:getCustomerTicketPayload',
  'print:getShiftClosePayload',

  // Device identity: a station sells as the main's device/location/posType
  'db:device:get',
  'device:getSelf',

  // Orders (sell, tables, payments). Kitchen tickets print on the main.
  'order:create',
  'order:getById',
  'order:addItem',
  'order:updateItem',
  'order:removeItem',
  'order:requestBill',
  'order:addPayment',
  'order:updateStatus',
  'order:applyDiscount',
  'order:recalculate',
  'order:calculateEvenSplit',
  'order:calculateItemSplit',
  'order:getAdjustments',
  'order:getAuditLogs',
  'order:getUpdatedSince',
  'order:getActive',
  'order:getActiveDeliveryOrders',
  'order:deliver',
  'order:printKitchen',

  // Answering delivery orders (Rappi)
  'deliveryPlatform:acceptOrder',
  'deliveryPlatform:rejectOrder',
  'deliveryPlatform:listUnlinkedItems',
  'deliveryPlatform:linkItem',

  // Catalog (read-only)
  'item:getAll',
  'item:getById',
  'item:getPage',
  'item:findByCode',
  'item:checkPrice',
  'item:searchMenu',
  'item:listModifiers',
  'photo:status',
  'category:getAll',
  'category:getById',
  'inventory:getStock',
  'inventory:getStockForItem',
  'inventory:getLowStock',
  'inventory:receive',

  // Restaurant floor (read-only)
  'area:getAll',
  'area:getById',
  'table:getAll',
  'table:getAreas',
  'table:getById',

  // Shared location shift + drawer expenses
  'shift:getActive',
  'shift:getById',
  'shift:getAll',
  'shift:getHistory',
  'shift:getSummary',
  'shift:open',
  'shift:close',
  'shiftExpense:add',
  'shiftExpense:list',
  'shiftExpense:remove',

  // Lock screen / staff (read + PIN/RFID checks, and replacing the default PIN with one's own)
  'user:getActive',
  'user:getAll',
  'user:getById',
  'user:getByPin',
  'user:getByRfid',
  'user:hasPins',
  'user:hasRfids',
  'user:validatePin',
  'user:defaultPinPeople',
  'user:replaceDefaultPin',
  'user:validateRfid',

  // Business context
  'business:getById',
  'location:getAll',
  'location:getById',
  'subscription:getActive',
  'subscription:getAll',
  'paymentMethod:getAll',

  // Electronic invoices for station sales
  'facturama:isActiveForLocation',
  'facturama:getInvoiceForOrder',
  'facturama:getInvoicesForOrders',
  'facturama:sendInvoice',
  'facturama:createInvoice',
  'facturama:getCustomerByRfc',
  'facturama:getDeviceIntegration',
  'facturama:listConnections'
])
