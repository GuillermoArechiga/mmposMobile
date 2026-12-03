/// <reference types="node" />
import { test } from 'node:test'
import assert from 'node:assert/strict'
import { discoverMains, isPrivateIPv4, probeMain, subnetHosts, refreshMains, upsertMain, type FoundMain } from './discovery.ts'

const MAIN = { ok: true, role: 'main_server', deviceId: 'dev-1', deviceName: 'Caja', posType: 'RESTAURANT', apiVersion: 2 }

/** A fake network: `answers` maps a host to what GET /health returns there; any other host refuses at once. */
function network(answers: Record<string, unknown>, stats = { inFlight: 0, maxInFlight: 0, asked: [] as string[] }) {
  const fetchImpl = (async (input: string) => {
    const host = new URL(input).hostname
    stats.asked.push(host)
    stats.inFlight++
    stats.maxInFlight = Math.max(stats.maxInFlight, stats.inFlight)
    await new Promise((r) => setTimeout(r, 1))
    stats.inFlight--
    if (!(host in answers)) throw new Error('ECONNREFUSED')
    return new Response(JSON.stringify(answers[host]), { status: 200 })
  }) as unknown as typeof fetch
  return { fetchImpl, stats }
}

test('only private LAN addresses count as the shop network', () => {
  for (const ip of ['192.168.0.50', '10.1.2.3', '172.16.0.9', '172.31.255.1']) assert.equal(isPrivateIPv4(ip), true, ip)
  for (const ip of ['8.8.8.8', '172.32.0.1', '169.254.3.4', '100.64.1.1', '0.0.0.0', 'abc', '192.168.0', '192.168.0.300']) assert.equal(isPrivateIPv4(ip), false, ip)
})

test('the scan covers the phone’s /24 without itself; nothing for a non-LAN address', () => {
  const hosts = subnetHosts('192.168.0.50')
  assert.equal(hosts.length, 253)
  assert.equal(hosts[0], '192.168.0.1')
  assert.equal(hosts.at(-1), '192.168.0.254')
  assert.equal(hosts.includes('192.168.0.50'), false)
  assert.deepEqual(subnetHosts('8.8.8.8'), [])
})

test('a main is recognised by its /health; routers, other services and silence are not mains', async () => {
  const { fetchImpl } = network({ '192.168.0.232': MAIN, '192.168.0.1': { ok: true, role: 'router' }, '192.168.0.2': 'not an object' })
  const probe = (host: string) => probeMain(`http://${host}:45678`, { fetchImpl, timeoutMs: 50 })
  assert.deepEqual(await probe('192.168.0.232'), { url: 'http://192.168.0.232:45678', name: 'Caja', posType: 'RESTAURANT', apiVersion: 2, deviceId: 'dev-1' })
  assert.equal(await probe('192.168.0.1'), null)
  assert.equal(await probe('192.168.0.2'), null)
  assert.equal(await probe('192.168.0.99'), null)
})

test('a host that never answers is dropped after the timeout, not waited for', async () => {
  const hang = ((_url: string, init: RequestInit) =>
    new Promise((_resolve, reject) => init.signal?.addEventListener('abort', () => reject(new DOMException('aborted', 'AbortError'))))) as unknown as typeof fetch
  const started = Date.now()
  assert.equal(await probeMain('http://192.168.0.7:45678', { fetchImpl: hang, timeoutMs: 30 }), null)
  assert.ok(Date.now() - started < 500)
})

test('an older main without apiVersion counts as version 1', async () => {
  const { fetchImpl } = network({ '192.168.0.10': { ok: true, role: 'main_server', deviceName: 'Vieja' } })
  assert.equal((await probeMain('http://192.168.0.10:45678', { fetchImpl, timeoutMs: 50 }))?.apiVersion, 1)
})

test('scanning finds the main on the network and reports it as soon as it answers', async () => {
  const { fetchImpl, stats } = network({ '192.168.0.232': MAIN })
  const reported: string[] = []
  const found = await discoverMains({ localIp: '192.168.0.50', fetchImpl, timeoutMs: 50, onFound: (m) => reported.push(m.url) })
  assert.deepEqual(found.map((m) => m.url), ['http://192.168.0.232:45678'])
  assert.deepEqual(reported, ['http://192.168.0.232:45678'])
  assert.equal(stats.asked.length, 253)
})

test('the network is asked in limited parallel, never all at once', async () => {
  const { fetchImpl, stats } = network({})
  await discoverMains({ localIp: '10.0.0.5', fetchImpl, timeoutMs: 50, concurrency: 16 })
  assert.ok(stats.maxInFlight <= 16, `max in flight ${stats.maxInFlight}`)
  assert.ok(stats.maxInFlight > 1)
})

test('the main this phone knew is asked first and not counted twice', async () => {
  const { fetchImpl, stats } = network({ '192.168.0.232': MAIN })
  const found = await discoverMains({ localIp: '192.168.0.50', priorityUrls: ['http://192.168.0.232:45678'], fetchImpl, timeoutMs: 50, concurrency: 1 })
  assert.equal(stats.asked[0], '192.168.0.232')
  assert.equal(found.length, 1)
  assert.equal(stats.asked.filter((h) => h === '192.168.0.232').length, 1)
})

test('one main answering on two addresses is listed once', async () => {
  const { fetchImpl } = network({ '192.168.0.20': MAIN, '192.168.0.21': MAIN })
  assert.equal((await discoverMains({ localIp: '192.168.0.50', fetchImpl, timeoutMs: 50 })).length, 1)
})

test('two different mains are both listed', async () => {
  const { fetchImpl } = network({ '192.168.0.20': MAIN, '192.168.0.30': { ...MAIN, deviceId: 'dev-2', deviceName: 'Barra' } })
  const found = await discoverMains({ localIp: '192.168.0.50', fetchImpl, timeoutMs: 50 })
  assert.deepEqual(found.map((m) => m.name).sort(), ['Barra', 'Caja'])
})

test('aborting stops the scan early', async () => {
  const { fetchImpl, stats } = network({})
  const controller = new AbortController()
  const scan = discoverMains({ localIp: '192.168.0.50', fetchImpl, timeoutMs: 50, concurrency: 4, signal: controller.signal })
  setTimeout(() => controller.abort(), 5)
  await scan
  assert.ok(stats.asked.length < 253, `asked ${stats.asked.length}`)
})

test('searching again keeps the list steady: same places, gone ones leave, new ones follow', () => {
  const main = (deviceId: string, host = deviceId): FoundMain => ({ url: `http://${host}:45678`, name: deviceId, posType: null, apiVersion: 5, deviceId })
  const shown = [main('a'), main('b'), main('c')]
  assert.deepEqual(refreshMains(shown, [main('d'), main('c', 'moved'), main('a')]), [main('a'), main('c', 'moved'), main('d')])
  assert.deepEqual(upsertMain(shown, main('b', 'moved'))[1], main('b', 'moved'))
})
