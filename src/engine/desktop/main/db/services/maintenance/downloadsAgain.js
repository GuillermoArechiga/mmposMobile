// COPY of mmPosApp/src/main/db/services/maintenance/downloadsAgain.js (npm run engine). Do not edit here.
import { db } from '../../../../../platform/database.js'
import { oncePerInstall } from './tables.js'

// What an older version of the app downloaded incomplete. Forgetting when a table was last downloaded makes the next sync
// ask for all of it; local rows are kept and the version rules decide.

const downloadAgain = (...tables) =>
  db.run(
    `DELETE FROM sync_metadata WHERE tableName IN (${tables.map(() => '?').join(', ')})`,
    tables
  )

export function downloadAgainWhatWasIncomplete() {
  // Products already here came down without their photos.
  oncePerInstall('photos_redownload_v1', () => downloadAgain('item'))

  // Changes another till uploaded late used to be skipped by the download, and nothing asked for them again. The
  // server now sends by the time it saved each row. Orders are not included.
  oncePerInstall('catalog_redownload_v1', () =>
    downloadAgain(
      'location',
      'area',
      'restaurant_table',
      'restaurantTable',
      'category',
      'item',
      'user'
    )
  )

  // A till that updates after the owner set the tax, the ticket logo or the permissions on the web already downloaded
  // those rows without them. v2: the ticket logo, v3: role permissions.
  oncePerInstall('business_settings_redownload_v3', () => downloadAgain('business', 'location'))
}
