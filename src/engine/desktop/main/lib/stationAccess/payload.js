// COPY of mmPosApp/src/main/lib/stationAccess/payload.js (npm run engine). Do not edit here.
const SECRET_KEYS = new Set([
  'passwordHash',
  'pinHash',
  'rfidCode',
  'twoFactorSecret',
  'password',
  'accessToken',
  'refreshToken'
])

/** Deep copy of `value` without credential fields (applied to every manager answer). */
export function stripSecrets(value) {
  if (Array.isArray(value)) return value.map(stripSecrets)
  if (value && typeof value === 'object') {
    const out = {}
    for (const [key, inner] of Object.entries(value)) {
      if (!SECRET_KEYS.has(key)) out[key] = stripSecrets(inner)
    }
    return out
  }
  return value
}

export const pick = (source, keys) =>
  Object.fromEntries(keys.filter((k) => source && k in source).map((k) => [k, source[k]]))

export const omit = (source, keys) =>
  Object.fromEntries(Object.entries(source ?? {}).filter(([k]) => !keys.includes(k)))
