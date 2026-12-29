import esCommon from './locales/es/common.ts'
import esErrors from './locales/es/errors.ts'
import esSetup from './locales/es/setup.ts'
import esLink from './locales/es/link.ts'
import esPos from './locales/es/pos.ts'
import esMainPos from './locales/es/mainPos.ts'
import esMainAdmin from './locales/es/mainAdmin.ts'
import esPrinter from './locales/es/printer.ts'
import esKitchen from './locales/es/kitchen.ts'
import esDisplay from './locales/es/display.ts'
import esNav from './locales/es/nav.ts'
import esToday from './locales/es/today.ts'
import esOrders from './locales/es/orders.ts'
import esShifts from './locales/es/shifts.ts'
import esProducts from './locales/es/products.ts'
import esSettings from './locales/es/settings.ts'
import esAuth from './locales/es/auth.ts'
import esDashboard from './locales/es/dashboard.ts'
import esReport from './locales/es/report.ts'
import esReportToday from './locales/es/reportToday.ts'
import esItems from './locales/es/items.ts'
import esInventory from './locales/es/inventory.ts'
import esExpenses from './locales/es/expenses.ts'
import esLocation from './locales/es/location.ts'
import esUser from './locales/es/user.ts'
import esBusiness from './locales/es/business.ts'
import esIntegrations from './locales/es/integrations.ts'
import esDeliveryPlatform from './locales/es/deliveryPlatform.ts'
import esFacturama from './locales/es/facturama.ts'
import esTeam from './locales/es/team.ts'
import esReports from './locales/es/reports.ts'
import enCommon from './locales/en/common.ts'
import enErrors from './locales/en/errors.ts'
import enSetup from './locales/en/setup.ts'
import enLink from './locales/en/link.ts'
import enPos from './locales/en/pos.ts'
import enMainPos from './locales/en/mainPos.ts'
import enMainAdmin from './locales/en/mainAdmin.ts'
import enPrinter from './locales/en/printer.ts'
import enKitchen from './locales/en/kitchen.ts'
import enDisplay from './locales/en/display.ts'
import enNav from './locales/en/nav.ts'
import enToday from './locales/en/today.ts'
import enOrders from './locales/en/orders.ts'
import enShifts from './locales/en/shifts.ts'
import enProducts from './locales/en/products.ts'
import enSettings from './locales/en/settings.ts'
import enAuth from './locales/en/auth.ts'
import enDashboard from './locales/en/dashboard.ts'
import enReport from './locales/en/report.ts'
import enReportToday from './locales/en/reportToday.ts'
import enItems from './locales/en/items.ts'
import enInventory from './locales/en/inventory.ts'
import enExpenses from './locales/en/expenses.ts'
import enLocation from './locales/en/location.ts'
import enUser from './locales/en/user.ts'
import enBusiness from './locales/en/business.ts'
import enIntegrations from './locales/en/integrations.ts'
import enDeliveryPlatform from './locales/en/deliveryPlatform.ts'
import enFacturama from './locales/en/facturama.ts'
import enTeam from './locales/en/team.ts'
import enReports from './locales/en/reports.ts'

// One entry per namespace, the same names as mmPosWeb/src/i18n/locales where they overlap.
export const resources = {
  es: {
    common: esCommon,
    errors: esErrors,
    setup: esSetup,
    link: esLink,
    pos: esPos,
    mainPos: esMainPos,
    mainAdmin: esMainAdmin,
    printer: esPrinter,
    kitchen: esKitchen,
    display: esDisplay,
    nav: esNav,
    today: esToday,
    orders: esOrders,
    shifts: esShifts,
    products: esProducts,
    settings: esSettings,
    auth: esAuth,
    dashboard: esDashboard,
    report: esReport,
    reportToday: esReportToday,
    items: esItems,
    inventory: esInventory,
    expenses: esExpenses,
    location: esLocation,
    user: esUser,
    business: esBusiness,
    integrations: esIntegrations,
    deliveryPlatform: esDeliveryPlatform,
    facturama: esFacturama,
    team: esTeam,
    reports: esReports
  },
  en: {
    common: enCommon,
    errors: enErrors,
    setup: enSetup,
    link: enLink,
    pos: enPos,
    mainPos: enMainPos,
    mainAdmin: enMainAdmin,
    printer: enPrinter,
    kitchen: enKitchen,
    display: enDisplay,
    nav: enNav,
    today: enToday,
    orders: enOrders,
    shifts: enShifts,
    products: enProducts,
    settings: enSettings,
    auth: enAuth,
    dashboard: enDashboard,
    report: enReport,
    reportToday: enReportToday,
    items: enItems,
    inventory: enInventory,
    expenses: enExpenses,
    location: enLocation,
    user: enUser,
    business: enBusiness,
    integrations: enIntegrations,
    deliveryPlatform: enDeliveryPlatform,
    facturama: enFacturama,
    team: enTeam,
    reports: enReports
  }
} as const
