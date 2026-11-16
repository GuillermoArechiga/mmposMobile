import esCommon from './locales/es/common.ts'
import esErrors from './locales/es/errors.ts'
import esSetup from './locales/es/setup.ts'
import esLink from './locales/es/link.ts'
import esNav from './locales/es/nav.ts'
import esToday from './locales/es/today.ts'
import esOrders from './locales/es/orders.ts'
import esShifts from './locales/es/shifts.ts'
import esProducts from './locales/es/products.ts'
import esSettings from './locales/es/settings.ts'
import esTeam from './locales/es/team.ts'
import esReports from './locales/es/reports.ts'
import enCommon from './locales/en/common.ts'
import enErrors from './locales/en/errors.ts'
import enSetup from './locales/en/setup.ts'
import enLink from './locales/en/link.ts'
import enNav from './locales/en/nav.ts'
import enToday from './locales/en/today.ts'
import enOrders from './locales/en/orders.ts'
import enShifts from './locales/en/shifts.ts'
import enProducts from './locales/en/products.ts'
import enSettings from './locales/en/settings.ts'
import enTeam from './locales/en/team.ts'
import enReports from './locales/en/reports.ts'

// One entry per namespace, the same names as mmPosWeb/src/i18n/locales where they overlap.
export const resources = {
  es: {
    common: esCommon,
    errors: esErrors,
    setup: esSetup,
    link: esLink,
    nav: esNav,
    today: esToday,
    orders: esOrders,
    shifts: esShifts,
    products: esProducts,
    settings: esSettings,
    team: esTeam,
    reports: esReports
  },
  en: {
    common: enCommon,
    errors: enErrors,
    setup: enSetup,
    link: enLink,
    nav: enNav,
    today: enToday,
    orders: enOrders,
    shifts: enShifts,
    products: enProducts,
    settings: enSettings,
    team: enTeam,
    reports: enReports
  }
} as const
