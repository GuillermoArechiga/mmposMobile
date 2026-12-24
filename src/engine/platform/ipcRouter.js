import { invoke } from './electron.js'

/** A linked device's call, on the same handlers as this device's own screens. */
export const invokeLocalHandler = (channel, args = [], event = {}) => invoke(channel, args, event)
