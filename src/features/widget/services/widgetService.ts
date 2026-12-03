import { gql } from '../../../shared/api/gql.ts'
import { API_URL } from '../../../shared/config/env.ts'
import type { SalesWidgetConfig } from '../../../shared/widget/widgetConfig.ts'
import { widgetStore } from '../../../shared/widget/widgetStore.ts'
import { widgetTokenSchema } from '../schemas.ts'

const CREATE_WIDGET_TOKEN = `mutation CreateWidgetToken { createWidgetToken { success message token } }`

let latest = 0

export const widgetService = {
  /**
   * Gives the home screen widget a fresh read-only key and what to show. Failures are ignored: the widget is an
   * extra, and an older server or app build must not disturb the person using the app.
   */
  async publish(target: Pick<SalesWidgetConfig, 'owner' | 'locationId' | 'lang'>): Promise<void> {
    if (!widgetStore.supported) return
    const since = widgetStore.session()
    const mine = ++latest
    try {
      const { createWidgetToken } = await gql.request(CREATE_WIDGET_TOKEN, {}, { schema: widgetTokenSchema })
      // A newer choice (another location or language) wins over a slower answer.
      if (mine !== latest || !createWidgetToken.success || !createWidgetToken.token) return
      await widgetStore.save({ apiUrl: API_URL, token: createWidgetToken.token, ...target }, since)
    } catch {
      // Tried again the next time the manager screens open.
    }
  }
}
