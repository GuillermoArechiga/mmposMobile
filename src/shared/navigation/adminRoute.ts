import { isAnsweredHere } from '../lan/rpc.ts'

/**
 * Where an admin page is right now. The same pages live in the admin console (/manager) and, on a main POS, in its own
 * menu (/main), where this device's database answers them.
 */
export const adminRoute = (route: `/manager${string}`): string => (isAnsweredHere() ? route.replace('/manager', '/main') : route)
