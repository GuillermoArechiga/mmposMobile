// COPY of mmPosApp/src/main/lib/localNetwork/router.js (npm run engine). Do not edit here.
import { ROLE_TERMINAL } from '../stationAccess/roles.js'
import { displayRoutes } from './displayRoutes.js'
import { Refused, allowAnyOrigin, readBody, send, sendPhoto } from './http.js'
import { pairRoutes } from './pairRoutes.js'
import { isValidToken, readPairedTerminals } from './pairing.js'
import { rpcRoute } from './rpcRoute.js'

/**
 * What this main answers on the local network. Every route needs the token of a linked device, except the `open` ones.
 * `answer` receives who asks (`token`, `terminal`, `role`) and what (`searchParams`, `params` of its path, `readBody`),
 * and returns what to send, or throws Refused.
 */
const ROUTES = [...pairRoutes, rpcRoute, ...displayRoutes]

const matches = ({ path }, pathname) =>
  path instanceof RegExp ? path.exec(pathname) : path === pathname

// Asking for anything under these without a link says so, even where there is nothing.
const LINKED_ONLY = { GET: ['/display/', '/kitchen/'], POST: ['/kitchen/'] }

async function answerTo(req) {
  const { pathname, searchParams } = new URL(req.url, 'http://localhost')
  const token = req.headers?.['x-local-token']
  const route = ROUTES.find((r) => r.method === req.method && matches(r, pathname))

  const linkedOnly = route
    ? !route.open
    : LINKED_ONLY[req.method]?.some((start) => pathname.startsWith(start))
  if (linkedOnly && !isValidToken(token)) throw new Refused(401, 'UNAUTHORIZED')
  if (!route) throw new Refused(404, 'NOT_FOUND')

  const terminal = route.open ? null : readPairedTerminals().find((t) => t.token === token)
  return route.answer({
    req,
    token,
    terminal,
    role: terminal?.role ?? ROLE_TERMINAL,
    searchParams,
    params: matches(route, pathname),
    readBody: () =>
      readBody(req).catch(() => {
        throw new Refused(400, 'BAD_REQUEST')
      })
  })
}

export async function handleRequest(req, res) {
  if (req.method === 'OPTIONS') {
    allowAnyOrigin(res)
    res.writeHead(204)
    res.end()
    return
  }
  try {
    const answer = await answerTo(req)
    if (answer.photo) sendPhoto(res, answer.photo)
    else send(res, 200, answer)
  } catch (err) {
    if (!(err instanceof Refused)) throw err
    send(res, err.status, { ok: false, error: err.message })
  }
}
