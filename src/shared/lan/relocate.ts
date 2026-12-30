import { discoverMains, type DiscoverOptions, type FoundMain } from './discovery.ts'

/**
 * The router gave the main a new IP address: find it again on this Wi-Fi and move there, but only to the machine that
 * proves it holds this link. The token is never sent to find out: the phone sends its hash and a fresh random number,
 * and the main answers with a hash that needs the token and includes the address it was asked on (mmPosApp
 * lib/lanIdentity.js). Pure and injectable, so it is tested here.
 */
export type RelocateDeps = {
  token: string
  currentUrl: string
  localIp: string
  /** SHA-256 as hex. */
  digest: (text: string) => Promise<string>
  /** 32 hex characters, fresh every time. */
  nonce: () => string
  fetchImpl?: typeof fetch
  discover?: (options: DiscoverOptions) => Promise<FoundMain[]>
  timeoutMs?: number
}

export async function isOurMain(url: string, deps: Omit<RelocateDeps, 'currentUrl' | 'localIp'>): Promise<boolean> {
  const nonce = deps.nonce()
  const controller = new AbortController()
  const timer = setTimeout(() => controller.abort(), deps.timeoutMs ?? 4000)
  try {
    const res = await (deps.fetchImpl ?? fetch)(`${url}/locate`, {
      method: 'POST',
      signal: controller.signal,
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ id: await deps.digest(deps.token), nonce })
    })
    const body = (await res.json()) as { ok?: boolean; proof?: string }
    return body?.ok === true && body.proof === (await deps.digest(`${deps.token}|${nonce}|${new URL(url).hostname}`))
  } catch {
    return false
  } finally {
    clearTimeout(timer)
  }
}

/** The main's new URL, or null (still where it was, not found, or nobody could prove it is ours). */
export async function relocateMain(deps: RelocateDeps): Promise<string | null> {
  const mains = await (deps.discover ?? discoverMains)({ localIp: deps.localIp, fetchImpl: deps.fetchImpl })
  for (const { url } of mains) {
    if (url !== deps.currentUrl && (await isOurMain(url, deps))) return url
  }
  return null
}
