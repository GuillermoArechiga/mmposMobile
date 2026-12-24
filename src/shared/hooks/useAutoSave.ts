import { useEffect, useRef, useState } from 'react'
import { createAutoSaver } from './autoSaver'

type Options<T> = {
  data: T
  onSave: (data: T) => Promise<void>
  /** Invalid data is never sent; the form shows its own field errors. */
  validate?: (data: T) => boolean
  delayMs?: number
  /** Off (e.g. a create form that saves with a button): nothing is saved, not even on unmount. */
  enabled?: boolean
}

/**
 * The web's useAutoSave: saves `data` once it stopped changing for `delayMs`, never the first render's value, and
 * never twice the same value. An edit still waiting when the screen closes is saved right away instead of lost.
 */
export function useAutoSave<T>({ data, onSave, validate, delayMs = 800, enabled = true }: Options<T>) {
  const [saving, setSaving] = useState(false)
  const [invalid, setInvalid] = useState(false)
  const [error, setError] = useState<unknown>(null)
  const onSaveRef = useRef(onSave)
  const validateRef = useRef(validate)

  const [saver] = useState(() => {
    const created = createAutoSaver({
      onState: (state) => {
        setSaving(state.saving)
        setInvalid(state.invalid)
      },
      onError: setError,
    })
    created.markSaved(JSON.stringify(data))
    return created
  })

  useEffect(() => {
    onSaveRef.current = onSave
    validateRef.current = validate
  })

  useEffect(() => {
    if (!enabled) {
      saver.cancel()
      return
    }
    saver.change(JSON.stringify(data), {
      valid: !validateRef.current || validateRef.current(data),
      save: () => onSaveRef.current(data),
      delay: delayMs,
    })
  }, [saver, data, delayMs, enabled])

  useEffect(() => () => void saver.flush(), [saver])

  /** The form was reloaded from the server: that is the saved state now, not an edit to send back. */
  const markSaved = (next: T) => saver.markSaved(JSON.stringify(next))

  return { saving, invalid, error, markSaved }
}
