// COPY of mmPosApp/src/main/lib/customerSnapshot.js (npm run engine). Do not edit here.
/**
 * What the customer-facing screen shows right now (idle / cart / paying / paid), as the cashier window last published
 * it (see renderer customerDisplay/customerDisplaySnapshot.js). Kept apart from the second-monitor window module
 * (which needs Electron) so the LAN server can also serve it to a phone or tablet used as a customer display.
 */
let last = null

export const setCustomerSnapshot = (snapshot) => {
  last = snapshot ?? null
}

export const getCustomerSnapshot = () => last
