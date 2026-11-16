/**
 * Where the cloud API lives. `EXPO_PUBLIC_API_URL` is set by `npm run phone`
 * (a local backend while developing); release builds fall back to production.
 * Only the address: no secrets belong in EXPO_PUBLIC_* (they ship in the bundle).
 */
const PRODUCTION_API_URL = 'https://mmpos.novacoders.cc'

export const API_URL = (process.env.EXPO_PUBLIC_API_URL || PRODUCTION_API_URL).replace(/\/+$/, '')
export const GRAPHQL_URL = `${API_URL}/graphql`
