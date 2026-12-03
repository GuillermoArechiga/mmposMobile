import { useEffect, useRef, useState } from 'react'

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
  const [error, setError] = useState<unknown>(null)
  const lastSavedRef = useRef(JSON.stringify(data))
  const pendingRef = useRef<T | null>(null)
  const onSaveRef = useRef(onSave)
  const validateRef = useRef(validate)

  useEffect(() => {
    onSaveRef.current = onSave
    validateRef.current = validate
  })

  useEffect(() => {
    const snapshot = JSON.stringify(data)
    if (!enabled || snapshot === lastSavedRef.current || (validateRef.current && !validateRef.current(data))) {
      pendingRef.current = null
      return
    }
    pendingRef.current = data
    const timer = setTimeout(async () => {
      pendingRef.current = null
      // Re-checked at fire time: a save that just finished may already have sent this exact value.
      if (snapshot === lastSavedRef.current) return
      setSaving(true)
      setError(null)
      try {
        await onSaveRef.current(data)
        lastSavedRef.current = snapshot
      } catch (err) {
        setError(err)
      } finally {
        setSaving(false)
      }
    }, delayMs)
    return () => clearTimeout(timer)
  }, [data, delayMs, enabled])

  useEffect(
    () => () => {
      if (pendingRef.current !== null) void onSaveRef.current(pendingRef.current).catch(() => undefined)
    },
    []
  )

  /** The form was reloaded from the server: that is the saved state now, not an edit to send back. */
  const markSaved = (next: T) => {
    lastSavedRef.current = JSON.stringify(next)
  }

  return { saving, error, markSaved }
}
