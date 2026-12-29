// COPY of mmPosApp/src/main/lib/lanIdentity.js (npm run engine). Do not edit here.
/**
 * How a linked device recognizes its main again after the main's IP address changed, without handing its token to
 * whoever answers: it sends only the token's hash and a fresh random number, and the main answers with a hash that
 * only someone holding the token can make. The main's own address is part of it, so another machine cannot pass off
 * a proof it relayed from the real main. (mmPosMobile shared/lan/relocate.ts does the same.)
 */
import crypto from '../../../platform/crypto.js'

/** UDP port the main announces itself on. */
export const DISCOVERY_PORT = Number(process.env.MMPOS_LAN_DISCOVERY_PORT) || 45679

const sha256 = (text) => crypto.createHash('sha256').update(text).digest('hex')

export const tokenId = (token) => sha256(token)
export const mainProof = (token, nonce, address) => sha256(`${token}|${nonce}|${address}`)
