import { AreaService } from '../desktop/main/db/services/area.service.js'
import { BusinessService } from '../desktop/main/db/services/business.service.js'
import { CategoryService } from '../desktop/main/db/services/category.service.js'
import { DeviceService } from '../desktop/main/db/services/device.service.js'
import { InventoryService } from '../desktop/main/db/services/inventory.service.js'
import { ItemService } from '../desktop/main/db/services/item.service.js'
import { LocationService } from '../desktop/main/db/services/location.service.js'
import { PaymentMethodService } from '../desktop/main/db/services/paymentMethod.service.js'
import { ReportService } from '../desktop/main/db/services/report.service.js'
import { RestaurantTableService } from '../desktop/main/db/services/restaurantTable.service.js'
import { UserService } from '../desktop/main/db/services/user.service.js'
import { PrintService } from '../platform/print.js'

export const areas = new AreaService()
export const businesses = new BusinessService()
export const categories = new CategoryService()
export const devices = new DeviceService()
export const inventory = new InventoryService()
export const items = new ItemService()
export const locations = new LocationService()
export const paymentMethods = new PaymentMethodService()
export const print = new PrintService()
export const reports = new ReportService()
export const tables = new RestaurantTableService()
export const users = new UserService()

export const done = { success: true, message: null }
export const pick = (input, keys) => Object.fromEntries(keys.filter((key) => input[key] !== undefined).map((key) => [key, input[key]]))
export const yesNo = (value) => (value === null || value === undefined ? null : Boolean(value))
