// COPY of mmPosApp/src/main/lib/localNetwork/superseded.js (npm run engine). Do not edit here.
// True once the backend says another device became this location's main.
// While set, this device must not accept station writes (/rpc) or new
// pairings: terminals still connected to it would keep writing to a database
// that is no longer the location's source of truth.
let mainSuperseded = false

export function setMainSuperseded(value) {
  mainSuperseded = Boolean(value)
}

export const isMainSuperseded = () => mainSuperseded
