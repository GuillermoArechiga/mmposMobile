// COPY of mmPosApp/src/main/lib/localNetwork/http.js (npm run engine). Do not edit here.
/** An answer other than what was asked for: the device did something wrong, or may not do it. */
export class Refused extends Error {
  constructor(status, error) {
    super(error)
    this.status = status
  }
}

export function readBody(req) {
  return new Promise((resolve, reject) => {
    let raw = ''
    req.on('data', (chunk) => (raw += chunk))
    req.on('end', () => {
      try {
        resolve(JSON.parse(raw || '{}'))
      } catch {
        reject(new Error('Invalid JSON'))
      }
    })
    req.on('error', reject)
  })
}

export function allowAnyOrigin(res) {
  res.setHeader('Access-Control-Allow-Origin', '*')
  res.setHeader('Access-Control-Allow-Headers', 'x-local-token, x-staff-session, content-type')
}

export function send(res, status, data) {
  res.setHeader('Content-Type', 'application/json')
  allowAnyOrigin(res)
  res.writeHead(status)
  res.end(JSON.stringify(data))
}

/** A photo's bytes. Never cached by the asking device: linked devices keep photos in memory only. */
export function sendPhoto(res, { bytes, type }) {
  res.setHeader('Content-Type', type)
  res.setHeader('Cache-Control', 'no-store')
  res.setHeader('Access-Control-Allow-Origin', '*')
  res.writeHead(200)
  res.end(bytes)
}
