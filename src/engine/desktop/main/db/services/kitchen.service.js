// COPY of mmPosApp/src/main/db/services/kitchen.service.js (npm run engine). Do not edit here.
/**
 * The kitchen of this main POS: its stations (Cocina 1, Cocina 2, Barra...), which station prepares each product, the
 * board each kitchen display shows, and how far the kitchen is with every order: pending → preparing → ready →
 * delivered.
 *
 * Everything here is LOCAL to the main (not synced): how a location's kitchen is organised is that main's own setting.
 * With no stations the kitchen is one place that shows everything (what the app did before stations existed).
 */
export * from './kitchen/stations.js'
export * from './kitchen/board.js'
export * from './kitchen/tracking.js'
export * from './kitchen/orderState.js'
export * from './kitchen/moves.js'
