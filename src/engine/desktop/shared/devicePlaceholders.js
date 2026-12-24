// COPY of mmPosApp/src/shared/devicePlaceholders.js (npm run engine). Do not edit here.
/**
 * Placeholders the backend used to invent for a device whose first sync was a
 * partial update ("Device <id>" / "UNKNOWN"). They are never a real choice,
 * so they must never replace the POS's own name/type (see sync download) and
 * are repaired when found locally (DeviceService.healPlaceholderIdentity).
 */
export const PLACEHOLDER_TYPE = 'UNKNOWN'
export const DEFAULT_DEVICE_TYPE = 'POS'

export const defaultDeviceName = (deviceIdentifier) => `POS-${String(deviceIdentifier).slice(0, 6)}`

export const isPlaceholderName = (name, deviceIdentifier) =>
  Boolean(deviceIdentifier) && name === `Device ${deviceIdentifier}`

export const isPlaceholderType = (type) => type === PLACEHOLDER_TYPE
