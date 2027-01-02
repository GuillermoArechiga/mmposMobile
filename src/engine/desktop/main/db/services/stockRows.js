// COPY of mmPosApp/src/main/db/services/stockRows.js (npm run engine). Do not edit here.
// Leaves out stock rows that contradict the item's inventoryMode. Such a row is unreachable by every sale, so counting
// it double-counts the item; new ones can no longer be created (see InventoryService#_assertVariationMatchesMode) but installs predating
// that guard may still hold some.
export const ROW_MATCHES_MODE = `(
           CASE WHEN i.inventoryMode = 'VARIATION'
                THEN ii.variationId IS NOT NULL
                ELSE ii.variationId IS NULL
           END
         )`
