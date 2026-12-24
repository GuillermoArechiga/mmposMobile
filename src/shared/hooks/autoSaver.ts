// The save queue behind useAutoSave. The same file is used by the desktop, web and mobile apps.
// Saves go one at a time and in order. A value is compared with the newest one already sent (or, with none on its
// way, the last one saved), so putting a value back while another is being saved is sent too.
type State = { saving: boolean; invalid: boolean }
type Job = { json: string; save: () => unknown }
type Change = { valid: boolean; save: () => unknown; delay: number }

export function createAutoSaver({ onState, onError }: { onState: (state: State) => void; onError: (error: unknown) => void }) {
  let saved: string | null = null
  let queued: string | null = null
  let waiting: Job | null = null
  let timer: ReturnType<typeof setTimeout> | undefined
  let running = 0
  let invalid = false
  // Grows when another thing is being edited: a save still on its way must not become the new one's baseline.
  let session = 0
  let chain: Promise<void> = Promise.resolve()

  const report = () => onState({ saving: running > 0 || waiting !== null, invalid })

  const cancel = () => {
    clearTimeout(timer)
    waiting = null
    invalid = false
    report()
  }

  /** Sends now what is still waiting. */
  const flush = () => {
    clearTimeout(timer)
    const job = waiting
    if (!job) return chain
    waiting = null
    queued = job.json
    const mine = session
    const send = async () => {
      try {
        onError(null)
        await job.save()
        if (mine === session) saved = job.json
      } catch (err) {
        onError(err)
      } finally {
        running -= 1
        if (mine === session && running === 0) queued = null
        report()
      }
    }
    const idle = running === 0
    running += 1
    chain = idle ? send() : chain.then(send)
    report()
    return chain
  }

  /** What is on screen now. The first value seen is what is already saved. */
  const change = (json: string, { valid, save, delay }: Change) => {
    clearTimeout(timer)
    waiting = null
    invalid = false
    if (saved === null && queued === null) saved = json
    else if (json !== (queued ?? saved)) {
      if (valid) {
        waiting = { json, save }
        timer = setTimeout(flush, delay)
      } else invalid = true
    }
    report()
  }

  /** This is the saved state now (a form reloaded from the server), not an edit to send. */
  const markSaved = (json: string | null) => {
    session += 1
    saved = json
    queued = null
    cancel()
  }

  return { change, cancel, flush, markSaved, reset: () => markSaved(null) }
}
