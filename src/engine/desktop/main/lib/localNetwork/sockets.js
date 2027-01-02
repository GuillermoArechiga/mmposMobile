// COPY of mmPosApp/src/main/lib/localNetwork/sockets.js (npm run engine). Do not edit here.
export const kitchenSockets = new Set()
export const posSockets = new Set()
export const customerSockets = new Set()

export function socketsForToken(token) {
  return [...kitchenSockets, ...posSockets, ...customerSockets].filter(
    (ws) => ws.terminalToken === token
  )
}
