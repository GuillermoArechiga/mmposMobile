import { platform } from './platform.js'

/** The app's signed-in connection; it renews its own session, so a token passed in is ignored. */
export const graphqlRequest = ({ query, variables }) => platform().graphql({ query, variables })
