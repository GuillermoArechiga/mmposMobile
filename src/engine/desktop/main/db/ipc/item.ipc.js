// COPY of mmPosApp/src/main/db/ipc/item.ipc.js (npm run engine). Do not edit here.
import { ipcMain } from '../../../../platform/electron.js'
import { ItemService } from '../services/item.service.js'
import { PriceCheckService } from '../services/priceCheck.service.js'

const service = new ItemService()
const priceCheck = new PriceCheckService(service)

export function registerItemIPC() {
  ipcMain.handle('item:getAll', (_, params) => service.getAll(params))

  ipcMain.handle('item:getPage', (_, params) => service.getPage(params))

  ipcMain.handle('item:searchMenu', (_, params) => service.searchMenu(params))

  ipcMain.handle('item:findByCode', (_, params) => service.findByCode(params))

  ipcMain.handle('item:checkPrice', (_, params) => priceCheck.check(params))

  ipcMain.handle('item:getById', (_, id) => service.getById(id))

  ipcMain.handle('item:create', (_, data) => service.create(data))

  ipcMain.handle('item:findDuplicate', (_, data) => service.findDuplicate(data))

  ipcMain.handle('item:update', (_, data) => service.update(data))

  ipcMain.handle('item:bulkSetLocations', (_, data) => service.bulkSetLocations(data))

  ipcMain.handle('item:delete', (_, id) => service.delete(id))

  ipcMain.handle('item:findActivationConflicts', (_, data) => service.findActivationConflicts(data))

  ipcMain.handle('item:activate', (_, data) => service.activate(data))

  ipcMain.handle('item:archive', (_, id) => service.archive(id))

  ipcMain.handle('item:applyChange', (_, payload) => service.applyChange(payload))

  ipcMain.handle('item:updateLocal', (_, payload) => service.updateLocal(payload))

  ipcMain.handle('item:listModifiers', () => service.listModifiers())

  ipcMain.handle('item:getCostHistory', (_, itemId) => service.getCostHistory(itemId))

  ipcMain.handle('item:deleteCostHistory', (_, id) => service.deleteCostHistory(id))
}
