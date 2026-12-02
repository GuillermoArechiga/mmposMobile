/**
 * The contract with the iPhone home screen widget (targets/widget/SalesConfig.swift): the names of the keychain item
 * both can reach, and what is inside it. `widgetContract.test.ts` keeps both sides equal.
 */
export const WIDGET_KEY = 'mmpos.widget.config'
export const WIDGET_SERVICE = 'mmpos.widget'
/** The keychain group app and widget share; iOS puts the signing team's id in front (modules/widget-bridge). */
export const WIDGET_GROUP = 'com.mmpos.mobile.shared'

export type SalesWidgetConfig = {
  apiUrl: string
  /** The server's read-only widget key: it answers today's sales and nothing else. Never the session's tokens. */
  token: string
  /** Who the numbers belong to ("user:business"), so the widget never shows a kept answer to another account. */
  owner: string
  /** null = all locations. */
  locationId: string | null
  lang: 'es' | 'en'
}

export const serializeWidgetConfig = (config: SalesWidgetConfig): string => JSON.stringify(config)
