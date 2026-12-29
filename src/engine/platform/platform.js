/**
 * What the copied desktop engine needs from the device. The app fills it in with Expo modules (openMainEngine.ts),
 * the tests with Node's.
 */
let current = null

export function setPlatform(platform) {
  current = platform
}

export function platform() {
  if (!current) throw new Error('The engine is not open')
  return current
}
