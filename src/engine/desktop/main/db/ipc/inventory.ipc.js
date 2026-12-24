// COPY of mmPosApp/src/main/db/ipc/inventory.ipc.js (npm run engine). Do not edit here.
import { ipcMain, dialog } from '../../../../platform/electron.js'
import { writeFile } from '../../../../platform/desktopOnly.js'
import { InventoryService } from '../services/inventory.service.js'
import { QuickInventoryService } from '../services/quickInventory.service.js'
import { PrintService } from '../../../../platform/print.js'

const service = new InventoryService()
const printService = new PrintService()
const quickService = new QuickInventoryService()

export function registerInventoryIPC() {
  ipcMain.handle('inventory:getStock', (_, params) => service.getStock(params))

  ipcMain.handle('inventory:getStockForItem', (_, params) => service.getStockForItem(params))

  ipcMain.handle('inventory:getLowStock', (_, params) => service.getLowStock(params))

  ipcMain.handle('inventory:listMovements', (_, params) => service.listMovements(params))

  ipcMain.handle('inventory:initStock', (_, params) => service.initStock(params))

  ipcMain.handle('inventory:adjust', (_, params) => service.adjust(params))

  ipcMain.handle('inventory:adjustMany', (_, params) => service.adjustMany(params))

  // A phone's quick inventory (LAN role 'inventory'): one add or count, with an optional new cost.
  ipcMain.handle('inventory:quickSave', (_, params) => quickService.save(params))

  ipcMain.handle('inventory:updateThresholds', (_, params) => service.updateThresholds(params))

  ipcMain.handle('inventory:printTicket', (_, items) => printService.printInventoryList(items))

  ipcMain.handle('inventory:exportExcel', async (_, items) => {
    const buffer = await printService.exportInventoryExcel(items)

    const { canceled, filePath } = await dialog.showSaveDialog({
      title: 'Save Inventory List',
      defaultPath: `inventory-list-${new Date().toISOString().slice(0, 10)}.xlsx`,
      filters: [{ name: 'Excel Workbook', extensions: ['xlsx'] }]
    })
    if (canceled || !filePath) return { saved: false }

    await writeFile(filePath, buffer)
    return { saved: true, filePath }
  })
}
