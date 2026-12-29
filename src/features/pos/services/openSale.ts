import { getLocalDb } from '../../../shared/db/database.ts'

const SALE_KEY = 'pos.openSale'

/**
 * Which retail sale this phone has open and at which location, kept on the phone so it goes back to it after the app
 * is closed. The sale itself lives on the main: one that was closed meanwhile is not shown again.
 */
export const openSale = {
  recall: async (locationId: string): Promise<string | null> => {
    const { meta } = await getLocalDb()
    const [place, id] = ((await meta.get(SALE_KEY)) ?? '').split(' ')
    return place === locationId && id ? id : null
  },
  /** Best effort: without it the sale is still on the main, among the unfinished ones. */
  remember: (locationId: string | null, id: string | null) =>
    void getLocalDb()
      .then(({ meta }) => (locationId && id ? meta.set(SALE_KEY, `${locationId} ${id}`) : meta.delete(SALE_KEY)))
      .catch(() => {})
}
