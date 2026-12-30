import { spawn } from 'node:child_process'
import { existsSync } from 'node:fs'
import { createInterface } from 'node:readline'

const JAVA_HOMES = ['/opt/homebrew/opt/openjdk@21', '/opt/homebrew/opt/openjdk@17', '/opt/homebrew/opt/openjdk']

export const maestroEnv = () => ({
  ...process.env,
  JAVA_HOME: process.env.JAVA_HOME || JAVA_HOMES.find((dir) => existsSync(dir)) || '',
  MAESTRO_CLI_NO_ANALYTICS: '1',
  MAESTRO_CLI_ANALYSIS_NOTIFICATION_DISABLED: 'true',
  MAESTRO_DISABLE_UPDATE_CHECK: 'true',
  MAESTRO_DRIVER_STARTUP_TIMEOUT: '240000'
})

/** One Maestro that stays open for the whole run: starting it for every step would take seconds each time. */
export class Maestro {
  #child = null
  #waiting = new Map()
  #next = 1
  log = []

  async start() {
    this.#child = spawn('maestro', ['mcp'], { env: maestroEnv(), stdio: ['pipe', 'pipe', 'pipe'] })
    this.#child.stderr.on('data', (chunk) => this.log.push(String(chunk)))
    this.#child.on('exit', (code) => {
      for (const { reject } of this.#waiting.values()) reject(new Error(`Maestro stopped (${code}). ${this.log.slice(-5).join('')}`))
      this.#waiting.clear()
    })
    createInterface({ input: this.#child.stdout }).on('line', (line) => {
      let message
      try {
        message = JSON.parse(line)
      } catch {
        return this.log.push(line)
      }
      const pending = this.#waiting.get(message.id)
      if (!pending) return
      this.#waiting.delete(message.id)
      if (message.error) pending.reject(new Error(message.error.message))
      else pending.resolve(message.result)
    })
    await this.#ask('initialize', { protocolVersion: '2024-11-05', capabilities: {}, clientInfo: { name: 'mmpos-e2e', version: '1' } })
    this.#send({ jsonrpc: '2.0', method: 'notifications/initialized' })
  }

  stop() {
    // Its driver on the simulator outlives it and would keep these open, and with them the whole run.
    for (const stream of [this.#child?.stdin, this.#child?.stdout, this.#child?.stderr]) stream?.destroy()
    this.#child?.kill()
  }

  #send(message) {
    this.#child.stdin.write(`${JSON.stringify(message)}\n`)
  }

  #ask(method, params) {
    const id = this.#next++
    return new Promise((resolve, reject) => {
      this.#waiting.set(id, { resolve, reject })
      this.#send({ jsonrpc: '2.0', id, method, params })
    })
  }

  tools() {
    return this.#ask('tools/list', {})
  }

  async call(name, args) {
    const result = await this.#ask('tools/call', { name, arguments: args })
    const text = (result.content ?? []).map((part) => part.text ?? '').join('\n')
    if (result.isError) throw new Error(text)
    return text
  }
}
