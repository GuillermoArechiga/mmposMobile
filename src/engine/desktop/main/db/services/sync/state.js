// COPY of mmPosApp/src/main/db/services/sync/state.js (npm run engine). Do not edit here.
// Guard against concurrent UPLOADS for the same table specifically — see the
// comment at its use in upload() for why this is separate from syncingTables.
export const uploadingTables = new Set()

// What the server saved differently from what this till sent, until a screen has shown it.
export const warnings = []
