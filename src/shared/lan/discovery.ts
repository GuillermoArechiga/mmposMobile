import { DEFAULT_MAIN_PORT } from './mainUrl.ts'

/** A main device found on the local network (its answer to `GET /health`). */
export type FoundMain = { url: string; name: string; posType: string | null; apiVersion: number; deviceId: string | null }

/**
 * Finding the main without typing its address (the desktop POS listens for the main's UDP broadcast instead).
 * A phone cannot do that portably: iOS only allows receiving broadcasts with an Apple-approved entitlement, and
 * Android needs a native UDP module. So the phone asks: every address of its own Wi-Fi network is probed for the
 * main's `/health`, which the main already answers (D19). Pure and injectable (fetch, clock) so it is tested here.
 */

/** Private LAN ranges (RFC 1918). Anything else (public, link-local 169.254, CGNAT from mobile data) is not "the shop's Wi-Fi". */
export function isPrivateIPv4(ip: string): boolean {
  const parts = ip.split('.').map(Number)
  if (parts.length !== 4 || parts.some((p) => !Number.isInteger(p) || p < 0 || p > 255)) return false
  const [a, b] = parts
  return a === 10 || (a === 172 && b >= 16 && b <= 31) || (a === 192 && b === 168)
}

/** Every other host of this phone's /24 (192.168.0.50 → 192.168.0.1 … .254 without .50). Empty for anything not a private IPv4. */
export function subnetHosts(ip: string): string[] {
  if (!isPrivateIPv4(ip)) return []
  const [a, b, c, own] = ip.split('.').map(Number)
  const hosts: string[] = []
  for (let host = 1; host <= 254; host++) if (host !== own) hosts.push(`${a}.${b}.${c}.${host}`)
  return hosts
}

type HealthBody = { ok?: boolean; role?: string; deviceName?: string; deviceId?: string; posType?: string | null; apiVersion?: number }

/** Is there a main at this URL? Never throws: anything that is not a mmPos main (router page, timeout, refused) is null. */
export async function probeMain(url: string, options: { fetchImpl?: typeof fetch; timeoutMs: number }): Promise<FoundMain | null> {
  const fetchImpl = options.fetchImpl ?? fetch
  const controller = new AbortController()
  const timer = setTimeout(() => controller.abort(), options.timeoutMs)
  try {
    const res = await fetchImpl(`${url}/health`, { method: 'GET', signal: controller.signal })
    if (!res.ok) return null
    const body = (await res.json()) as HealthBody
    if (body?.ok !== true || body.role !== 'main_server') return null
    return {
      url,
      name: body.deviceName || 'Main POS',
      posType: body.posType ?? null,
      apiVersion: typeof body.apiVersion === 'number' ? body.apiVersion : 1,
      deviceId: body.deviceId ?? null
    }
  } catch {
    return null
  } finally {
    clearTimeout(timer)
  }
}

export type DiscoverOptions = {
  /** This phone's own IPv4 on the Wi-Fi network. */
  localIp: string
  /** Addresses worth asking first (the main this phone was linked to before). */
  priorityUrls?: string[]
  port?: number
  fetchImpl?: typeof fetch
  /** Per address: silent hosts never answer, so this is what a scan costs (a few hundred ms). */
  timeoutMs?: number
  /** How many addresses are asked at once. */
  concurrency?: number
  signal?: AbortSignal
  /** Called as soon as each main answers, so the screen can show it without waiting for the whole scan. */
  onFound?: (main: FoundMain) => void
}

/** One scan of the phone's network. Resolves with every main found (also reported through `onFound`), in discovery order. */
export async function discoverMains(options: DiscoverOptions): Promise<FoundMain[]> {
  const { localIp, port = DEFAULT_MAIN_PORT, timeoutMs = 800, concurrency = 64, signal, onFound, fetchImpl } = options
  const urls = [...new Set([...(options.priorityUrls ?? []), ...subnetHosts(localIp).map((host) => `http://${host}:${port}`)])]
  const found: FoundMain[] = []
  const seen = new Set<string>()
  let next = 0

  async function worker() {
    while (!signal?.aborted) {
      const url = urls[next++]
      if (url === undefined) return
      const main = await probeMain(url, { fetchImpl, timeoutMs })
      if (!main || signal?.aborted) continue
      // One main can answer on several addresses of the same network; it is listed once.
      const identity = main.deviceId ?? main.url
      if (seen.has(identity)) continue
      seen.add(identity)
      found.push(main)
      onFound?.(main)
    }
  }

  await Promise.all(Array.from({ length: Math.min(concurrency, urls.length) }, worker))
  return found
}
