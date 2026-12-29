/** The three EventEmitter methods the engine uses. */
export class EventEmitter {
  #listeners = new Map()

  listeners(event) {
    return [...(this.#listeners.get(event) ?? [])]
  }

  on(event, listener) {
    this.#listeners.set(event, [...this.listeners(event), listener])
  }

  off(event, listener) {
    this.#listeners.set(
      event,
      this.listeners(event).filter((l) => l !== listener)
    )
  }
}
